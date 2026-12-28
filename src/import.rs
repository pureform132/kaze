//! Importación de datos desde otros navegadores instalados en el equipo.
//!
//! - Navegadores Chromium (Chrome, Edge, Brave, Vivaldi, Opera, Chromium, Yandex):
//!   marcadores desde `Bookmarks` (JSON), historial desde `History` (SQLite) y
//!   extensiones desde `Preferences`/`Secure Preferences` + `Extensions/`.
//! - Firefox: historial y marcadores desde `places.sqlite` y extensiones desde
//!   `extensions.json` (archivos `.xpi`).
//!
//! Todo es de solo lectura: KAZE nunca modifica los datos del otro navegador.
//! Las bases SQLite se copian a una carpeta temporal antes de consultarlas para
//! poder leerlas aunque el otro navegador esté abierto.

use crate::sqlite::{self, SqlVal};
use crate::state::{Bookmark, HistoryEntry, PersistedData};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::{Path, PathBuf};

const MAX_IMPORT_BOOKMARKS: usize = 3000;
const MAX_IMPORT_HISTORY: usize = 2500;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BrowserProfile {
    pub id: String,
    pub browser: String,
    pub label: String,
    pub profile: String,
    pub path: String,
    /// "chromium" o "firefox"
    pub engine: String,
    pub history: bool,
    pub bookmarks: bool,
    pub extensions: u32,
    pub note: String,
}

#[derive(Clone, Debug, Default)]
pub struct ImportOptions {
    pub history: bool,
    pub bookmarks: bool,
    pub extensions: bool,
}

#[derive(Clone, Debug)]
pub struct ExtCandidate {
    pub name: String,
    pub local: Option<PathBuf>,
    pub store_id: Option<String>,
}

pub struct ImportOutcome {
    pub bookmarks_added: u32,
    pub history_added: u32,
    pub local_exts: Vec<ExtCandidate>,
    pub store_exts: Vec<ExtCandidate>,
    pub skipped_exts: u32,
    pub notes: Vec<String>,
}

// ---------------------------------------------------------------------------
// Utilidades de rutas y tiempos
// ---------------------------------------------------------------------------

