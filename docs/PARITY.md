# Paridad de funciones: Opera Air 142 → KAZE 0.4.0

Referencia de origen: [`docs/REA-OPERA-AIR.md`](REA-OPERA-AIR.md) (evidencia, rutas, IDs de cadenas y hashes de Opera Air 142.0.6098.64).
Estados: **Sí** = implementado y probado; **Parcial** = hay una versión funcional con límites explícitos; **No** = no implementado.

> **Cambio de rumbo en 0.4.0:** KAZE deja de perseguir las funciones de bienestar de Opera Air. Se retiran Air, Respiro (respiración, escaneo corporal, grounding), Boosts (Head Cleanse, Binaural Beats, Eye Support, Light Mute, Noise Mute) y Notas, y se conserva **solo Sonidos de fondo** de todo ese bloque. El objetivo pasa a ser un navegador extremadamente ligero y útil para equipos modestos.

## 1. Navegación base

| Función de Opera Air (evidencia REA) | KAZE 0.4.0 | Detalle |
|---|---|---|
| Pestañas, nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir cerrada (§3.1) | **Sí** | `src/app.rs` (`tab_*`), `ui/05-chrome.js`, arrastrar y soltar, menú y tarjeta de hover. Reordenar con línea de inserción. |
| **RAM por pestaña + modo Sleep** | **Sí (KAZE original)** | Hover en la pestaña con RAM real del renderer (Rust: `GetProcessExtendedInfos` + `GetProcessMemoryInfo`); «Dormir» libera la vista WebView2 (0 MB) sin cerrar la pestaña; reanudar restaura scroll, campos no sensibles y posición/estado del vídeo; persiste tras reinicio. |
| **Soltar enlaces en la barra de pestañas** | **Sí** | Arrastra URLs (`text/uri-list`, `text/plain`, `text/html`, `text/x-moz-url`) sobre `#tabstrip`: se abren como pestaña(s) nueva(s) (`tab_new` / `tab_new_many`, hasta 24). |
| **Monte Fuji pixel art en la barra de pestañas** | **Sí (KAZE original)** | Escena animada en el hueco libre de la barra (`ui/03b-fuji.js`, 8 fps, pausable, tema claro/oscuro, 4 niveles de ventisca). No captura el ratón; las ventanas y overlays quedan por encima. Ajuste `fuji`. |
| **Sitios anclados en el riel** | **Sí (KAZE original)** | Webs ancladas persistentes (`pinned_sites`) como botones del riel; un clic las abre en pestaña nueva. Panel «Sitios anclados», botón «+» del riel y «Anclar web actual» en la portada. Comandos `pin_site_add`, `pin_site_remove`. |
| **Extensiones en el riel** | **Sí (KAZE original)** | Cada extensión activa tiene su botón en el riel; al pulsarlo se abre su popup (o se avisa si no tiene). |
| **Uso de KAZE** | **Sí (KAZE original)** | Panel con tiempo total en KAZE, tiempo de hoy, gráfica de 7 días y ranking de webs con barras y porcentaje. Solo cuenta con KAZE en primer plano; nunca registra pestañas privadas. Ajuste `usage_tracking`, comando `usage_reset`. |
| Pestaña privada / incógnito (§3.1) | **Sí** | WebView2 InPrivate: sin historial, sin sesión compartida con la normal, sin extensiones, sin uso registrado, sin descargas persistentes; no se guarda en la sesión ni en «reabrir cerrada». Verificado en E2E (normal vs privada a la vez, y tras reiniciar). |
| Ventana nueva | **Sí** | Comando `new_window`; botón en Menú. |
| Ventanas aisladas y pestañas invitado (§3.1) | **No** | Solo privada InPrivate. |
| Barra de direcciones, URL, dominios, búsqueda web (§3.1) | **Sí** | `src/url.rs`; overlay con sugerencias de historial/marcadores; 7 motores + plantilla personalizada. |
| **Popups de acceso / OAuth** | **Sí** | Si `NewWindowRequested` trae `WindowFeatures` (tamaño), se deja abrir la ventana popup real de WebView2 conservando `window.opener` y `postMessage`; `target="_blank"` abre pestaña de KAZE. |
| **Autocompletado y contraseñas** | **Sí** | `IsGeneralAutofillEnabled` y `IsPasswordAutosaveEnabled` activados; cookies persistentes en `%LOCALAPPDATA%\KAZE\WebView2`. |
| **Barra de marcadores** | **Sí** | Opcional (Configuración → Apariencia); clic navega, clic central abre en pestaña nueva. |
| **Restauración de sesión** | **Sí** | Por defecto al iniciar; guarda pestañas, activa, zoom y dormidas con su estado de reanudación. El guardado tras navegar es diferido (tic de 5 s o al cerrar). |
| Historial, marcadores, descargas (§3.1) | **Sí** | Paneles en `ui/06-sidebar.js`; persistencia en `kaze-data.json` (guardado atómico + `.bak`); descargas nativas de WebView2 con pausar/reanudar/cancelar. |
| **Registro como navegador predeterminado** | **Sí** | Comando `set_default_browser`: registra `HKCU\Software\Clients\StartMenuInternet\KAZE` (`Capabilities`, `URLAssociations` http/https, `RegisteredApplications`) y abre Configuración de Windows. |
| Extensiones de Chrome/Edge (§3.1) | **Parcial** | Instala desde Chrome Web Store (ID/URL y botón **«Añadir a KAZE»** al entrar en la ficha), URL directa `.crx`/`.zip`, `.crx`/`.zip` local y carpeta desempaquetada; ejecuta **content scripts** (JS/CSS; solo marco principal salvo `all_frames: true`) y el **popup** con un puente `chrome.*` básico. **No** ejecuta service workers/background, webRequest/declarativeNetRequest, nativeMessaging, alarms, notifications ni páginas de opciones. Cada tarjeta muestra su compatibilidad real. Ver sección 8. |
| Lector / guardar página / PDF (§3.1) | **No** | Hay impresión del sistema (`Ctrl+P`, que permite «Microsoft Print to PDF»). |
| Zoom (§3.1) | **Sí** | `Ctrl +`, `Ctrl -`, `Ctrl 0`; chip de zoom en la barra; zoom por pestaña. |
| Atajos (§3.1) | **Parcial** | Set amplio en Configuración → Atajos; no es personalizable. `Ctrl+Shift+P` abre la paleta de comandos. |

