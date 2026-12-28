use crate::blocklist::{self, BlockKind};
use crate::engine::{self, WebViewHandle};
use crate::state::*;
use crate::url;
use crate::AppEvent;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::collections::HashMap;
use std::path::PathBuf;
use std::rc::Rc;
use tao::window::Window;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use std::result::Result;
use windows::core::{w, Interface, PCWSTR, PWSTR};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows::Win32::System::Threading::GetCurrentProcess;
use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, WM_CLOSE};

pub const MAX_HISTORY: usize = 2500;
pub const MAX_CLOSED_TABS: usize = 12;

/// Opt-in diagnostics: set KAZE_DEBUG=1 to append lifecycle lines to %APPDATA%\KAZE\kaze.log.
pub fn debug_log(msg: &str) {
    if std::env::var_os("KAZE_DEBUG").is_none() {
        return;
    }
    use std::io::Write;
    let dir = data_dir();
    let _ = std::fs::create_dir_all(&dir);
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(dir.join("kaze.log")) {
        let _ = writeln!(f, "{} {}", now_ms(), msg);
    }
}

#[derive(Clone, Copy, Debug, Default)]
pub struct LayoutCss {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Tab {
    pub id: u64,
    pub title: String,
    pub url: String,
    pub loading: bool,
    pub can_go_back: bool,
    pub can_go_forward: bool,
    pub private: bool,
    pub workspace: String,
    pub pinned: bool,
    pub muted: bool,
    pub blocked: u32,
    pub zoom: f64,
    pub internal: bool,
    pub error: Option<String>,
    pub last_active: u64,
    /// Per-tab URL history tracked from NavigationCompleted (kept in sync even if the
    /// WebView2 runtime reports stale CanGoBack/CanGoForward values).
    #[serde(default)]
    pub history: Vec<String>,
    #[serde(default)]
    pub history_index: usize,
}

fn record_history(tab: &mut Tab, url: &str) {
    if url.is_empty() {
        return;
    }
    if tab.history.is_empty() {
        tab.history.push(url.to_string());
        tab.history_index = 0;
    } else if tab.history.get(tab.history_index).map(|s| s.as_str()) == Some(url) {
        // Same document / reload: nothing to do.
    } else if tab.history_index > 0 && tab.history[tab.history_index - 1] == url {
        tab.history_index -= 1;
    } else if tab.history_index + 1 < tab.history.len() && tab.history[tab.history_index + 1] == url {
        tab.history_index += 1;
    } else {
        tab.history.truncate(tab.history_index + 1);
        tab.history.push(url.to_string());
        if tab.history.len() > 80 {
            tab.history.remove(0);
        }
        tab.history_index = tab.history.len() - 1;
    }
    tab.can_go_back = tab.history_index > 0;
    tab.can_go_forward = tab.history_index + 1 < tab.history.len();
}

pub struct App {
    pub hwnd: HWND,
    pub window: Rc<Window>,
    pub env: ICoreWebView2Environment,
    pub chrome: WebViewHandle,
    pub proxy: tao::event_loop::EventLoopProxy<AppEvent>,
    pub store: ProfileStore,
    pub tabs: Vec<Tab>,
    pub active_tab: u64,
    pub views: HashMap<u64, WebViewHandle>,
    pub next_tab_id: u64,
    pub layout: LayoutCss,
    pub content_visible: bool,
    pub noise_mute: bool,
    pub light_mute: bool,
    pub webview_version: String,
    pub active_workspace: String,
    pub closed_tabs: Vec<Tab>,
    pub download_ops: HashMap<u64, ICoreWebView2DownloadOperation>,
}

fn find_tab(a: &App, id: u64) -> Option<&Tab> {
    a.tabs.iter().find(|t| t.id == id)
}

fn find_tab_mut(a: &mut App, id: u64) -> Option<&mut Tab> {
    a.tabs.iter_mut().find(|t| t.id == id)
}

fn physical_rect(a: &App) -> RECT {
    let scale = a.window.scale_factor();
    RECT {
        left: (a.layout.x * scale).round() as i32,
        top: (a.layout.y * scale).round() as i32,
        right: ((a.layout.x + a.layout.w) * scale).round() as i32,
        bottom: ((a.layout.y + a.layout.h) * scale).round() as i32,
    }
}

fn apply_views(a: &mut App) {
    let active = a.active_tab;
    let active_internal = find_tab(a, active).map(|t| t.internal).unwrap_or(true);
    let visible = a.content_visible && !active_internal;
    let rect = physical_rect(a);
    for (id, view) in a.views.iter() {
        if *id == active && visible {
            unsafe {
                let _ = view.controller.SetBounds(rect);
                let _ = view.controller.SetIsVisible(true);
            }
        } else {
            unsafe {
                let _ = view.controller.SetIsVisible(false);
            }
        }
    }
}

fn can_go_back(wv: &ICoreWebView2) -> bool {
    let mut b = windows::core::BOOL(0);
    unsafe { wv.CanGoBack(&mut b).is_ok() && b.as_bool() }
}

fn can_go_forward(wv: &ICoreWebView2) -> bool {
    let mut b = windows::core::BOOL(0);
    unsafe { wv.CanGoForward(&mut b).is_ok() && b.as_bool() }
}

fn memory_limit(a: &App) -> usize {
    match a.store.data.settings.memory_mode.as_str() {
        "full" => usize::MAX,
        "balanced" => 2,
        _ => 1,
    }
}

fn close_view(a: &mut App, id: u64) {
    if let Some(view) = a.views.remove(&id) {
        unsafe {
            let _ = view.controller.SetIsVisible(false);
            let _ = view.controller.Close();
        }
    }
}

fn enforce_memory_limit(a: &mut App, keep_tab_id: u64) {
    let limit = memory_limit(a);
    if limit == usize::MAX {
        return;
    }
    while a.views.len() >= limit {
        let victim = a
            .tabs
            .iter()
            .filter(|t| t.id != keep_tab_id && a.views.contains_key(&t.id))
            .min_by_key(|t| t.last_active)
            .map(|t| t.id);
        match victim {
            Some(id) => close_view(a, id),
            None => break,
        }
    }
}

pub fn memory_info() -> Value {
    unsafe {
        let mut counters = PROCESS_MEMORY_COUNTERS::default();
        let ok = GetProcessMemoryInfo(
            GetCurrentProcess(),
            &mut counters,
            std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        )
        .is_ok();
        if ok {
            json!({
                "working_set_mb": (counters.WorkingSetSize as f64 / 1_048_576.0).round() as u64,
                "private_mb": (counters.PagefileUsage as f64 / 1_048_576.0).round() as u64,
                "peak_mb": (counters.PeakWorkingSetSize as f64 / 1_048_576.0).round() as u64,
            })
        } else {
            json!({"working_set_mb": 0, "private_mb": 0, "peak_mb": 0})
        }
    }
}

impl App {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        hwnd: HWND,
        window: Rc<Window>,
        env: ICoreWebView2Environment,
        chrome: WebViewHandle,
        proxy: tao::event_loop::EventLoopProxy<AppEvent>,
        store: ProfileStore,
        webview_version: String,
        open_url: Option<String>,
    ) -> Self {
        let active_workspace = store.data.active_workspace.clone();
        let mut app = Self {
            hwnd,
            window,
            env,
            chrome,
            proxy,
            store,
            tabs: Vec::new(),
            active_tab: 0,
            views: HashMap::new(),
            next_tab_id: 1,
            layout: LayoutCss::default(),
            content_visible: true,
            noise_mute: false,
            light_mute: false,
            webview_version,
            active_workspace,
            closed_tabs: Vec::new(),
            download_ops: HashMap::new(),
        };
        app.init_tabs(open_url);
        app
    }

    fn init_tabs(&mut self, open_url: Option<String>) {
        let settings = self.store.data.settings.clone();
        let mut initial: Vec<(String, String, String, bool)> = Vec::new(); // url,title,workspace,pinned
        if let Some(u) = open_url {
            let resolved = url::resolve_input(&u, &settings);
            let title = if url::is_internal(&resolved) {
                url::internal_title(&resolved).to_string()
            } else {
                url::host_of(&resolved)
            };
            initial.push((resolved, title, self.active_workspace.clone(), false));
        } else if settings.startup == "restore" && !self.store.data.session_tabs.is_empty() {
            for st in &self.store.data.session_tabs {
                let u = if st.url.trim().is_empty() { "kaze://start".into() } else { st.url.clone() };
                let title = if st.title.trim().is_empty() {
                    if url::is_internal(&u) { url::internal_title(&u).to_string() } else { url::host_of(&u) }
                } else {
                    st.title.clone()
                };
                initial.push((u, title, st.workspace.clone(), st.pinned));
            }
        } else if settings.startup == "homepage" {
            let u = url::resolve_input(&settings.homepage, &settings);
            let title = if url::is_internal(&u) {
                url::internal_title(&u).to_string()
            } else {
                url::host_of(&u)
            };
            initial.push((u, title, self.active_workspace.clone(), false));
        }
        if initial.is_empty() {
            initial.push((
                "kaze://start".into(),
                "Inicio".into(),
                self.active_workspace.clone(),
                false,
            ));
        }
        for (u, title, ws, pinned) in initial {
            let id = self.next_tab_id;
            self.next_tab_id += 1;
            let internal = url::is_internal(&u);
            let history = if internal { vec![u.clone()] } else { Vec::new() };
            self.tabs.push(Tab {
                id,
                title,
                url: u,
                loading: false,
                can_go_back: false,
                can_go_forward: false,
                private: false,
                workspace: ws,
                pinned,
                muted: false,
                blocked: 0,
                zoom: self.store.data.settings.default_zoom.clamp(0.5, 3.0),
                internal,
                error: None,
                last_active: now_ms(),
                history,
                history_index: 0,
            });
        }
        self.active_tab = self.tabs[0].id;
        self.active_workspace = self.tabs[0].workspace.clone();
        if !self.store.data.workspaces.contains(&self.active_workspace) {
            self.store.data.workspaces.push(self.active_workspace.clone());
        }
        let _ = self.window.set_title(&format!("{} · KAZE", self.tabs[0].title));
    }

