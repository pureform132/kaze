#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod app;
mod blocklist;
mod engine;
mod extensions;
mod import;
mod micro;
mod sqlite;
mod state;
mod url;

use app::App;
use state::{InstalledExtension, ProfileStore};
use std::cell::RefCell;
use std::path::PathBuf;
use std::rc::Rc;
use tao::dpi::LogicalSize;
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoop, EventLoopBuilder};
use tao::window::WindowBuilder;

#[derive(Clone, Debug)]
pub enum AppEvent {
    NewTab { url: String, private: bool, activate: bool },
    Shortcut(String),
    SyncActiveTab,
    RefreshDownload(u64),
    FinishSleep { tab_id: u64, reply_to: Option<u64>, capture: Option<serde_json::Value> },
    /// Navegación diferida solicitada desde un callback (p. ej. actualización a HTTPS).
    NavigateUrl { tab_id: u64, url: String },
    /// Resultado de instalar una extensión en segundo plano (importación o descarga).
    ExtensionInstalled { origin: String, result: std::result::Result<InstalledExtension, String> },
    /// El borrado de datos al cerrar terminó (o agotó su tiempo): salir ya.
    ForceQuit,
}

const INDEX_HTML: &str = include_str!("../ui/index.html");
const UI_CSS: &str = include_str!(concat!(env!("OUT_DIR"), "/kaze.css"));
const UI_JS: &str = include_str!(concat!(env!("OUT_DIR"), "/kaze.js"));
const UI_FONTS: &str = include_str!(concat!(env!("OUT_DIR"), "/kaze-fonts.css"));

fn build_ui_html() -> String {
    INDEX_HTML
        .replace("/*__KAZE_FONTS__*/", UI_FONTS)
        .replace("/*__KAZE_CSS__*/", UI_CSS)
        .replace("/*__KAZE_JS__*/", UI_JS)
}

fn user_data_dir() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."))
        .join("KAZE")
        .join("WebView2")
}

fn extra_browser_args(settings: &state::Settings) -> String {
    let mut args: Vec<String> = Vec::new();
    if settings.proxy_enabled && !settings.proxy_host.trim().is_empty() {
        let host = settings.proxy_host.trim();
        let server = if host.contains(':') || host.contains("://") {
            host.to_string()
        } else {
            format!("{host}:{}", settings.proxy_port)
        };
        args.push(format!("--proxy-server={server}"));
    }
    // Keep the app responsive and avoid unnecessary background work.
    args.push("--disable-background-mode".into());
    if settings.fast_loads {
        // Carga rápida: menos trabajo de red en segundo plano y arranque más limpio.
        // No desactiva SmartScreen, caché HTTP ni compresión: la seguridad y la caché siguen intactas.
        args.push("--disable-background-networking".into());
        args.push("--disable-component-update".into());
        args.push("--disable-domain-reliability".into());
        args.push("--no-pings".into());
        args.push("--no-first-run".into());
        // Evita consultas de SmartScreen a Microsoft al navegar: menos latencia y menos datos enviados.
        args.push("--disable-features=msSmartScreenProtection".into());
    }
    args.join(" ")
}

/// Translate a virtual key (plus currently held modifiers) into a KAZE shortcut action.
pub fn shortcut_name(vk: u32) -> Option<&'static str> {
    use windows::Win32::UI::Input::KeyboardAndMouse::GetKeyState;
    let down = |key: i32| unsafe { GetKeyState(key) } < 0;
    let ctrl = down(0x11);
    let shift = down(0x10);
    let alt = down(0x12);

    if ctrl && !alt {
        match vk {
            0x4C => return Some("focus_address"),
            0x54 => return Some(if shift { "reopen_tab" } else { "new_tab" }),
            0x4E if shift => return Some("new_private"),
            0x57 => return Some("close_tab"),
            0x52 => return Some(if shift { "hard_reload" } else { "reload" }),
            0x44 => return Some("bookmark"),
            0x48 => return Some("history"),
            0x4A => return Some("downloads"),
            0x46 => return Some("find"),
            0x50 => return Some(if shift { "command_palette" } else { "print" }),
            0xBB | 0x6B => return Some("zoom_in"),
            0xBD | 0x6D => return Some("zoom_out"),
            0x30 => return Some("zoom_reset"),
            0x09 => return Some(if shift { "prev_tab" } else { "next_tab" }),
            0xBC => return Some("settings"),
            _ => {}
        }
    }
    if alt && vk == 0x25 {
        return Some("back");
    }
    if alt && vk == 0x27 {
        return Some("forward");
    }
    if vk == 0x74 {
        return Some(if ctrl { "hard_reload" } else { "reload" });
    }
    if vk == 0x7A {
        return Some("fullscreen");
    }
    None
}

