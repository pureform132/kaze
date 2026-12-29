use crate::blocklist::{self, BlockKind};
use crate::engine::{self, WebViewHandle};
use crate::extensions;
use crate::import;
use crate::micro;
use crate::state::*;
use crate::sqlite;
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
use windows::Win32::Foundation::{CloseHandle, HWND, RECT};
use windows::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_VM_READ};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, GetForegroundWindow, PostMessageW, SetWindowPos, ShowWindow, HWND_TOP, SWP_NOACTIVATE, SWP_SHOWWINDOW,
    SW_HIDE, SW_SHOWNA, WM_CLOSE, WS_CHILD, WS_CLIPCHILDREN, WS_CLIPSIBLINGS, WINDOW_EX_STYLE,
};
use std::time::Instant;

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
    /// Explicit sleep mode: the WebView2 content view is released but the tab
    /// (URL, title, history entry, resume state) stays open.
    #[serde(default)]
    pub sleeping: bool,
    /// Last measured WebView2 renderer memory for this tab, in bytes.
    #[serde(default)]
    pub memory_bytes: u64,
    /// Scroll/media state saved when the tab went to sleep.
    #[serde(default)]
    pub resume: Option<ResumeState>,
    /// Non-password form values captured on sleep (kept in memory only).
    #[serde(skip)]
    pub saved_fields: Option<Value>,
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
    /// Plain Win32 child window that hosts every content WebView2. Keeping the
    /// web content in its own container is what guarantees it is painted above
    /// the UI WebView (otherwise the page loads behind the chrome and the user
    /// only sees the "El viento sigue cargando…" placeholder).
    pub content_hwnd: HWND,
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
    /// Tabs whose sleep snapshot is in flight: tab_id → optional IPC request id.
    pub sleep_pending: HashMap<u64, Option<u64>>,
    /// «Limpiar datos al cerrar»: el borrado del perfil WebView2 ya se lanzó.
    pub clear_started: bool,
    /// La sesión ya se guardó en el cierre en curso.
    pub saved_on_quit: bool,
    /// IDs de scripts de content scripts registrados por vista (para actualizarlos al activar/desactivar).
    pub ext_scripts: HashMap<u64, Vec<String>>,
    /// Último tic de medición de uso (tiempo en KAZE y por web).
    pub last_usage_tick: Option<Instant>,
    /// La sesión cambió y debe escribirse en el siguiente ciclo (guardado diferido).
    pub session_dirty: bool,
    /// Tics de uso acumulados desde el último guardado en disco.
    pub usage_dirty_ticks: u32,
    /// Filtros de `WebResourceRequested` aplicados actualmente a las vistas.
    pub request_filters: Vec<(String, COREWEBVIEW2_WEB_RESOURCE_CONTEXT)>,
    /// Número de peticiones que han pasado por el filtro de KAZE (diagnóstico).
    pub filter_hits: u64,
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

fn create_content_container(parent: HWND) -> HWND {
    let style = WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS;
    match unsafe {
        CreateWindowExW(
            WINDOW_EX_STYLE(0),
            w!("STATIC"),
            w!(""),
            style,
            0,
            0,
            16,
            16,
            Some(parent),
            None,
            None,
            None,
        )
    } {
        Ok(hwnd) => {
            unsafe {
                let _ = ShowWindow(hwnd, SW_HIDE);
            }
            hwnd
        }
        Err(_) => HWND::default(),
    }
}