## 2. Interfaz

| Función de Opera Air (evidencia REA) | KAZE 0.4.0 | Detalle |
|---|---|---|
| Speed Dial / Acceso rápido (§3.2.1) | **Sí** | 6 accesos por defecto en la portada, añadir/quitar, restablecer. Además, sitios anclados en el riel. |
| Barra lateral configurable (§3.2.3) | **Sí** | Riel con herramientas activables en Configuración → Barra lateral (por defecto: Sonidos de fondo, Marcadores, Historial, Descargas, Uso, Sitios anclados, Extensiones, Micro-funciones, Importar datos, Configuración) + sitios anclados + extensiones + botón «+» + menú. |
| Temas y fondos (§3.2.4) | **Parcial** | Claro/Oscuro/Automático, 5 acentos, intensidad del cristal, bonsái claro/nocturno y niveles de viento. No hay editor de fondos. |
| Modo oscuro (§3.2.5) | **Parcial** | UI, bonsái y Fuji nocturnos; no fuerza el modo oscuro en páginas web. |
| Pantalla dividida (§3.2.6) | **No** | Una página visible a la vez. |
| Workspaces (§3.2.7) | **Sí** | Espacios de trabajo con pestañas propias; cambio desde el botón superior, la paleta o Configuración → Barra lateral. |
| Tab islands (§3.2.8) | **Parcial** | Los espacios de trabajo agrupan pestañas. |
| Pinboards (§3.2.9) | **Sí** | Panel de tableros con título, URL y nota. |
| Snapshot (§3.2.10) | **Parcial** | Captura la página visible a PNG en `Imágenes\KAZE`; sin editor. |
| Panel lateral / AI (§3.2.11) | **Sí** | Panel lateral con Sonidos de fondo, Marcadores, Historial, Descargas, Tableros, My Flow, KAZE AI, Uso, Sitios anclados, Micro-funciones, Extensiones, Importar datos, Configuración y Menú. |
| Apariencia Zen/Air (§3.2.12) | **Sí** | Inspirada en la disposición de Opera Air; paleta, cristal, logo, bonsái y Fuji propios. |
| **Barra de búsqueda en página (`Ctrl+F`)** | **Sí** | Encuentra texto en la página activa; la página se recoloca justo bajo la barra (50 px). |
| **Paleta de comandos (`Ctrl+Shift+P`)** | **Sí** | Busca pestañas y ejecuta comandos (incluye anclar web actual, abrir Uso, extensiones, Chrome Web Store, ajustes…). |