    pub fn save_session(&mut self) {
        let tabs: Vec<SessionTab> = self
            .tabs
            .iter()
            .filter(|t| !t.private)
            .map(|t| SessionTab {
                url: t.url.clone(),
                title: t.title.clone(),
                workspace: t.workspace.clone(),
                pinned: t.pinned,
            })
            .collect();
        self.store.data.session_tabs = tabs;
        self.store.data.active_workspace = self.active_workspace.clone();
        let _ = self.store.save();
    }

    fn add_history(&mut self, url: &str, title: &str) {
        if url.is_empty() || url::is_internal(url) || url.starts_with("about:") || url.starts_with("data:") {
            return;
        }
        let now = now_ms();
        if let Some(last) = self.store.data.history.first() {
            if last.url == url && now.saturating_sub(last.visited_at) < 5000 {
                return;
            }
        }
        let id = self.store.data.alloc_id();
        self.store.data.history.insert(
            0,
            HistoryEntry {
                id,
                title: if title.trim().is_empty() { url::host_of(url) } else { title.to_string() },
                url: url.to_string(),
                visited_at: now,
            },
        );
        if self.store.data.history.len() > MAX_HISTORY {
            self.store.data.history.truncate(MAX_HISTORY);
        }
        self.store.data.stats.pages_visited += 1;
        let _ = self.store.save();
    }
}

// ---------------------------------------------------------------------------
// UI communication helpers (never call while holding a RefCell borrow on App)
// ---------------------------------------------------------------------------

pub fn post_to_ui(app: &Rc<RefCell<App>>, payload: &Value) {
    let chrome = { app.borrow().chrome.webview.clone() };
    engine::post_json(&chrome, &payload.to_string());
}

fn tabs_payload(a: &App) -> Value {
    json!({"type": "tabs", "tabs": a.tabs, "active_tab": a.active_tab, "active_workspace": a.active_workspace})
}

pub fn push_tabs(app: &Rc<RefCell<App>>) {
    let payload = { tabs_payload(&app.borrow()) };
    post_to_ui(app, &payload);
}

fn bootstrap_payload(a: &App) -> Value {
    json!({
        "type": "bootstrap",
        "settings": a.store.data.settings,
        "bookmarks": a.store.data.bookmarks,
        "history": a.store.data.history,
        "downloads": a.store.data.downloads,
        "notes": a.store.data.notes,
        "pins": a.store.data.pins,
        "flow": a.store.data.flow,
        "speed_dials": a.store.data.speed_dials,
        "workspaces": a.store.data.workspaces,
        "active_workspace": a.active_workspace,
        "stats": a.store.data.stats,
        "tabs": a.tabs,
        "active_tab": a.active_tab,
        "memory": memory_info(),
        "views": a.views.len(),
        "version": engine::app_version(),
        "engine_version": a.webview_version,
        "paths": {
            "data": a.store.path.parent().map(|p| p.to_string_lossy().to_string()).unwrap_or_default(),
            "data_file": a.store.path.to_string_lossy().to_string(),
            "downloads": default_downloads_dir().to_string_lossy().to_string(),
        },
        "noise_mute": a.noise_mute,
        "light_mute": a.light_mute,
        "maximized": a.window.is_maximized(),
    })
}

pub fn emit_bootstrap(app: &Rc<RefCell<App>>) {
    let payload = { bootstrap_payload(&app.borrow()) };
    post_to_ui(app, &payload);
}

pub fn default_downloads_dir() -> PathBuf {
    std::env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Downloads")
}

// ---------------------------------------------------------------------------
// View creation and callbacks
// ---------------------------------------------------------------------------

/// Ask the event loop to show the active tab's content view. Safe to call from WebView2 callbacks:
/// creation of WebView2 controllers must never happen inside a WebView2 event callback.
fn schedule_sync(app: &Rc<RefCell<App>>) {
    let proxy = { app.borrow().proxy.clone() };
    let _ = proxy.send_event(AppEvent::SyncActiveTab);
}

pub fn sync_active_tab(app: &Rc<RefCell<App>>) -> Result<(), String> {
    let info = {
        let a = app.borrow();
        find_tab(&a, a.active_tab).cloned().map(|t| {
            let has_view = a.views.contains_key(&t.id);
            (t, has_view)
        })
    };
    let Some((tab, has_view)) = info else {
        return Ok(());
    };
    if tab.internal {
        let mut a = app.borrow_mut();
        apply_views(&mut a);
        return Ok(());
    }
    if !has_view {
        if tab.url.is_empty() || url::is_internal(&tab.url) {
            return Ok(());
        }
        create_content_view(app, tab.id, &tab.url, tab.private)?;
    } else {
        let mut a = app.borrow_mut();
        apply_views(&mut a);
    }
    Ok(())
}

