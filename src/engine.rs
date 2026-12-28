use std::ffi::c_void;
use std::path::PathBuf;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use windows::core::{Interface, PCWSTR, PWSTR};
use windows::Win32::Foundation::{E_POINTER, HWND};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};

const WEBVIEW2_LOADER: &[u8] = include_bytes!("../assets/native/WebView2Loader.dll");

type CreateEnvFn =
    unsafe extern "system" fn(PCWSTR, PCWSTR, *mut c_void, *mut c_void) -> windows::core::HRESULT;

#[derive(Clone)]
pub struct WebViewHandle {
    pub controller: ICoreWebView2Controller,
    pub webview: ICoreWebView2,
}

pub fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn pwstr_to_string(p: PWSTR) -> String {
    webview2_com::take_pwstr(p)
}

fn extract_loader() -> std::result::Result<PathBuf, String> {
    let dir = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .ok_or("LOCALAPPDATA no disponible")?
        .join("KAZE")
        .join("bin");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.join("WebView2Loader.dll");
    let same = std::fs::read(&path).map(|b| b == WEBVIEW2_LOADER).unwrap_or(false);
    if !same {
        std::fs::write(&path, WEBVIEW2_LOADER).map_err(|e| e.to_string())?;
    }
    Ok(path)
}

thread_local! {
    static ENV_RESULT: std::cell::RefCell<Option<std::result::Result<ICoreWebView2Environment, windows::core::Error>>> = const { std::cell::RefCell::new(None) };
}

/// Load WebView2Loader.dll from the bytes embedded in kaze.exe and create the environment.
/// Keeping the loader embedded is what makes the shipped executable a single file.
pub fn create_environment(
    user_data: &std::path::Path,
    extra_args: &str,
) -> std::result::Result<ICoreWebView2Environment, String> {
    let loader = extract_loader()?;
    let module = unsafe { LoadLibraryW(PCWSTR(wide(&loader.to_string_lossy()).as_ptr())) }
        .map_err(|e| format!("No se pudo cargar WebView2Loader: {e}"))?;
    let proc = unsafe {
        GetProcAddress(module, windows::core::s!("CreateCoreWebView2EnvironmentWithOptions"))
    }
    .ok_or_else(|| "WebView2Loader no expone CreateCoreWebView2EnvironmentWithOptions".to_string())?;
    let create: CreateEnvFn = unsafe { std::mem::transmute(proc) };

    let folder = wide(&user_data.to_string_lossy());
    let options: ICoreWebView2EnvironmentOptions =
        CoreWebView2EnvironmentOptions::default().into();
    unsafe {
        let language = wide("es-ES");
        let _ = options.SetLanguage(PCWSTR(language.as_ptr()));
        if !extra_args.trim().is_empty() {
            let arguments = wide(extra_args);
            let _ = options.SetAdditionalBrowserArguments(PCWSTR(arguments.as_ptr()));
        }
    }

    CreateCoreWebView2EnvironmentCompletedHandler::wait_for_async_operation(
        Box::new(move |handler| unsafe {
            create(
                PCWSTR::null(),
                PCWSTR(folder.as_ptr()),
                options.as_raw() as *mut c_void,
                handler.as_raw() as *mut c_void,
            )
            .ok()
            .map_err(webview2_com::Error::WindowsError)
        }),
        Box::new(move |error_code, environment| {
            error_code?;
            ENV_RESULT.with(|slot| {
                *slot.borrow_mut() =
                    Some(environment.ok_or_else(|| windows::core::Error::from(E_POINTER)));
            });
            Ok(())
        }),
    )
    .map_err(|e| format!("No se pudo iniciar WebView2: {e:?}"))?;

    ENV_RESULT
        .with(|slot| slot.borrow_mut().take())
        .unwrap_or_else(|| Err(windows::core::Error::from(E_POINTER)))
        .map_err(|e| format!("No se pudo iniciar WebView2: {e}"))
}

