# Arquitectura de KAZE

KAZE es un navegador de escritorio para Windows 10/11 (x64) que combina un **núcleo propio en Rust** con el motor de páginas **Microsoft Edge WebView2** (Chromium). La interfaz gráfica (pestañas, barra de direcciones, paneles Air, ajustes, bonsái) es HTML/CSS/JS local embebido dentro del propio ejecutable, sin servidores ni recursos remotos.

La ventana contiene dos capas WebView2: el **WebView de la interfaz** (ocupa toda la ventana) y un **contenedor Win32 hijo** (`App::content_hwnd`) que aloja los WebView2 de las páginas web y se coloca **por encima** de la interfaz, exactamente en el rectángulo del área de contenido. Sin ese contenedor, las páginas cargaban detrás de la UI y solo se veía el marcador de carga (el fallo corregido en 0.2.0).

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
| `main.rs` | Punto de entrada. Inicializa COM (STA), crea la ventana `tao` sin borde con sombra nativa y tamaño 94% × 88% de la pantalla (centrada), crea el entorno WebView2 y el WebView de la interfaz, registra `WebMessageReceived` y ejecuta el bucle de eventos (`AppEvent::NewTab`, `AppEvent::Shortcut`, `AppEvent::SyncActiveTab`, `AppEvent::NavigateUrl`, `AppEvent::ExtensionInstalled`, `AppEvent::ForceQuit`). El bucle usa `ControlFlow::WaitUntil` cada 5 s y en `Event::MainEventsCleared` llama a `app::usage_tick` (mide tiempo de uso y vuelca la sesión diferida). Define los atajos globales (`shortcut_name`) y los argumentos extra de WebView2 (`extra_browser_args`: proxy y carga rápida, incluido `--disable-features=msSmartScreenProtection`). Tamaño mínimo 960×620. |
| `engine.rs` | Carga el entorno WebView2 con el cargador embebido, crea controladores WebView2 (normal o InPrivate vía `ICoreWebView2Environment10::CreateCoreWebView2ControllerWithOptions`), navega (`Navigate`, `NavigateToString`), ejecuta scripts y envía JSON a la UI (`PostWebMessageAsJson`). Expone la versión del runtime y la versión de KAZE. |
| `state.rs` | Modelos serializables (`Settings`, `Bookmark`, `HistoryEntry`, `DownloadEntry`, `Note`, `PinItem`, `FlowItem`, `SpeedDial`, `Stats`, `ResumeState`, `SessionTab`, `InstalledExtension`, `ContentScript`, `ImportRecord`, `PinnedSite`, `SiteUsage`, `UsageDay`, `UsageStats`, `PersistedData`), valores por defecto y `ProfileStore` que lee/escribe `%APPDATA%\KAZE\kaze-data.json` de forma atómica (`.tmp` → rename, copia `.bak`, carga de respaldo si el principal está corrupto). `UsageStats::add_time`/`add_site` acumulan el tiempo de uso con límites (60 días, 80 webs). Incluye pruebas unitarias de valores por defecto, IDs y uso. |
| `url.rs` | Resolución de lo escrito en la barra de direcciones (`resolve_input`): URLs con esquema, dominios, `localhost`, rutas de Windows, rutas internas `kaze://*` y búsqueda web con motor configurable (`search_template`, `encode_query`). Pruebas unitarias de todos los casos. |
| `blocklist.rs` | Listas propias de dominios publicitarios (`AD_DOMAINS`, 60) y de rastreo (`TRACKER_DOMAINS`, 45), coincidencia por sufijo de etiqueta sin asignar memoria (`matches_domain` sobre `&[u8]`), parseo de dominios extra y clasificación (`classify`). Pruebas unitarias incluidas (orden, tamaño y coincidencia). |
| `ai.rs` | Opcional: llamada HTTPS a un endpoint compatible con OpenAI (`/chat/completions`) mediante WinHTTP por FFI, sin dependencias HTTP/TLS. Usa la clave del usuario guardada localmente. Pruebas del parser de URL. |
| `extensions.rs` | Extensiones ligeras estilo Chrome/Edge sin la API de extensiones de WebView2: `install_from_value` (ID/URL de Chrome Web Store, URL `.crx`/`.zip`, `.crx`/`.zip` local, carpeta desempaquetada), parseo CRX2/CRX3/ZIP (`zip` crate), lectura de `manifest.json` v2/v3 y `_locales`, materialización del popup (`materialize_popup`), puente `chrome.*` (`popup_shim`) y generación del paquete de content scripts (`build_content_bundle`). Pruebas unitarias de IDs, popup y manifiestos. |
| `import.rs` | Detección de perfiles de Chrome, Chrome Beta, Edge, Brave, Vivaldi, Chromium, Yandex, Opera, Opera Air, Opera GX y Firefox; lectura de historial (`History`/`places.sqlite`), marcadores (`Bookmarks`/`moz_bookmarks`) y extensiones (`Extensions/`, `extensions.json`); fusión sin duplicados en `PersistedData`. Pruebas unitarias de fechas, marcadores y deduplicación. |
| `sqlite.rs` | Envoltorio mínimo y de solo lectura de `winsqlite3.dll` (SQLite del sistema) cargado dinámicamente, para leer bases de otros navegadores sin dependencias externas. |
| `micro.rs` | Catálogo de las **21 micro-funciones** (`CATALOG`: Sonido 1, Pestañas 10, Privacidad 10), serialización para la interfaz (`catalog_json`), mapeo a campos de `Settings` (`setting_key`, `enabled`, `apply_toggle`). Pruebas unitarias del catálogo y de los interruptores. |
| `app.rs` | Núcleo: estado de la aplicación (`content_hwnd`, pestañas, vistas, `sleep_pending`, `ext_scripts`, `request_filters`, `filter_hits`), creación perezosa de vistas, límite de vistas según el modo de memoria, contenedor de contenido y z-order, todos los manejadores de eventos del WebView2 de contenido, medición de RAM por pestaña (procesos WebView2 + `GetProcessMemoryInfo`), Sleep/Reanudar con captura y restauración de estado, filtros de `WebResourceRequested` solo para lo necesario (`desired_request_filters`, `install_request_filters`, `apply_request_filters`: documentos/XHR/fetch para DNT-GPC, `http://` para Solo HTTPS y los dominios activos de anuncios/rastreadores), runtime de extensiones (`refresh_extension_runtime`, `add_extension_script`), medición de uso (`usage_tick`, `local_day_key`), sitios anclados (`pin_site_add`/`pin_site_remove`), guardado diferido de sesión (`touch_session`/`flush_session`), registro del navegador en `HKCU` y el despachador de comandos IPC (`dispatch`). |