## 3. Funciones Air / bienestar

| Función de Opera Air (evidencia REA) | KAZE 0.4.0 | Detalle |
|---|---|---|
| **Soundscapes**: 25 paisajes / 100 pistas (§3.3.2) | **Parcial (conservado)** | 9 paisajes sintetizados offline: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café. Volumen y temporizador 15/30/60 min. Es lo único que queda del bloque Air. |
| **Boosts** (12 temas, 40 binaurales, música, 13 sonidos) (§3.3.1) | **Retirado en 0.4.0** | — |
| **Take a Break**: respiración, escaneo corporal, grounding (§3.3.3, §3.4) | **Retirado en 0.4.0** | — |
| **Head Cleanse** (§3.3.4) | **Retirado en 0.4.0** | — |
| **Eye Support** (§3.3.6) | **Retirado en 0.4.0** | El filtro heredado sigue en el código por compatibilidad, sin controles en la interfaz. |
| **Funciones de concentración / notas** (§3.3.5) | **Notas retiradas en 0.4.0** | El modo enfoque también se retiró. |
| **Inara (gato) y puntos de uso** (§3.3.7) | **No** | — |
| **Volume Booster, Lucid mode, video pop-out** (§3.3.8) | **No** | — |
| Botón de pánico (§3.3.8) | **Sí** | «Modo discreto» en el Menú: vuelve a la portada y oculta la página actual. |

## 4. Herramientas y productividad

| Función | KAZE 0.4.0 | Detalle |
|---|---|---|
| Notas (§3.5) | **Retirado en 0.4.0** | — |
| My Flow (§3.5) | **Sí (local)** | Añadir texto/enlaces, adjuntar página actual, eliminar; sin sincronización. |
| Reproductor / mini reproductor (§3.5) | **No** | — |
| Captura de pantalla (§3.5) | **Sí** | Captura PNG de la vista activa; sin editor. |
| KAZE AI (sustituye a Opera AI/Aria) | **Parcial** | Panel y puente WinHTTP a `/chat/completions` con URL, modelo y clave propios. Sin funciones de agente autónomo. |
| VPN gratuita y VPN Pro | **No** | KAZE no incluye servidores VPN. Se puede configurar un proxy propio (`--proxy-server`). |
| Sincronización de cuenta | **No** | Respaldo/importación local JSON. |
| Cashback y servicios de Opera | **No** | Servicios propietarios de Opera. |
| Ad Blocker / Tracker Blocker | **Sí (propio, estilo red de Brave)** | Filtro en Rust con `WebResourceRequested`: 60 dominios de anuncios + 45 de rastreadores + dominios extra + excepciones por sitio, con coincidencia sin asignar memoria. Solo intercepta los dominios activos (ver sección 10). |
| Protección anti-criptominería, Paste Protect, etc. | **No** | No implementado. |
| Bloquear trackers con EasyList de Opera | **Parcial** | Listas propias más pequeñas y transparentes; no se redistribuyen las listas de Opera ni EasyList. |

## 5. Configuración