/// Place the content container in front of the UI WebView at the requested
/// logical rectangle, or hide it completely.
fn place_content_container(a: &App, x: f64, y: f64, w: f64, h: f64, visible: bool) {
    if a.content_hwnd.0.is_null() {
        return;
    }
    let scale = a.window.scale_factor();
    let left = (x * scale).round() as i32;
    let top = (y * scale).round() as i32;
    let width = (w * scale).round() as i32;
    let height = (h * scale).round() as i32;
    unsafe {
        if visible && width > 0 && height > 0 {
            let _ = SetWindowPos(
                a.content_hwnd,
                Some(HWND_TOP),
                left,
                top,
                width,
                height,
                SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
            let _ = ShowWindow(a.content_hwnd, SW_SHOWNA);
        } else {
            let _ = ShowWindow(a.content_hwnd, SW_HIDE);
        }
    }
}

fn apply_views(a: &mut App) {
    let active = a.active_tab;
    let active_tab = find_tab(a, active);
    let active_internal = active_tab.map(|t| t.internal).unwrap_or(true);
    let active_sleeping = active_tab.map(|t| t.sleeping).unwrap_or(false);
    let has_active_view = a.views.contains_key(&active);
    let visible = a.content_visible && !active_internal && !active_sleeping && has_active_view;
    let rect = physical_rect(a);
    let container_w = (rect.right - rect.left).max(0);
    let container_h = (rect.bottom - rect.top).max(0);
    let local = RECT {
        left: 0,
        top: 0,
        right: container_w,
        bottom: container_h,
    };
    place_content_container(a, a.layout.x, a.layout.y, a.layout.w, a.layout.h, visible);
    for (id, view) in a.views.iter() {
        if *id == active && visible {
            unsafe {
                let _ = view.controller.SetBounds(local);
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
    a.ext_scripts.remove(&id);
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

fn process_memory(pid: u32) -> (u64, u64) {
    if pid == 0 {
        return (0, 0);
    }
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_VM_READ, false, pid) else {
            return (0, 0);
        };
        let mut counters = PROCESS_MEMORY_COUNTERS::default();
        let out = if GetProcessMemoryInfo(
            handle,
            &mut counters,
            std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32,
        )
        .is_ok()
        {
            (counters.WorkingSetSize as u64, counters.PagefileUsage as u64)
        } else {
            (0, 0)
        };
        let _ = CloseHandle(handle);
        out
    }
}

fn tab_url_match_score(tab_url: &str, sources: &[String]) -> u32 {
    let tab_host = url::host_of(tab_url);
    let tab_trim = tab_url.trim_end_matches('/');
    let mut best = 0u32;
    for s in sources {
        let s_trim = s.trim_end_matches('/');
        let s_host = url::host_of(s);
        let score = if s_trim == tab_trim {
            100
        } else if !tab_host.is_empty() && s_host == tab_host {
            70
        } else if !tab_host.is_empty() && s_host.ends_with(&format!(".{tab_host}")) {
            60
        } else {
            0
        };
        if score > best {
            best = score;
        }
    }
    best
}

/// Attribute WebView2 renderer process memory to each KAZE tab using the frame
/// URLs reported by ICoreWebView2Environment13::GetProcessExtendedInfos.
fn tab_memory_snapshot(a: &App, collection: &ICoreWebView2ProcessExtendedInfoCollection) -> Value {
    let live_tabs: Vec<&Tab> = a
        .tabs
        .iter()
        .filter(|t| !t.internal && !t.sleeping && a.views.contains_key(&t.id))
        .collect();
    let mut per: HashMap<u64, (u64, u64, u32)> = HashMap::new();
    let mut total_renderer = 0u64;
    let mut count = 0u32;
    unsafe {
        let _ = collection.Count(&mut count);
        for i in 0..count {
            let Ok(ext) = collection.GetValueAtIndex(i) else { continue };
            let Ok(info) = ext.ProcessInfo() else { continue };
            let mut kind = COREWEBVIEW2_PROCESS_KIND::default();
            let _ = info.Kind(&mut kind);
            if kind.0 != COREWEBVIEW2_PROCESS_KIND_RENDERER.0 {
                continue;
            }
            let mut pid = 0i32;
            let _ = info.ProcessId(&mut pid);
            let (ws, priv_bytes) = process_memory(pid as u32);
            let mut sources: Vec<String> = Vec::new();
            if let Ok(frames) = ext.AssociatedFrameInfos() {
                if let Ok(iter) = frames.GetIterator() {
                    loop {
                        let mut has = windows::core::BOOL(0);
                        if iter.HasCurrent(&mut has).is_err() || !has.as_bool() {
                            break;
                        }
                        if let Ok(fi) = iter.GetCurrent() {
                            let mut src = PWSTR::null();
                            if fi.Source(&mut src).is_ok() {
                                let s = engine::pwstr_to_string(src);
                                if !s.is_empty() {
                                    sources.push(s);
                                }
                            }
                        }
                        let mut moved = windows::core::BOOL(0);
                        if iter.MoveNext(&mut moved).is_err() || !moved.as_bool() {
                            break;
                        }
                    }
                }
            }
            let content_sources: Vec<String> = sources
                .iter()
                .filter(|s| !s.starts_with("data:") && !s.starts_with("about:") && !s.starts_with("chrome-error:"))
                .cloned()
                .collect();
            if content_sources.is_empty() {
                // Interfaz de KAZE (NavigateToString) o proceso sin marcos de página.
                continue;
            }
            total_renderer += ws;
            let mut scored: Vec<(u64, u32)> = live_tabs
                .iter()
                .map(|t| (t.id, tab_url_match_score(&t.url, &content_sources)))
                .filter(|(_, s)| *s > 0)
                .collect();
            let best_score = scored.iter().map(|(_, s)| *s).max().unwrap_or(0);
            scored.retain(|(_, s)| *s == best_score && best_score > 0);
            if scored.is_empty() {
                if live_tabs.len() == 1 {
                    scored.push((live_tabs[0].id, 1));
                } else if let Some(t) = live_tabs.iter().find(|t| t.id == a.active_tab) {
                    scored.push((t.id, 1));
                }
            }
            if !scored.is_empty() {
                let share_ws = ws / scored.len() as u64;
                let share_priv = priv_bytes / scored.len() as u64;
                for (id, _) in scored {
                    let entry = per.entry(id).or_insert((0, 0, 0));
                    entry.0 += share_ws;
                    entry.1 += share_priv;
                    entry.2 += 1;
                }
            }
        }
    }
    let mut map = serde_json::Map::new();
    for t in &a.tabs {
        let (ws, priv_bytes, procs) = per.get(&t.id).copied().unwrap_or((0, 0, 0));
        let live = !t.internal && !t.sleeping && a.views.contains_key(&t.id);
        map.insert(
            t.id.to_string(),
            json!({
                "bytes": ws,
                "private_bytes": priv_bytes,
                "mb": ((ws as f64 / 1_048_576.0) * 10.0).round() / 10.0,
                "private_mb": ((priv_bytes as f64 / 1_048_576.0) * 10.0).round() / 10.0,
                "processes": procs,
                "live": live,
                "sleeping": t.sleeping,
            }),
        );
    }
    json!({
        "tabs": map,
        "total_renderer_mb": ((total_renderer as f64 / 1_048_576.0) * 10.0).round() / 10.0,
        "measured_at": now_ms(),
    })
}

fn request_tab_memory(app: &Rc<RefCell<App>>, request_id: Option<u64>) -> Result<Value, String> {
    let env = { app.borrow().env.clone() };
    let env13 = env
        .cast::<ICoreWebView2Environment13>()
        .map_err(|_| "El runtime WebView2 no expone las métricas por proceso".to_string())?;
    let weak = Rc::downgrade(app);
    let handler = GetProcessExtendedInfosCompletedHandler::create(Box::new(move |error_code, collection| {
        let Some(app) = weak.upgrade() else { return Ok(()); };
        let snapshot = match (error_code, collection) {
            (Ok(()), Some(col)) => {
                let a = app.borrow();
                tab_memory_snapshot(&a, &col)
            }
            _ => {
                let a = app.borrow();
                let mut map = serde_json::Map::new();
                for t in &a.tabs {
                    map.insert(
                        t.id.to_string(),
                        json!({
                            "bytes": 0, "private_bytes": 0, "mb": 0.0, "private_mb": 0.0,
                            "processes": 0, "live": !t.internal && !t.sleeping && a.views.contains_key(&t.id),
                            "sleeping": t.sleeping,
                        }),
                    );
                }
                json!({"tabs": map, "total_renderer_mb": 0.0, "measured_at": now_ms()})
            }
        };
        if let Some(id) = request_id {
            post_to_ui(&app, &json!({"type":"reply","id": id, "ok": true, "data": snapshot}));
        }
        Ok(())
    }));
    unsafe {
        env13
            .GetProcessExtendedInfos(&handler)
            .map_err(|e| format!("No se pudo medir la memoria: {e}"))?;
    }
    Ok(json!(DEFERRED_REPLY))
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
        open_urls: Vec<String>,
    ) -> Self {
        let active_workspace = store.data.active_workspace.clone();
        let content_hwnd = create_content_container(hwnd);
        let mut app = Self {
            hwnd,
            content_hwnd,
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
            sleep_pending: HashMap::new(),
            clear_started: false,
            saved_on_quit: false,
            ext_scripts: HashMap::new(),
            last_usage_tick: None,
            session_dirty: false,
            usage_dirty_ticks: 0,
            request_filters: Vec::new(),
            filter_hits: 0,
        };
        app.init_tabs(open_urls);
        app
    }

    fn init_tabs(&mut self, open_urls: Vec<String>) {
        let settings = self.store.data.settings.clone();
        // url, title, workspace, pinned, zoom, sleeping, resume, active
        let mut initial: Vec<(String, String, String, bool, f64, bool, Option<ResumeState>, bool)> = Vec::new();
        if !open_urls.is_empty() {
            for (i, u) in open_urls.iter().enumerate() {
                let resolved = url::resolve_input(u, &settings);
                if resolved.is_empty() {
                    continue;
                }
                let title = if url::is_internal(&resolved) {
                    url::internal_title(&resolved).to_string()
                } else {
                    url::host_of(&resolved)
                };
                initial.push((
                    resolved,
                    title,
                    self.active_workspace.clone(),
                    false,
                    settings.default_zoom,
                    false,
                    None,
                    initial.is_empty() && i == 0,
                ));
            }
        }
        if !initial.is_empty() {
            // Las URLs de la línea de comandos tienen prioridad sobre la sesión guardada.
        } else if settings.startup == "restore" && !self.store.data.session_tabs.is_empty() {
            for st in &self.store.data.session_tabs {
                let u = if st.url.trim().is_empty() { "kaze://start".into() } else { st.url.clone() };
                let title = if st.title.trim().is_empty() {
                    if url::is_internal(&u) { url::internal_title(&u).to_string() } else { url::host_of(&u) }
                } else {
                    st.title.clone()
                };
                let zoom = if st.zoom.is_finite() && st.zoom >= 0.5 && st.zoom <= 3.0 { st.zoom } else { settings.default_zoom };
                let sleeping = st.sleeping && !url::is_internal(&u);
                initial.push((u, title, st.workspace.clone(), st.pinned, zoom, sleeping, st.resume.clone(), st.active));
            }
        } else if settings.startup == "homepage" {
            let u = url::resolve_input(&settings.homepage, &settings);
            let title = if url::is_internal(&u) {
                url::internal_title(&u).to_string()
            } else {
                url::host_of(&u)
            };
            initial.push((u, title, self.active_workspace.clone(), false, settings.default_zoom, false, None, true));
        }
        if initial.is_empty() {
            initial.push((
                "kaze://start".into(),
                "Inicio".into(),
                self.active_workspace.clone(),
                false,
                settings.default_zoom,
                false,
                None,
                true,
            ));
        }
        let mut active_id = 0;
        for (u, title, ws, pinned, zoom, sleeping, resume, active) in initial {
            let id = self.next_tab_id;
            self.next_tab_id += 1;
            if active {
                active_id = id;
            }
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
                zoom: zoom.clamp(0.5, 3.0),
                internal,
                error: None,
                last_active: now_ms(),
                history,
                history_index: 0,
                sleeping,
                memory_bytes: 0,
                resume,
                saved_fields: None,
            });
        }
        self.active_tab = if active_id != 0 { active_id } else { self.tabs[0].id };
        let active_tab = self.tabs.iter().find(|t| t.id == self.active_tab).unwrap_or(&self.tabs[0]);
        self.active_workspace = active_tab.workspace.clone();
        let active_title = active_tab.title.clone();
        if !self.store.data.workspaces.contains(&self.active_workspace) {
            self.store.data.workspaces.push(self.active_workspace.clone());
        }
        let _ = self.window.set_title(&format!("{active_title} · KAZE"));
    }

    fn build_session_tabs(&self) -> Vec<SessionTab> {
        self.tabs
            .iter()
            .filter(|t| !t.private)
            .map(|t| SessionTab {
                url: t.url.clone(),
                title: t.title.clone(),
                workspace: t.workspace.clone(),
                pinned: t.pinned,
                zoom: t.zoom,
                sleeping: t.sleeping,
                resume: t.resume.clone(),
                active: t.id == self.active_tab,
            })
            .collect()
    }

    pub fn save_session(&mut self) {
        self.store.data.session_tabs = self.build_session_tabs();
        self.store.data.active_workspace = self.active_workspace.clone();
        self.session_dirty = false;
        let _ = self.store.save();
    }

    /// Actualiza la sesión en memoria sin tocar el disco. Se usa al terminar una
    /// navegación para no escribir `kaze-data.json` en cada carga de página;
    /// el guardado se hace en el siguiente tic o al cerrar.
    pub fn touch_session(&mut self) {
        self.store.data.session_tabs = self.build_session_tabs();
        self.store.data.active_workspace = self.active_workspace.clone();
        self.session_dirty = true;
    }

    pub fn flush_session(&mut self) {
        if self.session_dirty {
            self.save_session();
        }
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
        // El llamador (NavigationCompleted) guarda historial + sesión en un solo write.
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
        "extensions": extensions_public(&a.store.data.installed_extensions),
        "imports": a.store.data.imports,
        "micro_functions": micro::catalog_json(&a.store.data.settings),
        "last_cleared_at": a.store.data.last_cleared_at,
        "pinned_sites": a.store.data.pinned_sites,
        "usage": a.store.data.usage,
    })
}

pub fn emit_bootstrap(app: &Rc<RefCell<App>>) {
    let payload = { bootstrap_payload(&app.borrow()) };
    post_to_ui(app, &payload);
}

pub const MAX_USAGE_SITES: usize = 80;
const USAGE_SAVE_EVERY_TICKS: u32 = 12;

fn local_day_key() -> String {
    let st = unsafe { windows::Win32::System::SystemInformation::GetLocalTime() };
    format!("{:04}-{:02}-{:02}", st.wYear, st.wMonth, st.wDay)
}