### 2.1 Modelo de pestañas

Cada `Tab` guarda `id`, `title`, `url`, `loading`, `can_go_back`, `can_go_forward`, `private`, `workspace`, `pinned`, `muted`, `blocked`, `zoom`, `internal`, `error`, `last_active`, una pila propia `history`/`history_index`, `sleeping`, `memory_bytes`, `resume: Option<ResumeState>` y `saved_fields` (valores de formulario en memoria, nunca en disco). Las pestañas internas (`kaze://start`, `kaze://settings`, `kaze://about`, `kaze://performance`, etc.) las dibuja el WebView de la interfaz y **no** crean ningún WebView2 de contenido. Las externas crean una vista de contenido perezosamente al activarse.

- `ResumeState`: `scroll_x`, `scroll_y`, `media_src`, `media_time`, `media_paused`, `media_muted`, `media_volume`, `captured_at`. Se guarda en `session_tabs` para que una pestaña dormida siga dormida tras reiniciar.
- `SessionTab`: `url`, `title`, `workspace`, `pinned`, `zoom`, `sleeping`, `resume`, `active`.

El historial propio (`record_history`) se actualiza en `NavigationCompleted` y permite que los botones Atrás/Adelante funcionen de forma fiable invocando `history.back()` / `history.forward()` en la página; la navegación entre pestañas y el historial global se mantienen separados.

### 2.2 Creación diferida y bucle de eventos

Las páginas WebView2 no se crean dentro de los callbacks COM. Cuando un comando IPC (p. ej. abrir una URL) necesita una vista nueva:

1. El despachador actualiza el estado de la pestaña y llama a `schedule_sync()`, que envía `AppEvent::SyncActiveTab` al `EventLoopProxy`.
2. El bucle de eventos de `tao` procesa el evento fuera del callback y llama a `sync_active_tab()`, que crea el controlador WebView2 y navega.
3. Los eventos de navegación, título, URL, historial, descargas, bloqueo, etc. actualizan el estado de Rust y envían mensajes JSON (`tabs`, `history`, `stats`, `downloads`, `toast`) al WebView de la interfaz.

Esta separación evita interbloqueos por reentrada y hace que la interfaz nunca se congele esperando al motor.

**Contenedor de contenido y z-order.** `App::new` crea `content_hwnd` con `CreateWindowExW` (hijo `STATIC` de la ventana principal). Todos los controladores WebView2 de páginas se crean con ese HWND como padre. `place_content_container()` mueve el contenedor al rectángulo del área de contenido (píxeles físicos, escalado por DPI) y lo coloca con `SetWindowPos(..., HWND_TOP, SWP_SHOWWINDOW)` por encima del WebView de la interfaz; cuando no hay página visible (página interna, pestaña dormida, overlay de direcciones o modal) lo oculta con `ShowWindow(SW_HIDE)`. Los controladores se dimensionan con `SetBounds(0, 0, ancho, alto)` relativos al contenedor. Así las páginas quedan delante del chrome y respetan el hueco de la barra lateral, la barra de búsqueda (`find-open`) y la barra de marcadores.

### 2.3 Seguridad del puente

- Solo el WebView de la interfaz tiene registrado `WebMessageReceived`; las páginas web cargadas en los WebView de contenido **no** pueden invocar comandos de KAZE.
- La interfaz se carga con `NavigateToString`; no tiene acceso a Node, sistema de archivos ni procesos.
- Las páginas web se ejecutan en WebView2 con el sandbox de Chromium. Las pestañas privadas usan el modo InPrivate de WebView2 y no se guardan en la sesión ni en el historial de KAZE.
- Las claves de KAZE AI se guardan en texto en `%APPDATA%\KAZE\kaze-data.json` (solo en el equipo del usuario). No hay telemetría ni servidores de KAZE.
- El bloqueo de anuncios/rastreadores se realiza en Rust con `WebResourceRequested`: si el host coincide con las listas y el sitio no está en excepciones, se devuelve una respuesta 403 vacía. Se registra el número de peticiones bloqueadas por pestaña y global.
- Los campos capturados al dormir una pestaña nunca incluyen `input[type=password]`, `hidden` ni `file`, y no se escriben en disco. Las pestañas privadas no se pueden dormir.
- Los popups con `WindowFeatures` se dejan gestionar a WebView2 para que el flujo OAuth conserve `window.opener`; los enlaces normales que piden ventana nueva se abren en pestaña de KAZE.

### 2.4 RAM por pestaña y modo Sleep

- **Medición:** al pedir `tab_memory`, Rust llama a `ICoreWebView2Environment13::GetProcessExtendedInfos`. Para cada proceso `COREWEBVIEW2_PROCESS_KIND_RENDERER` obtiene PID y los `Source` de sus `ICoreWebView2FrameInfo`; lee `WorkingSetSize`/`PagefileUsage` con `OpenProcess` + `GetProcessMemoryInfo`; puntúa la coincidencia con la URL de cada pestaña (exacta 100, mismo host 70, subdominio 60) y reparte procesos compartidos. Devuelve `{tabs: {id: {bytes, private_bytes, mb, private_mb, processes, live, sleeping}}, total_renderer_mb, measured_at}`. `ui/08b-tab-hover.js` lo pide al pasar el cursor y pinta la tarjeta bajo la pestaña.
- **Dormir (`tab_sleep`):** se ejecuta en la página un script que captura scroll, medio (`currentSrc`, `currentTime`, `paused`, `muted`, `volume`) y campos no sensibles; en el bucle de eventos (`AppEvent::FinishSleep` → `finish_sleep`) se guarda `ResumeState`, se cierra el controlador WebView2 (lo que libera el renderer) y se marca `sleeping = true`. Un temporizador de respaldo de 3,5 s evita que una página colgada deje la petición pendiente.
- **Reanudar (`tab_wake`):** marca `sleeping = false`, activa la pestaña y `sync_active_tab` recrea la vista y navega a la URL. En `NavigationCompleted`, `apply_resume_after_navigation` inyecta `build_restore_script` con el `ResumeState`: recoloca scroll, rellena campos y espera al elemento `<video>/<audio>` para fijar `currentTime`, volumen, silencio y `play()` si estaba reproduciéndose. El estado se consume y se guarda la sesión.