fn create_content_view(
    app: &Rc<RefCell<App>>,
    tab_id: u64,
    url_to_load: &str,
    private: bool,
) -> Result<(), String> {
    let (env, hwnd) = {
        let mut a = app.borrow_mut();
        enforce_memory_limit(&mut a, tab_id);
        let env = a.env.clone();
        (env, a.hwnd)
    };
    let view = engine::create_view(&env, hwnd, private)?;
    let webview = view.webview.clone();
    debug_log(&format!("view created tab={tab_id} private={private} url={url_to_load}"));

    // Sensible content settings: normal web context menu, devtools allowed.
    unsafe {
        if let Ok(settings) = webview.Settings() {
            let _ = settings.SetAreDefaultContextMenusEnabled(true);
            let _ = settings.SetAreDevToolsEnabled(true);
            let _ = settings.SetIsStatusBarEnabled(false);
            let _ = settings.SetIsZoomControlEnabled(true);
            if let Ok(settings3) = settings.cast::<ICoreWebView2Settings3>() {
                let _ = settings3.SetAreBrowserAcceleratorKeysEnabled(false);
            }
        }
        let _ = webview.AddWebResourceRequestedFilter(w!("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    }
    install_content_handlers(app, tab_id, &view, private)?;

    {
        let mut a = app.borrow_mut();
        a.views.insert(tab_id, view);
        if let Some(t) = find_tab_mut(&mut a, tab_id) {
            t.history.clear();
            t.history_index = 0;
            t.can_go_back = false;
            t.can_go_forward = false;
        }
        let rect = a.layout;
        let scale = a.window.scale_factor();
        let bounds = RECT {
            left: (rect.x * scale).round() as i32,
            top: (rect.y * scale).round() as i32,
            right: ((rect.x + rect.w) * scale).round() as i32,
            bottom: ((rect.y + rect.h) * scale).round() as i32,
        };
        let tab = find_tab(&a, tab_id).cloned();
        let visible = a.content_visible && a.active_tab == tab_id;
        let muted = a.noise_mute || tab.as_ref().map(|t| t.muted).unwrap_or(false);
        let zoom = tab.as_ref().map(|t| t.zoom).unwrap_or(1.0);
        if let Some(v) = a.views.get(&tab_id) {
            unsafe {
                let _ = v.controller.SetBounds(bounds);
                let _ = v.controller.SetZoomFactor(zoom);
                let _ = v.controller.SetIsVisible(visible);
            }
        }
        if muted {
            if let Ok(w8) = webview.cast::<ICoreWebView2_8>() {
                unsafe {
                    let _ = w8.SetIsMuted(true);
                }
            }
        }
    }

    match engine::navigate(&webview, url_to_load) {
        Ok(()) => debug_log(&format!("navigate ok tab={tab_id} url={url_to_load}")),
        Err(err) => debug_log(&format!("navigate ERR tab={tab_id} url={url_to_load} err={err}")),
    }
    Ok(())
}

fn sync_download_state(app: &Rc<RefCell<App>>, id: u64, op: &ICoreWebView2DownloadOperation) {
    let mut st = COREWEBVIEW2_DOWNLOAD_STATE::default();
    let _ = unsafe { op.State(&mut st) };
    let mut received = 0i64;
    let mut total = 0i64;
    let _ = unsafe { op.BytesReceived(&mut received) };
    let _ = unsafe { op.TotalBytesToReceive(&mut total) };
    let mut state_text = if st == COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED {
        "completed"
    } else if st == COREWEBVIEW2_DOWNLOAD_STATE_INTERRUPTED {
        "interrupted"
    } else {
        "downloading"
    };
    let (downloads, chrome, completed_name) = {
        let mut a = app.borrow_mut();
        let mut completed_name = None;
        if let Some(d) = a.store.data.downloads.iter_mut().find(|d| d.id == id) {
            // Fallback: some tiny downloads finish so fast that WebView2 never delivers
            // StateChanged(COMPLETED). If the file already has all the bytes, finish it.
            if state_text == "downloading" && received > 0 && total > 0 && received >= total {
                if let Ok(meta) = std::fs::metadata(&d.path) {
                    if meta.len() >= total as u64 {
                        state_text = "completed";
                    }
                }
            }
            let was_completed = d.state == "completed";
            d.state = state_text.to_string();
            d.received_bytes = received.max(0) as u64;
            d.total_bytes = total.max(0) as u64;
            if state_text == "completed" && !was_completed {
                completed_name = Some(d.file_name.clone());
            }
        }
        if state_text != "downloading" {
            let _ = a.store.save();
            a.download_ops.remove(&id);
        }
        (a.store.data.downloads.clone(), a.chrome.webview.clone(), completed_name)
    };
    let payload = json!({"type":"downloads","downloads": downloads});
    engine::post_json(&chrome, &payload.to_string());
    if let Some(name) = completed_name {
        let toast = json!({"type":"toast","kind":"success","message": format!("Descarga completada: {name}")});
        engine::post_json(&chrome, &toast.to_string());
    }
    debug_log(&format!("Download state id={id} state={state_text} bytes={received}/{total} raw_state={}", st.0));
}

/// Re-reads a download operation from the event loop (works around missed/late WebView2 events).
pub fn refresh_download(app: &Rc<RefCell<App>>, id: u64) {
    let op = {
        let a = app.borrow();
        a.download_ops.get(&id).cloned()
    };
    if let Some(op) = op {
        sync_download_state(app, id, &op);
    }
}

fn install_content_handlers(
    app: &Rc<RefCell<App>>,
    tab_id: u64,
    view: &WebViewHandle,
    private: bool,
) -> Result<(), String> {
    let weak = Rc::downgrade(app);
    let webview = &view.webview;

    // NavigationStarting
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_NavigationStarting(
                    &NavigationStartingEventHandler::create(Box::new(move |_sender, args| {
                        if let Some(args) = args {
                            let mut uri = PWSTR::null();
                            if args.Uri(&mut uri).is_ok() {
                                let uri = engine::pwstr_to_string(uri);
                                debug_log(&format!("NavigationStarting tab={tab_id} uri={uri}"));
                                if let Some(app) = weak.upgrade() {
                                    let payload = {
                                        let mut a = app.borrow_mut();
                                        if let Some(t) = find_tab_mut(&mut a, tab_id) {
                                            t.loading = true;
                                            t.error = None;
                                            if !uri.is_empty() {
                                                t.url = uri;
                                                t.internal = url::is_internal(&t.url);
                                            }
                                        }
                                        tabs_payload(&a)
                                    };
                                    let chrome = { app.borrow().chrome.webview.clone() };
                                    engine::post_json(&chrome, &payload.to_string());
                                }
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // SourceChanged (the event args only expose IsNewDocument; the URL comes from the webview)
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_SourceChanged(
                    &SourceChangedEventHandler::create(Box::new(move |_sender, _args| {
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let view = { app.borrow().views.get(&tab_id).map(|v| v.webview.clone()) };
                        if let Some(webview) = view {
                            let mut uri = PWSTR::null();
                            if webview.Source(&mut uri).is_ok() {
                                let uri = engine::pwstr_to_string(uri);
                                if !uri.is_empty() {
                                    let payload = {
                                        let mut a = app.borrow_mut();
                                        if let Some(t) = find_tab_mut(&mut a, tab_id) {
                                            t.url = uri;
                                            t.internal = url::is_internal(&t.url);
                                        }
                                        tabs_payload(&a)
                                    };
                                    let chrome = { app.borrow().chrome.webview.clone() };
                                    engine::post_json(&chrome, &payload.to_string());
                                }
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // DocumentTitleChanged
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_DocumentTitleChanged(
                    &DocumentTitleChangedEventHandler::create(Box::new(move |_sender, _args| {
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let view = { app.borrow().views.get(&tab_id).map(|v| v.webview.clone()) };
                        if let Some(webview) = view {
                            let mut title = PWSTR::null();
                            if webview.DocumentTitle(&mut title).is_ok() {
                                let title = engine::pwstr_to_string(title);
                                let payload = {
                                    let mut a = app.borrow_mut();
                                    if let Some(t) = find_tab_mut(&mut a, tab_id) {
                                        if !title.trim().is_empty() {
                                            t.title = title;
                                        }
                                    }
                                    tabs_payload(&a)
                                };
                                let chrome = { app.borrow().chrome.webview.clone() };
                                engine::post_json(&chrome, &payload.to_string());
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // HistoryChanged
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_HistoryChanged(
                    &HistoryChangedEventHandler::create(Box::new(move |_sender, _args| {
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let view = { app.borrow().views.get(&tab_id).map(|v| v.webview.clone()) };
                        if let Some(webview) = view {
                            let back = can_go_back(&webview);
                            let fwd = can_go_forward(&webview);
                            debug_log(&format!("HistoryChanged tab={tab_id} engine_back={back} engine_fwd={fwd}"));
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // WebResourceRequested (Rust-side ad/tracker filter)
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_WebResourceRequested(
                    &WebResourceRequestedEventHandler::create(Box::new(move |_sender, args| {
                        let Some(args) = args else { return Ok(()); };
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let (ad_block, tracker_block, extra, exceptions, env, page_host) = {
                            let a = app.borrow();
                            let s = &a.store.data.settings;
                            (
                                s.ad_block,
                                s.tracker_block,
                                blocklist::custom_domains(&s.blocklist_extra),
                                s.site_exceptions.clone(),
                                a.env.clone(),
                                find_tab(&a, tab_id).map(|t| url::host_of(&t.url)).unwrap_or_default(),
                            )
                        };
                        if !(ad_block || tracker_block) {
                            return Ok(());
                        }
                        // Site exceptions are written as the website's own domain, e.g. "ejemplo.com".
                        if exceptions.iter().any(|e| blocklist::matches_domain(&page_host, e)) {
                            return Ok(());
                        }
                        let request = args.Request()?;
                        let mut uri = PWSTR::null();
                        request.Uri(&mut uri)?;
                        let uri = engine::pwstr_to_string(uri);
                        let host = url::host_of(&uri);
                        if let Some(kind) = blocklist::classify(&host, ad_block, tracker_block, &extra, &[]) {
                            let reason = engine::wide("Blocked by KAZE");
                            let headers = engine::wide("Content-Type: text/plain");
                            let response = env.CreateWebResourceResponse(
                                None,
                                403,
                                PCWSTR(reason.as_ptr()),
                                PCWSTR(headers.as_ptr()),
                            )?;
                            args.SetResponse(&response)?;
                            let mut a = app.borrow_mut();
                            match kind {
                                BlockKind::Ad => a.store.data.stats.blocked_ads += 1,
                                BlockKind::Tracker => a.store.data.stats.blocked_trackers += 1,
                            }
                            if let Some(t) = find_tab_mut(&mut a, tab_id) {
                                t.blocked = t.blocked.saturating_add(1);
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // NavigationCompleted
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_NavigationCompleted(
                    &NavigationCompletedEventHandler::create(Box::new(move |_sender, args| {
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let mut success = true;
                        let mut error_code = 0;
                        if let Some(args) = args {
                            let mut ok = windows::core::BOOL(0);
                            if args.IsSuccess(&mut ok).is_ok() {
                                success = ok.as_bool();
                            }
                            let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                            if args.WebErrorStatus(&mut status).is_ok() {
                                error_code = status.0;
                            }
                        }
                        let view = { app.borrow().views.get(&tab_id).map(|v| v.webview.clone()) };
                        let (source, title) = if let Some(webview) = &view {
                            let mut source = PWSTR::null();
                            let mut title = PWSTR::null();
                            let s = if webview.Source(&mut source).is_ok() { engine::pwstr_to_string(source) } else { String::new() };
                            let t = if webview.DocumentTitle(&mut title).is_ok() { engine::pwstr_to_string(title) } else { String::new() };
                            (s, t)
                        } else {
                            (String::new(), String::new())
                        };
                        debug_log(&format!("NavigationCompleted tab={tab_id} success={success} err={error_code} url={source} title={title}"));
                        let payload = {
                            let mut a = app.borrow_mut();
                            let mut final_url = source.clone();
                            let mut final_title = title.clone();
                            let mut is_private = false;
                            if let Some(t) = find_tab_mut(&mut a, tab_id) {
                                t.loading = false;
                                is_private = t.private;
                                if !source.is_empty() {
                                    t.url = source.clone();
                                    t.internal = url::is_internal(&t.url);
                                }
                                if !title.trim().is_empty() {
                                    t.title = title.clone();
                                }
                                if success {
                                    t.error = None;
                                    record_history(t, &t.url.clone());
                                } else {
                                    t.error = Some(format!("No se pudo cargar la página (código {error_code})"));
                                }
                                final_url = t.url.clone();
                                final_title = t.title.clone();
                            }
                            // Las pestañas privadas nunca dejan rastro en el historial.
                            if success && !is_private {
                                a.add_history(&final_url, &final_title);
                            }
                            tabs_payload(&a)
                        };
                        let (chrome, active_title) = {
                            let a = app.borrow();
                            let title = find_tab(&a, a.active_tab).map(|t| t.title.clone()).unwrap_or_else(|| "KAZE".into());
                            (a.chrome.webview.clone(), title)
                        };
                        engine::post_json(&chrome, &payload.to_string());
                        {
                            let a = app.borrow();
                            let _ = a.window.set_title(&format!("{} · KAZE", active_title));
                        }
                        if success {
                            let (history, stats) = {
                                let a = app.borrow();
                                (a.store.data.history.clone(), a.store.data.stats.clone())
                            };
                            let hp = json!({"type":"history","history": history});
                            engine::post_json(&chrome, &hp.to_string());
                            let sp = json!({"type":"stats","stats": stats});
                            engine::post_json(&chrome, &sp.to_string());
                        }
                        // Re-apply page-level boosts and custom CSS after navigation.
                        if success {
                            if let Some(webview) = view {
                                let (light, custom_css, dnt) = {
                                    let a = app.borrow();
                                    (
                                        a.light_mute,
                                        a.store.data.settings.custom_css.clone(),
                                        true,
                                    )
                                };
                                let _ = dnt;
                                if light {
                                    engine::execute_script(&webview, "try{document.documentElement.style.filter='brightness(0.8) saturate(0.88)'}catch(e){}");
                                }
                                if !custom_css.trim().is_empty() {
                                    let css = serde_json::to_string(&custom_css).unwrap_or_else(|_| "\"\"".into());
                                    let js = format!("(function(){{try{{var s=document.createElement('style');s.setAttribute('data-kaze-user-css','1');s.textContent={css};document.documentElement.appendChild(s);}}catch(e){{}}}})()");
                                    engine::execute_script(&webview, &js);
                                }
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // NewWindowRequested → open in a KAZE tab
    {
        let proxy = { app.borrow().proxy.clone() };
        let mut token = 0;
        unsafe {
            webview
                .add_NewWindowRequested(
                    &NewWindowRequestedEventHandler::create(Box::new(move |_sender, args| {
                        if let Some(args) = args {
                            let mut uri = PWSTR::null();
                            if args.Uri(&mut uri).is_ok() {
                                let uri = engine::pwstr_to_string(uri);
                                debug_log(&format!("NewWindowRequested tab={tab_id} uri={uri} private={private}"));
                                let _ = args.SetHandled(true);
                                let _ = proxy.send_event(AppEvent::NewTab {
                                    url: uri,
                                    private,
                                    activate: true,
                                });
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // ProcessFailed
    {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview
                .add_ProcessFailed(
                    &ProcessFailedEventHandler::create(Box::new(move |_sender, _args| {
                        if let Some(app) = weak.upgrade() {
                            let chrome = { app.borrow().chrome.webview.clone() };
                            let payload = json!({"type":"toast","kind":"error","message":"El motor de la página se detuvo. Recarga la pestaña para continuar."});
                            engine::post_json(&chrome, &payload.to_string());
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // DownloadStarting (ICoreWebView2_4)
    if let Ok(webview4) = webview.cast::<ICoreWebView2_4>() {
        let weak = weak.clone();
        let mut token = 0;
        unsafe {
            webview4
                .add_DownloadStarting(
                    &DownloadStartingEventHandler::create(Box::new(move |_sender, args| {
                        let Some(args) = args else { return Ok(()); };
                        let Some(app) = weak.upgrade() else { return Ok(()); };
                        let _ = args.SetHandled(true);
                        let op = args.DownloadOperation()?;
                        let proxy = { app.borrow().proxy.clone() };
                        let mut uri = PWSTR::null();
                        let _ = op.Uri(&mut uri);
                        let uri = engine::pwstr_to_string(uri);
                        let mut path = PWSTR::null();
                        let _ = op.ResultFilePath(&mut path);
                        let path = engine::pwstr_to_string(path);
                        let file_name = std::path::Path::new(&path)
                            .file_name()
                            .map(|s| s.to_string_lossy().to_string())
                            .unwrap_or_else(|| "descarga".into());
                        let id = {
                            let mut a = app.borrow_mut();
                            let id = a.store.data.alloc_id();
                            a.store.data.downloads.insert(
                                0,
                                DownloadEntry {
                                    id,
                                    url: uri,
                                    file_name,
                                    path,
                                    state: "downloading".into(),
                                    received_bytes: 0,
                                    total_bytes: 0,
                                    started_at: now_ms(),
                                },
                            );
                            a.download_ops.insert(id, op.clone());
                            let _ = a.store.save();
                            id
                        };
                        // Respaldo: si WebView2 no entrega StateChanged (descargas muy rápidas o
                        // errores del runtime), el bucle de eventos vuelve a consultar el estado.
                        std::thread::spawn(move || {
                            for _ in 0..240 {
                                std::thread::sleep(std::time::Duration::from_millis(500));
                                if proxy.send_event(AppEvent::RefreshDownload(id)).is_err() {
                                    break;
                                }
                            }
                        });
                        let weak_state = Rc::downgrade(&app);
                        let mut state_token = 0;
                        let res = op.add_StateChanged(
                            &StateChangedEventHandler::create(Box::new(move |sender, _args| {
                                if let (Some(sender), Some(app)) = (sender, weak_state.upgrade()) {
                                    sync_download_state(&app, id, &sender);
                                }
                                Ok(())
                            })),
                            &mut state_token,
                        );
                        debug_log(&format!("DownloadStarting id={id} add_StateChanged={:?}", res));
                        let weak_bytes = Rc::downgrade(&app);
                        let mut bytes_token = 0;
                        let _ = op.add_BytesReceivedChanged(
                            &BytesReceivedChangedEventHandler::create(Box::new(move |sender, _args| {
                                if let (Some(sender), Some(app)) = (sender, weak_bytes.upgrade()) {
                                    sync_download_state(&app, id, &sender);
                                }
                                Ok(())
                            })),
                            &mut bytes_token,
                        );
                        // Capture the current state in case the operation finished before handlers were attached.
                        sync_download_state(&app, id, &op);
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // AcceleratorKeyPressed → global keyboard shortcuts
    {
        let proxy = { app.borrow().proxy.clone() };
        let mut token = 0;
        unsafe {
            view.controller
                .add_AcceleratorKeyPressed(
                    &AcceleratorKeyPressedEventHandler::create(Box::new(move |_sender, args| {
                        let Some(args) = args else { return Ok(()); };
                        let mut vk = 0u32;
                        let _ = args.VirtualKey(&mut vk);
                        if let Some(name) = crate::shortcut_name(vk) {
                            let _ = args.SetHandled(true);
                            let _ = proxy.send_event(AppEvent::Shortcut(name.to_string()));
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    Ok(())
}

// ---------------------------------------------------------------------------
// Tab operations
// ---------------------------------------------------------------------------

fn push_data(app: &Rc<RefCell<App>>, kind: &str, field: &str) {
    let (chrome, value) = {
        let a = app.borrow();
        let value = match field {
            "bookmarks" => serde_json::to_value(&a.store.data.bookmarks).unwrap_or(Value::Null),
            "history" => serde_json::to_value(&a.store.data.history).unwrap_or(Value::Null),
            "downloads" => serde_json::to_value(&a.store.data.downloads).unwrap_or(Value::Null),
            "notes" => serde_json::to_value(&a.store.data.notes).unwrap_or(Value::Null),
            "pins" => serde_json::to_value(&a.store.data.pins).unwrap_or(Value::Null),
            "flow" => serde_json::to_value(&a.store.data.flow).unwrap_or(Value::Null),
            "speed_dials" => serde_json::to_value(&a.store.data.speed_dials).unwrap_or(Value::Null),
            "workspaces" => serde_json::to_value(&a.store.data.workspaces).unwrap_or(Value::Null),
            "settings" => serde_json::to_value(&a.store.data.settings).unwrap_or(Value::Null),
            "stats" => serde_json::to_value(&a.store.data.stats).unwrap_or(Value::Null),
            _ => Value::Null,
        };
        (a.chrome.webview.clone(), value)
    };
    let payload = json!({"type": kind, field: value});
    engine::post_json(&chrome, &payload.to_string());
}

pub fn open_tab(
    app: &Rc<RefCell<App>>,
    raw_url: &str,
    activate: bool,
    private: bool,
    workspace: Option<String>,
) -> Result<u64, String> {
    let (id, resolved, internal) = {
        let mut a = app.borrow_mut();
        let resolved = url::resolve_input(raw_url, &a.store.data.settings);
        let internal = url::is_internal(&resolved);
        let id = a.next_tab_id;
        a.next_tab_id += 1;
        let title = if internal {
            url::internal_title(&resolved).to_string()
        } else if resolved.is_empty() {
            "Nueva pestaña".into()
        } else {
            url::host_of(&resolved)
        };
        let ws = workspace.unwrap_or_else(|| a.active_workspace.clone());
        let zoom = a.store.data.settings.default_zoom.clamp(0.5, 3.0);
        a.tabs.push(Tab {
            id,
            title,
            url: resolved.clone(),
            loading: !internal,
            can_go_back: false,
            can_go_forward: false,
            private,
            workspace: ws,
            pinned: false,
            muted: false,
            blocked: 0,
            zoom,
            internal,
            error: None,
            last_active: now_ms(),
            history: if internal { vec![resolved.clone()] } else { Vec::new() },
            history_index: 0,
        });
        if activate {
            a.active_tab = id;
        }
        a.save_session();
        (id, resolved, internal)
    };
    let _ = resolved;
    push_tabs(app);
    let _ = internal;
    Ok(id)
}

fn activate_tab(app: &Rc<RefCell<App>>, id: u64) -> Result<(), String> {
    let found = {
        let mut a = app.borrow_mut();
        let has_view = a.views.contains_key(&id);
        let title = if let Some(t) = find_tab_mut(&mut a, id) {
            t.last_active = now_ms();
            if !t.internal && !has_view {
                t.loading = true;
            }
            Some(t.title.clone())
        } else {
            None
        };
        if let Some(title) = title {
            a.active_tab = id;
            let _ = a.window.set_title(&format!("{} · KAZE", title));
            true
        } else {
            false
        }
    };
    if !found {
        return Err("Pestaña no encontrada".into());
    }
    schedule_sync(app);
    push_tabs(app);
    Ok(())
}

fn close_tab(app: &Rc<RefCell<App>>, id: u64) -> Result<(), String> {
    {
        let mut a = app.borrow_mut();
        if !a.tabs.iter().any(|t| t.id == id) {
            return Err("Pestaña no encontrada".into());
        }
        close_view(&mut a, id);
        if let Some(idx) = a.tabs.iter().position(|t| t.id == id) {
            let removed = a.tabs.remove(idx);
            if !removed.private {
                a.closed_tabs.push(removed);
                if a.closed_tabs.len() > MAX_CLOSED_TABS {
                    a.closed_tabs.remove(0);
                }
            }
            if a.active_tab == id {
                if a.tabs.is_empty() {
                    let new_id = a.next_tab_id;
                    a.next_tab_id += 1;
                    let ws = a.active_workspace.clone();
                    a.tabs.push(Tab {
                        id: new_id,
                        title: "Inicio".into(),
                        url: "kaze://start".into(),
                        loading: false,
                        can_go_back: false,
                        can_go_forward: false,
                        private: false,
                        workspace: ws,
                        pinned: false,
                        muted: false,
                        blocked: 0,
                        zoom: 1.0,
                        internal: true,
                        error: None,
                        last_active: now_ms(),
                        history: vec!["kaze://start".into()],
                        history_index: 0,
                    });
                    a.active_tab = new_id;
                } else {
                    a.active_tab = a.tabs[idx.min(a.tabs.len() - 1)].id;
                    let new_active = a.active_tab;
                    let has_view = a.views.contains_key(&new_active);
                    if let Some(t) = find_tab_mut(&mut a, new_active) {
                        if !t.internal && !has_view {
                            t.loading = true;
                        }
                    }
                }
            }
        }
        a.save_session();
    }
    schedule_sync(app);
    push_tabs(app);
    Ok(())
}

fn navigate_tab(app: &Rc<RefCell<App>>, input: &str, tab_id: Option<u64>) -> Result<(), String> {
    let (target, resolved, internal, is_active) = {
        let mut a = app.borrow_mut();
        let target = tab_id.unwrap_or(a.active_tab);
        let resolved = url::resolve_input(input, &a.store.data.settings);
        let internal = url::is_internal(&resolved);
        let is_active = target == a.active_tab;
        if let Some(t) = find_tab_mut(&mut a, target) {
            t.url = resolved.clone();
            t.internal = internal;
            t.error = None;
            t.loading = !internal;
            if internal {
                t.title = url::internal_title(&resolved).to_string();
                t.history = vec![resolved.clone()];
                t.history_index = 0;
                t.can_go_back = false;
                t.can_go_forward = false;
            } else if t.title.is_empty() || t.title == "Inicio" || t.title == "Nueva pestaña" {
                t.title = url::host_of(&resolved);
            }
            if internal {
                close_view(&mut a, target);
            }
        }
        a.save_session();
        (target, resolved, internal, is_active)
    };
    if is_active {
        if internal {
            let mut a = app.borrow_mut();
            apply_views(&mut a);
            let payload = tabs_payload(&a);
            let chrome = a.chrome.webview.clone();
            drop(a);
            engine::post_json(&chrome, &payload.to_string());
        } else {
            let existing = {
                let a = app.borrow();
                a.views.get(&target).map(|v| v.webview.clone())
            };
            if let Some(webview) = existing {
                {
                    let mut a = app.borrow_mut();
                    apply_views(&mut a);
                }
                engine::navigate(&webview, &resolved)?;
            } else {
                schedule_sync(app);
            }
            push_tabs(app);
        }
    } else {
        push_tabs(app);
    }
    Ok(())
}

fn apply_zoom(app: &Rc<RefCell<App>>, action: &str, value: Option<f64>) -> Result<f64, String> {
    let new_zoom = {
        let mut a = app.borrow_mut();
        let tab_id = a.active_tab;
        let current = find_tab(&a, tab_id).map(|t| t.zoom).unwrap_or(1.0);
        let next = match action {
            "in" => (current + 0.1).min(3.0),
            "out" => (current - 0.1).max(0.5),
            "reset" => 1.0,
            "set" => value.unwrap_or(1.0).clamp(0.5, 3.0),
            _ => current,
        };
        if let Some(t) = find_tab_mut(&mut a, tab_id) {
            t.zoom = next;
        }
        if let Some(view) = a.views.get(&tab_id) {
            unsafe {
                let _ = view.controller.SetZoomFactor(next);
            }
        }
        next
    };
    push_tabs(app);
    Ok(new_zoom)
}

fn apply_page_light(app: &Rc<RefCell<App>>, on: bool) {
    let wv = {
        let a = app.borrow();
        a.views.get(&a.active_tab).map(|v| v.webview.clone())
    };
    if let Some(webview) = wv {
        let js = if on {
            "try{document.documentElement.style.filter='brightness(0.8) saturate(0.88)'}catch(e){}"
        } else {
            "try{document.documentElement.style.filter=''}catch(e){}"
        };
        engine::execute_script(&webview, js);
    }
}

fn set_all_muted(app: &Rc<RefCell<App>>, noise_mute: bool) {
    let views: Vec<(WebViewHandle, bool)> = {
        let a = app.borrow();
        a.views
            .iter()
            .map(|(id, v)| {
                let tab_muted = find_tab(&a, *id).map(|t| t.muted).unwrap_or(false);
                (v.clone(), noise_mute || tab_muted)
            })
            .collect()
    };
    for (view, muted) in views {
        if let Ok(w8) = view.webview.cast::<ICoreWebView2_8>() {
            unsafe {
                let _ = w8.SetIsMuted(muted);
            }
        }
        if muted {
            engine::execute_script(
                &view.webview,
                "try{document.querySelectorAll('video,audio').forEach(function(m){try{m.pause()}catch(e){}})}catch(e){}",
            );
        }
    }
}

fn pause_all_media(app: &Rc<RefCell<App>>) {
    let views: Vec<WebViewHandle> = { app.borrow().views.values().cloned().collect() };
    for view in views {
        engine::execute_script(
            &view.webview,
            "try{document.querySelectorAll('video,audio').forEach(function(m){try{m.pause()}catch(e){}})}catch(e){}",
        );
    }
}

fn decode_base64(input: &str) -> Option<Vec<u8>> {
    let table = |c: u8| -> Option<u8> {
        match c {
            b'A'..=b'Z' => Some(c - b'A'),
            b'a'..=b'z' => Some(c - b'a' + 26),
            b'0'..=b'9' => Some(c - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    };
    let mut out = Vec::with_capacity(input.len() * 3 / 4);
    let mut buf = 0u32;
    let mut bits = 0u32;
    for &c in input.as_bytes() {
        if c == b'=' {
            break;
        }
        if let Some(v) = table(c) {
            buf = (buf << 6) | v as u32;
            bits += 6;
            if bits >= 8 {
                bits -= 8;
                out.push(((buf >> bits) & 0xFF) as u8);
            }
        }
    }
    Some(out)
}

// ---------------------------------------------------------------------------
// IPC dispatch
// ---------------------------------------------------------------------------

pub fn handle_ui_message(app: &Rc<RefCell<App>>, raw: &str) {
    let msg: Value = match serde_json::from_str(raw) {
        Ok(v) => v,
        Err(_) => return,
    };
    let cmd = msg.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
    let args = msg.get("args").cloned().unwrap_or(Value::Null);
    let id = msg.get("id").and_then(|v| v.as_u64());
    let result = dispatch(app, cmd, &args, id);
    if let Some(id) = id {
        if matches!(&result, Ok(Value::String(s)) if s == DEFERRED_REPLY) {
            return;
        }
        let payload = match result {
            Ok(data) => json!({"type":"reply","id": id, "ok": true, "data": data}),
            Err(err) => json!({"type":"reply","id": id, "ok": false, "error": err}),
        };
        post_to_ui(app, &payload);
    } else if let Err(err) = result {
        post_to_ui(app, &json!({"type":"toast","kind":"error","message": err}));
    }
}

const DEFERRED_REPLY: &str = "__KAZE_DEFERRED__";

fn dispatch(app: &Rc<RefCell<App>>, cmd: &str, args: &Value, request_id: Option<u64>) -> Result<Value, String> {
    match cmd {
        "ready" | "ui_ready" => {
            emit_bootstrap(app);
            Ok(json!(true))
        }
        "window" => {
            let action = args.get("action").and_then(|v| v.as_str()).unwrap_or("");
            let (window, hwnd) = {
                let a = app.borrow();
                (a.window.clone(), a.hwnd)
            };
            match action {
                "minimize" => window.set_minimized(true),
                "maximize" => {
                    let next = !window.is_maximized();
                    window.set_maximized(next);
                }
                "drag" => {
                    let _ = window.drag_window();
                }
                "fullscreen" => {
                    use tao::window::Fullscreen;
                    if window.fullscreen().is_some() {
                        window.set_fullscreen(None);
                    } else {
                        window.set_fullscreen(Some(Fullscreen::Borderless(None)));
                    }
                }
                "close" => {
                    app.borrow_mut().save_session();
                    unsafe {
                        let _ = PostMessageW(Some(hwnd), WM_CLOSE, windows::Win32::Foundation::WPARAM(0), windows::Win32::Foundation::LPARAM(0));
                    }
                }
                _ => {}
            }
            Ok(json!({"maximized": window.is_maximized(), "fullscreen": window.fullscreen().is_some()}))
        }
        "layout" => {
            let mut a = app.borrow_mut();
            a.layout = LayoutCss {
                x: args.get("x").and_then(|v| v.as_f64()).unwrap_or(0.0),
                y: args.get("y").and_then(|v| v.as_f64()).unwrap_or(0.0),
                w: args.get("w").and_then(|v| v.as_f64()).unwrap_or(0.0).max(0.0),
                h: args.get("h").and_then(|v| v.as_f64()).unwrap_or(0.0).max(0.0),
            };
            apply_views(&mut a);
            Ok(json!(true))
        }
        "content_visible" => {
            let visible = args.get("visible").and_then(|v| v.as_bool()).unwrap_or(true);
            let mut a = app.borrow_mut();
            a.content_visible = visible;
            apply_views(&mut a);
            Ok(json!(true))
        }
        "navigate" => {
            let input = args.get("input").and_then(|v| v.as_str()).unwrap_or("");
            let tab_id = args.get("tab_id").and_then(|v| v.as_u64());
            navigate_tab(app, input, tab_id)?;
            Ok(json!(true))
        }
        "nav" => {
            let action = args.get("action").and_then(|v| v.as_str()).unwrap_or("");
            if action == "home" {
                let homepage = { app.borrow().store.data.settings.homepage.clone() };
                return navigate_tab(app, &homepage, None).map(|_| json!(true));
            }
            let view = {
                let a = app.borrow();
                a.views.get(&a.active_tab).cloned()
            };
            if let Some(view) = view {
                match action {
                    "back" => {
                        debug_log("nav back (history.back)");
                        engine::execute_script(&view.webview, "history.back()");
                    }
                    "forward" => {
                        debug_log("nav forward (history.forward)");
                        engine::execute_script(&view.webview, "history.forward()");
                    }
                    "reload" => unsafe {
                        let res = view.webview.Reload();
                        debug_log(&format!("nav reload result={res:?}"));
                    },
                    "hard_reload" => {
                        engine::execute_script(&view.webview, "location.reload()");
                    }
                    "stop" => unsafe {
                        let _ = view.webview.Stop();
                    },
                    "devtools" => unsafe {
                        let _ = view.webview.OpenDevToolsWindow();
                    },
                    "print" => {
                        if let Ok(w16) = view.webview.cast::<ICoreWebView2_16>() {
                            unsafe {
                                let _ = w16.ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_SYSTEM);
                            }
                        }
                    }
                    _ => {}
                }
            } else if action == "reload" {
                let info = {
                    let a = app.borrow();
                    find_tab(&a, a.active_tab).cloned()
                };
                if let Some(t) = info {
                    if !t.internal {
                        schedule_sync(app);
                    }
                }
            }
            Ok(json!(true))
        }
        "tab_new" => {
            let raw = args.get("url").and_then(|v| v.as_str()).unwrap_or("kaze://start");
            let private = args.get("private").and_then(|v| v.as_bool()).unwrap_or(false);
            let activate = args.get("activate").and_then(|v| v.as_bool()).unwrap_or(true);
            let workspace = args.get("workspace").and_then(|v| v.as_str()).map(|s| s.to_string());
            let id = open_tab(app, raw, activate, private, workspace)?;
            if activate {
                schedule_sync(app);
            }
            Ok(json!({"id": id}))
        }
        "tab_close" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            close_tab(app, id)?;
            Ok(json!(true))
        }
        "tab_activate" => {
            let id = args.get("id").and_then(|v| v.as_u64()).ok_or("Falta id")?;
            activate_tab(app, id)?;
            Ok(json!(true))
        }
        "tab_duplicate" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            let (url, private, workspace) = {
                let a = app.borrow();
                find_tab(&a, id)
                    .map(|t| (t.url.clone(), t.private, t.workspace.clone()))
                    .ok_or("Pestaña no encontrada")?
            };
            let new_id = open_tab(app, &url, true, private, Some(workspace))?;
            schedule_sync(app);
            Ok(json!({"id": new_id}))
        }
        "tab_toggle_pin" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            {
                let mut a = app.borrow_mut();
                if let Some(t) = find_tab_mut(&mut a, id) {
                    t.pinned = !t.pinned;
                }
                a.save_session();
            }
            push_tabs(app);
            Ok(json!(true))
        }
        "tab_toggle_mute" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            let muted = {
                let mut a = app.borrow_mut();
                let mut muted = false;
                if let Some(t) = find_tab_mut(&mut a, id) {
                    t.muted = !t.muted;
                    muted = t.muted;
                }
                if let Some(v) = a.views.get(&id) {
                    if let Ok(w8) = v.webview.cast::<ICoreWebView2_8>() {
                        unsafe {
                            let _ = w8.SetIsMuted(muted || a.noise_mute);
                        }
                    }
                }
                muted
            };
            push_tabs(app);
            Ok(json!({"muted": muted}))
        }
        "tab_reorder" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            let to = args.get("to").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
            {
                let mut a = app.borrow_mut();
                if let Some(idx) = a.tabs.iter().position(|t| t.id == id) {
                    let tab = a.tabs.remove(idx);
                    let target = to.min(a.tabs.len());
                    a.tabs.insert(target, tab);
                }
                a.save_session();
            }
            push_tabs(app);
            Ok(json!(true))
        }
        "tab_reopen" => {
            let last = { app.borrow_mut().closed_tabs.pop() };
            if let Some(tab) = last {
                let id = open_tab(app, &tab.url, true, false, Some(tab.workspace.clone()))?;
                schedule_sync(app);
                Ok(json!({"id": id}))
            } else {
                Ok(json!({"id": null}))
            }
        }
        "bookmark_toggle" => {
            let url = args.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            if url.is_empty() {
                return Err("URL vacía".into());
            }
            let added = {
                let mut a = app.borrow_mut();
                if let Some(pos) = a.store.data.bookmarks.iter().position(|b| b.url == url) {
                    a.store.data.bookmarks.remove(pos);
                    false
                } else {
                    let id = a.store.data.alloc_id();
                    a.store.data.bookmarks.insert(
                        0,
                        Bookmark {
                            id,
                            title: if title.trim().is_empty() { url::host_of(&url) } else { title },
                            url,
                            created_at: now_ms(),
                        },
                    );
                    true
                }
            };
            let _ = app.borrow().store.save();
            push_data(app, "bookmarks", "bookmarks");
            Ok(json!({"added": added}))
        }
        "bookmark_remove" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.bookmarks.retain(|b| b.id != id);
                let _ = a.store.save();
            }
            push_data(app, "bookmarks", "bookmarks");
            Ok(json!(true))
        }
        "history_remove" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.history.retain(|h| h.id != id);
                let _ = a.store.save();
            }
            push_data(app, "history", "history");
            Ok(json!(true))
        }
        "history_clear" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.history.clear();
                let _ = a.store.save();
            }
            push_data(app, "history", "history");
            push_data(app, "stats", "stats");
            Ok(json!(true))
        }
        "downloads_clear" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.downloads.retain(|d| d.state == "downloading");
                let _ = a.store.save();
            }
            push_data(app, "downloads", "downloads");
            Ok(json!(true))
        }
        "note_add" => {
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("Nota").to_string();
            let body = args.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let id = {
                let mut a = app.borrow_mut();
                let id = a.store.data.alloc_id();
                a.store.data.notes.insert(
                    0,
                    Note {
                        id,
                        title: if title.trim().is_empty() { "Nota".into() } else { title },
                        body,
                        updated_at: now_ms(),
                    },
                );
                let _ = a.store.save();
                id
            };
            push_data(app, "notes", "notes");
            Ok(json!({"id": id}))
        }
        "note_update" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                if let Some(n) = a.store.data.notes.iter_mut().find(|n| n.id == id) {
                    if let Some(v) = args.get("title").and_then(|v| v.as_str()) {
                        n.title = v.to_string();
                    }
                    if let Some(v) = args.get("body").and_then(|v| v.as_str()) {
                        n.body = v.to_string();
                    }
                    n.updated_at = now_ms();
                }
                let _ = a.store.save();
            }
            push_data(app, "notes", "notes");
            Ok(json!(true))
        }
        "note_delete" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.notes.retain(|n| n.id != id);
                let _ = a.store.save();
            }
            push_data(app, "notes", "notes");
            Ok(json!(true))
        }
        "pin_add" => {
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let url_s = args.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let note = args.get("note").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let id = {
                let mut a = app.borrow_mut();
                let id = a.store.data.alloc_id();
                a.store.data.pins.insert(
                    0,
                    PinItem {
                        id,
                        title: if title.trim().is_empty() { "Sin título".into() } else { title },
                        url: url_s,
                        note,
                        created_at: now_ms(),
                    },
                );
                let _ = a.store.save();
                id
            };
            push_data(app, "pins", "pins");
            Ok(json!({"id": id}))
        }
        "pin_delete" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.pins.retain(|p| p.id != id);
                let _ = a.store.save();
            }
            push_data(app, "pins", "pins");
            Ok(json!(true))
        }
        "flow_add" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("text").to_string();
            let text = args.get("text").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let url_s = args.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            {
                let mut a = app.borrow_mut();
                let id = a.store.data.alloc_id();
                a.store.data.flow.insert(
                    0,
                    FlowItem { id, kind, text, url: url_s, created_at: now_ms() },
                );
                let _ = a.store.save();
            }
            push_data(app, "flow", "flow");
            Ok(json!(true))
        }
        "flow_delete" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.flow.retain(|f| f.id != id);
                let _ = a.store.save();
            }
            push_data(app, "flow", "flow");
            Ok(json!(true))
        }
        "flow_clear" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.flow.clear();
                let _ = a.store.save();
            }
            push_data(app, "flow", "flow");
            Ok(json!(true))
        }
        "dial_add" => {
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let raw_url = args.get("url").and_then(|v| v.as_str()).unwrap_or("").to_string();
            {
                let mut a = app.borrow_mut();
                let resolved = url::resolve_input(&raw_url, &a.store.data.settings);
                if resolved == "kaze://start" {
                    return Err("Escribe una dirección".into());
                }
                let id = a.store.data.alloc_id();
                let tones = ["kaze", "moss", "glacier", "sakura", "sand", "ink"];
                let tone = tones[(id as usize) % tones.len()].to_string();
                let title = if title.trim().is_empty() { url::host_of(&resolved) } else { title };
                a.store.data.speed_dials.push(SpeedDial { id, title, url: resolved, tone });
                let _ = a.store.save();
            }
            push_data(app, "speed_dials", "speed_dials");
            Ok(json!(true))
        }
        "dial_remove" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            {
                let mut a = app.borrow_mut();
                a.store.data.speed_dials.retain(|d| d.id != id);
                let _ = a.store.save();
            }
            push_data(app, "speed_dials", "speed_dials");
            Ok(json!(true))
        }
        "dial_reset" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.speed_dials = default_speed_dials();
                let _ = a.store.save();
            }
            push_data(app, "speed_dials", "speed_dials");
            Ok(json!(true))
        }
        "workspace_add" => {
            let name = args.get("name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            if name.is_empty() {
                return Err("Nombre de espacio de trabajo vacío".into());
            }
            {
                let mut a = app.borrow_mut();
                if !a.store.data.workspaces.contains(&name) {
                    a.store.data.workspaces.push(name);
                    let _ = a.store.save();
                }
            }
            push_data(app, "workspaces", "workspaces");
            Ok(json!(true))
        }
        "workspace_set" => {
            let name = args.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let target = {
                let mut a = app.borrow_mut();
                if !a.store.data.workspaces.contains(&name) {
                    return Err("Espacio de trabajo no encontrado".into());
                }
                a.active_workspace = name.clone();
                a.store.data.active_workspace = name.clone();
                let existing = a
                    .tabs
                    .iter()
                    .find(|t| t.workspace == name)
                    .map(|t| t.id);
                if let Some(id) = existing {
                    a.active_tab = id;
                    id
                } else {
                    let id = a.next_tab_id;
                    a.next_tab_id += 1;
                    a.tabs.push(Tab {
                        id,
                        title: "Inicio".into(),
                        url: "kaze://start".into(),
                        loading: false,
                        can_go_back: false,
                        can_go_forward: false,
                        private: false,
                        workspace: name.clone(),
                        pinned: false,
                        muted: false,
                        blocked: 0,
                        zoom: 1.0,
                        internal: true,
                        error: None,
                        last_active: now_ms(),
                        history: vec!["kaze://start".into()],
                        history_index: 0,
                    });
                    a.active_tab = id;
                    id
                }
            };
            let _ = target;
            schedule_sync(app);
            push_tabs(app);
            push_data(app, "workspaces", "workspaces");
            Ok(json!(true))
        }
        "setting_set" => {
            let key = args.get("key").and_then(|v| v.as_str()).unwrap_or("");
            let value = args.get("value").cloned().unwrap_or(Value::Null);
            if key.is_empty() {
                return Err("Ajuste vacío".into());
            }
            let (old_proxy, new_proxy) = {
                let mut a = app.borrow_mut();
                let mut base = serde_json::to_value(&a.store.data.settings).map_err(|e| e.to_string())?;
                let old_proxy = (
                    a.store.data.settings.proxy_enabled,
                    a.store.data.settings.proxy_host.clone(),
                    a.store.data.settings.proxy_port,
                );
                if let Some(obj) = base.as_object_mut() {
                    obj.insert(key.to_string(), value);
                }
                let next: Settings = serde_json::from_value(base).map_err(|e| format!("Valor inválido: {e}"))?;
                let new_proxy = (next.proxy_enabled, next.proxy_host.clone(), next.proxy_port);
                a.store.data.settings = next;
                let _ = a.store.save();
                (old_proxy, new_proxy)
            };
            if old_proxy != new_proxy {
                post_to_ui(app, &json!({"type":"toast","kind":"info","message":"El proxy se aplicará al reiniciar KAZE."}));
            }
            if key == "memory_mode" {
                let mut a = app.borrow_mut();
                let keep = a.active_tab;
                enforce_memory_limit(&mut a, keep);
                apply_views(&mut a);
            }
            if key == "default_zoom" {
                let zoom = { app.borrow().store.data.settings.default_zoom.clamp(0.5, 3.0) };
                let views: Vec<WebViewHandle> = { app.borrow().views.values().cloned().collect() };
                for v in views {
                    unsafe {
                        let _ = v.controller.SetZoomFactor(zoom);
                    }
                }
            }
            push_data(app, "settings", "settings");
            Ok(json!(true))
        }
        "settings_reset" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.settings = Settings::default();
                let _ = a.store.save();
            }
            push_data(app, "settings", "settings");
            post_to_ui(app, &json!({"type":"settings_reset"}));
            Ok(json!(true))
        }
        "data_export" => {
            let data = { serde_json::to_string_pretty(&app.borrow().store.data).map_err(|e| e.to_string())? };
            let path = default_downloads_dir().join(format!("kaze-backup-{}.json", now_ms()));
            std::fs::write(&path, data).map_err(|e| e.to_string())?;
            Ok(json!({"path": path.to_string_lossy().to_string()}))
        }
        "data_import_text" => {
            let text = args.get("json").and_then(|v| v.as_str()).unwrap_or("");
            let parsed: PersistedData = serde_json::from_str(text).map_err(|e| format!("Respaldo inválido: {e}"))?;
            {
                let mut a = app.borrow_mut();
                a.store.data = parsed;
                a.active_workspace = a.store.data.active_workspace.clone();
                let _ = a.store.save();
            }
            emit_bootstrap(app);
            Ok(json!(true))
        }
        "find" => {
            let text = args.get("text").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let backwards = args.get("backwards").and_then(|v| v.as_bool()).unwrap_or(false);
            let webview = {
                let a = app.borrow();
                a.views.get(&a.active_tab).map(|v| v.webview.clone())
            };
            let Some(webview) = webview else {
                return Ok(json!({"found": false}));
            };
            let lit = serde_json::to_string(&text).unwrap_or_else(|_| "\"\"".into());
            let js = format!("(function(){{try{{return window.find({lit}, false, {backwards}, true, false, false, false)}}catch(e){{return false}}}})()");
            let weak = Rc::downgrade(app);
            let req_id = request_id;
            engine::execute_script_async(&webview, &js, move |outcome| {
                let Some(app) = weak.upgrade() else { return; };
                let Some(id) = req_id else {
                    if let Err(err) = outcome {
                        post_to_ui(&app, &json!({"type":"toast","kind":"error","message": err}));
                    }
                    return;
                };
                let payload = match outcome {
                    Ok(res) => json!({"type":"reply","id": id, "ok": true, "data": {"found": res.trim() == "true"}}),
                    Err(err) => json!({"type":"reply","id": id, "ok": false, "error": err}),
                };
                post_to_ui(&app, &payload);
            });
            Ok(json!(DEFERRED_REPLY))
        }
        "trim_memory" => {
            let (mem, views, tabs) = {
                let mut a = app.borrow_mut();
                let keep = a.active_tab;
                let victims: Vec<u64> = a.views.keys().copied().filter(|id| *id != keep).collect();
                for id in victims {
                    close_view(&mut a, id);
                }
                apply_views(&mut a);
                (memory_info(), a.views.len(), a.tabs.len())
            };
            Ok(json!({"memory": mem, "views": views, "tabs": tabs}))
        }
        "workspace_remove" => {
            let name = args.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            {
                let mut a = app.borrow_mut();
                if a.store.data.workspaces.len() <= 1 {
                    return Err("Debe quedar al menos un espacio de trabajo".into());
                }
                if name == a.active_workspace {
                    return Err("No puedes eliminar el espacio activo".into());
                }
                a.store.data.workspaces.retain(|w| w != &name);
                let mut a_tabs = a.tabs.clone();
                for t in a_tabs.iter_mut() {
                    if t.workspace == name {
                        t.workspace = a.active_workspace.clone();
                    }
                }
                a.tabs = a_tabs;
                let _ = a.store.save();
            }
            push_data(app, "workspaces", "workspaces");
            push_tabs(app);
            Ok(json!(true))
        }
        "zoom" => {
            let action = args.get("action").and_then(|v| v.as_str()).unwrap_or("reset");
            let value = args.get("value").and_then(|v| v.as_f64());
            let z = apply_zoom(app, action, value)?;
            Ok(json!({"zoom": z}))
        }
        "snapshot" => {
            let webview = {
                let a = app.borrow();
                a.views.get(&a.active_tab).map(|v| v.webview.clone())
            }
            .ok_or_else(|| "Abre una página web para capturarla".to_string())?;
            let weak = Rc::downgrade(app);
            let req_id = request_id;
            let method = windows::core::HSTRING::from("Page.captureScreenshot");
            let params = windows::core::HSTRING::from("{}");
            let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |error_code, raw| {
                let Some(app) = weak.upgrade() else { return Ok(()); };
                let outcome: std::result::Result<String, String> = match error_code {
                    Err(err) => Err(format!("Captura: {err}")),
                    Ok(()) => {
                        let parsed: std::result::Result<Value, _> = serde_json::from_str(raw.as_str());
                        match parsed.ok().and_then(|v| v.get("data").and_then(|d| d.as_str()).map(|s| s.to_string())) {
                            Some(b64) => match decode_base64(&b64) {
                                Some(bytes) => {
                                    let dir = std::env::var_os("USERPROFILE")
                                        .map(PathBuf::from)
                                        .unwrap_or_else(|| PathBuf::from("."))
                                        .join("Pictures")
                                        .join("KAZE");
                                    let _ = std::fs::create_dir_all(&dir);
                                    let path = dir.join(format!("kaze-snapshot-{}.png", now_ms()));
                                    match std::fs::write(&path, bytes) {
                                        Ok(()) => Ok(path.to_string_lossy().to_string()),
                                        Err(err) => Err(format!("No se pudo guardar la captura: {err}")),
                                    }
                                }
                                None => Err("La imagen recibida no es válida".into()),
                            },
                            None => Err("La página no devolvió una imagen".into()),
                        }
                    }
                };
                if let Some(id) = req_id {
                    let payload = match &outcome {
                        Ok(path) => json!({"type":"reply","id": id, "ok": true, "data": {"path": path}}),
                        Err(err) => json!({"type":"reply","id": id, "ok": false, "error": err}),
                    };
                    post_to_ui(&app, &payload);
                }
                if let Ok(path) = outcome {
                    post_to_ui(&app, &json!({"type":"toast","kind":"success","message": format!("Captura guardada en {path}")}));
                }
                Ok(())
            }));
            unsafe {
                webview
                    .CallDevToolsProtocolMethod(&method, &params, &handler)
                    .map_err(|e| format!("Captura: {e}"))?;
            }
            Ok(json!(DEFERRED_REPLY))
        }
        "light_mute" => {
            let on = args.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
            app.borrow_mut().light_mute = on;
            apply_page_light(app, on);
            push_tabs(app);
            Ok(json!({"enabled": on}))
        }
        "noise_mute" => {
            let on = args.get("enabled").and_then(|v| v.as_bool()).unwrap_or(false);
            app.borrow_mut().noise_mute = on;
            set_all_muted(app, on);
            Ok(json!({"enabled": on}))
        }
        "pause_media" => {
            pause_all_media(app);
            Ok(json!(true))
        }
        "air_used" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.stats.boosts_used += 1;
                let _ = a.store.save();
            }
            push_data(app, "stats", "stats");
            Ok(json!(true))
        }
        "open_external" => {
            let target = args.get("target").and_then(|v| v.as_str()).unwrap_or("");
            if target.is_empty() {
                return Err("Nada que abrir".into());
            }
            open_with_shell(target)?;
            Ok(json!(true))
        }
        "open_folder" => {
            let kind = args.get("kind").and_then(|v| v.as_str()).unwrap_or("downloads");
            let path = match kind {
                "data" => { app.borrow().store.path.parent().map(|p| p.to_path_buf()).unwrap_or_default() }
                "snapshots" => std::env::var_os("USERPROFILE").map(PathBuf::from).unwrap_or_default().join("Pictures").join("KAZE"),
                _ => default_downloads_dir(),
            };
            std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
            std::process::Command::new("explorer.exe")
                .arg(&path)
                .spawn()
                .map_err(|e| e.to_string())?;
            Ok(json!({"path": path.to_string_lossy().to_string()}))
        }
        "memory" => {
            let (mem, views, tabs) = {
                let a = app.borrow();
                (memory_info(), a.views.len(), a.tabs.len())
            };
            Ok(json!({"memory": mem, "views": views, "tabs": tabs}))
        }
        "set_default_browser" => {
            open_with_shell("ms-settings:defaultapps")?;
            Ok(json!(true))
        }
        "window_state" => {
            let (maximized, fullscreen) = {
                let a = app.borrow();
                (a.window.is_maximized(), a.window.fullscreen().is_some())
            };
            Ok(json!({"maximized": maximized, "fullscreen": fullscreen}))
        }
        "new_window" => {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let mut cmd = std::process::Command::new(exe);
            if let Some(raw) = args.get("url").and_then(|v| v.as_str()) {
                let resolved = {
                    let a = app.borrow();
                    url::resolve_input(raw, &a.store.data.settings)
                };
                if !resolved.is_empty() && resolved != "kaze://start" {
                    cmd.arg(resolved);
                }
            }
            cmd.spawn().map_err(|e| format!("No se pudo abrir otra ventana: {e}"))?;
            Ok(json!(true))
        }
        "ai_ask" => {
            let prompt = args.get("prompt").and_then(|v| v.as_str()).unwrap_or("");
            let page_title = args.get("page_title").and_then(|v| v.as_str()).unwrap_or("");
            let page_url = args.get("page_url").and_then(|v| v.as_str()).unwrap_or("");
            let settings = { app.borrow().store.data.settings.clone() };
            let message = crate::ai::ask(&settings, prompt, page_title, page_url)?;
            Ok(json!({"message": message}))
        }
        _ => Err(format!("Comando desconocido: {cmd}")),
    }
}

fn open_with_shell(target: &str) -> Result<(), String> {
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
    let verb = engine::wide("open");
    let file = engine::wide(target);
    let result = unsafe {
        ShellExecuteW(
            None,
            PCWSTR(verb.as_ptr()),
            PCWSTR(file.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };
    if result.0 as isize > 32 {
        Ok(())
    } else {
        Err("Windows no pudo abrir el destino".into())
    }
}


