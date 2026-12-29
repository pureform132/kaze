//! Motor de extensiones ligero de KAZE.
//!
//! WebView2 no ofrece la API de extensiones de Chrome, así que KAZE implementa
//! su propio subconjunto de WebExtensions: instala desde Chrome Web Store (por
//! ID o URL), archivos `.crx`/`.zip`, URLs directas o carpetas desempaquetadas;
//! ejecuta `content_scripts` (JS y CSS) y abre el `popup` de la extensión con
//! un puente `chrome.*` básico (storage, tabs, runtime).
//!
//! Límites honestos: no hay service workers/background, ni webRequest,
//! declarativeNetRequest, native messaging, alarms, notifications ni el resto
//! de APIs de Chrome. Los scripts de contenido se ejecutan en el mundo de la
//! página (no aislado) y el popup se muestra en un iframe aislado.

use crate::engine::wide;
use crate::state::{ContentScript, InstalledExtension};
use serde_json::Value;
use std::collections::HashMap;
use std::ffi::c_void;
use std::io::Read;
use std::path::{Path, PathBuf};
use windows::core::PCWSTR;

const MAX_FILES: usize = 600;
const MAX_FILE_BYTES: usize = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES: usize = 28 * 1024 * 1024;
const MAX_POPUP_BYTES: usize = 900 * 1024;
const CWS_CRX: &str = "https://clients2.google.com/service/update2/crx?response=redirect&prodversion=140.0&acceptformat=crx2,crx3&x=id%3D";

#[link(name = "urlmon")]
extern "system" {
    fn URLDownloadToFileW(
        pcaller: *mut c_void,
        szurl: PCWSTR,
        szfilename: PCWSTR,
        dwreserved: u32,
        lpfncb: *mut c_void,
    ) -> i32;
}

pub fn download_to(url: &str, dest: &Path) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let _ = std::fs::remove_file(dest);
    let u = wide(url);
    let d = wide(&dest.to_string_lossy());
    let hr = unsafe {
        URLDownloadToFileW(
            std::ptr::null_mut(),
            PCWSTR(u.as_ptr()),
            PCWSTR(d.as_ptr()),
            0,
            std::ptr::null_mut(),
        )
    };
    if hr != 0 {
        let _ = std::fs::remove_file(dest);
        return Err(format!("No se pudo descargar el archivo (código 0x{:08X})", hr as u32));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Paquete (carpeta o zip/crx en memoria)
// ---------------------------------------------------------------------------

struct Package {
    files: HashMap<String, Vec<u8>>,
    folder: Option<PathBuf>,
}

impl Package {
    fn get(&self, rel: &str) -> Option<Vec<u8>> {
        let name = normalize_rel(rel)?;
        if let Some(bytes) = self.files.get(&name) {
            return Some(bytes.clone());
        }
        if let Some(dir) = &self.folder {
            let path = safe_join(dir, &name)?;
            let meta = std::fs::metadata(&path).ok()?;
            if !meta.is_file() || meta.len() as usize > MAX_FILE_BYTES {
                return None;
            }
            return std::fs::read(path).ok();
        }
        None
    }
}

fn normalize_rel(rel: &str) -> Option<String> {
    let mut parts: Vec<&str> = Vec::new();
    let rel = rel.replace('\\', "/");
    for part in rel.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop()?;
            }
            other => parts.push(other),
        }
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join("/"))
    }
}

fn safe_join(dir: &Path, rel: &str) -> Option<PathBuf> {
    let mut out = dir.to_path_buf();
    for part in rel.split('/') {
        if part.is_empty() || part == "." || part == ".." || part.contains(':') {
            return None;
        }
        out.push(part);
    }
    Some(out)
}

fn strip_bom(bytes: &[u8]) -> &[u8] {
    if bytes.len() >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF {
        &bytes[3..]
    } else {
        bytes
    }
}

fn crx_zip_offset(bytes: &[u8]) -> Result<usize, String> {
    if bytes.len() >= 16 && &bytes[0..4] == b"Cr24" {
        let ver = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]);
        let off = match ver {
            3 => {
                let hlen = u32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]) as usize;
                12usize.saturating_add(hlen)
            }
            2 => {
                let pk = u32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]) as usize;
                let sig = u32::from_le_bytes([bytes[12], bytes[13], bytes[14], bytes[15]]) as usize;
                16usize.saturating_add(pk).saturating_add(sig)
            }
            _ => return Err(format!("Versión de CRX no soportada ({ver})")),
        };
        if off == 0 || off >= bytes.len() {
            return Err("El archivo CRX está dañado".into());
        }
        Ok(off)
    } else {
        Ok(0)
    }
}

fn package_from_bytes(bytes: &[u8], label: &str) -> Result<Package, String> {
    let offset = crx_zip_offset(bytes)?;
    let slice = &bytes[offset..];
    let reader = std::io::Cursor::new(slice);
    let mut archive = zip::ZipArchive::new(reader).map_err(|e| format!("{label}: no es un ZIP/CRX válido ({e})"))?;
    let mut files = HashMap::new();
    let mut total = 0usize;
    let count = archive.len().min(MAX_FILES);
    for i in 0..count {
        let mut file = match archive.by_index(i) {
            Ok(f) => f,
            Err(_) => continue,
        };
        if file.is_dir() {
            continue;
        }
        let name = match normalize_rel(file.name()) {
            Some(n) => n,
            None => continue,
        };
        let declared = file.size() as usize;
        if declared > MAX_FILE_BYTES {
            continue;
        }
        let mut buf = Vec::with_capacity(declared.min(256 * 1024));
        if file.by_ref().take((MAX_FILE_BYTES + 1) as u64).read_to_end(&mut buf).is_err() {
            continue;
        }
        if buf.len() > MAX_FILE_BYTES {
            continue;
        }
        total += buf.len();
        if total > MAX_TOTAL_BYTES {
            return Err(format!("{label}: el paquete supera el límite de tamaño permitido"));
        }
        files.insert(name, buf);
    }
    if files.is_empty() {
        return Err(format!("{label}: el paquete está vacío"));
    }
    Ok(Package { files, folder: None })
}