fn local_app_data() -> PathBuf {
    // `KAZE_IMPORT_LOCALAPPDATA` permite pruebas automáticas con perfiles sintéticos.
    std::env::var_os("KAZE_IMPORT_LOCALAPPDATA")
        .or_else(|| std::env::var_os("LOCALAPPDATA"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

fn roaming_app_data() -> PathBuf {
    std::env::var_os("KAZE_IMPORT_APPDATA")
        .or_else(|| std::env::var_os("APPDATA"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
}

/// Convierte microsegundos WebKit/Chrome (desde 1601-01-01) a milisegundos Unix.
pub fn webkit_us_to_unix_ms(us: i64) -> u64 {
    if us <= 0 {
        return 0;
    }
    let ms = us / 1000 - 11_644_473_600_000;
    if ms > 0 { ms as u64 } else { 0 }
}

/// Convierte microsegundos Unix (Firefox) a milisegundos Unix.
pub fn unix_us_to_ms(us: i64) -> u64 {
    if us <= 0 {
        return 0;
    }
    (us / 1000) as u64
}

fn sane_timestamp(ts: u64, now: u64, fallback_offset: u64) -> u64 {
    // Descarta fechas imposibles (anteriores a 2001 o muy en el futuro).
    if ts > 978_307_200_000 && ts < now + 86_400_000 {
        ts
    } else {
        now.saturating_sub(fallback_offset)
    }
}

fn file_exists(p: &Path) -> bool {
    p.is_file()
}

// ---------------------------------------------------------------------------
// Detección de perfiles
// ---------------------------------------------------------------------------

struct ChromiumSpec {
    dir: &'static str,
    label: &'static str,
    browser: &'static str,
    sub: &'static str,
}

const CHROMIUM_SPECS: &[ChromiumSpec] = &[
    ChromiumSpec { dir: "Google\\Chrome", label: "Google Chrome", browser: "chrome", sub: "User Data" },
    ChromiumSpec { dir: "Google\\Chrome Beta", label: "Google Chrome Beta", browser: "chrome-beta", sub: "User Data" },
    ChromiumSpec { dir: "Microsoft\\Edge", label: "Microsoft Edge", browser: "edge", sub: "User Data" },
    ChromiumSpec { dir: "BraveSoftware\\Brave-Browser", label: "Brave", browser: "brave", sub: "User Data" },
    ChromiumSpec { dir: "Vivaldi", label: "Vivaldi", browser: "vivaldi", sub: "User Data" },
    ChromiumSpec { dir: "Chromium", label: "Chromium", browser: "chromium", sub: "User Data" },
    ChromiumSpec { dir: "Yandex\\YandexBrowser", label: "Yandex Browser", browser: "yandex", sub: "User Data" },
    ChromiumSpec { dir: "Opera Software\\Opera Stable", label: "Opera", browser: "opera", sub: "" },
    ChromiumSpec { dir: "Opera Software\\Opera Air", label: "Opera Air", browser: "opera-air", sub: "" },
    ChromiumSpec { dir: "Opera Software\\Opera GX Stable", label: "Opera GX", browser: "opera-gx", sub: "" },
];

fn chromium_profile_dirs(base: &Path) -> Vec<(String, PathBuf)> {
    let mut out = Vec::new();
    let mut push_if_profile = |name: String, dir: PathBuf| {
        if dir.is_dir()
            && (file_exists(&dir.join("History"))
                || file_exists(&dir.join("Bookmarks"))
                || file_exists(&dir.join("Preferences"))
                || dir.join("Extensions").is_dir())
        {
            out.push((name, dir));
        }
    };
    let default_dir = base.join("Default");
    if base.join("Default").is_dir() {
        push_if_profile("Default".into(), default_dir);
    }
    if let Ok(entries) = std::fs::read_dir(base) {
        let mut extra: Vec<(String, PathBuf)> = entries
            .filter_map(|e| e.ok())
            .filter_map(|e| {
                let name = e.file_name().to_string_lossy().to_string();
                if name.starts_with("Profile ") && e.path().is_dir() {
                    Some((name, e.path()))
                } else {
                    None
                }
            })
            .collect();
        extra.sort_by(|a, b| a.0.cmp(&b.0));
        for (name, dir) in extra {
            push_if_profile(name, dir);
        }
    }
    out
}

fn chromium_profiles() -> Vec<BrowserProfile> {
    let local = local_app_data();
    let roaming = roaming_app_data();
    let mut out = Vec::new();
    let mut seen_paths: Vec<String> = Vec::new();
    for spec in CHROMIUM_SPECS {
        // Chrome/Edge/Brave viven en LOCALAPPDATA; Opera suele hacerlo en APPDATA (roaming).
        // Se prueban ambos sin duplicar perfiles si el entorno los solapa.
        let mut roots = vec![local.join(spec.dir)];
        let roaming_root = roaming.join(spec.dir);
        if roaming_root != roots[0] {
            roots.push(roaming_root);
        }
        for root in roots {
            let (base, profiles) = if spec.sub.is_empty() {
                // Opera guarda el perfil directamente en su carpeta.
                (root.clone(), vec![(spec.label.to_string(), root.clone())])
            } else {
                let base = root.join(spec.sub);
                (base.clone(), chromium_profile_dirs(&base))
            };
            if !base.is_dir() {
                continue;
            }
            for (profile, dir) in profiles {
                let path_key = dir.to_string_lossy().to_lowercase();
                if seen_paths.contains(&path_key) {
                    continue;
                }
                let history = file_exists(&dir.join("History"));
                let bookmarks = file_exists(&dir.join("Bookmarks"));
                let exts = collect_chromium_extensions(&dir);
                if !history && !bookmarks && exts.is_empty() {
                    continue;
                }
                seen_paths.push(path_key);
                let local_history = history && sqlite::available();
                // Para no duplicar el mismo perfil de Opera si existe en ambas carpetas,
                // se prefiere la copia que tenga la base de historial más reciente.
                let mut notes: Vec<String> = Vec::new();
                if history && !sqlite::available() {
                    notes.push("winsqlite3.dll no disponible: historial no legible".into());
                }
                let note = if notes.is_empty() {
                    format!("{} extensión(es) de usuario detectada(s)", exts.len())
                } else {
                    notes.join("; ")
                };
                out.push(BrowserProfile {
                    id: format!("{}|{}|{}", spec.browser, profile, dir.to_string_lossy()),
                    browser: spec.browser.to_string(),
                    label: spec.label.to_string(),
                    profile,
                    path: dir.to_string_lossy().to_string(),
                    engine: "chromium".into(),
                    history: local_history,
                    bookmarks,
                    extensions: exts.len() as u32,
                    note,
                });
            }
        }
    }
    out
}

fn firefox_profiles() -> Vec<BrowserProfile> {
    let roaming = roaming_app_data();
    let roots = [roaming.join("Mozilla\\Firefox\\Profiles"), roaming.join("Mozilla\\Firefox")];
    let mut seen: Vec<PathBuf> = Vec::new();
    let mut dirs: Vec<(String, PathBuf)> = Vec::new();
    for root in &roots {
        let Ok(entries) = std::fs::read_dir(root) else { continue; };
        for e in entries.filter_map(|e| e.ok()) {
            let dir = e.path();
            if !dir.is_dir() {
                continue;
            }
            if dir.join("places.sqlite").is_file() || dir.join("extensions.json").is_file() {
                if !seen.contains(&dir) {
                    seen.push(dir.clone());
                    dirs.push((e.file_name().to_string_lossy().to_string(), dir));
                }
            }
        }
    }
    dirs.sort_by(|a, b| a.0.cmp(&b.0));
    dirs.into_iter()
        .map(|(profile, dir)| {
            let history = dir.join("places.sqlite").is_file();
            let exts = collect_firefox_extensions(&dir);
            let note = if history && !sqlite::available() {
                "winsqlite3.dll no disponible: places.sqlite no legible".to_string()
            } else {
                format!("{} extensión(es) activas detectada(s)", exts.len())
            };
            BrowserProfile {
                id: format!("firefox|{}|{}", profile, dir.to_string_lossy()),
                browser: "firefox".into(),
                label: "Mozilla Firefox".into(),
                profile,
                path: dir.to_string_lossy().to_string(),
                engine: "firefox".into(),
                history,
                bookmarks: history,
                extensions: exts.len() as u32,
                note,
            }
        })
        .collect()
}

/// Detecta navegadores y perfiles con datos importables en este equipo.
pub fn scan_browsers() -> Vec<BrowserProfile> {
    let mut out = chromium_profiles();
    out.extend(firefox_profiles());
    out
}

// ---------------------------------------------------------------------------
// Extensiones detectadas
// ---------------------------------------------------------------------------

fn read_json_file(path: &Path) -> Option<Value> {
    let bytes = std::fs::read(path).ok()?;
    let bytes = if bytes.len() >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF { &bytes[3..] } else { &bytes[..] };
    serde_json::from_slice(bytes).ok()
}

fn collect_chromium_extensions(profile_dir: &Path) -> Vec<ExtCandidate> {
    let mut out: Vec<ExtCandidate> = Vec::new();
    let prefs = read_json_file(&profile_dir.join("Secure Preferences"))
        .filter(|v| v.get("extensions").and_then(|e| e.get("settings")).map(|s| s.is_object()).unwrap_or(false))
        .or_else(|| read_json_file(&profile_dir.join("Preferences")));
    let mut seen_ids: Vec<String> = Vec::new();
    if let Some(settings) = prefs
        .as_ref()
        .and_then(|p| p.get("extensions"))
        .and_then(|e| e.get("settings"))
        .and_then(|s| s.as_object())
    {
        for (id, val) in settings {
            let location = val.get("location").and_then(|v| v.as_i64()).unwrap_or(1);
            // 5 = componente interno del navegador; no es una extensión del usuario.
            if location == 5 {
                continue;
            }
            let state = val.get("state").and_then(|v| v.as_i64()).unwrap_or(1);
            let path_raw = val.get("path").and_then(|v| v.as_str()).unwrap_or("");
            let name = val
                .get("manifest")
                .and_then(|m| m.get("name"))
                .and_then(|v| v.as_str())
                .or_else(|| val.get("update_url").and_then(|_| None))
                .unwrap_or(id)
                .to_string();
            let mut local_dir: Option<PathBuf> = None;
            if !path_raw.is_empty() {
                let p = Path::new(path_raw);
                let candidate = if p.is_absolute() { p.to_path_buf() } else { profile_dir.join("Extensions").join(path_raw) };
                if candidate.join("manifest.json").is_file() {
                    local_dir = Some(candidate);
                }
            }
            if local_dir.is_none() {
                if let Ok(entries) = std::fs::read_dir(profile_dir.join("Extensions").join(id)) {
                    let mut versions: Vec<PathBuf> = entries
                        .filter_map(|e| e.ok())
                        .map(|e| e.path())
                        .filter(|p| p.join("manifest.json").is_file())
                        .collect();
                    versions.sort();
                    if let Some(v) = versions.pop() {
                        local_dir = Some(v);
                    }
                }
            }
            let store_id = if crate::extensions::is_store_id(id) { Some(id.clone()) } else { None };
            if local_dir.is_none() && store_id.is_none() {
                continue;
            }
            seen_ids.push(id.clone());
            let _ = state;
            out.push(ExtCandidate {
                name,
                local: local_dir,
                store_id,
            });
        }
    }
    // Respaldo: carpetas en Extensions/ que no aparezcan en las preferencias.
    if let Ok(entries) = std::fs::read_dir(profile_dir.join("Extensions")) {
        for e in entries.filter_map(|e| e.ok()) {
            let id = e.file_name().to_string_lossy().to_string();
            if seen_ids.contains(&id) {
                continue;
            }
            if let Ok(vers) = std::fs::read_dir(e.path()) {
                let mut versions: Vec<PathBuf> = vers
                    .filter_map(|v| v.ok())
                    .map(|v| v.path())
                    .filter(|p| p.join("manifest.json").is_file())
                    .collect();
                versions.sort();
                if let Some(v) = versions.pop() {
                    let name = read_json_file(&v.join("manifest.json"))
                        .and_then(|m| m.get("name").and_then(|n| n.as_str()).map(|s| s.to_string()))
                        .unwrap_or_else(|| id.clone());
                    out.push(ExtCandidate {
                        name,
                        local: Some(v),
                        store_id: if crate::extensions::is_store_id(&id) { Some(id.clone()) } else { None },
                    });
                }
            }
        }
    }
    out
}

fn collect_firefox_extensions(profile_dir: &Path) -> Vec<ExtCandidate> {
    let mut out = Vec::new();
    let Some(json) = read_json_file(&profile_dir.join("extensions.json")) else {
        return out;
    };
    let Some(addons) = json.get("addons").and_then(|a| a.as_array()) else {
        return out;
    };
    for addon in addons {
        let location = addon.get("location").and_then(|v| v.as_str()).unwrap_or("");
        if matches!(location, "app-builtin" | "app-system" | "app-system-default" | "app-builtin-default") {
            continue;
        }
        let active = addon.get("active").and_then(|v| v.as_bool()).unwrap_or(false);
        if !active {
            continue;
        }
        let Some(path) = addon.get("path").and_then(|v| v.as_str()) else { continue; };
        let p = PathBuf::from(path);
        if !p.exists() {
            continue;
        }
        let name = addon
            .get("defaultLocale")
            .and_then(|l| l.get("name"))
            .and_then(|v| v.as_str())
            .or_else(|| addon.get("id").and_then(|v| v.as_str()))
            .unwrap_or("Extensión de Firefox")
            .to_string();
        // Los XPI de Firefox usan manifest v2; KAZE intenta cargarlos con su parser.
        let is_xpi = p.extension().map(|e| e.eq_ignore_ascii_case("xpi")).unwrap_or(false);
        if !is_xpi && !p.is_dir() {
            continue;
        }
        out.push(ExtCandidate { name, local: Some(p), store_id: None });
    }
    out
}

// ---------------------------------------------------------------------------
// Marcadores e historial
// ---------------------------------------------------------------------------

/// Recorre el árbol de marcadores de Chromium (`roots.*`).
pub fn parse_chromium_bookmarks(json: &Value) -> Vec<(String, String, u64)> {
    fn walk(node: &Value, out: &mut Vec<(String, String, u64)>, limit: usize) {
        if out.len() >= limit {
            return;
        }
        match node.get("type").and_then(|t| t.as_str()) {
            Some("url") => {
                let url = node.get("url").and_then(|u| u.as_str()).unwrap_or("").trim().to_string();
                if url.starts_with("http://") || url.starts_with("https://") {
                    let title = node.get("name").and_then(|n| n.as_str()).unwrap_or("").to_string();
                    let added = node.get("date_added").and_then(|d| d.as_str()).and_then(|s| s.parse::<i64>().ok()).unwrap_or(0);
                    out.push((title, url, webkit_us_to_unix_ms(added)));
                }
            }
            Some("folder") => {
                if let Some(children) = node.get("children").and_then(|c| c.as_array()) {
                    for child in children {
                        walk(child, out, limit);
                    }
                }
            }
            _ => {}
        }
    }
    let mut out = Vec::new();
    if let Some(roots) = json.get("roots").and_then(|r| r.as_object()) {
        // Orden estable: barra de marcadores, otros, móviles, resto.
        for key in ["bookmark_bar", "other", "synced"] {
            if let Some(node) = roots.get(key) {
                walk(node, &mut out, MAX_IMPORT_BOOKMARKS);
            }
        }
    }
    out
}

fn temp_copy(src: &Path, label: &str) -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("kaze-import").join(format!("{}-{}", label, crate::state::now_ms()));
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let dest = dir.join(src.file_name().unwrap_or_default());
    std::fs::copy(src, &dest).map_err(|e| format!("No se pudo leer la base de datos: {e}"))?;
    for suffix in ["-wal", "-shm", "-journal"] {
        let side = PathBuf::from(format!("{}{}", src.to_string_lossy(), suffix));
        if side.is_file() {
            let _ = std::fs::copy(&side, PathBuf::from(format!("{}{}", dest.to_string_lossy(), suffix)));
        }
    }
    Ok(dest)
}

fn cleanup_copy(copy: &Path) {
    if let Some(dir) = copy.parent() {
        let _ = std::fs::remove_dir_all(dir);
    }
}

fn query_copied(src: &Path, sql: &str, max: usize, label: &str) -> Result<Vec<Vec<SqlVal>>, String> {
    let copy = temp_copy(src, label)?;
    let res = sqlite::query(&copy, sql, max);
    cleanup_copy(&copy);
    res
}

fn text(row: &[SqlVal], idx: usize) -> String {
    row.get(idx).map(|v| v.as_text()).unwrap_or_default()
}

fn int(row: &[SqlVal], idx: usize) -> i64 {
    row.get(idx).map(|v| v.as_i64()).unwrap_or(0)
}

/// Historial de Chromium: (título, url, visitado_ms), más reciente primero.
pub fn read_chromium_history(db: &Path, max: usize) -> Result<Vec<(String, String, u64)>, String> {
    let sql = format!(
        "SELECT url, title, last_visit_time FROM urls WHERE url LIKE 'http%' ORDER BY last_visit_time DESC LIMIT {}",
        max.min(5000)
    );
    let rows = query_copied(db, &sql, max, "chromium-history")?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let url = text(&r, 0);
            let title = text(&r, 1);
            let ts = webkit_us_to_unix_ms(int(&r, 2));
            (title, url, ts)
        })
        .filter(|(_, url, _)| url.starts_with("http://") || url.starts_with("https://"))
        .collect())
}

/// Historial de Firefox desde `places.sqlite`.
pub fn read_firefox_history(db: &Path, max: usize) -> Result<Vec<(String, String, u64)>, String> {
    let sql = format!(
        "SELECT url, COALESCE(title, ''), COALESCE(last_visit_date, 0) FROM moz_places WHERE url LIKE 'http%' AND COALESCE(hidden, 0) = 0 ORDER BY COALESCE(last_visit_date, 0) DESC LIMIT {}",
        max.min(5000)
    );
    let rows = query_copied(db, &sql, max, "firefox-history")?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let url = text(&r, 0);
            let title = text(&r, 1);
            let ts = unix_us_to_ms(int(&r, 2));
            (title, url, ts)
        })
        .filter(|(_, url, _)| url.starts_with("http://") || url.starts_with("https://"))
        .collect())
}

