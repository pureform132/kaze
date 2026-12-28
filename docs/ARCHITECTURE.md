# Arquitectura de KAZE

KAZE es un navegador de escritorio para Windows 10/11 (x64) que combina un **núcleo propio en Rust** con el motor de páginas **Microsoft Edge WebView2** (Chromium). La interfaz gráfica (pestañas, barra de direcciones, paneles Air, ajustes, bonsái) es HTML/CSS/JS local embebido dentro del propio ejecutable, sin servidores ni recursos remotos.

```
┌────────────────────────────────────────────────────────────────────────────┐
│ kaze.exe (proceso Rust, 1 ejecutable)                                    │
│                                                                            │
│  tao::EventLoop  ──►  App (Rc<RefCell<App>>)                            │
│  ventana Win32 sin   ├─ ProfileStore  %APPDATA%\KAZE\kaze-data.json      │
│  borde, sombra nativa├─ Tab[] / active_tab / workspaces                 │
│                        ├─ views: HashMap<tab_id, WebViewHandle>          │
│                        └─ layout CSS, content_visible, boosts            │
│                                                                            │
│  ┌──────────────────────────────┐   IPC JSON (WebView2 postMessage)      │
│  │ WebView2 "chrome" (UI)     │◄─────────────────────────────────────┐   │
│  │ ui/index.html + css + js   │  {cmd, args, id}  ──► handle_ui_    │   │
│  │ + fuentes data: URI        │                       message()      │   │
│  │ + canvas bonsái + WebAudio │  {type:"bootstrap"|"tabs"|"reply"…} │   │
│  └──────────────────────────────┘                                      │   │
│                                                                            │
│  ┌──────────────────────────────┐   Eventos COM WebView2 (solo Rust)   │   │
│  │ WebView2 de contenido      │───► SourceChanged, DocumentTitleChanged│   │
│  │ (uno por pestaña externa   │      NavigationStarting/Completed,      │   │
│  │  viva; InPrivate si es     │      NewWindowRequested, DownloadStarting│  │
│  │  privada)                   │      WebResourceRequested, ProcessFailed│  │
│  │  página web real            │      AcceleratorKeyPressed              │  │
│  └──────────────────────────────┘                                         │
└────────────────────────────────────────────────────────────────────────────┘
```

## 1. Por qué un solo ejecutable

`build.rs` y el código Rust incrustan todo lo necesario:

- **Interfaz**: `build.rs` concatena `ui/*.css` y `ui/*.js`, convierte las fuentes WOFF2 de `assets/fonts/` a `data:` URIs y escribe los resultados en `OUT_DIR`; `src/main.rs` los incluye con `include_str!` y construye el HTML final con `build_ui_html()`, que se carga con `NavigateToString`. No hay peticiones de red para mostrar la interfaz.
- **WebView2Loader**: `assets/native/WebView2Loader.dll` se incrusta con `include_bytes!` en `src/engine.rs`. Al arrancar se extrae (solo si cambia) a `%LOCALAPPDATA%\KAZE\bin\WebView2Loader.dll`, se carga con `LoadLibraryW` y se resuelve `CreateCoreWebView2EnvironmentWithOptions` con `GetProcAddress`. Así `kaze.exe` no necesita ninguna DLL a su lado.
- **Icono y metadatos**: `assets/icon.ico` se incrusta con `winresource` (ProductName, versión, autor, copyright).
- El runtime de WebView2 **no** se incrusta: es un componente de Windows (incluido en Windows 11 y en la mayoría de Windows 10 actualizados). Si falta, KAZE muestra un diálogo en español con el enlace oficial de instalación y termina limpiamente.

La compilación de referencia se hizo con Rust 1.101 (`x86_64-pc-windows-gnu` + MinGW-w64 UCRT); el proyecto también compila con la toolchain MSVC (`x86_64-pc-windows-msvc`), que es la recomendada en Windows.

## 2. Módulos Rust (`src/`)