fn package_from_folder(dir: &Path) -> Result<Package, String> {
    if !dir.is_dir() {
        return Err(format!("La carpeta no existe: {}", dir.display()));
    }
    Ok(Package { files: HashMap::new(), folder: Some(dir.to_path_buf()) })
}

// ---------------------------------------------------------------------------
// Manifest e instalación
// ---------------------------------------------------------------------------

fn locale_map(pkg: &Package, manifest: &Value) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let locale = manifest.get("default_locale").and_then(|v| v.as_str()).unwrap_or("");
    if locale.is_empty() {
        return out;
    }
    if let Some(bytes) = pkg.get(&format!("_locales/{locale}/messages.json")) {
        if let Ok(v) = serde_json::from_slice::<Value>(strip_bom(&bytes)) {
            if let Some(obj) = v.as_object() {
                for (k, item) in obj {
                    if let Some(msg) = item.get("message").and_then(|m| m.as_str()) {
                        out.insert(k.to_lowercase(), msg.to_string());
                    }
                }
            }
        }
    }
    out
}

fn resolve_message(raw: &str, messages: &HashMap<String, String>) -> String {
    let trimmed = raw.trim();
    // `__MSG_clave__` (la clave no distingue mayúsculas de minúsculas).
    if trimmed.len() > 6 && trimmed.get(..6).map(|p| p.eq_ignore_ascii_case("__MSG_")).unwrap_or(false) {
        if let Some(rest) = trimmed.get(6..) {
            if let Some(key) = rest.strip_suffix("__") {
                if let Some(msg) = messages.get(&key.to_lowercase()) {
                    return msg.clone();
                }
            }
        }
    }
    raw.to_string()
}

fn manifest_str(manifest: &Value, key: &str, messages: &HashMap<String, String>) -> String {
    manifest
        .get(key)
        .and_then(|v| v.as_str())
        .map(|s| resolve_message(s, messages))
        .unwrap_or_default()
}

fn local_id(seed: &str) -> String {
    fn fnv(seed: &str) -> u64 {
        let mut h: u64 = 0xcbf29ce484222325;
        for b in seed.bytes() {
            h ^= b as u64;
            h = h.wrapping_mul(0x100000001b3);
        }
        h
    }
    let mut out = String::with_capacity(32);
    for round in 0..4 {
        let h = fnv(&format!("{seed}#{round}"));
        for i in 0..8 {
            let nibble = ((h >> (i * 8)) & 0x0f) as u8;
            out.push((b'a' + nibble) as char);
        }
    }
    out
}

pub fn is_store_id(s: &str) -> bool {
    s.len() == 32 && s.bytes().all(|b| (b'a'..=b'p').contains(&b))
}

/// Extrae el ID de una URL de Chrome Web Store o devuelve el propio texto si ya es un ID.
pub fn store_id_from_input(input: &str) -> Option<String> {
    let v = input.trim();
    if is_store_id(v) {
        return Some(v.to_string());
    }
    if v.contains("chromewebstore.google.com") || v.contains("chrome.google.com/webstore") {
        let without_query = v.split(['?', '#']).next().unwrap_or(v);
        let last = without_query.trim_end_matches('/').rsplit('/').next().unwrap_or("");
        if is_store_id(last) {
            return Some(last.to_string());
        }
    }
    None
}

fn attr_value(tag: &str, name: &str) -> Option<String> {
    let lower = tag.to_lowercase();
    let bytes = lower.as_bytes();
    let mut from = 0usize;
    while let Some(pos) = lower[from..].find(name) {
        let idx = from + pos;
        from = idx + name.len();
        if idx > 0 {
            let prev = bytes[idx - 1] as char;
            if !(prev.is_whitespace() || prev == '<') {
                continue;
            }
        }
        let mut j = idx + name.len();
        while j < bytes.len() && (bytes[j] as char).is_whitespace() {
            j += 1;
        }
        if j >= bytes.len() || bytes[j] != b'=' {
            continue;
        }
        j += 1;
        while j < bytes.len() && (bytes[j] as char).is_whitespace() {
            j += 1;
        }
        if j >= bytes.len() {
            return None;
        }
        let quote = bytes[j] as char;
        if quote == '"' || quote == '\'' {
            let start = j + 1;
            let end = lower[start..].find(quote)? + start;
            return Some(tag[start..end].to_string());
        }
        let end_rel = lower[j..].find(|c: char| c.is_whitespace() || c == '>').unwrap_or(lower.len() - j);
        return Some(tag[j..j + end_rel].to_string());
    }
    None
}

fn find_tag_end(lower: &str, start: usize) -> Option<usize> {
    let bytes = lower.as_bytes();
    let mut quote: u8 = 0;
    let mut i = start;
    while i < bytes.len() {
        let c = bytes[i];
        if quote != 0 {
            if c == quote {
                quote = 0;
            }
        } else if c == b'"' || c == b'\'' {
            quote = c;
        } else if c == b'>' {
            return Some(i);
        }
        i += 1;
    }
    None
}

fn mime_for(name: &str) -> &'static str {
    match name.rsplit('.').next().unwrap_or("").to_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "svg" => "image/svg+xml",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}

fn base64_encode(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 63) as usize] as char } else { '=' });
    }
    out
}

fn is_remote_ref(value: &str) -> bool {
    let v = value.trim().to_lowercase();
    v.is_empty()
        || v.starts_with("http:")
        || v.starts_with("https:")
        || v.starts_with("data:")
        || v.starts_with("//")
        || v.starts_with('#')
        || v.starts_with("javascript:")
        || v.starts_with("about:")
        || v.starts_with("blob:")
}