/// Tic periódico del bucle de eventos (cada ~5 s):
/// 1. Vuelca a disco la sesión diferida si cambió (guardado diferido).
/// 2. Si KAZE está en primer plano, la ventana no está minimizada y el usuario
///    permite estadísticas, suma el tiempo transcurrido al total, al día y a la
///    web activa. Las pestañas privadas y las páginas internas no registran web.
pub fn usage_tick(app: &Rc<RefCell<App>>, min_interval_ms: u64) {
    // `KAZE_USAGE_FORCE_FOCUS=1` es un gancho solo para pruebas automáticas
    // (ventanas que no pueden pasar a primer plano en una sesión desatendida).
    let focused = std::env::var_os("KAZE_USAGE_FORCE_FOCUS").is_some() || {
        let a = app.borrow();
        let hwnd = a.hwnd;
        unsafe { !hwnd.0.is_null() && GetForegroundWindow() == hwnd }
    };
    let payload: Option<Value> = {
        let mut a = app.borrow_mut();
        let now_i = Instant::now();
        let Some(last) = a.last_usage_tick else {
            // Primer tic: solo arma el reloj, no cuenta tiempo hacia atrás.
            a.last_usage_tick = Some(now_i);
            return;
        };
        let elapsed_ms = now_i.duration_since(last).as_millis();
        if elapsed_ms < min_interval_ms as u128 {
            return;
        }
        a.last_usage_tick = Some(now_i);
        a.flush_session();
        if !a.store.data.settings.usage_tracking || !focused || a.window.is_minimized() {
            return;
        }
        let secs = (elapsed_ms / 1000).clamp(1, 60) as u64;
        let day = local_day_key();
        let now = now_ms();
        let active = a.tabs.iter().find(|t| t.id == a.active_tab).map(|t| (t.private, t.internal, t.url.clone(), t.title.clone()));
        {
            let usage = &mut a.store.data.usage;
            usage.add_time(&day, secs);
            if let Some((private, internal, url, title)) = active {
                if !private && !internal && (url.starts_with("http://") || url.starts_with("https://")) {
                    let host = url::host_of(&url);
                    usage.add_site(&host, &title, secs, now, MAX_USAGE_SITES);
                }
            }
        }
        a.usage_dirty_ticks += 1;
        if a.usage_dirty_ticks >= USAGE_SAVE_EVERY_TICKS {
            a.usage_dirty_ticks = 0;
            let _ = a.store.save();
        }
        Some(json!({"type": "usage", "usage": a.store.data.usage}))
    };
    if let Some(p) = payload {
        post_to_ui(app, &p);
    }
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

// ---------------------------------------------------------------------------
// Extensiones: vista pública, registro de content scripts y refresh en caliente
// ---------------------------------------------------------------------------

fn ext_public(e: &InstalledExtension) -> Value {
    json!({
        "id": e.id,
        "name": e.name,
        "version": e.version,
        "description": e.description,
        "manifest_version": e.manifest_version,
        "enabled": e.enabled,
        "source": e.source,
        "source_detail": e.source_detail,
        "action_title": e.action_title,
        "has_popup": e.popup.is_some(),
        "content_blocks": e.content_scripts.len(),
        "permissions": e.permissions,
        "compatible": e.compatible,
        "compatibility_note": e.compatibility_note,
        "installed_at": e.installed_at,
        "icon_letter": e.icon_letter,
        "icon_color": e.icon_color,
    })
}

fn extensions_public(exts: &[InstalledExtension]) -> Value {
    Value::Array(exts.iter().map(ext_public).collect())
}

fn push_extensions(app: &Rc<RefCell<App>>) {
    let payload = {
        let a = app.borrow();
        json!({"type": "extensions", "extensions": extensions_public(&a.store.data.installed_extensions)})
    };
    post_to_ui(app, &payload);
}

fn push_imports(app: &Rc<RefCell<App>>) {
    let payload = {
        let a = app.borrow();
        json!({"type": "imports", "imports": a.store.data.imports})
    };
    post_to_ui(app, &payload);
}

fn upsert_extension(data: &mut PersistedData, mut ext: InstalledExtension) {
    if let Some(pos) = data.installed_extensions.iter().position(|e| e.id == ext.id) {
        // Reinstalar mantiene el estado activado/desactivado que eligió el usuario.
        ext.enabled = data.installed_extensions[pos].enabled;
        data.installed_extensions[pos] = ext;
    } else {
        data.installed_extensions.push(ext);
    }
}

fn clear_extension_scripts(a: &mut App, tab_id: u64, webview: &ICoreWebView2) {
    if let Some(ids) = a.ext_scripts.remove(&tab_id) {
        for id in ids {
            let w = engine::wide(&id);
            unsafe {
                let _ = webview.RemoveScriptToExecuteOnDocumentCreated(PCWSTR(w.as_ptr()));
            }
        }
    }
}

/// Registra el paquete de content scripts de las extensiones activas para los
/// documentos futuros de esta vista (WebView2 lo ejecuta en cada navegación).
fn add_extension_script(app: &Rc<RefCell<App>>, tab_id: u64, webview: &ICoreWebView2) {
    let bundle = {
        let a = app.borrow();
        extensions::build_content_bundle(&a.store.data.installed_extensions)
    };
    if bundle.trim().is_empty() {
        return;
    }
    let weak = Rc::downgrade(app);
    let handler = AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(move |res, id| {
        if res.is_ok() && !id.is_empty() {
            if let Some(app) = weak.upgrade() {
                app.borrow_mut().ext_scripts.entry(tab_id).or_default().push(id);
            }
        }
        Ok(())
    }));
    let w = engine::wide(&bundle);
    unsafe {
        let _ = webview.AddScriptToExecuteOnDocumentCreated(PCWSTR(w.as_ptr()), &handler);
    }
}

/// Re-registra los content scripts en todas las vistas abiertas y los aplica a
/// la página actual (las extensiones nuevas se ejecutan sin recargar; las
/// desactivadas dejan de inyectarse y se retira su CSS; su JS ya ejecutado no
/// se puede deshacer hasta recargar). Las pestañas privadas nunca reciben
/// extensiones.
fn refresh_extension_runtime(app: &Rc<RefCell<App>>) {
    let views: Vec<(u64, WebViewHandle, bool)> = {
        let a = app.borrow();
        a.tabs
            .iter()
            .filter_map(|t| a.views.get(&t.id).map(|v| (t.id, v.clone(), t.private)))
            .collect()
    };
    for (tab_id, view, private) in views {
        clear_extension_scripts(&mut app.borrow_mut(), tab_id, &view.webview);
        let (bundle, active_ids) = {
            let a = app.borrow();
            let active: Vec<String> = a
                .store
                .data
                .installed_extensions
                .iter()
                .filter(|e| e.enabled)
                .map(|e| e.id.clone())
                .collect();
            (extensions::build_content_bundle(&a.store.data.installed_extensions), active)
        };
        if private {
            continue;
        }
        let cleanup = format!(
            "(function(){{try{{var A={};document.querySelectorAll('style[data-kaze-ext]').forEach(function(s){{if(A.indexOf(s.getAttribute('data-kaze-ext'))<0)s.remove();}});}}catch(e){{}}}})();",
            serde_json::to_string(&active_ids).unwrap_or_else(|_| "[]".into())
        );
        engine::execute_script(&view.webview, &cleanup);
        if !bundle.trim().is_empty() {
            add_extension_script(app, tab_id, &view.webview);
            engine::execute_script(&view.webview, &bundle);
        }
    }
}

/// Lanza la instalación de una extensión en segundo plano (descarga CRX/ZIP o lee
/// una carpeta local) y devuelve el resultado por el bucle de eventos.
fn spawn_extension_install(app: &Rc<RefCell<App>>, origin: String, input: String) {
    let proxy = { app.borrow().proxy.clone() };
    let now = now_ms();
    std::thread::spawn(move || {
        use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        }
        let result = extensions::install_from_value(&input, now);
        unsafe {
            CoUninitialize();
        }
        let _ = proxy.send_event(AppEvent::ExtensionInstalled { origin, result });
    });
}

/// Aplica el resultado de una instalación en segundo plano (manual o importación).
pub fn finish_extension_install(
    app: &Rc<RefCell<App>>,
    origin: &str,
    result: std::result::Result<InstalledExtension, String>,
) {
    let manual_reply: Option<u64> = origin.strip_prefix("manual|").and_then(|s| s.parse::<u64>().ok());
    let import_id: Option<u64> = origin.strip_prefix("import|").and_then(|s| s.parse::<u64>().ok());
    let mut reply_error: Option<String> = None;
    let mut ok_public: Option<Value> = None;
    match result {
        Ok(ext) => {
            let public = ext_public(&ext);
            let toast_msg = format!("Extensión instalada: {} {}. {}", ext.name, ext.version, ext.compatibility_note);
            {
                let mut a = app.borrow_mut();
                upsert_extension(&mut a.store.data, ext);
                if let Some(rid) = import_id {
                    if let Some(rec) = a.store.data.imports.iter_mut().find(|r| r.id == rid) {
                        rec.extensions_ok += 1;
                        rec.extensions_queued = rec.extensions_queued.saturating_sub(1);
                    }
                }
                let _ = a.store.save();
            }
            refresh_extension_runtime(app);
            push_extensions(app);
            if import_id.is_some() {
                push_imports(app);
            }
            if manual_reply.is_some() {
                ok_public = Some(public);
            } else if import_id.is_none() {
                post_to_ui(app, &json!({"type":"toast","kind":"success","message": toast_msg}));
            }
        }
        Err(err) => {
            let message = format!("No se pudo instalar la extensión: {err}");
            if let Some(rid) = import_id {
                {
                    let mut a = app.borrow_mut();
                    if let Some(rec) = a.store.data.imports.iter_mut().find(|r| r.id == rid) {
                        rec.extensions_failed += 1;
                        rec.extensions_queued = rec.extensions_queued.saturating_sub(1);
                        rec.notes.push(message.clone());
                    }
                    let _ = a.store.save();
                }
                push_imports(app);
            } else if manual_reply.is_some() {
                reply_error = Some(message);
            } else {
                post_to_ui(app, &json!({"type":"toast","kind":"error","message": message}));
            }
        }
    }
    if let Some(id) = manual_reply {
        let payload = if let Some(data) = ok_public {
            json!({"type":"reply","id": id, "ok": true, "data": data})
        } else {
            json!({"type":"reply","id": id, "ok": false, "error": reply_error.unwrap_or_else(|| "Instalación cancelada".into())})
        };
        post_to_ui(app, &payload);
    }
}

/// Borra caché, cookies y almacenamiento del perfil WebView2 mediante
/// `ICoreWebView2Profile2::ClearBrowsingDataAll` y limpia el historial/descargas
/// gestionados por KAZE (conserva marcadores, notas, extensiones y contraseñas).
fn clear_browsing_data_async(app: &Rc<RefCell<App>>, request_id: Option<u64>) -> Result<Value, String> {
    let webview = { app.borrow().chrome.webview.clone() };
    let w13 = webview
        .cast::<ICoreWebView2_13>()
        .map_err(|_| "El runtime WebView2 no permite borrar datos del perfil".to_string())?;
    let profile = unsafe { w13.Profile() }.map_err(|e| format!("Perfil WebView2: {e}"))?;
    let p2 = profile
        .cast::<ICoreWebView2Profile2>()
        .map_err(|_| "El runtime WebView2 no expone ClearBrowsingDataAll".to_string())?;
    {
        let mut a = app.borrow_mut();
        a.store.data.history.clear();
        a.store.data.downloads.retain(|d| matches!(d.state.as_str(), "downloading" | "paused"));
        a.store.data.stats.pages_visited = 0;
        a.store.data.usage = UsageStats::default();
        a.store.data.last_cleared_at = now_ms();
        let _ = a.store.save();
    }
    let weak = Rc::downgrade(app);
    let handler = ClearBrowsingDataCompletedHandler::create(Box::new(move |res| {
        let Some(app) = weak.upgrade() else { return Ok(()); };
        let at = now_ms();
        let outcome: std::result::Result<Value, String> = match res {
            Ok(()) => {
                // El borrado del perfil WebView2 puede tardar; se guarda la hora real
                // de finalización para que disco e interfaz coincidan.
                {
                    let mut a = app.borrow_mut();
                    a.store.data.last_cleared_at = at;
                    let _ = a.store.save();
                }
                Ok(json!({"cleared": true, "at": at}))
            }
            Err(err) => Err(format!("No se pudieron borrar todos los datos del perfil: {err}")),
        };
        if let Some(id) = request_id {
            let payload = match &outcome {
                Ok(data) => json!({"type":"reply","id": id, "ok": true, "data": data}),
                Err(err) => json!({"type":"reply","id": id, "ok": false, "error": err}),
            };
            post_to_ui(&app, &payload);
        }
        push_data(&app, "history", "history");
        push_data(&app, "downloads", "downloads");
        push_data(&app, "stats", "stats");
        push_data(&app, "usage", "usage");
        if outcome.is_ok() {
            post_to_ui(&app, &json!({"type":"toast","kind":"success","message":"Caché, cookies e historial borrados."}));
        }
        Ok(())
    }));
    unsafe { p2.ClearBrowsingDataAll(&handler) }.map_err(|e| format!("No se pudo iniciar el borrado de datos: {e}"))?;
    Ok(json!(DEFERRED_REPLY))
}