### 2.5 Popups y flujos de inicio de sesión

`NewWindowRequested` consulta `args.WindowFeatures()` (`HasSize`, `Width`, `Height`). Si la página pide una ventana con tamaño (popup OAuth), **no** se marca `Handled` y WebView2 abre su propia ventana manteniendo `window.opener`; si no, se marca `Handled(true)` y se abre una pestaña nueva de KAZE. Las vistas de contenido activan `SetIsGeneralAutofillEnabled(true)` y `SetIsPasswordAutosaveEnabled(true)` en Rust.

## 3. Comandos IPC (`ui → Rust`)

`handle_ui_message` acepta `{cmd, args, id}`; responde `{type:"reply", id, ok, data|error}`. Los comandos sin `id` son notificaciones.

- **Ventana y diseño**: `ready`, `window` (`minimize`, `maximize`, `drag`, `fullscreen`, `close`, `window_state`), `layout`, `content_visible`.
- **Navegación**: `navigate`, `nav` (`back`, `forward`, `reload`, `hard_reload`, `stop`, `home`, `devtools`, `print`), `find`, `zoom`, `snapshot`.
- **Pestañas**: `tab_new`, `tab_new_many` (hasta 24 URLs, `private`, `activate`, `workspace`), `tab_close`, `tab_close_others`, `tab_close_right`, `tab_close_duplicates`, `tab_activate`, `tab_duplicate`, `tab_toggle_pin`, `tab_toggle_mute`, `tab_reorder`, `tab_reopen`, `tab_sleep`, `tab_wake`, `tab_memory`, `new_window`.
- **Biblioteca**: `bookmark_toggle`, `bookmark_remove`, `history_remove`, `history_clear`, `downloads_clear`, `download_action` (`pause`/`resume`/`cancel`), `note_add`, `note_update`, `note_delete`, `pin_add`, `pin_delete`, `flow_add`, `flow_delete`, `flow_clear`, `dial_add`, `dial_remove`, `dial_reset`.
- **Espacios y ajustes**: `workspace_add`, `workspace_set`, `workspace_remove`, `setting_set`, `settings_reset`, `data_export`, `data_import_text`.
- **Micro-funciones**: `micro_list` (catálogo con estado), `micro_set` (`{id, enabled}`; aplica y guarda el interruptor).
- **Extensiones**: `extensions_list`, `extension_install` (`{input}`; diferido, responde con la extensión pública), `extension_toggle` (`{id, enabled}`), `extension_remove` (`{id}`), `extension_popup` (`{id}` → `{id, name, title, html}`).
- **Importación**: `import_scan` → `{browsers, sqlite, count}`, `import_run` (`{profile, history, bookmarks, extensions}`) → `{record, queued}`.
- **Sitios anclados y uso**: `pin_site_add` (`{url, title}`) → sitio, `pin_site_remove` (`{id}`), `usage_list` → `UsageStats`, `usage_reset`, `debug_counters` → `{filter_hits, filters, views}`.
- **Privacidad**: `clear_browsing_data` (diferido; `ClearBrowsingDataAll` + historial/descargas/estadísticas/uso → `{cleared:true, at}`).
- **Sistema**: `light_mute`, `noise_mute`, `pause_media`, `air_used`, `memory`, `trim_memory`, `ai_ask`, `open_external`, `open_folder`, `set_default_browser` (registra KAZE en `HKCU` y abre Configuración de Windows).
- **Eventos Rust → UI**: `bootstrap`, `tabs`, `history`, `bookmarks`, `downloads`, `notes`, `pins`, `flow`, `speed_dials`, `workspaces`, `settings`, `stats`, `extensions`, `imports`, `micro_functions`, `pinned_sites`, `usage`, `reply`, `toast`, `shortcut`, `settings_reset`.