fn resolve_relative(base_dir: &str, href: &str) -> Option<String> {
    let clean = href.split(['?', '#']).next().unwrap_or(href).trim();
    if is_remote_ref(clean) || clean.starts_with('/') {
        return None;
    }
    let joined = if base_dir.is_empty() { clean.to_string() } else { format!("{base_dir}/{clean}") };
    normalize_rel(&joined)
}

/// Convierte un popup HTML en un documento autocontenido: incrusta CSS, JS e
/// imágenes locales para que funcione dentro de un iframe `srcdoc` aislado.
fn materialize_popup(html: &str, popup_dir: &str, pkg: &Package) -> String {
    let mut out = html.to_string();
    for (tag_name, attr) in [("script", "src"), ("link", "href"), ("img", "src")] {
        let mut search_from = 0usize;
        loop {
            let lower = out.to_lowercase();
            let Some(rel) = lower[search_from..].find(&format!("<{tag_name}")) else { break; };
            let start = search_from + rel;
            let after = start + 1 + tag_name.len();
            // Evita confundir <link> con <linkfoo>.
            if let Some(ch) = lower[after..].chars().next() {
                if ch.is_ascii_alphanumeric() || ch == '-' {
                    search_from = after;
                    continue;
                }
            }
            let Some(end) = find_tag_end(&lower, start) else { break; };
            let tag = out[start..=end].to_string();
            let Some(raw_ref) = attr_value(&tag, attr) else {
                search_from = end + 1;
                continue;
            };
            let ref_clean = raw_ref.split(['?', '#']).next().unwrap_or(&raw_ref).to_string();
            if is_remote_ref(&ref_clean) {
                search_from = end + 1;
                continue;
            }
            let Some(rel_path) = resolve_relative(popup_dir, &ref_clean) else {
                search_from = end + 1;
                continue;
            };
            let Some(bytes) = pkg.get(&rel_path) else {
                search_from = end + 1;
                continue;
            };
            match tag_name {
                "link" => {
                    let is_css = tag.to_lowercase().contains("stylesheet") || rel_path.to_lowercase().ends_with(".css");
                    if is_css && bytes.len() <= MAX_POPUP_BYTES {
                        let css = String::from_utf8_lossy(strip_bom(&bytes)).replace("</style", "<\\/style");
                        out.replace_range(start..=end, &format!("<style data-kaze-ext-css=\"{}\">{}</style>", rel_path, css));
                        search_from = start + 10;
                    } else {
                        search_from = end + 1;
                    }
                }
                "script" => {
                    let close_rel = lower[end..].find("</script>");
                    let Some(close_rel) = close_rel else { break; };
                    let close_end = end + close_rel + "</script>".len();
                    if bytes.len() <= MAX_POPUP_BYTES {
                        let js = String::from_utf8_lossy(strip_bom(&bytes)).replace("</script", "<\\/script");
                        let type_attr = attr_value(&tag, "type").map(|t| format!(" type=\"{}\"", t)).unwrap_or_default();
                        out.replace_range(start..close_end, &format!("<script{} data-kaze-ext-src=\"{}\">{}</script>", type_attr, rel_path, js));
                        search_from = start + 8;
                    } else {
                        search_from = close_end;
                    }
                }
                "img" => {
                    if bytes.len() <= 512 * 1024 {
                        let data_url = format!("data:{};base64,{}", mime_for(&rel_path), base64_encode(&bytes));
                        let new_tag = tag.replacen(&raw_ref, &data_url, 1);
                        let new_len = new_tag.len();
                        out.replace_range(start..=end, &new_tag);
                        search_from = start + new_len;
                    } else {
                        search_from = end + 1;
                    }
                }
                _ => search_from = end + 1,
            }
        }
    }
    out
}