/// Create a WebView2 controller. Private controllers use WebView2's own InPrivate mode.
pub fn create_controller(
    env: &ICoreWebView2Environment,
    hwnd: HWND,
    private: bool,
) -> std::result::Result<ICoreWebView2Controller, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    let env_for_call = env.clone();
    let result = if private {
        match env.cast::<ICoreWebView2Environment10>() {
            Ok(env10) => {
                let options = unsafe { env10.CreateCoreWebView2ControllerOptions() }
                    .map_err(|e| format!("Opciones WebView2: {e}"))?;
                unsafe {
                    options
                        .SetIsInPrivateModeEnabled(true)
                        .map_err(|e| format!("Modo privado: {e}"))?;
                }
                CreateCoreWebView2ControllerCompletedHandler::wait_for_async_operation(
                    Box::new(move |handler| unsafe {
                        env10
                            .CreateCoreWebView2ControllerWithOptions(hwnd, &options, &handler)
                            .map_err(webview2_com::Error::WindowsError)
                    }),
                    Box::new(move |error_code, controller| {
                        error_code?;
                        tx.send(controller.ok_or_else(|| windows::core::Error::from(E_POINTER)))
                            .ok();
                        Ok(())
                    }),
                )
            }
            Err(_) => {
                CreateCoreWebView2ControllerCompletedHandler::wait_for_async_operation(
                    Box::new(move |handler| unsafe {
                        env_for_call
                            .CreateCoreWebView2Controller(hwnd, &handler)
                            .map_err(webview2_com::Error::WindowsError)
                    }),
                    Box::new(move |error_code, controller| {
                        error_code?;
                        tx.send(controller.ok_or_else(|| windows::core::Error::from(E_POINTER)))
                            .ok();
                        Ok(())
                    }),
                )
            }
        }
    } else {
        CreateCoreWebView2ControllerCompletedHandler::wait_for_async_operation(
            Box::new(move |handler| unsafe {
                env_for_call
                    .CreateCoreWebView2Controller(hwnd, &handler)
                    .map_err(webview2_com::Error::WindowsError)
            }),
            Box::new(move |error_code, controller| {
                error_code?;
                tx.send(controller.ok_or_else(|| windows::core::Error::from(E_POINTER)))
                    .ok();
                Ok(())
            }),
        )
    };
    result.map_err(|e| format!("Controlador WebView2: {e:?}"))?;
    rx.recv()
        .map_err(|_| "WebView2 no respondió".to_string())?
        .map_err(|e| format!("Controlador WebView2: {e}"))
}

pub fn create_view(
    env: &ICoreWebView2Environment,
    hwnd: HWND,
    private: bool,
) -> std::result::Result<WebViewHandle, String> {
    let controller = create_controller(env, hwnd, private)?;
    let webview = unsafe { controller.CoreWebView2() }.map_err(|e| e.to_string())?;
    Ok(WebViewHandle { controller, webview })
}

pub fn navigate(webview: &ICoreWebView2, url: &str) -> std::result::Result<(), String> {
    let target = wide(url);
    unsafe { webview.Navigate(PCWSTR(target.as_ptr())) }.map_err(|e| e.to_string())
}

pub fn navigate_to_string(webview: &ICoreWebView2, html: &str) -> std::result::Result<(), String> {
    let target = wide(html);
    unsafe { webview.NavigateToString(PCWSTR(target.as_ptr())) }.map_err(|e| e.to_string())
}

pub fn execute_script(webview: &ICoreWebView2, js: &str) {
    let script = wide(js);
    unsafe {
        let _ = webview.ExecuteScript(PCWSTR(script.as_ptr()), None);
    }
}

/// Non-blocking ExecuteScript: the callback runs on the WebView2 UI thread once JS returns.
pub fn execute_script_async<F>(webview: &ICoreWebView2, js: &str, callback: F)
where
    F: FnOnce(std::result::Result<String, String>) + 'static,
{
    let script = wide(js);
    let webview = webview.clone();
    let handler = ExecuteScriptCompletedHandler::create(Box::new(move |error_code, result| {
        let outcome = match error_code {
            Ok(()) => Ok(result.to_string()),
            Err(err) => Err(err.to_string()),
        };
        callback(outcome);
        Ok(())
    }));
    unsafe {
        let _ = webview.ExecuteScript(PCWSTR(script.as_ptr()), &handler);
    }
}

pub fn post_json(webview: &ICoreWebView2, json: &str) {
    let data = wide(json);
    unsafe {
        let _ = webview.PostWebMessageAsJson(PCWSTR(data.as_ptr()));
    }
}

pub fn app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

pub fn webview_version(env: &ICoreWebView2Environment) -> String {
    let mut version = PWSTR::null();
    if unsafe { env.BrowserVersionString(&mut version) }.is_ok() {
        pwstr_to_string(version)
    } else {
        "WebView2".into()
    }
}

