use serde::{Deserialize, Serialize};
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
            startup: "start".into(),
            homepage: "kaze://start".into(),
            search_engine: "duckduckgo".into(),
            search_custom: "https://duckduckgo.com/?q=%s".into(),
            ad_block: true,
            tracker_block: true,
            dnt: true,
            memory_mode: "ultra".into(),
            proxy_enabled: false,
            proxy_host: String::new(),
            proxy_port: 8080,
            default_zoom: 1.0,
            show_bookmarks_bar: false,
            restore_tabs: true,
            confirm_close_many: false,
            sidebar_items: vec![
                "air".into(),
                "boosts".into(),
                "break".into(),
                "soundscapes".into(),
                "notes".into(),
                "bookmarks".into(),
                "history".into(),
                "downloads".into(),
                "pinboards".into(),
                "flow".into(),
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

#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct SessionTab {
    pub url: String,
    pub title: String,
    pub workspace: String,
    pub pinned: bool,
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
            .unwrap_or_default();
        Self { path, data }
    }

    pub fn save(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let text = serde_json::to_string_pretty(&self.data).map_err(|e| e.to_string())?;
        std::fs::write(&self.path, text).map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_sane() {
        let d = PersistedData::default();
        assert_eq!(d.settings.memory_mode, "ultra");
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
}