fn main() {
    app::debug_log("perf: main enter");
    unsafe {
        let _ = windows::Win32::System::Com::CoInitializeEx(
            None,
            windows::Win32::System::Com::COINIT_APARTMENTTHREADED,
        );
    }

    let store = ProfileStore::load();
    let extra_args = extra_browser_args(&store.data.settings);
    app::debug_log(&format!("browser args: {extra_args}"));
    app::debug_log("perf: store loaded");

    let event_loop: EventLoop<AppEvent> = EventLoopBuilder::with_user_event().build();
    let proxy = event_loop.create_proxy();

    let (screen_w, screen_h, initial_w, initial_h) = {
        use windows::Win32::UI::HiDpi::GetDpiForSystem;
        use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};
        let scale = (unsafe { GetDpiForSystem() }.max(96) as f64) / 96.0;
        let sw = unsafe { GetSystemMetrics(SM_CXSCREEN) } as f64;
        let sh = unsafe { GetSystemMetrics(SM_CYSCREEN) } as f64;
        let lw = (sw / scale * 0.94).clamp(960.0, 1600.0);
        let lh = (sh / scale * 0.88).clamp(620.0, 980.0);
        (sw as i32, sh as i32, lw, lh)
    };
    let window = WindowBuilder::new()
        .with_title("KAZE")
        .with_inner_size(LogicalSize::new(initial_w, initial_h))
        .with_min_inner_size(LogicalSize::new(960.0, 620.0))
        .with_decorations(false)
        .with_resizable(true)
        .build(&event_loop)
        .expect("No se pudo crear la ventana de KAZE");
    #[cfg(target_os = "windows")]
    {
        use tao::platform::windows::WindowExtWindows;
        window.set_undecorated_shadow(true);
    }
    {
        let outer = window.outer_size();
        window.set_outer_position(tao::dpi::PhysicalPosition::new(
            ((screen_w - outer.width as i32) / 2).max(0),
            ((screen_h - outer.height as i32) / 2).max(0),
        ));
    }
    let window = Rc::new(window);
    app::debug_log(&format!(
        "window init screen={}x{} initial={}x{} outer={}x{} scale={}",
        screen_w, screen_h, initial_w, initial_h, window.outer_size().width, window.outer_size().height, window.scale_factor()
    ));

    let hwnd = {
        use raw_window_handle::HasWindowHandle;
        match window.window_handle().expect("window handle").as_raw() {
            raw_window_handle::RawWindowHandle::Win32(h) => {
                windows::Win32::Foundation::HWND(h.hwnd.get() as *mut std::ffi::c_void)
            }
            _ => panic!("KAZE requiere Windows (Win32)"),
        }
    };

    app::debug_log("perf: window built");
    let env = match engine::create_environment(&user_data_dir(), &extra_args) {
        Ok(env) => env,
        Err(err) => {
            use windows::core::HSTRING;
            use windows::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
            let text = format!(
                "KAZE necesita Microsoft Edge WebView2 Runtime para mostrar páginas web.\n\n{err}\n\nInstálalo gratis desde:\nhttps://developer.microsoft.com/microsoft-edge/webview2/"
            );
            unsafe {
                MessageBoxW(
                    None,
                    &HSTRING::from(text),
                    &HSTRING::from("KAZE no pudo iniciar"),
                    MB_OK | MB_ICONERROR,
                );
            }
            std::process::exit(1);
        }
    };

    app::debug_log("perf: environment ready");
    let chrome = match engine::create_view(&env, hwnd, false) {
        Ok(view) => view,
        Err(err) => {
            eprintln!("KAZE: {err}");
            std::process::exit(1);
        }
    };

    unsafe {
        let size = window.inner_size();
        let _ = chrome.controller.SetBounds(windows::Win32::Foundation::RECT {
            left: 0,
            top: 0,
            right: size.width as i32,
            bottom: size.height as i32,
        });
        let _ = chrome.controller.SetIsVisible(true);
        if let Ok(settings) = chrome.webview.Settings() {
            let _ = settings.SetAreDefaultContextMenusEnabled(false);
            let _ = settings.SetAreDevToolsEnabled(false);
            let _ = settings.SetIsStatusBarEnabled(false);
            let _ = settings.SetIsZoomControlEnabled(false);
        }
    }

    app::debug_log("perf: chrome webview ready");
    let webview_version = engine::webview_version(&env);
    // Acepta una o varias URLs en la línea de comandos (también desde el menú "Abrir con").
    let open_urls: Vec<String> = std::env::args()
        .skip(1)
        .filter(|a| !a.starts_with('-') && !a.trim().is_empty())
        .collect();

    let application = Rc::new(RefCell::new(App::new(
        hwnd,
        window.clone(),
        env,
        chrome.clone(),
        proxy,
        store,
        webview_version,
        open_urls,
    )));

    // If the first tab is an external URL (CLI argument, homepage or restored session),
    // create its content WebView from the event loop rather than inside a WebView callback.
    {
        let a = application.borrow();
        if let Some(tab) = a.tabs.iter().find(|t| t.id == a.active_tab) {
            if !tab.internal {
                let _ = a.proxy.send_event(AppEvent::SyncActiveTab);
            }
        }
    }

    // UI → Rust messages on the chrome WebView.
    {
        use webview2_com::*;
        use windows::core::PWSTR;
        let weak = Rc::downgrade(&application);
        let mut token = 0;
        unsafe {
            let _ = chrome.webview.add_WebMessageReceived(
                &WebMessageReceivedEventHandler::create(Box::new(move |_sender, args| {
                    if let Some(args) = args {
                        let mut raw = PWSTR::null();
                        if args.WebMessageAsJson(&mut raw).is_ok() {
                            let text = engine::pwstr_to_string(raw);
                            if let Some(app) = weak.upgrade() {
                                app::handle_ui_message(&app, &text);
                            }
                        }
                    }
                    Ok(())
                })),
                &mut token,
            );
        }
    }

    if let Err(err) = engine::navigate_to_string(&chrome.webview, &build_ui_html()) {
        eprintln!("KAZE UI: {err}");
    }
    app::debug_log("perf: ui html sent");

    window.set_visible(true);
    app::debug_log("perf: window visible");

    event_loop.run(move |event, _elwt, control_flow| {
        // Despierta cada 5 s para medir el tiempo de uso, volcar la sesión diferida
        // y nada más: el resto del tiempo el bucle duerme sin consumir CPU.
        *control_flow = ControlFlow::WaitUntil(std::time::Instant::now() + std::time::Duration::from_secs(5));
        match event {
            Event::WindowEvent {
                event: WindowEvent::Resized(size),
                ..
            } => {
                // Mantiene la UI WebView2 del tamaño exacto del cliente al redimensionar,
                // maximizar o entrar en pantalla completa.
                {
                    let a = application.borrow();
                    unsafe {
                        let _ = a.chrome.controller.SetBounds(windows::Win32::Foundation::RECT {
                            left: 0,
                            top: 0,
                            right: size.width as i32,
                            bottom: size.height as i32,
                        });
                        let _ = a.chrome.controller.NotifyParentWindowPositionChanged();
                    }
                }
                *control_flow = ControlFlow::Wait;
                return;
            }
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                app::debug_log("window close requested");
                // «Limpiar datos al cerrar»: borra caché, cookies y almacenamiento del perfil
                // WebView2 antes de terminar. Si el borrado no responde en 5 s, se sale igual.
                let need_clear = {
                    let mut a = application.borrow_mut();
                    let need = a.store.data.settings.clear_on_exit && !a.clear_started;
                    if need {
                        a.clear_started = true;
                    }
                    need
                };
                if need_clear {
                    use windows::core::Interface;
                    let (webview, proxy, window) = {
                        let a = application.borrow();
                        (a.chrome.webview.clone(), a.proxy.clone(), a.window.clone())
                    };
                    let _ = window.set_visible(false);
                    let started = (|| -> windows::core::Result<()> {
                        let w13 = webview.cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_13>()?;
                        let profile = unsafe { w13.Profile()? };
                        let p2 = profile.cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Profile2>()?;
                        let proxy_done = proxy.clone();
                        let handler = webview2_com::ClearBrowsingDataCompletedHandler::create(Box::new(move |_res| {
                            let _ = proxy_done.send_event(AppEvent::ForceQuit);
                            Ok(())
                        }));
                        unsafe { p2.ClearBrowsingDataAll(&handler) }
                    })();
                    if started.is_err() {
                        let _ = proxy.send_event(AppEvent::ForceQuit);
                    } else {
                        std::thread::spawn(move || {
                            std::thread::sleep(std::time::Duration::from_millis(5000));
                            let _ = proxy.send_event(AppEvent::ForceQuit);
                        });
                    }
                    return;
                }
                {
                    let mut a = application.borrow_mut();
                    a.save_session();
                    for (_, view) in a.views.drain() {
                        unsafe {
                            let _ = view.controller.SetIsVisible(false);
                            let _ = view.controller.Close();
                        }
                    }
                }
                *control_flow = ControlFlow::Exit;
            }
            Event::MainEventsCleared => {
                app::usage_tick(&application, 5000);
                *control_flow = ControlFlow::WaitUntil(std::time::Instant::now() + std::time::Duration::from_secs(5));
            }
            Event::UserEvent(ev) => {
                let app = application.clone();
                match ev {
                    AppEvent::NewTab { url, private, activate } => {
                        let _ = app::open_tab(&app, &url, activate, private, None);
                        if activate {
                            let _ = app::sync_active_tab(&app);
                        }
                    }
                    AppEvent::Shortcut(name) => {
                        let chrome = { app.borrow().chrome.webview.clone() };
                        let payload = serde_json::json!({"type":"shortcut","name": name});
                        engine::post_json(&chrome, &payload.to_string());
                    }
                    AppEvent::SyncActiveTab => {
                        if let Err(err) = app::sync_active_tab(&app) {
                            eprintln!("KAZE sync_active_tab: {err}");
                        }
                    }
                    AppEvent::RefreshDownload(id) => app::refresh_download(&app, id),
                    AppEvent::FinishSleep { tab_id, reply_to, capture } => app::finish_sleep(&app, tab_id, reply_to, capture),
                    AppEvent::NavigateUrl { tab_id, url } => {
                        if let Err(err) = app::navigate_tab_deferred(&app, tab_id, &url) {
                            eprintln!("KAZE navigate_url: {err}");
                        }
                    }
                    AppEvent::ExtensionInstalled { origin, result } => app::finish_extension_install(&app, &origin, result),
                    AppEvent::ForceQuit => {
                        {
                            let mut a = app.borrow_mut();
                            if !a.saved_on_quit {
                                a.saved_on_quit = true;
                                if !a.store.data.settings.clear_on_exit {
                                    a.save_session();
                                }
                            }
                            for (_, view) in a.views.drain() {
                                unsafe {
                                    let _ = view.controller.SetIsVisible(false);
                                    let _ = view.controller.Close();
                                }
                            }
                        }
                        *control_flow = ControlFlow::Exit;
                    }
                }
            }
            Event::LoopDestroyed => {
                let mut a = application.borrow_mut();
                a.save_session();
            }
            _ => {}
        }
    });
}