## 4. Interfaz (`ui/`)

| Archivo | Contenido |
|---|---|
| `index.html` | Esqueleto: `#bonsai-canvas` (100 % de la ventana), `#chrome-top` (pestañas, buscador, barra de herramientas, `#bookmarks-bar`; incluye `#fuji-canvas` dentro de `#drag-region` y el botón `#cws-install-btn` en la barra de direcciones), `#sidebar-rail`, `#sidebar-panel`, `#viewport` (`#internal-view` + `#content-slot`), overlay de direcciones, modal, tarjeta `#tab-hover` y toasts. |
| `00-base.css` | Tokens de color (tema claro/oscuro y 5 acentos), reset, tipografía, cristal (`glass`, `glass-strong`, `glass-soft`), botones, campos, switches, keyframes de viento. |
| `10-topbar.css` | Pestañas en píldora, barra de direcciones, controles de ventana, barra de búsqueda en página (desplaza el contenido 50 px). |
| `15-tab-hover.css` | Tarjeta flotante de pestaña (RAM/estado/Sleep) y pantalla «Pestaña en reposo». |
| `16-bookmarks-bar.css` | Barra de marcadores opcional y chips compactos. |
| `20-sidebar.css` | Riel de herramientas, panel lateral y componentes de lista/tarjetas. |
| `30-start.css` | Portada, buscador central, accesos rápidos, tarjeta de página externa, páginas internas y métricas. |
| `40-air.css` | Estilos de sonido y de los antiguos módulos Air/Boosts (en 0.4.0 solo se usa la parte de Sonidos de fondo). |
| `50-library-settings.css` | Ajustes, estadísticas, Acerca de y KAZE AI. |
| `55-v03.css` | Estilos de 0.3.0: animaciones de pestañas (`tab-enter`, `just-activated`, `closing`), zona de soltar enlaces, tarjetas de micro-funciones, extensiones, popup aislado, importación y paleta de comandos. |
| `56-v04.css` | Estilos de 0.4.0: Monte Fuji en la barra, glifos de sitios/extensiones anclados en el riel, botón «Añadir a KAZE» y panel «Uso de KAZE». |
| `60-overlays.css` | Overlay de direcciones, modales, toasts y menú. |
| `70-responsive.css` | Ajustes para ventanas compactas. |
| `01-icons.js` | Iconografía SVG propia y logo `KAZE_LOGO_SVG`. |
| `02-core.js` | Estado del cliente, puente `Kaze.send`/`notify`, tema y cristal, visibilidad del contenido, layout, toasts y modales. |
| `03-bonsai.js` | Escena de bonsái pixel art animada (`window.KazeBonsai`), 15 fps, pausable (se detiene sin foco o si no se ve), con viento y ráfagas. |
| `03b-fuji.js` | Escena pixel art del Monte Fuji en la barra de pestañas (`window.KazeFuji`): `mount`, `setEnabled`, `setTheme`, `setMotion`, `setWind`, `getInfo`, `destroy`. 8 fps, pausa sin foco, se adapta al ancho disponible y no captura el ratón. |
| `04-audio.js` | Motor Web Audio sintetizado (`window.KazeAudio`): 9 paisajes sonoros (los demás módulos de audio heredados ya no tienen interfaz). |
| `05-chrome.js` | Render de pestañas, barra de herramientas (incluido el botón «Añadir a KAZE» de Chrome Web Store y el chip de zoom), riel (herramientas + sitios anclados + extensiones + añadir + menú) y panel; acciones de ventana y espacio de trabajo. Incluye `renderTabs` por diferencias (`tabMotionOn`, `closeTabAnimated`). |
| `06-sidebar.js` | Paneles Sonidos de fondo, Marcadores, Historial, Descargas, Tableros, My Flow, KAZE AI, Uso de KAZE, Sitios anclados, Micro-funciones, Extensiones, Importar datos, Configuración rápida y Menú. (Air, Respiro, Boosts y Notas se retiraron en 0.4.0.) |
| `07-start.js` | Portada, accesos rápidos, ajustes completos, Acerca de, Rendimiento, pantalla de pestaña dormida y enrutado interno. Ajustes nuevos: DNT, GPC, Solo HTTPS, limpiar al cerrar, borrar ahora, carga rápida, animaciones de pestañas. |
| `08-overlays.js` | Overlay de sugerencias de dirección, buscar en página, modales y atajos de teclado (`Ctrl+Shift+P` → `command_palette`). |
| `08b-tab-hover.js` | Tarjeta hover de pestaña: pide `tab_memory`, muestra RAM/estado, botones Dormir/Reanudar (`Kaze.sleepTab`, `Kaze.wakeTab`). |
| `08c-v03.js` | Lógica de 0.3.0: paneles Micro-funciones (21 en 0.4.0), Extensiones (instalar/activar/quitar/popup), Importar datos (análisis, selección, ejecución, historial); paleta de comandos (`Kaze.openCommandPalette`); arrastrar y soltar URLs/pestañas en la barra (`Kaze.bindTabStripDnD`, `Kaze.parseDroppedUrls`). |
| `08d-v04.js` | Lógica de 0.4.0: detección de fichas de Chrome Web Store (`Kaze.cwsInfo`), instalación desde la ficha (`Kaze.installFromStorePage`), anclaje de la web actual (`Kaze.pinCurrentSite`), panel「`Sitios anclados` (`Kaze.renderPinnedPanel`), panel「`Uso de KAZE` (`Kaze.renderUsagePanel`) y montaje del Monte Fuji (`Kaze.mountFuji`). |
| `09-boot.js` | Arranque, recepción de mensajes de Rust (incluye `extensions`, `imports`, `micro_functions`, `pinned_sites`, `usage`), render inicial, observadores de tamaño y enlace de eventos estáticos (riel: abrir sitio anclado, abrir popup de extensión, abrir panel; botón de instalar de Chrome Web Store). El bonsái y el Fuji se montan tras enviar `ready` para acelerar el primer pintado. |

