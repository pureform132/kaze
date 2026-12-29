use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    pub theme: String,
    pub accent: String,
    pub glass: u8,
    pub animations: bool,
    pub reduce_motion: bool,
    pub wind_level: u8,
    pub bonsai: bool,
    pub greeting_name: String,
    pub startup: String,
    pub homepage: String,
    pub search_engine: String,
    pub search_custom: String,
    pub ad_block: bool,
    pub tracker_block: bool,
    pub dnt: bool,
    pub memory_mode: String,
    pub proxy_enabled: bool,
    pub proxy_host: String,
    pub proxy_port: u16,
    pub default_zoom: f64,
    pub show_bookmarks_bar: bool,
    pub restore_tabs: bool,
    pub confirm_close_many: bool,
    pub sidebar_items: Vec<String>,
    pub autohide_sidebar: bool,
    pub enable_sounds: bool,
    pub language: String,
    pub custom_css: String,
    pub blocklist_extra: Vec<String>,
    pub site_exceptions: Vec<String>,
    pub ai_base_url: String,
    pub ai_model: String,
    pub ai_api_key: String,
    /// Filtro de página heredado (ya no tiene controles en la interfaz; se mantiene por compatibilidad).
    pub eye_brightness: u8,
    pub eye_contrast: u8,
    pub eye_tint: String,
    /// 0.3.0 · privacidad y rendimiento
    pub gpc: bool,
    pub https_only: bool,
    pub clear_on_exit: bool,
    pub fast_loads: bool,
    /// 0.3.0 · micro-funciones
    pub tab_animations: bool,
    /// Preferencias de micro-funciones sin ajuste propio (id -> activada).
    pub micro: HashMap<String, bool>,
    /// 0.4.0 · animación pixel art del monte Fuji en la barra de pestañas.
    pub fuji: bool,
    /// 0.4.0 · estadísticas de uso locales (tiempo en KAZE y por web).
    pub usage_tracking: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "light".into(),
            accent: "kaze".into(),
            glass: 62,
            animations: true,
            reduce_motion: false,
            wind_level: 2,
            bonsai: true,
            greeting_name: String::new(),
            startup: "restore".into(),
            homepage: "kaze://start".into(),
            search_engine: "duckduckgo".into(),
            search_custom: "https://duckduckgo.com/?q=%s".into(),
            ad_block: true,
            tracker_block: true,
            dnt: true,
            memory_mode: "balanced".into(),
            proxy_enabled: false,
            proxy_host: String::new(),
            proxy_port: 8080,
            default_zoom: 1.0,
            show_bookmarks_bar: false,
            restore_tabs: true,
            confirm_close_many: false,
            sidebar_items: vec![
                "soundscapes".into(),
                "bookmarks".into(),
                "history".into(),
                "downloads".into(),
                "usage".into(),
                "pinned".into(),
                "extensions".into(),
                "micro".into(),
                "import".into(),
                "settings".into(),
            ],
            autohide_sidebar: false,
            enable_sounds: true,
            language: "es".into(),
            custom_css: String::new(),
            blocklist_extra: Vec::new(),
            site_exceptions: Vec::new(),
            ai_base_url: "https://api.openai.com/v1".into(),
            ai_model: "gpt-4o-mini".into(),
            ai_api_key: String::new(),
            eye_brightness: 100,
            eye_contrast: 100,
            eye_tint: "none".into(),
            gpc: true,
            https_only: false,
            clear_on_exit: false,
            fast_loads: true,
            tab_animations: true,
            micro: HashMap::new(),
            fuji: true,
            usage_tracking: true,
        }
    }
}

/// Un bloque `content_scripts` del manifest de una extensión.
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct ContentScript {
    pub matches: Vec<String>,
    pub exclude_matches: Vec<String>,
    pub js: Vec<String>,
    pub css: Vec<String>,
    pub run_at: String,
    /// `all_frames` del manifest: por defecto `false` (solo marco principal), como en Chrome.
    pub all_frames: bool,
}

