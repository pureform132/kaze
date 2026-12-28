# assets/native

- `WebView2Loader.dll` (x64, 160 880 bytes): cargador de Microsoft Edge WebView2, propiedad de Microsoft Corporation, obtenido del paquete NuGet `Microsoft.Web.WebView2` incluido en la dependencia Rust `webview2-com-sys 0.39.1` (crate que a su vez forma parte de `webview2-com` 0.39.1).
- KAZE lo incluye **embebido** en `kaze.exe` (`include_bytes!` en `src/engine.rs`) y lo extrae en tiempo de ejecución a `%LOCALAPPDATA%\KAZE\bin\WebView2Loader.dll`. Así el navegador distribuible es un único archivo `.exe` y no necesita una DLL junto al ejecutable.
- La licencia y los términos de uso de WebView2 son los de Microsoft Edge WebView2. Para más información: <https://learn.microsoft.com/microsoft-edge/webview2/>.
- KAZE no modifica el binario; lo carga con `LoadLibraryW` y resuelve `CreateCoreWebView2EnvironmentWithOptions` con `GetProcAddress`.