| Área | KAZE 0.4.0 |
|---|---|
| Apariencia | Tema, acento, cristal, barra de marcadores, **Monte Fuji en la barra de pestañas**, **animaciones de pestañas**, ventisca, bonsái, animaciones, reducir movimiento, CSS propio por página. |
| Inicio y búsqueda | Nombre, comportamiento al iniciar (inicio, **restaurar sesión** o página propia), página de inicio, motor y plantilla personalizada. |
| Privacidad y datos | **DNT**, **GPC**, **Solo HTTPS**, **Limpiar datos al cerrar**, **Estadísticas de uso locales**, **Borrar caché, cookies e historial ahora**, ad/tracker block, dominios extra, excepciones, proxy, KAZE AI (URL/modelo/clave), exportar datos, apps predeterminadas. |
| Rendimiento | RAM/vistas/pestañas, modo de memoria (**Equilibrado por defecto**, Ultra ligero, Completo), **Carga rápida de páginas**, zoom por defecto, liberar memoria. |
| Barra lateral | Herramientas visibles (sin Air, Boosts, Respiro ni Notas) y espacios de trabajo. |
| Atajos | Lista completa (incluye `Ctrl+Shift+P` → paleta de comandos). |
| Acerca de | Versión, motor WebView2, ruta de datos, licencia, enlaces. |
| Restablecer ajustes | Botón con confirmación. |

## 6. Servicios que no se pueden clonar sin servidores

La evidencia REA (§5) identifica los servicios en la nube de Opera (VPN, Opera AI/Aria, sincronización, Cashback, CDN `air.operacdn.com`). KAZE no los suplanta ni los simula: usa proxy propio opcional, IA opcional con clave del usuario, datos locales y sonido sintetizado. KAZE no es un clon literal de todos los servicios de Opera Air.

## 7. Micro-funciones (21 en 0.4.0)

Catálogo en `src/micro.rs` (`CATALOG`), servido en `bootstrap`/`micro_list` y dibujado en el panel **Micro-funciones** (`ui/08c-v03.js`). En 0.4.0 se retiran las 9 de bienestar; quedan:

| # | ID | Nombre | Categoría | Acción / ajuste |
|---:|---|---|---|---|
| 1 | `soundscapes` | Sonidos de fondo | Sonido | Abre el panel de sonidos (9 paisajes, volumen, temporizador). |
| 2 | `tab_sleep` | Dormir pestañas (Sleep) | Pestañas | Duerme la pestaña activa (0 MB, restaura estado). |
| 3 | `tab_reopen` | Deshacer cierre de pestaña | Pestañas | `tab_reopen` (Ctrl+Shift+T). |
| 4 | `tab_duplicate` | Duplicar pestaña | Pestañas | `tab_duplicate` de la activa. |
| 5 | `tab_pin_mute` | Fijar y silenciar pestañas | Pestañas | Fija la activa y alterna el silencio. |
| 6 | `tab_cleanup` | Limpieza de pestañas | Pestañas | `tab_close_duplicates` (también existen `tab_close_others` y `tab_close_right`). |
| 7 | `tab_animations` | Animaciones de pestañas | Pestañas | Interruptor `tab_animations`. |
| 8 | `tab_drop_open` | Soltar enlaces en la barra de pestañas | Pestañas | Arrastra URLs sobre `#tabstrip`. |
| 9 | `session_restore` | Restaurar sesión anterior | Pestañas | Abre Configuración → Inicio y búsqueda. |
| 10 | `workspaces` | Espacios de trabajo | Pestañas | Cambia al siguiente espacio. |
| 11 | `command_palette` | Paleta de comandos y pestañas | Pestañas | Abre la paleta (Ctrl+Shift+P). |
| 12 | `browser_import` | Importar datos de otro navegador | Privacidad | Abre el panel Importar datos. |
| 13 | `ad_block` | Bloqueo de anuncios | Privacidad | Interruptor `ad_block`. |
| 14 | `tracker_block` | Bloqueo de rastreadores | Privacidad | Interruptor `tracker_block`. |
| 15 | `dnt_gpc` | Do Not Track + Global Privacy Control | Privacidad | Interruptor `dnt` (+ `gpc`). |
| 16 | `https_only` | Solo HTTPS | Privacidad | Interruptor `https_only`. |
| 17 | `clear_on_exit` | Limpiar datos al cerrar | Privacidad | Interruptor `clear_on_exit`. |
| 18 | `clear_now` | Limpiar caché y cookies ahora | Privacidad | Comando `clear_browsing_data` con confirmación. |
| 19 | `private_tabs` | Pestañas privadas (InPrivate) | Privacidad | Abre una pestaña privada. |
| 20 | `proxy` | Proxy propio | Privacidad | Abre Configuración → Privacidad. |
| 21 | `extensions` | Extensiones ligeras | Privacidad | Abre el panel Extensiones. |