| Archivo | Responsabilidad |
|---|---|
| `main.rs` | Punto de entrada. Inicializa COM (STA), crea la ventana `tao` sin borde con sombra nativa y tamaño 94% × 88% de la pantalla (centrada), crea el entorno WebView2 y el WebView de la interfaz, registra `WebMessageReceived` y ejecuta el bucle de eventos (`AppEvent::NewTab`, `AppEvent::Shortcut`, `AppEvent::SyncActiveTab`). Define los atajos globales (`shortcut_name`) y el tamaño de 10×80 píxeles lógicos mínimo 960×620. |
| `engine.rs` | Carga el entorno WebView2 con el cargador embebido, crea controladores WebView2 (normal o InPrivate vía `ICoreWebView2Environment10::CreateCoreWebView2ControllerWithOptions`), navega (`Navigate`, `NavigateToString`), ejecuta scripts y envía JSON a la UI (`PostWebMessageAsJson`). Expone la versión del runtime y la versión de KAZE. |
| `state.rs` | Modelos serializables (`Settings`, `Bookmark`, `HistoryEntry`, `DownloadEntry`, `Note`, `PinItem`, `FlowItem`, `SpeedDial`, `Stats`, `SessionTab`, `PersistedData`), valores por defecto y `ProfileStore` que lee/escribe `%APPDATA%\KAZE\kaze-data.json`. Incluye pruebas unitarias de valores por defecto e IDs. |
| `url.rs` | Resolución de lo escrito en la barra de direcciones (`resolve_input`): URLs con esquema, dominios, `localhost`, rutas de Windows, rutas internas `kaze://*` y búsqueda web con motor configurable (`search_template`, `encode_query`). Pruebas unitarias de todos los casos. |
| `blocklist.rs` | Listas propias de dominios publicitarios (`AD_DOMAINS`) y de rastreo (`TRACKER_DOMAINS`), coincidencia por sufijo de etiqueta (`matches_domain`), parseo de dominios extra y clasificación (`classify`). Pruebas unitarias incluidas. |
| `ai.rs` | Opcional: llamada HTTPS a un endpoint compatible con OpenAI (`/chat/completions`) mediante WinHTTP por FFI, sin dependencias HTTP/TLS. Usa la clave del usuario guardada localmente. Pruebas del parser de URL. |
| `app.rs` | Núcleo: estado de la aplicación, pestañas, creación perezosa de vistas, límite de vistas según el modo de memoria, todos los manejadores de eventos del WebView2 de contenido y el despachador de comandos IPC (`dispatch`). |

### 2.1 Modelo de pestañas

Cada `Tab` guarda `id`, `title`, `url`, `loading`, `can_go_back`, `can_go_forward`, `private`, `workspace`, `pinned`, `muted`, `blocked`, `zoom`, `internal`, `error`, `last_active` y una pila propia `history`/`history_index`. Las pestañas internas (`kaze://start`, `kaze://settings`, `kaze://about`, `kaze://performance`, etc.) las dibuja el WebView de la interfaz y **no** crean ningún WebView2 de contenido. Las externas crean una vista de contenido perezosamente al activarse.

El historial propio (`record_history`) se actualiza en `NavigationCompleted` y permite que los botones Atrás/Adelante funcionen de forma fiable invocando `history.back()` / `history.forward()` en la página; la navegación entre pestañas y el historial global se mantienen separados.

### 2.2 Creación diferida y bucle de eventos

Las páginas WebView2 no se crean dentro de los callbacks COM. Cuando un comando IPC (p. ej. abrir una URL) necesita una vista nueva:

1. El despachador actualiza el estado de la pestaña y llama a `schedule_sync()`, que envía `AppEvent::SyncActiveTab` al `EventLoopProxy`.
2. El bucle de eventos de `tao` procesa el evento fuera del callback y llama a `sync_active_tab()`, que crea el controlador WebView2 y navega.
3. Los eventos de navegación, título, URL, historial, descargas, bloqueo, etc. actualizan el estado de Rust y envían mensajes JSON (`tabs`, `history`, `stats`, `downloads`, `toast`) al WebView de la interfaz.

Esta separación evita interbloqueos por reentrada y hace que la interfaz nunca se congele esperando al motor.

### 2.3 Seguridad del puente

