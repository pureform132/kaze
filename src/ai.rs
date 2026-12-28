//! Optional KAZE AI bridge: calls an OpenAI-compatible `/chat/completions` endpoint
//! with the user's own key. Implemented with WinHTTP FFI so the browser stays light
//! (no TLS/HTTP SDK dependencies) and the request runs from Rust, not from the UI.

use crate::state::Settings;
use serde_json::{json, Value};
use std::ffi::c_void;

type Hinternet = *mut c_void;

#[repr(C)]
struct UrlParts {
    scheme: String,
    host: String,
    port: u16,
    path: String,
    secure: bool,
}

#[link(name = "winhttp")]
extern "system" {
    fn WinHttpOpen(
        psz_agent: *const u16,
        dw_access_type: u32,
        psz_proxy: *const u16,
        psz_proxy_bypass: *const u16,
        dw_flags: u32,
    ) -> Hinternet;
    fn WinHttpConnect(
        h_session: Hinternet,
        pswz_server_name: *const u16,
        n_server_port: u16,
        dw_reserved: u32,
    ) -> Hinternet;
    fn WinHttpOpenRequest(
        h_connect: Hinternet,
        pwsz_verb: *const u16,
        pwsz_object_name: *const u16,
        pwsz_version: *const u16,
        pwsz_referrer: *const u16,
        ppwsz_accept_types: *const *const u16,
        dw_flags: u32,
    ) -> Hinternet;
    fn WinHttpSendRequest(
        h_request: Hinternet,
        lpsz_headers: *const u16,
        dw_headers_length: u32,
        lp_optional: *mut c_void,
        dw_optional_length: u32,
        dw_total_length: u32,
        dw_context: usize,
    ) -> i32;
    fn WinHttpReceiveResponse(h_request: Hinternet, lp_reserved: *mut c_void) -> i32;
    fn WinHttpQueryHeaders(
        h_request: Hinternet,
        dw_info_level: u32,
        pwsz_name: *const u16,
        lp_buffer: *mut c_void,
        lpdw_buffer_length: *mut u32,
        lpdw_index: *mut u32,
    ) -> i32;
    fn WinHttpReadData(
        h_request: Hinternet,
        lp_buffer: *mut c_void,
        dw_number_of_bytes_to_read: u32,
        lpdw_number_of_bytes_read: *mut u32,
    ) -> i32;
    fn WinHttpCloseHandle(h_internet: Hinternet) -> i32;
    fn WinHttpSetTimeouts(
        h_internet: Hinternet,
        n_resolve_timeout: i32,
        n_connect_timeout: i32,
        n_send_timeout: i32,
        n_receive_timeout: i32,
    ) -> i32;
}

const WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY: u32 = 4;
const WINHTTP_FLAG_SECURE: u32 = 0x0080_0000;
const WINHTTP_QUERY_STATUS_CODE: u32 = 19;
const WINHTTP_QUERY_FLAG_NUMBER: u32 = 0x2000_0000;

struct Handle(Hinternet);
impl Drop for Handle {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe {
                WinHttpCloseHandle(self.0);
            }
        }
    }
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn parse_base(input: &str) -> Result<UrlParts, String> {
    let raw = input.trim();
    if raw.is_empty() {
        return Err("Configura la URL base del modelo en Ajustes → Privacidad y datos.".into());
    }
    let (secure, rest) = if let Some(r) = raw.strip_prefix("https://") {
        (true, r)
    } else if let Some(r) = raw.strip_prefix("http://") {
        (false, r)
    } else if raw.starts_with("http") {
        return Err("URL base inválida.".into());
    } else {
        (true, raw)
    };
    let (authority, path_part) = match rest.find('/') {
        Some(i) => (&rest[..i], &rest[i..]),
        None => (rest, ""),
    };
    if authority.is_empty() {
        return Err("URL base inválida: falta el servidor.".into());
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) if !h.contains(']') || h.starts_with('[') => {
            let parsed = p.parse::<u16>().unwrap_or(if secure { 443 } else { 80 });
            (h.to_string(), parsed)
        }
        _ => (authority.to_string(), if secure { 443 } else { 80 }),
    };
    let path = if path_part.is_empty() { "/".to_string() } else { path_part.to_string() };
    Ok(UrlParts { scheme: if secure { "https".into() } else { "http".into() }, host, port, path, secure })
}