Las 9 retiradas (pausa consciente programada, respiración guiada, Head Cleanse, binaurales, Light Mute, Noise Mute, Eye Support, Bonsái y viento, modo enfoque) ya no existen en el catálogo (comprobado por `micro::tests::catalog_lists_useful_functions_by_category` y por `v04-check.mjs`).

## 8. Extensiones ligeras: qué hace KAZE y qué no

Implementado en `src/extensions.rs` (sin depender de APIs de extensiones de WebView2, que no existen) y `ui/08c-v03.js` + `ui/08d-v04.js`:

| Capacidad | KAZE 0.4.0 | Detalle |
|---|---|---|
| Instalar desde la Chrome Web Store abierta en KAZE | **Sí** | Al entrar en una ficha (`chromewebstore.google.com/detail/…/<ID>`, `chrome.google.com/webstore/…/<ID>`), la barra muestra **«Añadir a KAZE»** (`#cws-install-btn`). Llama al comando `extension_install` con la URL; se descarga el CRX de `clients2.google.com/service/update2/crx`. |
| Instalar por ID o URL de Chrome Web Store pegada en el panel | **Sí** | Campo «Instalar extensión» del panel. |
| Instalar desde URL directa `.crx` / `.zip` | **Sí** | `install_from_value`. |
| Instalar `.crx`, `.zip` o carpeta local (desempaquetada) | **Sí** | También `file:///…`; tamaño máximo 48 MB. |
| Leer `manifest.json` (v2 y v3), `default_locale`, `_locales` | **Sí** | Resuelve `__MSG_clave__` en nombre/descripción/título y expone los mensajes a `chrome.i18n.getMessage`. |
| Content scripts JS y CSS con `matches`, `exclude_matches`, `run_at`, `all_frames` | **Sí** | Registrados con `AddScriptToExecuteOnDocumentCreated` por vista no privada. Por defecto solo en el marco principal (se ahorra trabajo en iframes). |
| Popup | **Sí** | Iframe `srcdoc` con `sandbox="allow-scripts allow-forms allow-modals"` (origen opaco); incrusta `<script src>`, `<link rel="stylesheet">` e `<img src>` locales. |
| Puente `chrome.*` del popup | **Parcial** | `storage.local/sync/session`, `runtime.id/getManifest/getURL/sendMessage(no-op)/lastError`, `i18n.getMessage`, `tabs.query` (vacío), `tabs.create` (abre pestaña http/https en KAZE). |
| Almacenamiento del popup | **Parcial** | Emulado en el iframe aislado y puenteado al proceso de interfaz; persiste al reabrir el popup durante la sesión de KAZE. Los content scripts usan `localStorage` de la página con clave `__kaze_ext_store_<id>__`. |
| Extensión en el riel lateral | **Sí** | Botón por extensión activa; clic → popup o aviso si no tiene. |
| Activar/desactivar, quitar | **Sí** | Al desactivar se retira su CSS inyectado y deja de añadirse a páginas nuevas; su JS ya ejecutado no se deshace hasta recargar. |
| Pestañas privadas | **Nunca** | No reciben scripts ni CSS de extensiones. |
| Service workers / background / páginas de opciones | **No** | Se indica en la tarjeta («Usa background/service worker: KAZE no ejecuta procesos en segundo plano»). |
| `webRequest`, `declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications`, `scripting`, `contextMenus` | **No** | Se anotan como limitación («Parcial»/«Limitada»). |
| Compatibilidad literal con «cualquier extensión» | **No** | Imposible sin la API de extensiones de Chrome/Edge; KAZE indica por extensión qué parte funciona. Las extensiones sin content scripts ni popup se guardan como registro sin efecto («Limitada»). |

## 9. Importar datos de otros navegadores

`src/import.rs` + `src/sqlite.rs` (`winsqlite3.dll`) + panel **Importar datos** (`ui/08c-v03.js`).