- Solo el WebView de la interfaz tiene registrado `WebMessageReceived`; las páginas web cargadas en los WebView de contenido **no** pueden invocar comandos de KAZE.
- La interfaz se carga con `NavigateToString`; no tiene acceso a Node, sistema de archivos ni procesos.
- Las páginas web se ejecutan en WebView2 con el sandbox de Chromium. Las pestañas privadas usan el modo InPrivate de WebView2 y no se guardan en la sesión ni en el historial de KAZE.
- Las claves de KAZE AI se guardan en texto en `%APPDATA%\KAZE\kaze-data.json` (solo en el equipo del usuario). No hay telemetría ni servidores de KAZE.
- El bloqueo de anuncios/rastreadores se realiza en Rust con `WebResourceRequested`: si el host coincide con las listas y el sitio no está en excepciones, se devuelve una respuesta 403 vacía. Se registra el número de peticiones bloqueadas por pestaña y global.

## 3. Comandos IPC (`ui → Rust`)

`handle_ui_message` acepta `{cmd, args, id}`; responde `{type:"reply", id, ok, data|error}`. Los comandos sin `id` son notificaciones.

- **Ventana y diseño**: `ready`, `window` (`minimize`, `maximize`, `drag`, `fullscreen`, `close`, `window_state`), `layout`, `content_visible`.
- **Navegación**: `navigate`, `nav` (`back`, `forward`, `reload`, `hard_reload`, `stop`, `home`, `devtools`, `print`), `find`, `zoom`, `snapshot`.
- **Pestañas**: `tab_new`, `tab_close`, `tab_activate`, `tab_duplicate`, `tab_toggle_pin`, `tab_toggle_mute`, `tab_reorder`, `tab_reopen`, `new_window`.
- **Biblioteca**: `bookmark_toggle`, `bookmark_remove`, `history_remove`, `history_clear`, `downloads_clear`, `note_add`, `note_update`, `note_delete`, `pin_add`, `pin_delete`, `flow_add`, `flow_delete`, `flow_clear`, `dial_add`, `dial_remove`, `dial_reset`.
- **Espacios y ajustes**: `workspace_add`, `workspace_set`, `workspace_remove`, `setting_set`, `settings_reset`, `data_export`, `data_import_text`.
- **Air / sistema**: `light_mute`, `noise_mute`, `pause_media`, `air_used`, `memory`, `trim_memory`, `ai_ask`, `open_external`, `open_folder`, `set_default_browser`.

## 4. Interfaz (`ui/`)

| Archivo | Contenido |
|---|---|
| `index.html` | Esqueleto: `#bonsai-canvas`, `#chrome-top` (pestañas, barra de herramientas, buscador), `#sidebar-rail`, `#sidebar-panel`, `#viewport` (`#internal-view` + `#content-slot`), overlay de direcciones, modal y toasts. |
| `00-base.css` | Tokens de color (tema claro/oscuro y 5 acentos), reset, tipografía, cristal (`glass`, `glass-strong`, `glass-soft`), botones, campos, switches, keyframes de viento. |
| `10-topbar.css` | Pestañas en píldora, barra de direcciones, controles de ventana, barra de búsqueda en página. |
| `20-sidebar.css` | Riel de herramientas, panel lateral y componentes de lista/tarjetas. |
| `30-start.css` | Portada, buscador central, accesos rápidos, tarjeta de página externa, páginas internas y métricas. |
| `40-air.css` | Respiración, paisajes sonoros, boosts y Head Cleanse. |
| `50-library-settings.css` | Ajustes, estadísticas, Acerca de y KAZE AI. |
| `60-overlays.css` | Overlay de direcciones, modales, toasts y menú. |
| `70-responsive.css` | Ajustes para ventanas compactas. |
| `01-icons.js` | Iconografía SVG propia y logo `KAZE_LOGO_SVG`. |
| `02-core.js` | Estado del cliente, puente `Kaze.send`/`notify`, tema y cristal, visibilidad del contenido, layout, toasts y modales. |
| `03-bonsai.js` | Escena de bonsái pixel art animada (`window.KazeBonsai`), 30 fps, pausable, con viento y ráfagas. |
| `04-audio.js` | Motor Web Audio sintetizado (`window.KazeAudio`): 9 paisajes sonoros, binaurales, campanas, Head Cleanse. |
| `05-chrome.js` | Render de pestañas, barra de herramientas, riel y panel; acciones de ventana y espacio de trabajo. |
| `06-sidebar.js` | Paneles Air, Boosts, Respiro, Sonidos, Notas, Marcadores, Historial, Descargas, Tableros, My Flow, KAZE AI y Menú. |
| `07-start.js` | Portada, accesos rápidos, ajustes completos, Acerca de, Rendimiento y enrutado interno. |
| `08-overlays.js` | Overlay de sugerencias de dirección, buscar en página, modales y atajos de teclado. |
| `09-boot.js` | Arranque, recepción de mensajes de Rust, render inicial, observadores de tamaño y enlace de eventos estáticos. |