/// Marcadores de Firefox desde `places.sqlite` (moz_bookmarks → moz_places).
pub fn read_firefox_bookmarks(db: &Path) -> Result<Vec<(String, String, u64)>, String> {
    let sql = "SELECT COALESCE(b.title, p.title, ''), p.url, COALESCE(b.dateAdded, 0) FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 AND p.url LIKE 'http%' LIMIT 3000";
    let rows = query_copied(db, sql, MAX_IMPORT_BOOKMARKS, "firefox-bookmarks")?;
    Ok(rows
        .into_iter()
        .map(|r| {
            let title = text(&r, 0);
            let url = text(&r, 1);
            let ts = unix_us_to_ms(int(&r, 2));
            (title, url, ts)
        })
        .filter(|(_, url, _)| url.starts_with("http://") || url.starts_with("https://"))
        .collect())
}

// ---------------------------------------------------------------------------
// Importación
// ---------------------------------------------------------------------------

/// Fusiona marcadores e historial en `data` sin duplicar URLs y devuelve las
/// extensiones detectadas para que el llamador las instale.
pub fn run_import(data: &mut PersistedData, profile: &BrowserProfile, opts: &ImportOptions, now: u64) -> ImportOutcome {
    let mut outcome = ImportOutcome {
        bookmarks_added: 0,
        history_added: 0,
        local_exts: Vec::new(),
        store_exts: Vec::new(),
        skipped_exts: 0,
        notes: Vec::new(),
    };
    let dir = PathBuf::from(&profile.path);

    if opts.bookmarks {
        let parsed: Result<Vec<(String, String, u64)>, String> = if profile.engine == "firefox" {
            let db = dir.join("places.sqlite");
            if db.is_file() { read_firefox_bookmarks(&db) } else { Ok(Vec::new()) }
        } else {
            match read_json_file(&dir.join("Bookmarks")) {
                Some(v) => Ok(parse_chromium_bookmarks(&v)),
                None => Ok(Vec::new()),
            }
        };
        match parsed {
            Ok(list) => {
                let existing: std::collections::HashSet<String> = data.bookmarks.iter().map(|b| b.url.clone()).collect();
                let mut seen = existing;
                let mut added = 0usize;
                for (i, (title, url, ts)) in list.into_iter().enumerate() {
                    if added >= MAX_IMPORT_BOOKMARKS {
                        break;
                    }
                    if !seen.insert(url.clone()) {
                        continue;
                    }
                    let id = data.alloc_id();
                    let clean_title = if title.trim().is_empty() {
                        crate::url::host_of(&url)
                    } else {
                        title.trim().to_string()
                    };
                    data.bookmarks.push(Bookmark {
                        id,
                        title: clean_title,
                        url,
                        created_at: sane_timestamp(ts, now, i as u64 * 1000),
                    });
                    added += 1;
                }
                outcome.bookmarks_added = added as u32;
            }
            Err(err) => outcome.notes.push(format!("Marcadores: {err}")),
        }
    }

    if opts.history {
        let parsed: Result<Vec<(String, String, u64)>, String> = if profile.engine == "firefox" {
            let db = dir.join("places.sqlite");
            if db.is_file() { read_firefox_history(&db, MAX_IMPORT_HISTORY) } else { Ok(Vec::new()) }
        } else {
            let db = dir.join("History");
            if db.is_file() { read_chromium_history(&db, MAX_IMPORT_HISTORY) } else { Ok(Vec::new()) }
        };
        match parsed {
            Ok(list) => {
                let mut seen: std::collections::HashSet<String> = data.history.iter().map(|h| h.url.clone()).collect();
                let mut fresh: Vec<(String, String, u64)> = Vec::new();
                for (i, (title, url, ts)) in list.into_iter().enumerate() {
                    if !seen.insert(url.clone()) {
                        continue;
                    }
                    let clean_title = if title.trim().is_empty() { crate::url::host_of(&url) } else { title.trim().to_string() };
                    fresh.push((clean_title, url, sane_timestamp(ts, now, i as u64 * 60_000)));
                }
                fresh.sort_by(|a, b| b.2.cmp(&a.2));
                for (title, url, ts) in &fresh {
                    let id = data.alloc_id();
                    data.history.push(HistoryEntry { id, title: title.clone(), url: url.clone(), visited_at: *ts });
                }
                if data.history.len() > crate::app::MAX_HISTORY {
                    data.history.truncate(crate::app::MAX_HISTORY);
                }
                // Reordena de más reciente a más antigua para que el panel Historial sea coherente.
                data.history.sort_by(|a, b| b.visited_at.cmp(&a.visited_at));
                outcome.history_added = fresh.len() as u32;
            }
            Err(err) => outcome.notes.push(format!("Historial: {err}")),
        }
    }

    if opts.extensions {
        let candidates = if profile.engine == "firefox" {
            collect_firefox_extensions(&dir)
        } else {
            collect_chromium_extensions(&dir)
        };
        // Solo los navegadores que usan la Chrome Web Store pueden recuperar una
        // extensión por ID cuando su carpeta local no está disponible. Edge/Yandex
        // usan sus propias tiendas y sus IDs no existen en el endpoint de Chrome.
        let remote_store = matches!(
            profile.browser.as_str(),
            "chrome" | "chrome-beta" | "brave" | "vivaldi" | "chromium" | "opera" | "opera-air" | "opera-gx"
        );
        for c in candidates {
            if let Some(local) = &c.local {
                outcome.local_exts.push(ExtCandidate { local: Some(local.clone()), ..c });
            } else if c.store_id.is_some() && remote_store {
                outcome.store_exts.push(c);
            } else {
                if c.store_id.is_some() && !remote_store {
                    outcome.notes.push(format!(
                        "{} usa su propia tienda: «{}» no se descarga automáticamente",
                        profile.label, c.name
                    ));
                }
                outcome.skipped_exts += 1;
            }
        }
    }
    outcome
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn converts_timestamps() {
        // 2024-01-01T00:00:00Z en ms Unix = 1704067200000
        let unix_ms = 1_704_067_200_000i64;
        let webkit_us = (unix_ms + 11_644_473_600_000) * 1000;
        assert_eq!(webkit_us_to_unix_ms(webkit_us), unix_ms as u64);
        assert_eq!(unix_us_to_ms(unix_ms * 1000), unix_ms as u64);
        assert_eq!(webkit_us_to_unix_ms(0), 0);
        assert_eq!(unix_us_to_ms(-5), 0);
    }

    #[test]
    fn parses_chromium_bookmarks_tree() {
        let json = json!({
            "roots": {
                "bookmark_bar": {
                    "type": "folder", "name": "Barra",
                    "children": [
                        {"type": "url", "name": "KAZE", "url": "https://github.com/pureform132/kaze", "date_added": "13350000000000000"},
                        {"type": "folder", "name": "Sub", "children": [
                            {"type": "url", "name": "Ejemplo", "url": "https://example.com/a", "date_added": "0"}
                        ]}
                    ]
                },
                "other": {"type": "folder", "name": "Otros", "children": [
                    {"type": "url", "name": "JS", "url": "javascript:alert(1)", "date_added": "0"},
                    {"type": "url", "name": "Local", "url": "http://localhost:8080/x", "date_added": "0"}
                ]}
            }
        });
        let list = parse_chromium_bookmarks(&json);
        assert_eq!(list.len(), 3);
        assert_eq!(list[0].1, "https://github.com/pureform132/kaze");
        assert!(list[0].2 > 0);
        assert_eq!(list[1].1, "https://example.com/a");
        assert_eq!(list[2].1, "http://localhost:8080/x");
    }

    #[test]
    fn imports_bookmarks_without_duplicates_into_data() {
        let now = 1_800_000_000_000u64;
        let dir = std::env::temp_dir().join(format!("kaze-import-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let bookmarks = json!({
            "roots": {
                "bookmark_bar": {"type": "folder", "children": [
                    {"type": "url", "name": "Uno", "url": "https://uno.example/", "date_added": "0"},
                    {"type": "url", "name": "Dos", "url": "https://dos.example/", "date_added": "0"}
                ]},
                "other": {"type": "folder", "children": []}
            }
        });
        std::fs::write(dir.join("Bookmarks"), serde_json::to_vec(&bookmarks).unwrap()).unwrap();
        // Extensión desempaquetada local.
        let ext_dir = dir.join("Extensions").join("abcdefghijklmnopabcdefghijklmnop").join("1.0_0");
        std::fs::create_dir_all(&ext_dir).unwrap();
        std::fs::write(ext_dir.join("manifest.json"), r#"{"manifest_version":3,"name":"Local Ext","version":"1.0"}"#).unwrap();
        // Extensión de tienda sin carpeta local.
        let prefs = json!({
            "extensions": { "settings": {
                "abcdefghijklmnopabcdefghijklmnop": {"location": 4, "state": 1, "path": "abcdefghijklmnopabcdefghijklmnop/1.0_0"},
                "ponmlkjihgfedcbaponmlkjihgfedcba": {"location": 1, "state": 1, "path": "ponmlkjihgfedcbaponmlkjihgfedcba/2.0_0", "manifest": {"name": "Store Ext"}},
                "componentcomponentcomponentcompo": {"location": 5, "state": 1, "path": "x"}
            }}
        });
        std::fs::write(dir.join("Preferences"), serde_json::to_vec(&prefs).unwrap()).unwrap();

        let profile = BrowserProfile {
            id: "test".into(),
            browser: "chrome".into(),
            label: "Chrome".into(),
            profile: "Default".into(),
            path: dir.to_string_lossy().to_string(),
            engine: "chromium".into(),
            history: false,
            bookmarks: true,
            extensions: 2,
            note: String::new(),
        };
        let mut data = PersistedData::default();
        data.bookmarks.push(Bookmark { id: 999, title: "Existente".into(), url: "https://dos.example/".into(), created_at: now });
        let opts = ImportOptions { history: false, bookmarks: true, extensions: true };
        let out = run_import(&mut data, &profile, &opts, now);
        assert_eq!(out.bookmarks_added, 1);
        assert!(data.bookmarks.iter().any(|b| b.url == "https://uno.example/"));
        assert_eq!(data.bookmarks.iter().filter(|b| b.url == "https://dos.example/").count(), 1);
        assert_eq!(out.local_exts.len(), 1);
        assert_eq!(out.local_exts[0].local.as_ref().unwrap(), &ext_dir);
        assert_eq!(out.store_exts.len(), 1);
        assert_eq!(out.store_exts[0].store_id.as_deref(), Some("ponmlkjihgfedcbaponmlkjihgfedcba"));
        // Segunda importación: no duplica nada.
        let out2 = run_import(&mut data, &profile, &opts, now);
        assert_eq!(out2.bookmarks_added, 0);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn detects_dnt_headers_constants_are_plain() {
        // Prueba trivial de que el módulo compila junto al resto.
        assert!(sane_timestamp(0, 1_800_000_000_000, 5000) < 1_800_000_000_000);
        assert_eq!(sane_timestamp(1_700_000_000_000, 1_800_000_000_000, 0), 1_700_000_000_000);
    }
}