/// Puente mínimo `chrome.*`/`browser.*` para el popup (iframe `srcdoc` aislado).
/// El almacenamiento usa `localStorage` si el origen lo permite y, si no, memoria.
fn popup_shim(id: &str, manifest: &Value, messages: &HashMap<String, String>) -> String {
    let manifest_json = serde_json::to_string(manifest).unwrap_or_else(|_| "{}".into()).replace("</", "<\\/");
    let messages_json = serde_json::to_string(messages).unwrap_or_else(|_| "{}".into()).replace("</", "<\\/");
    let id_json = js_str(id);
    format!(
        r#"(function() {{
  var EXT = {{ id: {id_json}, manifest: {manifest_json} }};
  var MSGS = {messages_json};
  function getMessage(name, subs) {{
    var key = String(name == null ? '' : name).toLowerCase();
    var msg = Object.prototype.hasOwnProperty.call(MSGS, key) ? MSGS[key] : '';
    if (!msg) return '';
    if (subs != null) {{
      var arr = Array.isArray(subs) ? subs : [subs];
      arr.forEach(function (v, i) {{ msg = msg.split('$' + (i + 1)).join(String(v)); }});
    }}
    return msg;
  }}
  var mem = {{}};
  function read() {{ try {{ var raw = localStorage.getItem('__kaze_ext_store_' + EXT.id + '__'); if (raw) return JSON.parse(raw) || {{}}; }} catch (e) {{}} return mem; }}
  function write(o) {{ mem = o; try {{ localStorage.setItem('__kaze_ext_store_' + EXT.id + '__', JSON.stringify(o)); }} catch (e) {{}} }}
  function area() {{
    return {{
      get: function(keys, cb) {{
        var all = read(), out = {{}};
        if (keys == null) out = all;
        else if (typeof keys === 'string') {{ if (keys in all) out[keys] = all[keys]; }}
        else if (Array.isArray(keys)) keys.forEach(function(k) {{ if (k in all) out[k] = all[k]; }});
        else if (typeof keys === 'object') Object.keys(keys).forEach(function(k) {{ out[k] = (k in all) ? all[k] : keys[k]; }});
        if (typeof cb === 'function') {{ try {{ cb(out); }} catch (e) {{}} }}
        return Promise.resolve(out);
      }},
      set: function(obj, cb) {{
        var all = read();
        Object.keys(obj || {{}}).forEach(function(k) {{ all[k] = obj[k]; }});
        write(all);
        if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }}
        return Promise.resolve();
      }},
      remove: function(keys, cb) {{
        var all = read();
        (Array.isArray(keys) ? keys : [keys]).forEach(function(k) {{ delete all[k]; }});
        write(all);
        if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }}
        return Promise.resolve();
      }},
      clear: function(cb) {{ write({{}}); if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }} return Promise.resolve(); }}
    }};
  }}
  var a = area();
  var shim = {{
    storage: {{ local: a, sync: a, session: a, onChanged: {{ addListener: function() {{}} }} }},
    runtime: {{
      id: EXT.id,
      getManifest: function() {{ return EXT.manifest || {{}}; }},
      getURL: function(p) {{ return p || ''; }},
      sendMessage: function() {{ var cb = arguments[arguments.length - 1]; if (typeof cb === 'function') {{ try {{ cb(undefined); }} catch (e) {{}} }} return Promise.resolve(undefined); }},
      onMessage: {{ addListener: function() {{}} }},
      lastError: undefined
    }},
    i18n: {{ getMessage: getMessage }},
    tabs: {{
      query: function(q, cb) {{ if (typeof cb === 'function') {{ try {{ cb([]); }} catch (e) {{}} }} return Promise.resolve([]); }},
      create: function(o, cb) {{ openUrl((o || {{}}).url); if (typeof cb === 'function') {{ try {{ cb({{}}); }} catch (e) {{}} }} return Promise.resolve({{}}); }}
    }}
  }};
  function openUrl(u) {{
    var s = String(u || '');
    if (/^https?:\/\//i.test(s)) {{
      try {{ window.parent.postMessage({{ source: 'kaze-ext-popup', type: 'open_url', url: s }}, '*'); }} catch (e) {{}}
    }}
  }}
  document.addEventListener('click', function(e) {{
    var t = e.target;
    var a = t && t.closest ? t.closest('a[href]') : null;
    if (!a) return;
    var h = a.getAttribute('href') || '';
    if (h === '#' || h.toLowerCase().indexOf('javascript:') === 0) {{ e.preventDefault(); return; }}
    if (/^https?:\/\//i.test(h)) {{ e.preventDefault(); openUrl(h); }}
  }});
  function installShim(target) {{
    try {{
      if (!target) {{ return shim; }}
      Object.keys(shim).forEach(function (k) {{ if (!target[k]) {{ try {{ target[k] = shim[k]; }} catch (e) {{}} }} }});
      return target;
    }} catch (e) {{ return shim; }}
  }}
  try {{ window.chrome = installShim(window.chrome); }} catch (e) {{}}
  try {{ window.browser = installShim(window.browser); }} catch (e) {{}}
}})();"#,
        id_json = id_json,
        manifest_json = manifest_json
    )
}

fn popup_from_manifest(manifest: &Value, pkg: &Package, id: &str, messages: &HashMap<String, String>) -> Option<String> {
    let mut popup_file = String::new();
    for key in ["action", "browser_action", "page_action"] {
        if let Some(v) = manifest.get(key).and_then(|a| a.get("default_popup")).and_then(|p| p.as_str()) {
            popup_file = v.to_string();
            break;
        }
    }
    if popup_file.trim().is_empty() {
        return None;
    }
    let rel = normalize_rel(&popup_file)?;
    let bytes = pkg.get(&rel)?;
    if bytes.len() > MAX_POPUP_BYTES {
        return None;
    }
    let html = String::from_utf8_lossy(strip_bom(&bytes)).to_string();
    let dir = match rel.rfind('/') {
        Some(i) => &rel[..i],
        None => "",
    };
    let body = materialize_popup(&html, dir, pkg);
    let shim = format!("<script data-kaze-ext-shim=\"1\">{}</script>", popup_shim(id, manifest, messages));
    Some(format!("{shim}{body}"))
}

