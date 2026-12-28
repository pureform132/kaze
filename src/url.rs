use crate::state::Settings;

pub const INTERNAL_ROUTES: &[&str] = &[
    "start",
    "air",
    "boosts",
    "break",
    "soundscapes",
    "notes",
    "history",
    "bookmarks",
    "downloads",
    "pinboards",
    "flow",
    "settings",
    "about",
    "performance",
];

pub fn is_internal(url: &str) -> bool {
    url.starts_with("kaze://")
}

pub fn internal_route(url: &str) -> Option<String> {
    let rest = url.strip_prefix("kaze://")?;
    let route = rest.split(['/', '?', '#']).next().unwrap_or("");
    if INTERNAL_ROUTES.contains(&route) {
        Some(route.to_string())
    } else {
        Some("start".to_string())
    }
}

pub fn internal_title(url: &str) -> &'static str {
    match internal_route(url).as_deref() {
        Some("start") => "Inicio",
        Some("air") => "Air",
        Some("boosts") => "Boosts",
        Some("break") => "Tomar un respiro",
        Some("soundscapes") => "Paisajes sonoros",
        Some("notes") => "Notas",
        Some("history") => "Historial",
        Some("bookmarks") => "Marcadores",
        Some("downloads") => "Descargas",
        Some("pinboards") => "Tableros",
        Some("flow") => "My Flow",
        Some("settings") => "Configuración",
        Some("about") => "Acerca de KAZE",
        Some("performance") => "Rendimiento",
        _ => "Inicio",
    }
}

pub fn search_template(settings: &Settings) -> String {
    match settings.search_engine.as_str() {
        "google" => "https://www.google.com/search?q=%s".into(),
        "bing" => "https://www.bing.com/search?q=%s".into(),
        "brave" => "https://search.brave.com/search?q=%s".into(),
        "ecosia" => "https://www.ecosia.org/search?q=%s".into(),
        "startpage" => "https://www.startpage.com/sp/search?query=%s".into(),
        "custom" => {
            if settings.search_custom.contains("%s") {
                settings.search_custom.clone()
            } else {
                "https://duckduckgo.com/?q=%s".into()
            }
        }
        _ => "https://duckduckgo.com/?q=%s".into(),
    }
}

pub fn encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.as_bytes() {
        match *b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(*b as char),
            b' ' => out.push('+'),
            other => out.push_str(&format!("%{:02X}", other)),
        }
    }
    out
}

fn looks_like_host(input: &str) -> bool {
    if input.starts_with("localhost") || input.starts_with("127.") || input.starts_with("[::1]") {
        return true;
    }
    if input.contains(' ') {
        return false;
    }
    let host = input.split(['/', '?', '#']).next().unwrap_or(input);
    if host.contains('.') {
        let tld = host.rsplit('.').next().unwrap_or("");
        return tld.len() >= 2 && tld.chars().all(|c| c.is_alphanumeric());
    }
    false
}

/// Turn whatever the user typed in the address bar into a navigable URL.
pub fn resolve_input(input: &str, settings: &Settings) -> String {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return "kaze://start".into();
    }
    if trimmed.starts_with("kaze://") {
        return trimmed.to_string();
    }
    let lower = trimmed.to_lowercase();
    if lower == "about:blank" || lower == "about:home" || lower == "kaze:" {
        return "kaze://start".into();
    }
    if lower == "about:version" || lower == "about:kaze" {
        return "kaze://about".into();
    }
    if trimmed.starts_with("http://") || trimmed.starts_with("https://") || trimmed.starts_with("file://") || trimmed.starts_with("ftp://") {
        return trimmed.to_string();
    }
    // Windows absolute path -> file URL.
    if trimmed.len() > 2 && trimmed.as_bytes()[1] == b':' && (trimmed.as_bytes()[2] == b'\\' || trimmed.as_bytes()[2] == b'/') {
        let normalized = trimmed.replace('\\', "/");
        return format!("file:///{}", normalized);
    }
    if looks_like_host(trimmed) {
        let scheme = if trimmed.starts_with("localhost") || trimmed.starts_with("127.") || trimmed.starts_with("[::1]") {
            "http://"
        } else {
            "https://"
        };
        return format!("{}{}", scheme, trimmed);
    }
    let template = search_template(settings);
    template.replace("%s", &encode_query(trimmed))
}

pub fn host_of(url: &str) -> String {
    let rest = url.split("://").nth(1).unwrap_or(url);
    let authority = rest.split(['/', '?', '#']).next().unwrap_or("");
    let host_port = authority.rsplit('@').next().unwrap_or(authority);
    let host = if host_port.starts_with('[') {
        host_port.split(']').next().unwrap_or(host_port).trim_start_matches('[')
    } else {
        host_port.split(':').next().unwrap_or(host_port)
    };
    host.to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_search_terms() {
        let s = Settings::default();
        let url = resolve_input("bosque pixel art", &s);
        assert!(url.starts_with("https://duckduckgo.com/?q="));
        assert!(url.contains("bosque+"));
    }

    #[test]
    fn resolves_domains_and_urls() {
        let s = Settings::default();
        assert_eq!(resolve_input("example.com", &s), "https://example.com");
        assert_eq!(resolve_input("https://github.com/pureform132", &s), "https://github.com/pureform132");
        assert_eq!(resolve_input("localhost:3000", &s), "http://localhost:3000");
        assert_eq!(resolve_input("", &s), "kaze://start");
        assert_eq!(resolve_input("kaze://settings", &s), "kaze://settings");
        assert_eq!(resolve_input("about:version", &s), "kaze://about");
    }

    #[test]
    fn custom_engine_falls_back_when_template_invalid() {
        let mut s = Settings::default();
        s.search_engine = "custom".into();
        s.search_custom = "https://example.org/search?q=%s".into();
        assert_eq!(resolve_input("hola mundo", &s), "https://example.org/search?q=hola+mundo");
        s.search_custom = "not a template".into();
        assert!(resolve_input("hola", &s).starts_with("https://duckduckgo.com/"));
    }

    #[test]
    fn extracts_hosts() {
        assert_eq!(host_of("https://user@Example.com:8443/a/b"), "example.com");
        assert_eq!(host_of("http://127.0.0.1:3000/"), "127.0.0.1");
        assert_eq!(internal_route("kaze://settings/privacy"), Some("settings".into()));
        assert_eq!(internal_route("kaze://unknown"), Some("start".into()));
    }
}