| Navegador / fuente | Historial | Marcadores | Extensiones |
|---|---|---|---|
| Google Chrome, Chrome Beta, Microsoft Edge, Brave, Vivaldi, Chromium, Yandex | **Sí** (`History` → `urls`) | **Sí** (`Bookmarks`) | **Parcial**: carpetas en `Extensions/<id>/<versión>` (o ruta de `Secure Preferences`/`Preferences`). Si solo hay ID de Chrome Web Store, se descarga en Chrome, Chrome Beta, Brave, Vivaldi, Chromium, Opera, Opera Air y Opera GX; en Edge/Yandex no (usan su propia tienda) y se indica. |
| Opera, Opera Air, Opera GX | **Sí** (`%LOCALAPPDATA%` y `%APPDATA%`, sin duplicar perfiles) | **Sí** | **Parcial** (mismo criterio) |
| Mozilla Firefox | **Sí** (`places.sqlite` → `moz_places`) | **Sí** (`moz_bookmarks` + `moz_places`) | **Parcial**: addons activos de `extensions.json` con carpeta o `.xpi` local. |

- Solo lectura: copia temporal de cada base SQLite antes de consultarla; nunca modifica los datos de origen.
- No se importan contraseñas, cookies, tarjetas, historial de formularios, almacenamiento local ni pestañas abiertas.
- Deduplicación por URL; reimportar una extensión local actualiza la existente (ID estable por origen).
- Variables de prueba: `KAZE_IMPORT_LOCALAPPDATA` y `KAZE_IMPORT_APPDATA`.

## 10. Privacidad, bloqueo y velocidad

| Función | KAZE 0.4.0 | Detalle |
|---|---|---|
| Do Not Track | **Sí** (por defecto) | `DNT: 1` en documentos, XHR y fetch (filtros `*` por contexto), mediante `WebResourceRequested` + `SetHeader`. |
| Global Privacy Control | **Sí** (por defecto) | `Sec-GPC: 1` en los mismos contextos. Interruptor conjunto con DNT. |
| Bloqueo de anuncios | **Sí** (por defecto) | 60 dominios de anuncios + dominios extra. Filtro en Rust en `WebResourceRequested` con coincidencia sin reservas de memoria. |
| Bloqueo de rastreadores | **Sí** (por defecto) | 45 dominios de analítica/seguimiento con el mismo mecanismo. |
| Excepciones por sitio y dominios extra | **Sí** | Se evalúan en el callback antes de bloquear. |
| Solo HTTPS | **Parcial** | Actualiza navegaciones `http://` a `https://` y bloquea subrecursos `http://` (salvo hosts locales). No sustituye a HSTS. |
| Limpieza al salir / borrar ahora | **Sí** | `clear_on_exit` y `clear_browsing_data` (`ClearBrowsingDataAll`); «Borrar ahora» también borra las estadísticas de uso. |
| Carga rápida | **Sí** (por defecto) | `fast_loads`: `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings`, `--no-first-run`, `--disable-features=msSmartScreenProtection`. |
| Vistas perezosas y páginas internas sin WebView2 | **Sí** | — |
| Animaciones económicas | **Sí** | Sin barrido infinito en la pestaña activa; bonsái 15 fps con pausa sin foco; Fuji 8 fps con pausa sin foco; placeholder externo sin spinner en bucle. |
| Telemetría / cuentas | **No existen** | — |

**Coste del filtro**: `WebResourceRequested` se registra solo si hay alguna función activa (DNT, GPC, Solo HTTPS, bloqueo de anuncios o rastreadores) y usa un único patrón `*`; con todo desactivado no hay ninguna llamada a KAZE por petición. El comando de diagnóstico `debug_counters` devuelve `filters` (patrones activos) y `filter_hits` (peticiones interceptadas). Se probó registrar un patrón por dominio (108 patrones) para no interceptar cada recurso, pero `AddWebResourceRequestedFilter` cuesta ~10–25 ms por llamada en WebView2 (~2,8 s por vista nueva), así que se descartó.

## 11. Resumen de lo pedido para 0.4.0