fn string_array(v: Option<&Value>) -> Vec<String> {
    v.and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(|i| i.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default()
}

/// Construye la extensión a partir de un paquete ya cargado.
fn build_extension(
    pkg: &Package,
    forced_id: Option<&str>,
    source: &str,
    source_detail: &str,
    now: u64,
) -> Result<InstalledExtension, String> {
    let manifest_bytes = pkg
        .get("manifest.json")
        .ok_or_else(|| "El paquete no contiene manifest.json".to_string())?;
    let manifest: Value = serde_json::from_slice(strip_bom(&manifest_bytes))
        .map_err(|e| format!("manifest.json inválido: {e}"))?;
    let manifest_version = manifest.get("manifest_version").and_then(|v| v.as_u64()).unwrap_or(0) as u32;
    if manifest_version != 2 && manifest_version != 3 {
        return Err("Solo se admiten extensiones con manifest_version 2 o 3".into());
    }
    let messages = locale_map(pkg, &manifest);
    let mut name = manifest_str(&manifest, "name", &messages);
    if name.trim().is_empty() {
        name = "Extensión sin nombre".into();
    }
    let version = manifest.get("version").and_then(|v| v.as_str()).unwrap_or("0.0.0").to_string();
    let description = manifest_str(&manifest, "description", &messages);
    let permissions = string_array(manifest.get("permissions"));

    let mut content_scripts: Vec<ContentScript> = Vec::new();
    if let Some(list) = manifest.get("content_scripts").and_then(|v| v.as_array()) {
        for entry in list {
            let matches = string_array(entry.get("matches"));
            if matches.is_empty() {
                continue;
            }
            let exclude_matches = string_array(entry.get("exclude_matches"));
            let run_at = entry.get("run_at").and_then(|v| v.as_str()).unwrap_or("document_idle").to_string();
            let all_frames = entry.get("all_frames").and_then(|v| v.as_bool()).unwrap_or(false);
            let mut js = Vec::new();
            for file in string_array(entry.get("js")) {
                if let Some(rel) = normalize_rel(&file) {
                    if let Some(bytes) = pkg.get(&rel) {
                        if bytes.len() <= 3 * 1024 * 1024 {
                            js.push(String::from_utf8_lossy(strip_bom(&bytes)).to_string());
                        }
                    }
                }
            }
            let mut css = Vec::new();
            for file in string_array(entry.get("css")) {
                if let Some(rel) = normalize_rel(&file) {
                    if let Some(bytes) = pkg.get(&rel) {
                        if bytes.len() <= 1024 * 1024 {
                            css.push(String::from_utf8_lossy(strip_bom(&bytes)).to_string());
                        }
                    }
                }
            }
            if js.is_empty() && css.is_empty() {
                continue;
            }
            content_scripts.push(ContentScript { matches, exclude_matches, js, css, run_at, all_frames });
        }
    }

    let id = match forced_id {
        Some(id) if is_store_id(id) => id.to_string(),
        // ID estable por origen: reinstalar la misma carpeta/paquete actualiza
        // la extensión existente en lugar de duplicarla.
        _ => local_id(&format!("{name}|{version}|{source_detail}")),
    };
    let popup = popup_from_manifest(&manifest, pkg, &id, &messages);
    let mut action_title = String::new();
    for key in ["action", "browser_action", "page_action"] {
        if let Some(t) = manifest.get(key).and_then(|a| a.get("default_title")).and_then(|v| v.as_str()) {
            action_title = resolve_message(t, &messages);
            break;
        }
    }
    if action_title.trim().is_empty() {
        action_title = name.clone();
    }

    let has_background = manifest
        .get("background")
        .and_then(|b| b.as_object())
        .map(|b| b.contains_key("service_worker") || b.contains_key("scripts") || b.contains_key("page"))
        .unwrap_or(false);
    let mut notes: Vec<String> = Vec::new();
    if has_background {
        notes.push("Usa background/service worker: KAZE no ejecuta procesos en segundo plano".to_string());
    }
    if permissions.iter().any(|p| p == "declarativeNetRequest" || p == "webRequest" || p == "declarativeNetRequestWithHostAccess") {
        notes.push("Reglas de red (webRequest/declarativeNetRequest) no se aplican".to_string());
    }
    if permissions.iter().any(|p| p == "nativeMessaging") {
        notes.push("nativeMessaging no está disponible".to_string());
    }
    let compatible = !content_scripts.is_empty() || popup.is_some();
    if !compatible {
        notes.push("No declara scripts de contenido ni popup: se guarda como registro sin efecto".to_string());
    }
    let compatibility = if compatible && notes.is_empty() {
        "Compatible: scripts de contenido y/o popup".to_string()
    } else if compatible {
        format!("Parcial: {}", notes.join("; "))
    } else {
        format!("Limitada: {}", notes.join("; "))
    };

    let letter = name.chars().find(|c| c.is_alphanumeric()).unwrap_or('K').to_uppercase().to_string();
    let tones = ["kaze", "moss", "glacier", "sakura", "sand", "ink"];
    let hash = id.bytes().fold(0usize, |acc, b| acc.wrapping_add(b as usize));
    let icon_color = tones[hash % tones.len()].to_string();

    Ok(InstalledExtension {
        id,
        name,
        version,
        description,
        manifest_version,
        enabled: true,
        source: source.to_string(),
        source_detail: source_detail.to_string(),
        action_title,
        popup,
        content_scripts,
        permissions,
        messages: messages.into_iter().collect(),
        compatible,
        compatibility_note: compatibility,
        installed_at: now,
        icon_letter: letter,
        icon_color,
    })
}

pub fn load_from_bytes(
    bytes: &[u8],
    forced_id: Option<&str>,
    source: &str,
    detail: &str,
    now: u64,
) -> Result<InstalledExtension, String> {
    let pkg = package_from_bytes(bytes, "Extensión")?;
    build_extension(&pkg, forced_id, source, detail, now)
}

pub fn load_from_path(
    path: &Path,
    forced_id: Option<&str>,
    source: &str,
    now: u64,
) -> Result<InstalledExtension, String> {
    let detail = path.to_string_lossy().to_string();
    if path.is_dir() {
        let pkg = package_from_folder(path)?;
        build_extension(&pkg, forced_id, source, &detail, now)
    } else {
        let meta = std::fs::metadata(path).map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
        if meta.len() as usize > 48 * 1024 * 1024 {
            return Err("El archivo de la extensión es demasiado grande (máximo 48 MB)".into());
        }
        let bytes = std::fs::read(path).map_err(|e| format!("No se pudo leer el archivo: {e}"))?;
        load_from_bytes(&bytes, forced_id, source, &detail, now)
    }
}

pub fn store_crx_url(id: &str) -> String {
    format!("{CWS_CRX}{id}%26uc")
}

fn temp_file(name: &str) -> PathBuf {
    std::env::temp_dir().join("kaze-ext-downloads").join(name)
}

/// Instala desde un ID de Chrome Web Store, una URL (web store, .crx/.zip) o una ruta local.
pub fn install_from_value(input: &str, now: u64) -> Result<InstalledExtension, String> {
    let v = input.trim().trim_matches('"').trim();
    if v.is_empty() {
        return Err("Escribe un ID de Chrome Web Store, una URL o una ruta de extensión".into());
    }
    // 1. Ruta local (archivo o carpeta)
    let as_path = Path::new(v);
    if as_path.exists() {
        let source = if as_path.is_dir() { "folder" } else { "file" };
        return load_from_path(as_path, None, source, now);
    }
    let stripped = v.strip_prefix("file:///").or_else(|| v.strip_prefix("file://")).map(|s| s.replace('/', "\\"));
    if let Some(p) = stripped {
        let path = PathBuf::from(p);
        if path.exists() {
            let source = if path.is_dir() { "folder" } else { "file" };
            return load_from_path(&path, None, source, now);
        }
    }
    // 2. ID o URL de Chrome Web Store
    if let Some(id) = store_id_from_input(v) {
        let url = store_crx_url(&id);
        let dest = temp_file(&format!("cws-{id}-{now}.crx"));
        let res = download_to(&url, &dest)
            .and_then(|_| {
                let bytes = std::fs::read(&dest).map_err(|e| e.to_string())?;
                load_from_bytes(&bytes, Some(&id), "store", &format!("Chrome Web Store · {id}"), now)
            });
        let _ = std::fs::remove_file(&dest);
        return res;
    }
    // 3. URL directa a .crx/.zip
    if v.starts_with("http://") || v.starts_with("https://") {
        let dest = temp_file(&format!("url-{now}.crx"));
        let res = download_to(v, &dest).and_then(|_| {
            let bytes = std::fs::read(&dest).map_err(|e| e.to_string())?;
            let source = if v.to_lowercase().ends_with(".zip") { "file" } else { "url" };
            load_from_bytes(&bytes, None, source, v, now)
        });
        let _ = std::fs::remove_file(&dest);
        return res;
    }
    Err("No se encontró esa ruta y no parece un ID de Chrome Web Store ni una URL válida".into())
}

// ---------------------------------------------------------------------------
// Inyección de content scripts
// ---------------------------------------------------------------------------

fn js_str(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
}

/// Genera el script que WebView2 ejecuta al crear cada documento. Incluye los
/// content scripts de todas las extensiones activas y decide en tiempo de
/// ejecución cuáles coinciden con la URL.
pub fn build_content_bundle(exts: &[InstalledExtension]) -> String {
    let active: Vec<&InstalledExtension> = exts
        .iter()
        .filter(|e| e.enabled && e.content_scripts.iter().any(|c| !c.js.is_empty() || !c.css.is_empty()))
        .collect();
    if active.is_empty() {
        return String::new();
    }
    let mut runners = String::new();
    let mut runner_map = String::new();
    let mut metas: Vec<Value> = Vec::new();
    let mut index = 0usize;
    for ext in &active {
        for (block_index, cs) in ext.content_scripts.iter().enumerate() {
            if cs.js.is_empty() && cs.css.is_empty() {
                continue;
            }
            let run_at = match cs.run_at.as_str() {
                "document_start" | "document_end" | "document_idle" => cs.run_at.clone(),
                _ => "document_idle".to_string(),
            };
            let mut calls = String::new();
            for code in &cs.js {
                // Cada archivo va en su propia función para aislar declaraciones.
                calls.push_str(&format!(
                    "      try {{ (function(chrome, browser, __kazeExtMeta) {{\n{}\n      }}).call(window, shim, shim, meta); }} catch (e) {{ try {{ console.warn('[KAZE ext] ' + ext.name + ':', e); }} catch (_) {{}} }}\n",
                    code
                ));
            }
            runners.push_str(&format!(
                "  function __kazeScript{index}(ext, meta, shim) {{\n{}  }}\n",
                calls
            ));
            runner_map.push_str(&format!("      __kazeScript{index}: __kazeScript{index},\n"));
            metas.push(serde_json::json!({
                "id": ext.id,
                "block": block_index,
                "name": ext.name,
                "runAt": run_at,
                "allFrames": cs.all_frames,
                "includes": cs.matches,
                "excludes": cs.exclude_matches,
                "css": cs.css,
                "runner": format!("__kazeScript{index}"),
                "messages": ext.messages,
                "manifest": {
                    "name": ext.name,
                    "version": ext.version,
                    "description": ext.description,
                    "manifest_version": ext.manifest_version,
                    "permissions": ext.permissions,
                },
            }));
            index += 1;
        }
    }
    let exts_json = serde_json::to_string(&metas).unwrap_or_else(|_| "[]".into());
    format!(
        r#"(function() {{
  window.__kazeExtDone = window.__kazeExtDone || {{}};
  var EXTS = {exts_json};
{runners}  var RUNNERS = {{
{runner_map}  }};
  function globToRegExp(glob) {{
    try {{
      if (glob === '<all_urls>') return /^(https?|file|ftp):\/\//i;
      var m = /^(\*|https?|file|ftp):\/\/([^\/]*)(\/.*)?$/i.exec(glob);
      if (!m) return null;
      var scheme = m[1].toLowerCase(), host = m[2].toLowerCase(), path = m[3] || '/*';
      var esc = function(s) {{ return s.replace(/[.+?^${{}}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*'); }};
      var re = '';
      re += scheme === '*' ? '^(https?|ftp)' : '^' + scheme;
      re += ':\\/\\/';
      // En los patrones de extensión el puerto no forma parte del host: «http://ejemplo.com/*»
      // también debe casar con «http://ejemplo.com:8080/pagina».
      var port = host.indexOf(':') === -1 ? '(?::\\d+)?' : '';
      if (host === '*') re += '[^/]+';
      else if (host.indexOf('*.') === 0) re += '(?:[^/]+\\.)?' + esc(host.slice(2)) + port;
      else re += esc(host) + port;
      re += esc(path) + '$';
      return new RegExp(re, 'i');
    }} catch (e) {{ return null; }}
  }}
  function matchesAny(globs, url) {{
    for (var i = 0; i < globs.length; i++) {{
      var rx = globToRegExp(globs[i]);
      if (rx && rx.test(url)) return true;
    }}
    return false;
  }}
  function makeShim(ext) {{
    var key = '__kaze_ext_store_' + ext.id + '__';
    function read() {{ try {{ return JSON.parse(localStorage.getItem(key) || '{{}}') || {{}}; }} catch (e) {{ return {{}}; }} }}
    function write(o) {{ try {{ localStorage.setItem(key, JSON.stringify(o)); }} catch (e) {{}} }}
    function area() {{
      return {{
        get: function(keys, cb) {{
          var all = read(), out = {{}};
          if (keys == null) out = all;
          else if (typeof keys === 'string') {{ if (keys in all) out[keys] = all[keys]; }}
          else if (Array.isArray(keys)) keys.forEach(function(k) {{ if (k in all) out[k] = all[k]; }});
          else if (typeof keys === 'object') Object.keys(keys).forEach(function(k) {{ out[k] = (k in all) ? all[k] : keys[k]; }});
          if (typeof cb === 'function') {{ try {{ cb(out); }} catch (e) {{}} }}
          return Promise.resolve(out);
        }},
        set: function(obj, cb) {{
          var all = read();
          Object.keys(obj || {{}}).forEach(function(k) {{ all[k] = obj[k]; }});
          write(all);
          if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }}
          return Promise.resolve();
        }},
        remove: function(keys, cb) {{
          var all = read();
          (Array.isArray(keys) ? keys : [keys]).forEach(function(k) {{ delete all[k]; }});
          write(all);
          if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }}
          return Promise.resolve();
        }},
        clear: function(cb) {{ write({{}}); if (typeof cb === 'function') {{ try {{ cb(); }} catch (e) {{}} }} return Promise.resolve(); }}
      }};
    }}
    var a = area();
    return {{
      storage: {{ local: a, sync: a, session: a, onChanged: {{ addListener: function() {{}} }} }},
      runtime: {{
        id: ext.id,
        getManifest: function() {{ return ext.manifest || {{}}; }},
        getURL: function(p) {{ return p || ''; }},
        sendMessage: function() {{ var cb = arguments[arguments.length - 1]; if (typeof cb === 'function') {{ try {{ cb(undefined); }} catch (e) {{}} }} return Promise.resolve(undefined); }},
        onMessage: {{ addListener: function() {{}} }},
        lastError: undefined
      }},
      i18n: {{ getMessage: function(name, subs) {{
        var list = ext.messages || {{}};
        var msg = list[String(name == null ? '' : name).toLowerCase()];
        if (!msg) return '';
        if (subs != null) {{ (Array.isArray(subs) ? subs : [subs]).forEach(function (v, i) {{ msg = msg.split('$' + (i + 1)).join(String(v)); }}); }}
        return msg;
      }} }},
      tabs: {{ query: function(q, cb) {{ if (typeof cb === 'function') {{ try {{ cb([]); }} catch (e) {{}} }} return Promise.resolve([]); }} }}
    }};
  }}
  function runExt(ext, idx) {{
    var key = ext.id + '|' + ext.block;
    try {{
      if (window.__kazeExtDone[key]) return;
      window.__kazeExtDone[key] = true;
    }} catch (e) {{}}
    try {{
      (ext.css || []).forEach(function(css) {{
        if (!css) return;
        var st = document.createElement('style');
        st.setAttribute('data-kaze-ext', ext.id);
        st.textContent = css;
        (document.head || document.documentElement).appendChild(st);
      }});
    }} catch (e) {{}}
    var fn = RUNNERS[ext.runner];
    if (typeof fn === 'function') {{
      try {{ fn(ext, ext.manifest || {{}}, makeShim(ext)); }} catch (e) {{ try {{ console.warn('[KAZE ext] ' + ext.name + ':', e); }} catch (_) {{}} }}
    }}
  }}
  function runPhase(phase) {{
    var url = '';
    try {{ url = String(location.href).split('#')[0]; }} catch (e) {{ return; }}
    if (!/^(https?|file|ftp):/i.test(url)) return;
    var isTop = true;
    try {{ isTop = window.top === window; }} catch (e) {{ isTop = false; }}
    for (var i = 0; i < EXTS.length; i++) {{
      var ext = EXTS[i];
      if (ext.runAt !== phase) continue;
      // Como en Chrome, por defecto el content script solo corre en el marco principal
      // (salvo all_frames: true en el manifest).
      if (!isTop && ext.allFrames !== true) continue;
      try {{
        if (matchesAny(ext.includes, url) && !matchesAny(ext.excludes, url)) runExt(ext, i);
      }} catch (e) {{}}
    }}
  }}
  function boot() {{
    var rs = document.readyState;
    if (rs === 'loading') {{
      runPhase('document_start');
      if (!window.__kazeExtBootBound) {{
        window.__kazeExtBootBound = true;
        document.addEventListener('DOMContentLoaded', function() {{ runPhase('document_end'); }}, {{ once: true }});
        window.addEventListener('load', function() {{ setTimeout(function() {{ runPhase('document_idle'); }}, 0); }}, {{ once: true }});
      }}
    }} else if (rs === 'interactive') {{
      runPhase('document_start');
      runPhase('document_end');
      if (!window.__kazeExtBootBound) {{
        window.__kazeExtBootBound = true;
        window.addEventListener('load', function() {{ setTimeout(function() {{ runPhase('document_idle'); }}, 0); }}, {{ once: true }});
      }}
    }} else {{
      runPhase('document_start');
      runPhase('document_end');
      runPhase('document_idle');
    }}
  }}
  boot();
}})();"#,
        exts_json = exts_json,
        runners = runners,
        runner_map = runner_map,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn store_ids_and_urls() {
        let id = "fihnjjcciajhdojfnbdddfaoknhalnja";
        assert!(is_store_id(id));
        assert!(!is_store_id("not-an-id"));
        assert_eq!(store_id_from_input(id).as_deref(), Some(id));
        assert_eq!(
            store_id_from_input(&format!("https://chromewebstore.google.com/detail/algo/{id}?hl=es")).as_deref(),
            Some(id)
        );
        assert!(store_crx_url(id).contains(id));
    }

    #[test]
    fn materializes_popup_resources() {
        let mut files = HashMap::new();
        files.insert(
            "manifest.json".to_string(),
            br#"{"manifest_version":3,"name":"Demo Ext","version":"1.2.3","description":"Prueba","action":{"default_popup":"popup/popup.html","default_title":"Demo"},"content_scripts":[{"matches":["http://*/*"],"js":["content.js"],"css":["content.css"],"run_at":"document_end"}]}"#.to_vec(),
        );
        files.insert(
            "popup/popup.html".to_string(),
            br#"<!doctype html><html><head><link rel="stylesheet" href="popup.css"></head><body><h1 id="t">Demo</h1><img src="dot.png"><script src="popup.js"></script></body></html>"#.to_vec(),
        );
        files.insert("popup/popup.css".to_string(), b"h1{color:teal}".to_vec());
        files.insert("popup/popup.js".to_string(), b"document.getElementById('t').dataset.ready='1';".to_vec());
        files.insert("popup/dot.png".to_string(), vec![0x89, b'P', b'N', b'G']);
        files.insert("content.js".to_string(), b"window.__demoExt = true;".to_vec());
        files.insert("content.css".to_string(), b"body{outline:0}".to_vec());
        let pkg = Package { files, folder: None };
        let ext = build_extension(&pkg, None, "file", "demo", 1234).expect("ext");
        assert_eq!(ext.name, "Demo Ext");
        assert_eq!(ext.version, "1.2.3");
        assert_eq!(ext.content_scripts.len(), 1);
        assert_eq!(ext.content_scripts[0].run_at, "document_end");
        let popup = ext.popup.clone().expect("popup");
        assert!(popup.contains("<style data-kaze-ext-css=\"popup/popup.css\">h1{color:teal}</style>"));
        assert!(popup.contains("data-kaze-ext-src=\"popup/popup.js\""));
        assert!(popup.contains("data:image/png;base64,"));
        assert!(ext.compatible);
        let bundle = build_content_bundle(&[ext.clone()]);
        assert!(bundle.contains("__kazeScript0"));
        assert!(bundle.contains("window.__demoExt = true;"));
        assert!(bundle.contains("http://*/*"));
    }

    #[test]
    fn crx_header_offsets() {
        let mut v3 = b"Cr24".to_vec();
        v3.extend_from_slice(&3u32.to_le_bytes());
        v3.extend_from_slice(&5u32.to_le_bytes());
        v3.extend_from_slice(b"12345");
        v3.extend_from_slice(b"PKrest");
        assert_eq!(crx_zip_offset(&v3).unwrap(), 17);
        assert_eq!(crx_zip_offset(b"PK\x03\x04rest").unwrap(), 0);
        let mut v2 = b"Cr24".to_vec();
        v2.extend_from_slice(&2u32.to_le_bytes());
        v2.extend_from_slice(&4u32.to_le_bytes());
        v2.extend_from_slice(&3u32.to_le_bytes());
        v2.extend_from_slice(&[0u8; 9]);
        assert_eq!(crx_zip_offset(&v2).unwrap(), 16 + 7);
    }

    #[test]
    fn resolves_locale_messages_in_manifest_and_shims() {
        let mut files = HashMap::new();
        files.insert(
            "manifest.json".to_string(),
            br#"{"manifest_version":3,"name":"__MSG_extensionName__","description":"__MSG_extDesc__","default_locale":"en","action":{"default_title":"__MSG_extensionName__","default_popup":"popup.html"},"content_scripts":[{"matches":["http://*/*"],"js":["content.js"]}]}"#.to_vec(),
        );
        files.insert(
            "_locales/en/messages.json".to_string(),
            br#"{"extensionName":{"message":"My Extension"},"extDesc":{"message":"A description with $1"}}"#.to_vec(),
        );
        files.insert(
            "popup.html".to_string(),
            br#"<!doctype html><html><body><h1 id="n"></h1><script>document.getElementById('n').textContent = chrome.i18n.getMessage('extensionName');</script></body></html>"#.to_vec(),
        );
        files.insert("content.js".to_string(), b"console.log(chrome.i18n.getMessage('extensionName'));".to_vec());
        let pkg = Package { files, folder: None };
        let ext = build_extension(&pkg, None, "file", "demo", 1234).expect("ext");
        assert_eq!(ext.name, "My Extension");
        assert_eq!(ext.description, "A description with $1");
        assert_eq!(ext.action_title, "My Extension");
        assert_eq!(ext.messages.get("extensionname").map(|s| s.as_str()), Some("My Extension"));
        let popup = ext.popup.clone().expect("popup");
        assert!(popup.contains("function getMessage"));
        assert!(popup.contains("My Extension"));
        let bundle = build_content_bundle(&[ext.clone()]);
        assert!(bundle.contains("\"messages\""));
        assert!(bundle.contains("ext.messages"));
    }

    #[test]
    fn disabled_extensions_are_not_injected() {
        let mut ext = InstalledExtension {
            id: local_id("x"),
            name: "X".into(),
            version: "1".into(),
            content_scripts: vec![ContentScript {
                matches: vec!["<all_urls>".into()],
                exclude_matches: vec![],
                js: vec!["console.log(1)".into()],
                css: vec![],
                run_at: "document_idle".into(),
                all_frames: false,
            }],
            compatible: true,
            enabled: true,
            ..Default::default()
        };
        assert!(!build_content_bundle(&[ext.clone()]).is_empty());
        ext.enabled = false;
        assert!(build_content_bundle(&[ext]).is_empty());
    }
}