### 4.1 Bonsái pixel art

`ui/03-bonsai.js` dibuja en un buffer lógico de 340–420 px de ancho (escala de píxel casi entera) y lo vuelca con `imageSmoothingEnabled = false`. La escena tiene cielo por bandas, sol/luna, montañas, niebla, roca, suelo mineral, tronco y 7 placas de follaje con fases de vaivén propias, hojas y trazos de viento. `setWind(0..3)`, `setShift(0..120)` (desplaza el árbol cuando se abre el panel), `setTheme('light'|'dark')`, `setMotion(bool)`, `setEnabled(bool)` y `gust()`. Se apaga cuando no se ve (p. ej. en Configuración) para ahorrar CPU.

### 4.2 Audio sintetizado

`ui/04-audio.js` genera buffers de ruido blanco, rosa y marrón de 4 s y construye cada paisaje con filtros, LFOs y eventos puntuales; los binaurales usan dos osciladores panoramizados a izquierda/derecha; las campanas son parciales inarmónicos suaves. No se descarga ningún audio. La interfaz del módulo está probada con el arnés de Node del propio desarrollo (35/35 comprobaciones) y en la app con las pruebas E2E.

## 5. Datos y persistencia

- `%APPDATA%\KAZE\kaze-data.json`: ajustes, marcadores, historial (máx. 2500), descargas, notas, tableros, Flow, accesos rápidos, espacios de trabajo, sesión de pestañas, estadísticas y contador de IDs.
- `%LOCALAPPDATA%\KAZE\WebView2`: perfil de WebView2 (cookies, caché, almacenamiento web; las pestañas privadas usan InPrivate).
- `%LOCALAPPDATA%\KAZE\bin\WebView2Loader.dll`: cargador extraído del ejecutable.
- `%USERPROFILE%\Pictures\KAZE\kaze-snapshot-*.png`: capturas hechas con «Captura de pantalla».
- `%USERPROFILE%\Downloads`: descargas, gestionadas por WebView2 y registradas por KAZE.
- Opcional con `KAZE_DEBUG=1`: `%APPDATA%\KAZE\kaze.log` con trazas de ciclo de vida (no se activa por defecto).

## 6. Compilación

`build.rs`:

1. Genera `kaze-fonts.css` incrustando en base64 `assets/fonts/{Sora,Manrope,JetBrainsMono}-var.woff2`.
2. Concatena `ui/*.css` en `kaze.css` y `ui/*.js` en `kaze.js` por orden alfabético.
3. Compila los recursos Windows con `winresource` si existe `assets/icon.ico`.

Dependencias Rust principales: `tao 0.38` (ventana y event loop), `webview2-com 0.39.1` + `windows 0.62` (COM de WebView2 y Win32), `serde`/`serde_json` (estado e IPC), `raw-window-handle 0.6`, `winresource 0.1.34` (build).

## 7. Límites conocidos de esta arquitectura

- El motor de renderizado es WebView2 (Chromium): KAZE no reimplementa Blink/V8. La página carga con el perfil de WebView2 y las capacidades que expone el runtime instalado.
- No se soportan extensiones de Chrome/Edge ni la Chrome Web Store; las funciones Air se implementan de forma nativa.
- El modo privado usa InPrivate de WebView2; no oculta la IP ni sustituye a una VPN.
- El proxy se configura con `--proxy-server` en las opciones del entorno WebView2 y requiere reiniciar.
- La sesión de pestañas se guarda, pero el contenido vivo de las pestañas externas no: en modo Ultra ligero las pestañas en segundo plano se descargan y se recargan al activarlas.