fn is_local_host(host: &str) -> bool {
    let h = host.trim_end_matches('.').to_lowercase();
    if h.is_empty()
        || h == "localhost"
        || h == "::1"
        || h.starts_with("127.")
        || h.ends_with(".local")
        || h.ends_with(".localhost")
        || h.starts_with("192.168.")
        || h.starts_with("10.")
        || h.starts_with("169.254.")
        || !h.contains('.')
    {
        return true;
    }
    if let Some(rest) = h.strip_prefix("172.") {
        if let Some(second) = rest.split('.').next().and_then(|s| s.parse::<u8>().ok()) {
            if (16..=31).contains(&second) {
                return true;
            }
        }
    }
    false
}

/// Convierte `http://ejemplo.com/...` en `https://...`; devuelve None para hosts locales.
fn upgrade_http_to_https(uri: &str) -> Option<String> {
    let rest = uri.strip_prefix("http://")?;
    let host = url::host_of(uri);
    if is_local_host(&host) {
        return None;
    }
    Some(format!("https://{rest}"))
}

fn is_https_only_blocked(uri: &str) -> bool {
    uri.starts_with("http://") && upgrade_http_to_https(uri).is_some()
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
    if tab.internal || tab.sleeping {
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

/// Filtros que necesita `WebResourceRequested` según el estado actual.
///
/// Se registra un único patrón `*` (todos los contextos) cuando hay algo que
/// aplicar: DNT/GPC, Solo HTTPS o bloqueo de anuncios/rastreadores. Registrar un
/// patrón por dominio sería más selectivo, pero WebView2 cuesta ~10-25 ms por
/// llamada a `AddWebResourceRequestedFilter` (más de 2 s por vista con ~100
/// dominios), así que se prefiere una sola llamada y un callback Rust ligero
/// (sin reservas de memoria, cabeceras con cadenas estáticas y salida temprana
/// para lo que no es http/https). Si todo está desactivado no se registra nada
/// y las páginas cargan sin pasar por KAZE.
fn desired_request_filters(settings: &Settings) -> Vec<(String, COREWEBVIEW2_WEB_RESOURCE_CONTEXT)> {
    let needed = settings.dnt || settings.gpc || settings.https_only || settings.ad_block || settings.tracker_block;
    if needed {
        vec![("*".to_string(), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)]
    } else {
        Vec::new()
    }
}

fn add_filters_to_webview(webview: &ICoreWebView2, filters: &[(String, COREWEBVIEW2_WEB_RESOURCE_CONTEXT)]) {
    for (pat, ctx) in filters {
        let w = engine::wide(pat);
        unsafe {
            let _ = webview.AddWebResourceRequestedFilter(PCWSTR(w.as_ptr()), *ctx);
        }
    }
}

fn install_request_filters(app: &Rc<RefCell<App>>, webview: &ICoreWebView2) {
    let filters = {
        let mut a = app.borrow_mut();
        a.request_filters = desired_request_filters(&a.store.data.settings);
        a.request_filters.clone()
    };
    add_filters_to_webview(webview, &filters);
}

/// Reaplica los filtros a todas las vistas si cambió la privacidad o el bloqueo.
fn apply_request_filters(app: &Rc<RefCell<App>>) {
    let (old, desired, views) = {
        let mut a = app.borrow_mut();
        let desired = desired_request_filters(&a.store.data.settings);
        if a.request_filters == desired {
            return;
        }
        let old = std::mem::replace(&mut a.request_filters, desired.clone());
        let views: Vec<WebViewHandle> = a.views.values().cloned().collect();
        (old, desired, views)
    };
    for view in views {
        for (pat, ctx) in &old {
            let w = engine::wide(pat);
            unsafe {
                let _ = view.webview.RemoveWebResourceRequestedFilter(PCWSTR(w.as_ptr()), *ctx);
            }
        }
        add_filters_to_webview(&view.webview, &desired);
    }
}

fn create_content_view(
    app: &Rc<RefCell<App>>,
    tab_id: u64,
    url_to_load: &str,
    private: bool,
) -> Result<(), String> {
    let (env, parent) = {
        let mut a = app.borrow_mut();
        enforce_memory_limit(&mut a, tab_id);
        let env = a.env.clone();
        (env, a.content_hwnd)
    };
    debug_log(&format!("perf: create content view begin tab={tab_id}"));
    let view = engine::create_view(&env, parent, private)?;
    debug_log(&format!("perf: create content view end tab={tab_id}"));
    let webview = view.webview.clone();
    debug_log(&format!("view created tab={tab_id} private={private} url={url_to_load}"));

    // Sensible content settings: normal web context menu, devtools, autofill and
    // built-in password manager so signing in to websites works like a normal browser.
    unsafe {
        if let Ok(settings) = webview.Settings() {
            let _ = settings.SetAreDefaultContextMenusEnabled(true);
            let _ = settings.SetAreDevToolsEnabled(true);
            let _ = settings.SetIsStatusBarEnabled(false);
            let _ = settings.SetIsZoomControlEnabled(true);
            if let Ok(settings3) = settings.cast::<ICoreWebView2Settings3>() {
                let _ = settings3.SetAreBrowserAcceleratorKeysEnabled(false);
            }
            if let Ok(settings4) = settings.cast::<ICoreWebView2Settings4>() {
                let _ = settings4.SetIsPasswordAutosaveEnabled(true);
                let _ = settings4.SetIsGeneralAutofillEnabled(true);
            }
        }
    }
    let t_handlers = std::time::Instant::now();
    install_content_handlers(app, tab_id, &view, private)?;
    debug_log(&format!("perf: handlers installed tab={tab_id} ms={}", t_handlers.elapsed().as_millis()));
    let t_filters = std::time::Instant::now();
    install_request_filters(app, &webview);
    debug_log(&format!(
        "perf: request filters installed tab={tab_id} ms={} count={}",
        t_filters.elapsed().as_millis(),
        app.borrow().request_filters.len()
    ));
    // Las extensiones se inyectan en documentos futuros de esta vista; las pestañas
    // privadas quedan libres de extensiones para no filtrar su actividad.
    if !private {
        add_extension_script(app, tab_id, &webview);
    }

    {
        let mut a = app.borrow_mut();
        a.views.insert(tab_id, view);
        let container_w = (a.layout.w * a.window.scale_factor()).round().max(0.0) as i32;
        let container_h = (a.layout.h * a.window.scale_factor()).round().max(0.0) as i32;
        let bounds = RECT {
            left: 0,
            top: 0,
            right: container_w,
            bottom: container_h,
        };
        let tab = find_tab(&a, tab_id).cloned();
        if let Some(t) = find_tab_mut(&mut a, tab_id) {
            // A new controller has a fresh engine history; keep our own stack aligned.
            t.history = if t.url.is_empty() { Vec::new() } else { vec![t.url.clone()] };
            t.history_index = 0;
            t.can_go_back = false;
            t.can_go_forward = false;
            t.loading = true;
        }
        let visible = a.content_visible
            && a.active_tab == tab_id
            && tab.as_ref().map(|t| !t.internal && !t.sleeping).unwrap_or(false);
        if visible {
            place_content_container(&a, a.layout.x, a.layout.y, a.layout.w, a.layout.h, true);
        }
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
        apply_views(&mut a);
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
    let mut can_resume = windows::core::BOOL(0);
    let _ = unsafe { op.CanResume(&mut can_resume) };
    let raw_state = if st == COREWEBVIEW2_DOWNLOAD_STATE_COMPLETED {
        "completed"
    } else if st == COREWEBVIEW2_DOWNLOAD_STATE_INTERRUPTED {
        "interrupted"
    } else {
        "downloading"
    };
    let (downloads, chrome, completed_name) = {
        let mut a = app.borrow_mut();
        let mut completed_name = None;
        let mut final_state = raw_state.to_string();
        if let Some(d) = a.store.data.downloads.iter_mut().find(|d| d.id == id) {
            // Respeta la pausa pedida por el usuario: el motor sigue en DOWNLOADING.
            if raw_state == "downloading" && d.state == "paused" {
                final_state = "paused".to_string();
            }
            // Fallback: some tiny downloads finish so fast that WebView2 never delivers
            // StateChanged(COMPLETED). If the file already has all the bytes, finish it.
            if final_state == "downloading" && received > 0 && total > 0 && received >= total {
                if let Ok(meta) = std::fs::metadata(&d.path) {
                    if meta.len() >= total as u64 {
                        final_state = "completed".to_string();
                    }
                }
            }
            let was_completed = d.state == "completed";
            d.state = final_state.clone();
            d.received_bytes = received.max(0) as u64;
            d.total_bytes = total.max(0) as u64;
            d.can_resume = can_resume.as_bool();
            if final_state == "completed" && !was_completed {
                completed_name = Some(d.file_name.clone());
            }
        }
        let state_text = final_state.as_str();
        let keep_operation = state_text == "downloading" || state_text == "paused" || (state_text == "interrupted" && can_resume.as_bool());
        if !keep_operation {
            let _ = a.store.save();
            a.download_ops.remove(&id);
        }
        (a.store.data.downloads.clone(), a.chrome.webview.clone(), completed_name)
    };
    let state_text = downloads.iter().find(|d| d.id == id).map(|d| d.state.clone()).unwrap_or_else(|| raw_state.to_string());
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

/// JavaScript run inside a page just before its WebView2 view is released.
/// It captures only what is needed to put the tab back where it was: scroll
/// position, current media timestamp and non-password form values.
const SLEEP_CAPTURE_JS: &str = r#"(function(){
  try {
    var med = null;
    var ms = document.querySelectorAll('video,audio');
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      var src = m.currentSrc || m.src || '';
      if (src || m.currentTime > 0) {
        med = {src: src, time: Number(m.currentTime) || 0, paused: !!m.paused, muted: !!m.muted, volume: (typeof m.volume === 'number' ? Number(m.volume) : 1)};
        if (!m.paused && src) break;
      }
    }
    var fields = [];
    var els = document.querySelectorAll('input,textarea,select');
    for (var j = 0; j < els.length && fields.length < 60; j++) {
      var e = els[j];
      var type = (e.type || '').toLowerCase();
      if (type === 'password' || type === 'hidden' || type === 'file' || type === 'submit' || type === 'button' || type === 'reset') continue;
      if ('checked' in e && (type === 'checkbox' || type === 'radio')) {
        if (e.checked) fields.push({index: j, name: e.name || '', value: String(e.value || ''), checked: true});
        continue;
      }
      var v = e.value;
      if (v === undefined || v === null || v === '') continue;
      if (String(v).length > 2000) continue;
      fields.push({index: j, name: e.name || '', value: String(v), checked: false});
    }
    return {url: location.href, title: document.title, scroll_x: window.scrollX || 0, scroll_y: window.scrollY || 0, media: med, fields: fields};
  } catch (e) {
    return {scroll_x: 0, scroll_y: 0, media: null, fields: []};
  }
})()"#;

fn build_restore_script(resume_json: &str, fields_json: &str) -> String {
    format!(
        r#"(function(){{
  var r = {resume_json};
  var fields = {fields_json};
  function applyFields() {{
    try {{
      var els = document.querySelectorAll('input,textarea,select');
      (fields || []).forEach(function(f) {{
        var e = els[f.index];
        if (!e) return;
        var type = (e.type || '').toLowerCase();
        if (type === 'password' || type === 'hidden' || type === 'file') return;
        if (f.name && e.name && f.name !== e.name) return;
        if ('checked' in e && (type === 'checkbox' || type === 'radio')) {{ e.checked = !!f.checked; }}
        else if (e.value !== f.value) {{
          e.value = f.value;
          try {{ e.dispatchEvent(new Event('input', {{bubbles: true}})); e.dispatchEvent(new Event('change', {{bubbles: true}})); }} catch (err) {{}}
        }}
      }});
    }} catch (e) {{}}
  }}
  function applyScroll() {{
    try {{ window.scrollTo(r.scroll_x || 0, r.scroll_y || 0); }} catch (e) {{}}
  }}
  applyFields();
  applyScroll();
  setTimeout(applyScroll, 350);
  var mediaSets = 0;
  var timer = setInterval(function() {{
    if (!r.media_src && !((r.media_time || 0) > 0.5)) {{ if (mediaSets > 4) clearInterval(timer); mediaSets++; return; }}
    var list = document.querySelectorAll('video,audio');
    for (var i = 0; i < list.length; i++) {{
      var m = list[i];
      var src = m.currentSrc || m.src || '';
      var matches = !r.media_src || src === r.media_src || src.indexOf(r.media_src) === 0 || r.media_src.indexOf(src) === 0;
      if (!matches) continue;
      try {{
        if (mediaSets === 0) {{
          if (r.media_volume !== undefined && r.media_volume !== null) m.volume = Math.max(0, Math.min(1, r.media_volume));
          m.muted = !!r.media_muted;
        }}
        if ((r.media_time || 0) > 0.5 && (m.currentTime < 0.25 || Math.abs(m.currentTime - r.media_time) > 2.5)) m.currentTime = r.media_time;
        if (mediaSets === 0 && !r.media_paused) {{ var p = m.play(); if (p && p.catch) p.catch(function() {{}}); }}
        mediaSets++;
        if (mediaSets > 4) {{ clearInterval(timer); return; }}
      }} catch (e) {{}}
      return;
    }}
    mediaSets++;
    if (mediaSets > 36) clearInterval(timer);
  }}, 500);
}})()"#
    )
}