/// Extensión instalada por el motor ligero de KAZE (subconjunto de WebExtensions).
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct InstalledExtension {
    pub id: String,
    pub name: String,
    pub version: String,
    pub description: String,
    pub manifest_version: u32,
    pub enabled: bool,
    pub source: String,
    pub source_detail: String,
    pub action_title: String,
    pub popup: Option<String>,
    pub content_scripts: Vec<ContentScript>,
    pub permissions: Vec<String>,
    /// Mensajes del `default_locale` (`_locales/<locale>/messages.json`) para
    /// resolver `__MSG_clave__` y el puente `chrome.i18n.getMessage`.
    pub messages: std::collections::BTreeMap<String, String>,
    pub compatible: bool,
    pub compatibility_note: String,
    pub installed_at: u64,
    pub icon_letter: String,
    pub icon_color: String,
}

/// Resultado de una importación desde otro navegador.
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct ImportRecord {
    pub id: u64,
    pub browser: String,
    pub profile: String,
    pub bookmarks: u32,
    pub history: u32,
    pub extensions_ok: u32,
    pub extensions_queued: u32,
    pub extensions_failed: u32,
    pub imported_at: u64,
    pub notes: Vec<String>,
}

/// Sitio anclado en el riel lateral para abrirlo con un clic.
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct PinnedSite {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub created_at: u64,
}

/// Tiempo acumulado en una web (host) para el panel «Uso».
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SiteUsage {
    pub host: String,
    pub title: String,
    pub seconds: u64,
    pub last_at: u64,
}

/// Tiempo de un día concreto (`day` en formato YYYY-MM-DD, hora local).
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct UsageDay {
    pub day: String,
    pub seconds: u64,
}

/// Estadísticas locales de uso: tiempo total en KAZE, hoy y por web.
/// Nunca se registra la actividad de pestañas privadas.
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct UsageStats {
    pub total_seconds: u64,
    pub today_key: String,
    pub today_seconds: u64,
    pub sites: Vec<SiteUsage>,
    pub days: Vec<UsageDay>,
}

impl UsageStats {
    /// Suma `secs` al total, al día indicado (`YYYY-MM-DD`) y a la lista de días (máx. 60).
    pub fn add_time(&mut self, day: &str, secs: u64) {
        self.total_seconds += secs;
        if self.today_key != day {
            self.today_key = day.to_string();
            self.today_seconds = 0;
        }
        self.today_seconds += secs;
        if let Some(d) = self.days.iter_mut().find(|d| d.day == day) {
            d.seconds += secs;
        } else {
            self.days.push(UsageDay { day: day.to_string(), seconds: secs });
            self.days.sort_by(|a, b| a.day.cmp(&b.day));
            if self.days.len() > 60 {
                let excess = self.days.len() - 60;
                self.days.drain(0..excess);
            }
        }
    }