| Petición | Estado | Dónde |
|---|---|---|
| Quitar respiración/ejercicios y todo eso, dejar solo sonidos de fondo, quitar notas | **Sí** | `src/micro.rs`, `ui/06-sidebar.js`, `ui/05-chrome.js`, portada/menú/ajustes. |
| Anclar webs en la barra lateral y guardarlas | **Sí** | `src/state.rs` (`PinnedSite`), `src/app.rs` (`pin_site_*`), `ui/05-chrome.js`, `ui/08d-v04.js`. |
| Poder poner extensiones en la barra lateral | **Sí** | Botones de extensiones activas en `renderSidebar`; `ui/09-boot.js` maneja el clic. |
| Instalar extensiones entrando en Chrome Web Store | **Sí / Parcial** | Botón «Añadir a KAZE» en la barra (`ui/05-chrome.js`, `ui/08d-v04.js`), tarjeta de la tienda en el panel Extensiones; subconjunto de extensiones compatibles documentado. |
| Ver tiempo de uso del navegador y webs con más tiempo | **Sí** | `UsageStats` en `src/state.rs`, `usage_tick` en `src/app.rs`, panel «Uso de KAZE» en `ui/08d-v04.js`. |
| Asegurar que el modo incógnito funciona | **Sí** | `create_view(private)`, filtros en historial/uso/extensiones/sesión/descargas; suite `v04-check.mjs`. |
| Animación del Monte Fuji pixel art en la barra de pestañas, estilo ventisca suave, con ventanas por encima | **Sí** | `ui/03b-fuji.js`, `ui/56-v04.css`, `ui/index.html` (`#fuji-canvas` en `#drag-region`), ajuste `fuji`. |
| Muy liviano y carga ultra rápida | **Sí (mejorado)** | Filtro solo si hace falta y sin clones por petición, listas sin asignaciones, guardado diferido, sin barrido infinito en GPU, spinner eliminado, animaciones a 15/8 fps con pausa. Ver `docs/PERFORMANCE.md` y `docs/TESTING.md`. |
| Adblocker nativo tipo Brave | **Sí (capa de red)** | `src/blocklist.rs` + `WebResourceRequested` por dominio; 60 + 45 dominios y listas propias ampliables en Ajustes. |
| Lo más privado posible (solo Windows) | **Sí** | DNT/GPC, Solo HTTPS, limpieza al salir/ahora, bloqueo, pestañas privadas aisladas, sin cuentas ni telemetría, uso local desactivable. |
| Bonito, estético y limpio | **Sí** | Monte Fuji pixel art en la barra, bonsái a 15 fps, menos paneles, capturas nuevas en `docs/screenshots/`. |
| Verificar que todo funciona | **Sí** | Ver sección 12 y `docs/TESTING.md`. |

## 12. Evidencia de pruebas (release 0.4.0)

Binario probado: `dist/KAZE.exe` release 0.4.0, 4 499 968 bytes, SHA-256 `9A41102FA3031A02C4773D662949CE412F1DA4B411B9D48F1FFA1B7AC506350B`.

- `cargo test -j 1`: **24/24** (`research/logs-cargo-test-0.4.0.txt`).
- `scripts/dev/v04-check.mjs`: **80/80** (`EXIT=0`, `research/logs-release-0.4.0-v04.txt`, `research/v04-check-result.json`).
- `scripts/dev/v03-check.mjs` (actualizada): **105/105** (`EXIT=0`, `research/logs-release-0.4.0-v03.txt`, `research/v03-check-result-0.4.0.json`).
- Suites existentes: features **23/23**, navigation **17/17**, ai **7/7**, sound **13/13**, misc **18/18** (`research/logs-release-0.4.0-*.txt`).
- Prueba manual real `scripts/dev/manual-e2e.mjs`: **48/48** (`EXIT=0`, `research/logs-manual-release-0.4.0.txt`, `research/manual-e2e-release-0.4.0.json`).
- Chrome Web Store en vivo `scripts/dev/v03-cws-live.mjs`: **OK** — `fihnjjcciajhdojfnbdddfaoknhalnja` («I don't care about cookies» 3.7.1) instalada en 1 240 ms (`research/logs-release-0.4.0-cws-live.txt`).
- Memoria y tiempos: **202.5 MB** privados en portada y **218.5 MB** con `example.com`; arranque frío **2 532 ms**, caliente **2 233 ms**; CPU en reposo 21.4 % (portada) / 20.8 % (página externa) frente a 251.6 % / 50.5 % en 0.3.0 ([`docs/PERFORMANCE.md`](PERFORMANCE.md)).

Detalle completo en [`docs/TESTING.md`](TESTING.md).