fn apply_resume_after_navigation(app: &Rc<RefCell<App>>, tab_id: u64, webview: &ICoreWebView2) {
    let (resume, fields) = {
        let mut a = app.borrow_mut();
        let taken = if let Some(t) = find_tab_mut(&mut a, tab_id) {
            (t.resume.take(), t.saved_fields.take())
        } else {
            (None, None)
        };
        if taken.0.is_some() {
            // El estado de reanudación ya se consumió: que no vuelva a guardarse en la sesión.
            a.save_session();
        }
        taken
    };
    let Some(resume) = resume else {
        return;
    };
    let resume_json = serde_json::to_string(&resume).unwrap_or_else(|_| "{}".into());
    let fields_json = fields.map(|v| v.to_string()).unwrap_or_else(|| "[]".into());
    let script = build_restore_script(&resume_json, &fields_json);
    debug_log(&format!(
        "restore tab={tab_id} scroll={} media_time={:.2} paused={}",
        resume.scroll_y, resume.media_time, resume.media_paused
    ));
    engine::execute_script(webview, &script);
    // Refleja en la UI que el estado de reanudación ya se consumió.
    push_tabs(app);
}

fn resume_from_capture(capture: &Option<Value>) -> (Option<ResumeState>, Option<Value>) {
    let Some(v) = capture else {
        return (None, None);
    };
    let mut r = ResumeState {
        scroll_x: v.get("scroll_x").and_then(|x| x.as_f64()).unwrap_or(0.0),
        scroll_y: v.get("scroll_y").and_then(|x| x.as_f64()).unwrap_or(0.0),
        captured_at: now_ms(),
        ..Default::default()
    };
    if let Some(m) = v.get("media").filter(|m| m.is_object()) {
        r.media_src = m.get("src").and_then(|x| x.as_str()).unwrap_or("").to_string();
        r.media_time = m.get("time").and_then(|x| x.as_f64()).unwrap_or(0.0);
        r.media_paused = m.get("paused").and_then(|x| x.as_bool()).unwrap_or(true);
        r.media_muted = m.get("muted").and_then(|x| x.as_bool()).unwrap_or(false);
        r.media_volume = m.get("volume").and_then(|x| x.as_f64()).unwrap_or(1.0);
    }
    let fields = v.get("fields").cloned().filter(|f| f.as_array().map(|a| !a.is_empty()).unwrap_or(false));
    (Some(r), fields)
}