### 4.1 Bonsái pixel art

`ui/03-bonsai.js` dibuja en un buffer lógico de 340–420 px de ancho (escala de píxel casi entera) y lo vuelca con `imageSmoothingEnabled = false`. La escena tiene cielo por bandas, sol/luna, montañas, niebla, roca, suelo mineral, tronco y 7 placas de follaje con fases de vaivén propias, hojas y trazos de viento. `setWind(0..3)`, `setShift(0..120)` (desplaza el árbol cuando se abre el panel), `setTheme('light'|'dark')`, `setMotion(bool)`, `setEnabled(bool)` y `gust()`. Se apaga cuando no se ve (p. ej. en Configuración) para ahorrar CPU.

### 4.2 Audio sintetizado

`ui/04-audio.js` genera buffers de ruido blanco, rosa y marrón de 4 s y construye cada paisaje con filtros, LFOs y eventos puntuales; los binaurales usan dos osciladores panoramizados a izquierda/derecha; las campanas son parciales inarmónicos suaves. No se descarga ningún audio. La interfaz del módulo está probada con el arnés de Node del propio desarrollo (35/35 comprobaciones) y en la app con las pruebas E2E.

## 5. Datos y persistencia

- `%APPDATA%\KAZE\kaze-data.json`: ajustes, marcadores, historial (máx. 2500), descargas (con `can_resume`), notas, tableros, Flow, accesos rápidos, espacios de trabajo, sesión de pestañas (`session_tabs` con zoom, dormida, `resume` y activa), estadísticas y contador de IDs. Guardado atómico: `kaze-data.json.tmp` → rename, copia `kaze-data.json.bak` y carga de respaldo si el principal está corrupto.
- `%LOCALAPPDATA%\KAZE\WebView2`: perfil de WebView2 (cookies, caché, almacenamiento web, contraseñas/autofill gestionados por WebView2; las pestañas privadas usan InPrivate).
- `HKCU\Software\Clients\StartMenuInternet\KAZE` + `HKCU\Software\RegisteredApplications`: registro opcional de KAZE como navegador (lo hace el botón «Apps predeterminadas»; Windows pide confirmación).
- `%LOCALAPPDATA%\KAZE\bin\WebView2Loader.dll`: cargador extraído del ejecutable.
- `%USERPROFILE%\Pictures\KAZE\kaze-snapshot-*.png`: capturas hechas con «Captura de pantalla».
- `%USERPROFILE%\Downloads`: descargas, gestionadas por WebView2 y registradas por KAZE.
- Opcional con `KAZE_DEBUG=1`: `%APPDATA%\KAZE\kaze.log` con trazas de ciclo de vida (no se activa por defecto).