    /// Suma `secs` a una web (host), creando su entrada si hace falta y limitando la lista.
    pub fn add_site(&mut self, host: &str, title: &str, secs: u64, now: u64, max_sites: usize) {
        if host.is_empty() {
            return;
        }
        if let Some(site) = self.sites.iter_mut().find(|s| s.host == host) {
            site.seconds += secs;
            site.last_at = now;
            if !title.trim().is_empty() {
                site.title = title.to_string();
            }
        } else {
            self.sites.push(SiteUsage {
                host: host.to_string(),
                title: title.to_string(),
                seconds: secs,
                last_at: now,
            });
        }
        if self.sites.len() > max_sites {
            self.sites.sort_by(|a, b| b.seconds.cmp(&a.seconds));
            self.sites.truncate(max_sites);
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Bookmark {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub created_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct HistoryEntry {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub visited_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct DownloadEntry {
    pub id: u64,
    pub url: String,
    pub file_name: String,
    pub path: String,
    pub state: String,
    pub received_bytes: u64,
    pub total_bytes: u64,
    pub started_at: u64,
    #[serde(default)]
    pub can_resume: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Note {
    pub id: u64,
    pub title: String,
    pub body: String,
    pub updated_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct PinItem {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub note: String,
    pub created_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct FlowItem {
    pub id: u64,
    pub kind: String,
    pub text: String,
    pub url: String,
    pub created_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct SpeedDial {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub tone: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Stats {
    pub blocked_ads: u64,
    pub blocked_trackers: u64,
    pub pages_visited: u64,
    pub boosts_used: u64,
}

/// Small, non-sensitive page state kept when a tab is put to sleep so it can
/// resume at the same scroll position and media timestamp without keeping a
/// WebView2 renderer process alive.
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct ResumeState {
    #[serde(default)]
    pub scroll_x: f64,
    #[serde(default)]
    pub scroll_y: f64,
    #[serde(default)]
    pub media_src: String,
    #[serde(default)]
    pub media_time: f64,
    #[serde(default)]
    pub media_paused: bool,
    #[serde(default)]
    pub media_muted: bool,
    #[serde(default)]
    pub media_volume: f64,
    #[serde(default)]
    pub captured_at: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct SessionTab {
    pub url: String,
    pub title: String,
    pub workspace: String,
    pub pinned: bool,
    pub zoom: f64,
    pub sleeping: bool,
    pub resume: Option<ResumeState>,
    pub active: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(default)]
pub struct PersistedData {
    pub version: u32,
    pub settings: Settings,
    pub bookmarks: Vec<Bookmark>,
    pub history: Vec<HistoryEntry>,
    pub downloads: Vec<DownloadEntry>,
    pub notes: Vec<Note>,
    pub pins: Vec<PinItem>,
    pub flow: Vec<FlowItem>,
    pub speed_dials: Vec<SpeedDial>,
    pub workspaces: Vec<String>,
    pub session_tabs: Vec<SessionTab>,
    pub active_workspace: String,
    pub stats: Stats,
    pub next_id: u64,
    #[serde(default)]
    pub installed_extensions: Vec<InstalledExtension>,
    #[serde(default)]
    pub imports: Vec<ImportRecord>,
    #[serde(default)]
    pub last_cleared_at: u64,
    #[serde(default)]
    pub pinned_sites: Vec<PinnedSite>,
    #[serde(default)]
    pub usage: UsageStats,
}

impl Default for PersistedData {
    fn default() -> Self {
        let mut d = Self {
            version: 1,
            settings: Settings::default(),
            bookmarks: Vec::new(),
            history: Vec::new(),
            downloads: Vec::new(),
            notes: Vec::new(),
            pins: Vec::new(),
            flow: Vec::new(),
            speed_dials: default_speed_dials(),
            workspaces: vec!["Personal".into()],
            session_tabs: Vec::new(),
            active_workspace: "Personal".into(),
            stats: Stats::default(),
            next_id: 1,
            installed_extensions: Vec::new(),
            imports: Vec::new(),
            last_cleared_at: 0,
            pinned_sites: Vec::new(),
            usage: UsageStats::default(),
        };
        // Reserve ids for default speed dials.
        d.next_id = (d.speed_dials.iter().map(|s| s.id).max().unwrap_or(0)) + 1;
        d
    }
}

pub fn default_speed_dials() -> Vec<SpeedDial> {
    vec![
        SpeedDial { id: 1, title: "GitHub".into(), url: "https://github.com".into(), tone: "ink".into() },
        SpeedDial { id: 2, title: "DuckDuckGo".into(), url: "https://duckduckgo.com".into(), tone: "kaze".into() },
        SpeedDial { id: 3, title: "Wikipedia".into(), url: "https://es.wikipedia.org".into(), tone: "moss".into() },
        SpeedDial { id: 4, title: "YouTube".into(), url: "https://www.youtube.com".into(), tone: "sakura".into() },
        SpeedDial { id: 5, title: "Reddit".into(), url: "https://www.reddit.com".into(), tone: "sand".into() },
        SpeedDial { id: 6, title: "Gmail".into(), url: "https://mail.google.com".into(), tone: "glacier".into() },
    ]
}

impl PersistedData {
    pub fn alloc_id(&mut self) -> u64 {
        let id = self.next_id.max(1);
        self.next_id = id + 1;
        id
    }
}

pub struct ProfileStore {
    pub path: PathBuf,
    pub data: PersistedData,
}

pub fn data_dir() -> PathBuf {
    let base = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    base.join("KAZE")
}

impl ProfileStore {
    pub fn load() -> Self {
        let dir = data_dir();
        let path = dir.join("kaze-data.json");
        let data = std::fs::read_to_string(&path)
            .ok()
            .and_then(|s| serde_json::from_str::<PersistedData>(&s).ok())
            .or_else(|| {
                // Si el último guardado se interrumpió, recupera la copia de seguridad.
                std::fs::read_to_string(path.with_extension("json.bak"))
                    .ok()
                    .and_then(|s| serde_json::from_str::<PersistedData>(&s).ok())
            })
            .unwrap_or_default();
        Self { path, data }
    }

    /// Guardado atómico: escribe primero un archivo temporal, conserva la versión
    /// anterior como `.bak` y sustituye el archivo principal al final.
    pub fn save(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let text = serde_json::to_string_pretty(&self.data).map_err(|e| e.to_string())?;
        let tmp = self.path.with_extension("json.tmp");
        let bak = self.path.with_extension("json.bak");
        std::fs::write(&tmp, &text).map_err(|e| e.to_string())?;
        if self.path.exists() {
            let _ = std::fs::copy(&self.path, &bak);
        }
        if std::fs::rename(&tmp, &self.path).is_err() {
            std::fs::write(&self.path, &text).map_err(|e| e.to_string())?;
            let _ = std::fs::remove_file(&tmp);
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_sane() {
        let d = PersistedData::default();
        assert_eq!(d.settings.memory_mode, "balanced");
        assert!(d.settings.ad_block);
        assert_eq!(d.speed_dials.len(), 6);
        assert!(d.next_id > 6);
    }

    #[test]
    fn ids_are_unique() {
        let mut d = PersistedData::default();
        let a = d.alloc_id();
        let b = d.alloc_id();
        assert_ne!(a, b);
    }

    #[test]
    fn usage_accumulates_days_and_sites_with_limits() {
        let mut u = UsageStats::default();
        u.add_time("2026-12-28", 5);
        u.add_time("2026-12-28", 7);
        assert_eq!(u.total_seconds, 12);
        assert_eq!(u.today_seconds, 12);
        assert_eq!(u.days.len(), 1);
        u.add_time("2026-12-29", 3);
        assert_eq!(u.today_key, "2026-12-29");
        assert_eq!(u.today_seconds, 3);
        assert_eq!(u.days.len(), 2);
        u.add_site("example.com", "Ejemplo", 10, 1000, 2);
        u.add_site("github.com", "GitHub", 30, 1001, 2);
        u.add_site("example.com", "Ejemplo 2", 25, 1002, 2);
        assert_eq!(u.sites.len(), 2);
        assert_eq!(u.sites.iter().find(|s| s.host == "example.com").unwrap().seconds, 35);
        assert_eq!(u.sites.iter().find(|s| s.host == "example.com").unwrap().title, "Ejemplo 2");
        u.add_site("reddit.com", "Reddit", 50, 1003, 2);
        assert_eq!(u.sites.len(), 2);
        assert!(u.sites.iter().any(|s| s.host == "reddit.com"));
        assert!(u.sites.iter().any(|s| s.host == "example.com"));
        assert!(!u.sites.iter().any(|s| s.host == "github.com"));
        for i in 0..70 {
            u.add_time(&format!("2027-{:02}-{:02}", (i / 28) + 1, (i % 28) + 1), 1);
        }
        assert!(u.days.len() <= 60);
        let mut d = PersistedData::default();
        d.usage = u;
        d.pinned_sites.push(PinnedSite { id: 1, title: "Ejemplo".into(), url: "https://example.com".into(), created_at: 5 });
        let text = serde_json::to_string(&d).unwrap();
        let back: PersistedData = serde_json::from_str(&text).unwrap();
        assert_eq!(back.usage.total_seconds, d.usage.total_seconds);
        assert_eq!(back.pinned_sites.len(), 1);
        assert_eq!(back.pinned_sites[0].url, "https://example.com");
    }
}