pub fn ask(settings: &Settings, prompt: &str, page_title: &str, page_url: &str) -> Result<String, String> {
    let prompt = prompt.trim();
    if prompt.is_empty() {
        return Err("Escribe una pregunta para KAZE AI.".into());
    }
    let api_key = settings.ai_api_key.trim();
    if api_key.is_empty() {
        return Err("Añade tu clave API en Configuración → Privacidad y datos para usar KAZE AI.".into());
    }
    let base = parse_base(&settings.ai_base_url)?;
    let endpoint = if base.path.ends_with("/chat/completions") {
        base.path.clone()
    } else {
        format!("{}/chat/completions", base.path.trim_end_matches('/'))
    };
    let model = if settings.ai_model.trim().is_empty() { "gpt-4o-mini" } else { settings.ai_model.trim() };

    let system = "Eres KAZE AI, un asistente sereno, claro y útil integrado en el navegador KAZE. Responde en el idioma del usuario, con concisión y calma. Si no sabes algo, dilo.";
    let user = if page_title.is_empty() && page_url.is_empty() {
        prompt.to_string()
    } else {
        format!("Contexto de la página activa:\nTítulo: {page_title}\nURL: {page_url}\n\nPregunta: {prompt}")
    };
    let body = json!({
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user}
        ],
        "temperature": 0.4
    });
    let body_text = serde_json::to_string(&body).map_err(|e| e.to_string())?;
    let headers = format!("Content-Type: application/json\r\nAuthorization: Bearer {api_key}\r\n");

    unsafe {
        let agent = wide("KAZE/0.1 (Windows)");
        let session_raw = WinHttpOpen(
            agent.as_ptr(),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            std::ptr::null(),
            std::ptr::null(),
            0,
        );
        if session_raw.is_null() {
            // Fall back to the system/default proxy type if automatic proxy isn't available.
            let session_raw = WinHttpOpen(agent.as_ptr(), 0, std::ptr::null(), std::ptr::null(), 0);
            if session_raw.is_null() {
                return Err("WinHTTP no pudo iniciar la conexión.".into());
            }
            return send_request(session_raw, &base, &endpoint, &headers, &body_text, model);
        }
        send_request(session_raw, &base, &endpoint, &headers, &body_text, model)
    }
}

unsafe fn send_request(
    session_raw: Hinternet,
    base: &UrlParts,
    endpoint: &str,
    headers: &str,
    body_text: &str,
    model: &str,
) -> Result<String, String> {
    let _ = model;
    let session = Handle(session_raw);
    WinHttpSetTimeouts(session.0, 8000, 8000, 15000, 30000);
    let host = wide(&base.host);
    let connect_raw = WinHttpConnect(session.0, host.as_ptr(), base.port, 0);
    if connect_raw.is_null() {
        return Err("No se pudo conectar con el servidor del modelo.".into());
    }
    let connect = Handle(connect_raw);
    let verb = wide("POST");
    let path = wide(endpoint);
    let flags = if base.secure { WINHTTP_FLAG_SECURE } else { 0 };
    let req_raw = WinHttpOpenRequest(
        connect.0,
        verb.as_ptr(),
        path.as_ptr(),
        std::ptr::null(),
        std::ptr::null(),
        std::ptr::null(),
        flags,
    );
    if req_raw.is_null() {
        return Err("No se pudo crear la petición HTTP.".into());
    }
    let request = Handle(req_raw);

    // WinHTTP headers are UTF-16; passing (DWORD)-1 tells WinHTTP the header string is
    // null-terminated (passing a byte count here made WinHTTP return ERROR_INVALID_PARAMETER).
    let headers_w = wide(headers);
    let body_bytes = body_text.as_bytes();
    let ok = WinHttpSendRequest(
        request.0,
        headers_w.as_ptr(),
        u32::MAX,
        body_bytes.as_ptr() as *mut c_void,
        body_bytes.len() as u32,
        body_bytes.len() as u32,
        0,
    );
    if ok == 0 {
        return Err(format!("WinHTTP no pudo enviar la petición (error {}).", std::io::Error::last_os_error().raw_os_error().unwrap_or(0)));
    }
    if WinHttpReceiveResponse(request.0, std::ptr::null_mut()) == 0 {
        return Err("El servidor del modelo no respondió.".into());
    }

    let mut status: u32 = 0;
    let mut status_len: u32 = std::mem::size_of::<u32>() as u32;
    let _ = WinHttpQueryHeaders(
        request.0,
        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
        std::ptr::null(),
        &mut status as *mut u32 as *mut c_void,
        &mut status_len,
        std::ptr::null_mut(),
    );

    let mut raw: Vec<u8> = Vec::new();
    let mut buf = [0u8; 8192];
    loop {
        let mut read: u32 = 0;
        if WinHttpReadData(request.0, buf.as_mut_ptr() as *mut c_void, buf.len() as u32, &mut read) == 0 {
            break;
        }
        if read == 0 {
            break;
        }
        raw.extend_from_slice(&buf[..read as usize]);
        if raw.len() > 2_000_000 {
            break;
        }
    }
    let text = String::from_utf8_lossy(&raw).to_string();
    if status == 0 || (200..300).contains(&status) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
            if let Some(content) = v.pointer("/choices/0/message/content").and_then(|c| c.as_str()) {
                return Ok(content.trim().to_string());
            }
            if let Some(err) = v.pointer("/error/message").and_then(|c| c.as_str()) {
                return Err(format!("El modelo respondió con error: {err}"));
            }
        }
        if text.trim().is_empty() {
            return Err("El modelo devolvió una respuesta vacía.".into());
        }
        return Ok(text);
    }
    if let Ok(v) = serde_json::from_str::<Value>(&text) {
        if let Some(err) = v.pointer("/error/message").and_then(|c| c.as_str()) {
            return Err(format!("El modelo respondió {status}: {err}"));
        }
    }
    Err(format!("El servidor del modelo respondió con estado {status}."))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_urls() {
        let p = parse_base("https://api.openai.com/v1").unwrap();
        assert_eq!(p.host, "api.openai.com");
        assert_eq!(p.port, 443);
        assert_eq!(p.path, "/v1");
        assert!(p.secure);
        let p = parse_base("http://localhost:11434/v1").unwrap();
        assert_eq!(p.host, "localhost");
        assert_eq!(p.port, 11434);
        assert!(!p.secure);
        assert!(parse_base("").is_err());
    }
}