/// Finish putting a tab to sleep. Runs on the event loop (never inside a
/// WebView2 callback) because it closes the content controller.
pub fn finish_sleep(app: &Rc<RefCell<App>>, tab_id: u64, reply_to: Option<u64>, capture: Option<Value>) {
    let pending = {
        let mut a = app.borrow_mut();
        a.sleep_pending.remove(&tab_id)
    };
    if pending.is_none() {
        debug_log(&format!("finish_sleep ignored (no pending) tab={tab_id}"));
        return;
    }
    let exists = {
        let mut a = app.borrow_mut();
        let exists = a.tabs.iter().any(|t| t.id == tab_id);
        if exists {
            let (resume, fields) = resume_from_capture(&capture);
            if let Some(t) = find_tab_mut(&mut a, tab_id) {
                if let Some(r) = resume {
                    t.resume = Some(r);
                }
                if fields.is_some() {
                    t.saved_fields = fields;
                }
                t.sleeping = true;
                t.loading = false;
                t.error = None;
                t.memory_bytes = 0;
            }
            close_view(&mut a, tab_id);
            let _ = a.store.save();
        }
        a.save_session();
        exists
    };
    let payload = if exists {
        json!({"type":"reply","id": reply_to.unwrap_or(0), "ok": true, "data": {"sleeping": true, "id": tab_id}})
    } else {
        json!({"type":"reply","id": reply_to.unwrap_or(0), "ok": false, "error": "Pestaña no encontrada"})
    };
    if let Some(id) = reply_to {
        let mut p = payload;
        p["id"] = json!(id);
        post_to_ui(app, &p);
    }
    push_tabs(app);
    debug_log(&format!("tab slept tab={tab_id} exists={exists}"));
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
                                    // Solo HTTPS: las navegaciones principales http:// se cancelan y
                                    // se reenvían como https:// (los hosts locales quedan exentos).
                                    let https_only = app.borrow().store.data.settings.https_only;
                                    if https_only {
                                        if let Some(upgraded) = upgrade_http_to_https(&uri) {
                                            let _ = args.SetCancel(true);
                                            let proxy = { app.borrow().proxy.clone() };
                                            debug_log(&format!("https_only upgrade tab={tab_id} {uri} -> {upgraded}"));
                                            let _ = proxy.send_event(AppEvent::NavigateUrl { tab_id, url: upgraded });
                                            return Ok(());
                                        }
                                    }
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
                        app.borrow_mut().filter_hits += 1;
                        // Solo se leen los valores necesarios: nada de clonar listas
                        // de ajustes en cada petición (el filtro corre en todas).
                        let (ad_block, tracker_block, dnt, gpc, https_only) = {
                            let a = app.borrow();
                            let s = &a.store.data.settings;
                            (s.ad_block, s.tracker_block, s.dnt, s.gpc, s.https_only)
                        };
                        let request = args.Request()?;

                        // Cabeceras de privacidad: no necesitan leer la URI.
                        if dnt || gpc {
                            if let Ok(headers) = request.Headers() {
                                if dnt {
                                    let _ = headers.SetHeader(w!("DNT"), w!("1"));
                                }
                                if gpc {
                                    let _ = headers.SetHeader(w!("Sec-GPC"), w!("1"));
                                }
                            }
                        }
                        if !(https_only || ad_block || tracker_block) {
                            return Ok(());
                        }
                        let mut uri = PWSTR::null();
                        request.Uri(&mut uri)?;
                        let uri = engine::pwstr_to_string(uri);
                        if !(uri.starts_with("http://") || uri.starts_with("https://")) {
                            return Ok(());
                        }

                        // Solo HTTPS: bloquea subrecursos http:// (imágenes, scripts, XHR…)
                        // que intenten romper la conexión cifrada. Los hosts locales quedan exentos.
                        if https_only && is_https_only_blocked(&uri) {
                            let env = { app.borrow().env.clone() };
                            let response = env.CreateWebResourceResponse(
                                None,
                                403,
                                w!("Blocked by KAZE HTTPS-only"),
                                w!("Content-Type: text/plain"),
                            )?;
                            args.SetResponse(&response)?;
                            return Ok(());
                        }

                        if !(ad_block || tracker_block) {
                            return Ok(());
                        }
                        let host = url::host_of(&uri);
                        let kind = {
                            let a = app.borrow();
                            let s = &a.store.data.settings;
                            let page_host = find_tab(&a, tab_id).map(|t| url::host_of(&t.url)).unwrap_or_default();
                            // Site exceptions are written as the website's own domain, e.g. "ejemplo.com".
                            if s.site_exceptions.iter().any(|e| blocklist::matches_domain(&page_host, e)) {
                                None
                            } else {
                                blocklist::classify(&host, ad_block, tracker_block, &s.blocklist_extra, &[])
                            }
                        };
                        if let Some(kind) = kind {
                            let env = { app.borrow().env.clone() };
                            let response = env.CreateWebResourceResponse(
                                None,
                                403,
                                w!("Blocked by KAZE"),
                                w!("Content-Type: text/plain"),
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
                            // Mantiene la sesión en memoria al seguir enlaces o cargar páginas;
                            // el disco se actualiza en el siguiente tic (guardado diferido).
                            a.touch_session();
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
                        // Re-apply page-level boosts, custom CSS and any pending sleep
                        // resume state after navigation.
                        if success {
                            if let Some(webview) = view {
                                let (filter, custom_css) = {
                                    let a = app.borrow();
                                    (
                                        page_filter_value(&a.store.data.settings, a.light_mute),
                                        a.store.data.settings.custom_css.clone(),
                                    )
                                };
                                if !filter.is_empty() {
                                    apply_filter_to_webview(&webview, &filter);
                                }
                                if !custom_css.trim().is_empty() {
                                    let css = serde_json::to_string(&custom_css).unwrap_or_else(|_| "\"\"".into());
                                    let js = format!("(function(){{try{{var s=document.createElement('style');s.setAttribute('data-kaze-user-css','1');s.textContent={css};document.documentElement.appendChild(s);}}catch(e){{}}}})()");
                                    engine::execute_script(&webview, &js);
                                }
                                apply_resume_after_navigation(&app, tab_id, &webview);
                            }
                        }
                        Ok(())
                    })),
                    &mut token,
                )
                .map_err(|e| e.to_string())?;
        }
    }

    // NewWindowRequested → KAZE tab for normal links; real WebView2 popup when the
    // page asks for one with window features (OAuth / "Sign in with..." windows need
    // window.opener to stay alive).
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
                                let mut wants_popup = false;
                                if let Ok(features) = args.WindowFeatures() {
                                    let mut has_size = windows::core::BOOL(0);
                                    let mut w = 0u32;
                                    let mut h = 0u32;
                                    if features.HasSize(&mut has_size).is_ok() && has_size.as_bool() {
                                        wants_popup = true;
                                    }
                                    if features.Width(&mut w).is_ok() && w > 0 {
                                        wants_popup = true;
                                    }
                                    if features.Height(&mut h).is_ok() && h > 0 {
                                        wants_popup = true;
                                    }
                                }
                                debug_log(&format!("NewWindowRequested tab={tab_id} uri={uri} private={private} popup={wants_popup}"));
                                if !wants_popup {
                                    let _ = args.SetHandled(true);
                                    let _ = proxy.send_event(AppEvent::NewTab {
                                        url: uri,
                                        private,
                                        activate: true,
                                    });
                                }
                                // For popups we deliberately leave Handled=false so WebView2 opens
                                // its own window keeping window.opener and the OAuth flow intact.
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
                        // Las descargas de pestañas privadas no se guardan en la lista
                        // persistente de Descargas (igual que el resto de su actividad).
                        let is_private = {
                            let a = app.borrow();
                            find_tab(&a, tab_id).map(|t| t.private).unwrap_or(false)
                        };
                        if is_private {
                            debug_log(&format!("DownloadStarting private tab={tab_id} uri={uri}"));
                            post_to_ui(&app, &json!({"type":"toast","kind":"info","message":"Descarga iniciada en una pestaña privada: no se guarda en la lista de descargas."}));
                            return Ok(());
                        }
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
                                    can_resume: false,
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
            "imports" => serde_json::to_value(&a.store.data.imports).unwrap_or(Value::Null),
            "extensions" => extensions_public(&a.store.data.installed_extensions),
            "usage" => serde_json::to_value(&a.store.data.usage).unwrap_or(Value::Null),
            "pinned_sites" => serde_json::to_value(&a.store.data.pinned_sites).unwrap_or(Value::Null),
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
            sleeping: false,
            memory_bytes: 0,
            resume: None,
            saved_fields: None,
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
            // Clicking a sleeping tab wakes it up.
            if t.sleeping {
                t.sleeping = false;
                t.loading = !t.internal;
            }
            if !t.internal && !has_view && !t.sleeping {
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

fn wake_tab(app: &Rc<RefCell<App>>, id: u64) -> Result<(), String> {
    let (found, internal, was_sleeping) = {
        let a = app.borrow();
        match find_tab(&a, id) {
            Some(t) => (true, t.internal, t.sleeping),
            None => (false, false, false),
        }
    };
    if !found {
        return Err("Pestaña no encontrada".into());
    }
    if internal {
        return Ok(());
    }
    if was_sleeping {
        {
            let mut a = app.borrow_mut();
            if let Some(t) = find_tab_mut(&mut a, id) {
                t.sleeping = false;
                t.loading = true;
                t.error = None;
                t.memory_bytes = 0;
                t.last_active = now_ms();
            }
            a.active_tab = id;
            let title = find_tab(&a, id).map(|t| t.title.clone()).unwrap_or_else(|| "KAZE".into());
            let _ = a.window.set_title(&format!("{title} · KAZE"));
            a.save_session();
        }
        schedule_sync(app);
        push_tabs(app);
    }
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
                        sleeping: false,
                        memory_bytes: 0,
                        resume: None,
                        saved_fields: None,
                    });
                    a.active_tab = new_id;
                } else {
                    a.active_tab = a.tabs[idx.min(a.tabs.len() - 1)].id;
                    let new_active = a.active_tab;
                    let has_view = a.views.contains_key(&new_active);
                    if let Some(t) = find_tab_mut(&mut a, new_active) {
                        if !t.internal && !has_view && !t.sleeping {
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

/// Cierra varias pestañas de una vez (nunca la pestaña activa) conservando el
/// historial de deshacer. Devuelve cuántas se cerraron.
fn close_tabs_bulk(app: &Rc<RefCell<App>>, ids: &[u64]) -> usize {
    if ids.is_empty() {
        return 0;
    }
    let closed = {
        let mut a = app.borrow_mut();
        let active = a.active_tab;
        let tabs = std::mem::take(&mut a.tabs);
        let mut kept: Vec<Tab> = Vec::with_capacity(tabs.len());
        let mut closed = 0usize;
        for tab in tabs {
            if tab.id != active && ids.contains(&tab.id) {
                close_view(&mut a, tab.id);
                if !tab.private {
                    a.closed_tabs.push(tab);
                    if a.closed_tabs.len() > MAX_CLOSED_TABS {
                        a.closed_tabs.remove(0);
                    }
                }
                closed += 1;
            } else {
                kept.push(tab);
            }
        }
        a.tabs = kept;
        a.save_session();
        closed
    };
    if closed > 0 {
        schedule_sync(app);
        push_tabs(app);
    }
    closed
}

/// Navegación diferida desde un callback (p. ej. actualización a HTTPS): reutiliza
/// la vista existente sin recrearla y conserva su historial.
pub fn navigate_tab_deferred(app: &Rc<RefCell<App>>, tab_id: u64, url: &str) -> Result<(), String> {
    let view = {
        let a = app.borrow();
        a.views.get(&tab_id).map(|v| v.webview.clone())
    };
    if let Some(webview) = view {
        {
            let mut a = app.borrow_mut();
            if let Some(t) = find_tab_mut(&mut a, tab_id) {
                t.url = url.to_string();
                t.internal = url::is_internal(url);
                t.loading = true;
                t.error = None;
                t.history = vec![url.to_string()];
                t.history_index = 0;
            }
            a.save_session();
        }
        engine::navigate(&webview, url)?;
        push_tabs(app);
        Ok(())
    } else {
        navigate_tab(app, url, Some(tab_id))
    }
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
            // Navegar explícitamente a una dirección saca la pestaña del modo Sleep.
            t.sleeping = false;
            t.resume = None;
            t.saved_fields = None;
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

/// CSS filter applied to web pages for Light Mute + Eye Support.
fn page_filter_value(settings: &Settings, light_mute: bool) -> String {
    let mut parts: Vec<String> = Vec::new();
    let mut brightness = settings.eye_brightness.clamp(50, 130) as f64 / 100.0;
    let contrast = settings.eye_contrast.clamp(80, 130) as f64 / 100.0;
    if light_mute {
        brightness *= 0.8;
    }
    if (brightness - 1.0).abs() > 0.001 || light_mute {
        parts.push(format!("brightness({brightness:.2})"));
    }
    if (contrast - 1.0).abs() > 0.001 {
        parts.push(format!("contrast({contrast:.2})"));
    }
    match settings.eye_tint.as_str() {
        "warm" => parts.push("sepia(0.38)".into()),
        "gray" => parts.push("grayscale(1)".into()),
        "night" => {
            parts.push("sepia(0.20)".into());
            parts.push("hue-rotate(165deg)".into());
        }
        _ => {}
    }
    if light_mute {
        parts.push("saturate(0.88)".into());
    }
    parts.join(" ")
}

fn apply_filter_to_webview(webview: &ICoreWebView2, filter: &str) {
    let lit = serde_json::to_string(filter).unwrap_or_else(|_| "\"\"".into());
    let js = format!("try{{document.documentElement.style.filter={lit}}}catch(e){{}}");
    engine::execute_script(webview, &js);
}

fn apply_page_eye_all(app: &Rc<RefCell<App>>) {
    let (filter, views) = {
        let a = app.borrow();
        (
            page_filter_value(&a.store.data.settings, a.light_mute),
            a.views.values().map(|v| v.webview.clone()).collect::<Vec<_>>(),
        )
    };
    for webview in views {
        apply_filter_to_webview(&webview, &filter);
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
            debug_log("perf: ui ready");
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
            if action == "reload" {
                let active = { app.borrow().active_tab };
                let sleeping = {
                    let a = app.borrow();
                    find_tab(&a, active).map(|t| t.sleeping).unwrap_or(false)
                };
                if sleeping {
                    wake_tab(app, active)?;
                    return Ok(json!(true));
                }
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
        "tab_new_many" => {
            // Enlaces soltados sobre la barra de pestañas (desde otra pestaña, navegador o app).
            let urls: Vec<String> = args
                .get("urls")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|u| u.as_str().map(|s| s.trim().to_string()))
                        .filter(|s| !s.is_empty())
                        .take(24)
                        .collect()
                })
                .unwrap_or_default();
            if urls.is_empty() {
                return Err("No hay enlaces que abrir".into());
            }
            let private = args.get("private").and_then(|v| v.as_bool()).unwrap_or(false);
            let activate = args.get("activate").and_then(|v| v.as_bool()).unwrap_or(true);
            let workspace = args.get("workspace").and_then(|v| v.as_str()).map(|s| s.to_string());
            let mut ids: Vec<u64> = Vec::new();
            let total = urls.len();
            for (i, raw) in urls.iter().enumerate() {
                let should_activate = activate && i + 1 == total;
                match open_tab(app, raw, should_activate, private, workspace.clone()) {
                    Ok(id) => ids.push(id),
                    Err(err) => return Err(format!("No se pudo abrir «{raw}»: {err}")),
                }
            }
            if activate {
                schedule_sync(app);
            }
            Ok(json!({"ids": ids, "count": ids.len()}))
        }
        "tab_close" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            close_tab(app, id)?;
            Ok(json!(true))
        }
        "tab_close_others" => {
            let ids: Vec<u64> = {
                let a = app.borrow();
                let active = a.active_tab;
                a.tabs
                    .iter()
                    .filter(|t| t.id != active && t.workspace == a.active_workspace && !t.pinned)
                    .map(|t| t.id)
                    .collect()
            };
            let closed = close_tabs_bulk(app, &ids);
            Ok(json!({"closed": closed}))
        }
        "tab_close_right" => {
            let ids: Vec<u64> = {
                let a = app.borrow();
                let active = a.active_tab;
                let ws = a.active_workspace.clone();
                match a.tabs.iter().position(|t| t.id == active) {
                    Some(idx) => a
                        .tabs
                        .iter()
                        .skip(idx + 1)
                        .filter(|t| t.workspace == ws && !t.pinned)
                        .map(|t| t.id)
                        .collect(),
                    None => Vec::new(),
                }
            };
            let closed = close_tabs_bulk(app, &ids);
            Ok(json!({"closed": closed}))
        }
        "tab_close_duplicates" => {
            let ids: Vec<u64> = {
                let a = app.borrow();
                let active = a.active_tab;
                let ws = a.active_workspace.clone();
                let norm = |u: &str| u.trim().trim_end_matches('/').to_string();
                let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
                for t in a.tabs.iter().filter(|t| t.workspace == ws) {
                    if t.pinned || t.id == active {
                        seen.insert(norm(&t.url));
                    }
                }
                let mut ids = Vec::new();
                for t in a.tabs.iter().filter(|t| t.workspace == ws) {
                    if t.id == active || t.pinned || url::is_internal(&t.url) {
                        continue;
                    }
                    if !seen.insert(norm(&t.url)) {
                        ids.push(t.id);
                    }
                }
                ids
            };
            let closed = close_tabs_bulk(app, &ids);
            Ok(json!({"closed": closed}))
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
        "tab_sleep" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            let (exists, internal, private, sleeping, has_view, webview) = {
                let a = app.borrow();
                match find_tab(&a, id) {
                    Some(t) => (
                        true,
                        t.internal,
                        t.private,
                        t.sleeping,
                        a.views.contains_key(&id),
                        a.views.get(&id).map(|v| v.webview.clone()),
                    ),
                    None => (false, false, false, false, false, None),
                }
            };
            if !exists {
                return Err("Pestaña no encontrada".into());
            }
            if internal {
                return Err("Las páginas internas de KAZE no tienen vista WebView2 que dormir".into());
            }
            if private {
                return Err("Las pestañas privadas no se duermen: ciérralas para descartar sus datos".into());
            }
            if sleeping {
                return Ok(json!({"sleeping": true, "id": id}));
            }
            if !has_view || webview.is_none() {
                {
                    let mut a = app.borrow_mut();
                    if let Some(t) = find_tab_mut(&mut a, id) {
                        t.sleeping = true;
                        t.loading = false;
                        t.memory_bytes = 0;
                    }
                    a.save_session();
                }
                push_tabs(app);
                return Ok(json!({"sleeping": true, "id": id}));
            }
            let webview = webview.unwrap();
            {
                let mut a = app.borrow_mut();
                a.sleep_pending.insert(id, request_id);
            }
            let proxy = { app.borrow().proxy.clone() };
            engine::execute_script_async(&webview, SLEEP_CAPTURE_JS, move |outcome| {
                let capture = outcome.ok().and_then(|raw| serde_json::from_str::<Value>(&raw).ok());
                let _ = proxy.send_event(AppEvent::FinishSleep {
                    tab_id: id,
                    reply_to: request_id,
                    capture,
                });
            });
            // Si la página está tan ocupada que no responde al script, dormimos igualmente
            // (conservando URL y título) en lugar de dejar la petición colgada.
            let fallback_proxy = { app.borrow().proxy.clone() };
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(3500));
                let _ = fallback_proxy.send_event(AppEvent::FinishSleep {
                    tab_id: id,
                    reply_to: request_id,
                    capture: None,
                });
            });
            Ok(json!(DEFERRED_REPLY))
        }
        "tab_wake" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or_else(|| app.borrow().active_tab);
            wake_tab(app, id)?;
            Ok(json!({"sleeping": false, "id": id}))
        }
        "tab_memory" => request_tab_memory(app, request_id),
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
                a.store.data.downloads.retain(|d| matches!(d.state.as_str(), "downloading" | "paused"));
                let _ = a.store.save();
            }
            push_data(app, "downloads", "downloads");
            Ok(json!(true))
        }
        "download_action" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            let action = args.get("action").and_then(|v| v.as_str()).unwrap_or("");
            let op = {
                let a = app.borrow();
                a.download_ops.get(&id).cloned()
            }
            .ok_or_else(|| "La descarga ya no está activa".to_string())?;
            match action {
                "pause" => {
                    unsafe { op.Pause() }.map_err(|e| format!("No se pudo pausar la descarga: {e}"))?;
                    let mut a = app.borrow_mut();
                    if let Some(d) = a.store.data.downloads.iter_mut().find(|d| d.id == id) {
                        d.state = "paused".into();
                    }
                    let _ = a.store.save();
                }
                "resume" => {
                    unsafe { op.Resume() }.map_err(|e| format!("No se pudo reanudar la descarga: {e}"))?;
                    let mut a = app.borrow_mut();
                    if let Some(d) = a.store.data.downloads.iter_mut().find(|d| d.id == id) {
                        d.state = "downloading".into();
                    }
                    let _ = a.store.save();
                }
                "cancel" => {
                    unsafe { op.Cancel() }.map_err(|e| format!("No se pudo cancelar la descarga: {e}"))?;
                }
                _ => return Err("Acción de descarga desconocida".into()),
            }
            sync_download_state(app, id, &op);
            Ok(json!({"ok": true}))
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
                        sleeping: false,
                        memory_bytes: 0,
                        resume: None,
                        saved_fields: None,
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
            if key.starts_with("eye_") {
                apply_page_eye_all(app);
            }
            if matches!(key, "ad_block" | "tracker_block" | "dnt" | "gpc" | "https_only" | "blocklist_extra") {
                apply_request_filters(app);
            }
            push_data(app, "settings", "settings");
            let micro_now = { micro::catalog_json(&app.borrow().store.data.settings) };
            post_to_ui(app, &json!({"type":"micro_functions","micro_functions": micro_now}));
            Ok(json!(true))
        }
        "settings_reset" => {
            {
                let mut a = app.borrow_mut();
                a.store.data.settings = Settings::default();
                let _ = a.store.save();
            }
            set_all_muted(app, false);
            apply_page_eye_all(app);
            apply_request_filters(app);
            push_data(app, "settings", "settings");
            post_to_ui(app, &json!({"type":"settings_reset"}));
            let micro_now = { micro::catalog_json(&app.borrow().store.data.settings) };
            post_to_ui(app, &json!({"type":"micro_functions","micro_functions": micro_now}));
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
            apply_page_eye_all(app);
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
            let registered = register_browser();
            open_with_shell("ms-settings:defaultapps")?;
            Ok(json!({"registered": registered.is_ok(), "detail": registered.err().unwrap_or_default()}))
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
        "debug_counters" => {
            let a = app.borrow();
            Ok(json!({
                "filter_hits": a.filter_hits,
                "filters": a.request_filters.len(),
                "views": a.views.len(),
            }))
        }
        "pin_site_add" => {
            let raw_url = args.get("url").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            let title = args.get("title").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            if !(raw_url.starts_with("http://") || raw_url.starts_with("https://")) {
                return Err("Solo se pueden anclar direcciones http:// o https://".into());
            }
            let (site, list) = {
                let mut a = app.borrow_mut();
                let now = now_ms();
                let site = if let Some(pos) = a.store.data.pinned_sites.iter().position(|p| p.url == raw_url) {
                    let s = &mut a.store.data.pinned_sites[pos];
                    if !title.is_empty() {
                        s.title = title.clone();
                    }
                    s.clone()
                } else {
                    let id = a.store.data.alloc_id();
                    let s = PinnedSite {
                        id,
                        title: if title.is_empty() { url::host_of(&raw_url) } else { title },
                        url: raw_url.clone(),
                        created_at: now,
                    };
                    a.store.data.pinned_sites.push(s.clone());
                    if a.store.data.pinned_sites.len() > 60 {
                        a.store.data.pinned_sites.remove(0);
                    }
                    s
                };
                let _ = a.store.save();
                (site, a.store.data.pinned_sites.clone())
            };
            post_to_ui(app, &json!({"type": "pinned_sites", "pinned_sites": list}));
            Ok(json!(site))
        }
        "pin_site_remove" => {
            let id = args.get("id").and_then(|v| v.as_u64()).unwrap_or(0);
            let list = {
                let mut a = app.borrow_mut();
                a.store.data.pinned_sites.retain(|p| p.id != id);
                let _ = a.store.save();
                a.store.data.pinned_sites.clone()
            };
            post_to_ui(app, &json!({"type": "pinned_sites", "pinned_sites": list}));
            Ok(json!(true))
        }
        "usage_list" => {
            let usage = { app.borrow().store.data.usage.clone() };
            Ok(json!(usage))
        }
        "usage_reset" => {
            let usage = {
                let mut a = app.borrow_mut();
                a.store.data.usage = UsageStats::default();
                let _ = a.store.save();
                a.store.data.usage.clone()
            };
            post_to_ui(app, &json!({"type": "usage", "usage": usage}));
            Ok(json!(usage))
        }
        "micro_list" => {
            let catalog = { micro::catalog_json(&app.borrow().store.data.settings) };
            Ok(catalog)
        }
        "micro_set" => {
            let micro_id = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let enabled = args
                .get("enabled")
                .and_then(|v| v.as_bool())
                .ok_or_else(|| "Falta el estado del interruptor".to_string())?;
            let catalog = {
                let mut a = app.borrow_mut();
                micro::apply_toggle(&mut a.store.data.settings, micro_id, enabled)?;
                let _ = a.store.save();
                micro::catalog_json(&a.store.data.settings)
            };
            push_data(app, "settings", "settings");
            post_to_ui(app, &json!({"type":"micro_functions","micro_functions": catalog.clone()}));
            Ok(catalog)
        }
        "extensions_list" => {
            let list = { extensions_public(&app.borrow().store.data.installed_extensions) };
            Ok(json!({"extensions": list}))
        }
        "extension_install" => {
            let input = args.get("input").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
            if input.is_empty() {
                return Err("Escribe un ID de Chrome Web Store, una URL .crx/.zip o una ruta local".into());
            }
            let origin = match request_id {
                Some(id) => format!("manual|{id}"),
                None => "manual".to_string(),
            };
            spawn_extension_install(app, origin, input);
            Ok(json!(DEFERRED_REPLY))
        }
        "extension_toggle" => {
            let eid = args.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let enabled = args
                .get("enabled")
                .and_then(|v| v.as_bool())
                .ok_or_else(|| "Falta el estado de la extensión".to_string())?;
            let found = {
                let mut a = app.borrow_mut();
                let found = if let Some(ext) = a.store.data.installed_extensions.iter_mut().find(|e| e.id == eid) {
                    ext.enabled = enabled;
                    true
                } else {
                    false
                };
                if found {
                    let _ = a.store.save();
                }
                found
            };
            if !found {
                return Err("Extensión no encontrada".into());
            }
            refresh_extension_runtime(app);
            push_extensions(app);
            Ok(json!({"id": eid, "enabled": enabled}))
        }
        "extension_remove" => {
            let eid = args.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let removed = {
                let mut a = app.borrow_mut();
                let before = a.store.data.installed_extensions.len();
                a.store.data.installed_extensions.retain(|e| e.id != eid);
                let removed = a.store.data.installed_extensions.len() != before;
                if removed {
                    let _ = a.store.save();
                }
                removed
            };
            if !removed {
                return Err("Extensión no encontrada".into());
            }
            refresh_extension_runtime(app);
            push_extensions(app);
            Ok(json!({"id": eid, "removed": true}))
        }
        "extension_popup" => {
            let eid = args.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let (name, title, html) = {
                let a = app.borrow();
                let ext = a
                    .store
                    .data
                    .installed_extensions
                    .iter()
                    .find(|e| e.id == eid)
                    .ok_or_else(|| "Extensión no encontrada".to_string())?;
                if !ext.enabled {
                    return Err("Activa la extensión para abrir su popup".into());
                }
                let html = ext
                    .popup
                    .clone()
                    .ok_or_else(|| "Esta extensión no declara un popup".to_string())?;
                let title = if ext.action_title.trim().is_empty() { ext.name.clone() } else { ext.action_title.clone() };
                (ext.name.clone(), title, html)
            };
            Ok(json!({"id": eid, "name": name, "title": title, "html": html}))
        }
        "import_scan" => {
            let browsers = import::scan_browsers();
            Ok(json!({
                "browsers": browsers,
                "sqlite": sqlite::available(),
                "count": browsers.len(),
            }))
        }
        "import_run" => {
            let profile_id = args.get("profile").and_then(|v| v.as_str()).unwrap_or("");
            let opts = import::ImportOptions {
                history: args.get("history").and_then(|v| v.as_bool()).unwrap_or(true),
                bookmarks: args.get("bookmarks").and_then(|v| v.as_bool()).unwrap_or(true),
                extensions: args.get("extensions").and_then(|v| v.as_bool()).unwrap_or(true),
            };
            let profile = import::scan_browsers()
                .into_iter()
                .find(|p| p.id == profile_id)
                .ok_or_else(|| "Ese perfil ya no está disponible. Vuelve a analizar los navegadores.".to_string())?;
            let now = now_ms();
            let (record, queued): (ImportRecord, Vec<String>) = {
                let mut a = app.borrow_mut();
                let outcome = import::run_import(&mut a.store.data, &profile, &opts, now);
                let rid = a.store.data.alloc_id();
                let mut record = ImportRecord {
                    id: rid,
                    browser: profile.label.clone(),
                    profile: profile.profile.clone(),
                    bookmarks: outcome.bookmarks_added,
                    history: outcome.history_added,
                    extensions_ok: 0,
                    extensions_queued: 0,
                    extensions_failed: 0,
                    imported_at: now,
                    notes: outcome.notes.clone(),
                };
                for cand in &outcome.local_exts {
                    if let Some(local) = &cand.local {
                        match extensions::load_from_path(local, None, "import", now) {
                            Ok(ext) => {
                                upsert_extension(&mut a.store.data, ext);
                                record.extensions_ok += 1;
                            }
                            Err(err) => {
                                record.extensions_failed += 1;
                                record.notes.push(format!("{}: {err}", cand.name));
                            }
                        }
                    }
                }
                let mut queued: Vec<String> = Vec::new();
                for cand in &outcome.store_exts {
                    if let Some(store_id) = &cand.store_id {
                        if a.store.data.installed_extensions.iter().any(|e| &e.id == store_id) {
                            record.notes.push(format!("{} ya estaba instalada en KAZE", cand.name));
                            continue;
                        }
                        if !queued.contains(store_id) {
                            queued.push(store_id.clone());
                        }
                    }
                }
                record.extensions_queued = queued.len() as u32;
                if outcome.skipped_exts > 0 {
                    record.notes.push(format!(
                        "{} extensión(es) omitida(s): sin paquete local o de una tienda no compatible",
                        outcome.skipped_exts
                    ));
                }
                a.store.data.imports.insert(0, record.clone());
                let _ = a.store.save();
                (record, queued)
            };
            let record_id = record.id;
            if record.extensions_ok > 0 {
                refresh_extension_runtime(app);
                push_extensions(app);
            }
            let queued_count = queued.len();
            for store_id in queued {
                spawn_extension_install(app, format!("import|{record_id}"), store_id);
            }
            push_data(app, "bookmarks", "bookmarks");
            push_data(app, "history", "history");
            push_data(app, "imports", "imports");
            push_data(app, "stats", "stats");
            Ok(json!({"record": record, "queued": queued_count}))
        }
        "clear_browsing_data" => clear_browsing_data_async(app, request_id),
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

/// Registra KAZE en HKCU como navegador disponible para Windows (para que aparezca
/// en Configuración → Aplicaciones predeterminadas). Windows siempre exige que el
/// usuario confirme allí la elección; esto no cambia las asociaciones a la fuerza.
fn register_browser() -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_s = exe.to_string_lossy().to_string();
    let icon = format!("{exe_s},0");
    let command = format!("\"{exe_s}\"");
    let base = r"HKCU\Software\Clients\StartMenuInternet\KAZE";
    let cap = format!(r"{base}\Capabilities");
    let mut entries: Vec<(String, Option<&str>, String)> = vec![
        (base.to_string(), None, "KAZE".into()),
        (format!(r"{base}\DefaultIcon"), None, icon.clone()),
        (format!(r"{base}\shell\open\command"), None, command.clone()),
        (cap.clone(), Some("ApplicationName"), "KAZE".into()),
        (cap.clone(), Some("ApplicationDescription"), "KAZE - navegador ligero y sereno".into()),
        (cap.clone(), Some("ApplicationIcon"), icon),
        (format!(r"{cap}\URLAssociations"), Some("http"), "KAZE".into()),
        (format!(r"{cap}\URLAssociations"), Some("https"), "KAZE".into()),
        (r"HKCU\Software\RegisteredApplications".to_string(), Some("KAZE"), r"Software\Clients\StartMenuInternet\KAZE\Capabilities".into()),
        (r"HKCU\Software\Classes\KAZE".to_string(), None, "KAZE Document".into()),
        (r"HKCU\Software\Classes\KAZE\shell\open\command".to_string(), None, command),
    ];
    // Also advertise .htm/.html in the "open with" list without stealing associations.
    entries.push((format!(r"{cap}\FileAssociations"), Some(".htm"), "KAZE".into()));
    entries.push((format!(r"{cap}\FileAssociations"), Some(".html"), "KAZE".into()));
    for (key, name, value) in entries {
        let mut cmd = std::process::Command::new("reg.exe");
        cmd.arg("add").arg(&key);
        match name {
            Some(n) => { cmd.arg("/v").arg(n); }
            None => { cmd.arg("/ve"); }
        }
        cmd.arg("/t").arg("REG_SZ").arg("/d").arg(&value).arg("/f");
        cmd.creation_flags(CREATE_NO_WINDOW);
        let out = cmd.output().map_err(|e| format!("No se pudo ejecutar reg.exe: {e}"))?;
        if !out.status.success() {
            return Err(format!("No se pudo registrar KAZE en el Registro de Windows ({key})"));
        }
    }
    Ok(())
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