## 6. Compilación

`build.rs`:

1. Genera `kaze-fonts.css` incrustando en base64 `assets/fonts/{Sora,Manrope,JetBrainsMono}-var.woff2`.
2. Concatena `ui/*.css` en `kaze.css` y `ui/*.js` en `kaze.js` por orden alfabético.
3. Compila los recursos Windows con `winresource` si existe `assets/icon.ico`.

Dependencias Rust principales: `tao 0.38` (ventana y event loop), `webview2-com 0.39.1` + `windows 0.62` (COM de WebView2 y Win32), `serde`/`serde_json` (estado e IPC), `zip 2.6` (CRX/ZIP de extensiones), `raw-window-handle 0.6`, `winresource 0.1.34` (build). SQLite se lee de `winsqlite3.dll` (componente de Windows), sin dependencia Rust adicional.

## 7. Límites conocidos de esta arquitectura

- El motor de renderizado es WebView2 (Chromium): KAZE no reimplementa Blink/V8. La página carga con el perfil de WebView2 y las capacidades que expone el runtime instalado.
- Las extensiones son un subconjunto propio (`extensions.rs`): content scripts JS/CSS y popup aislado con `chrome.*` básico. WebView2 no expone la API de extensiones de Chrome, así que no se ejecutan service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications` ni páginas de opciones; cada tarjeta indica la compatibilidad real. Las pestañas privadas nunca ejecutan extensiones. El almacenamiento del popup se conserva en la sesión de KAZE mediante un puente de mensajes (el iframe va con `sandbox`, origen opaco).
- El modo privado usa InPrivate de WebView2; no oculta la IP ni sustituye a una VPN.
- DNT (`DNT: 1`) y GPC (`Sec-GPC: 1`) son cabeceras de petición que los sitios pueden ignorar; «Solo HTTPS» actualiza navegaciones y bloquea subrecursos `http://`, pero no sustituye a HSTS ni a una auditoría TLS.
- El Monte Fuji vive dentro de `#drag-region` (z-index 40 de `#chrome-top`) con `pointer-events: none`; las ventanas y paneles (paleta 64, popup de extensión 66, modal 70, avisos 85) se dibujan por encima. Se oculta solo si el hueco mide menos de ~72 px.
- Las estadísticas de uso («Uso de KAZE») solo cuentan tiempo con la ventana de KAZE en primer plano y no minimizada, en tics de 5 s; las pestañas privadas nunca suman tiempo de web. Se guardan cada 60 s y al cerrar.
- El filtro de peticiones registra únicamente los patrones necesarios (documentos/XHR/fetch, `http://` si Solo HTTPS y los dominios de anuncios/rastreadores activos). Si añades dominios extra o cambias los interruptores de privacidad/bloqueo, los filtros se reaplican a todas las vistas abiertas.
- El proxy se configura con `--proxy-server` en las opciones del entorno WebView2 y requiere reiniciar.
- La sesión de pestañas se guarda (incluidas las dormidas y su estado de reanudación). En modo **Equilibrado** (por defecto) viven hasta 2 vistas; en **Ultra ligero**, 1; en **Completo**, todas. Las vistas que se descargan por el límite de memoria se recargan al activarse; el modo Sleep explícito sí conserva scroll, campos no sensibles y posición del vídeo.
- Dormir libera el WebView2 de la pestaña, pero los procesos compartidos de WebView2 (browser, GPU, utility) siguen siendo la base del navegador; el modo Sleep ahorra la memoria del renderer de esa pestaña.
- El registro como navegador predeterminado prepara las claves de `HKCU`; Windows 10/11 siempre requiere que el usuario confirme en Configuración → Aplicaciones predeterminadas.
- Con la toolchain GNU, el icono se incrusta compilando desde una ruta sin espacios (p. ej. `subst K: ...` → `cd K:\`); `windres` de MinGW falla con `-I` en rutas con espacios.
