# Paridad de funciones: Opera Air 142 → KAZE 0.3.0

Referencia de origen: [`docs/REA-OPERA-AIR.md`](REA-OPERA-AIR.md) (evidencia, rutas, IDs de cadenas y hashes de Opera Air 142.0.6098.64).
Estados: **Sí** = implementado y probado; **Parcial** = hay una versión funcional con límites explícitos; **No** = no implementado.

## 1. Navegación base

| Función de Opera Air (evidencia REA) | KAZE 0.3.0 | Detalle |
|---|---|---|
| Pestañas, nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir cerrada (§3.1) | **Sí** | `src/app.rs` (`tab_*`), `ui/05-chrome.js`, arrastrar y soltar, menú y tarjeta de hover. **Nuevo en 0.3.0:** arrastrar URLs desde otra pestaña, navegador o app y soltarlas sobre la barra de pestañas (`#tabstrip`) las abre como pestaña(s) nueva(s); incluye lista de URLs y reordenación interna con línea de inserción. |
| **RAM por pestaña + modo Sleep** | **Sí (KAZE original)** | Hover en la pestaña con RAM real del renderer (Rust: `GetProcessExtendedInfos` + `GetProcessMemoryInfo`); «Dormir» libera la vista WebView2 (0 MB) sin cerrar la pestaña; reanudar restaura scroll, campos no sensibles y posición/estado del vídeo; persiste tras reinicio. Opera Air no tiene esta función. |
| Pestaña privada / incógnito (§3.1) | **Sí** | WebView2 InPrivate (`CreateCoreWebView2ControllerWithOptions`), sin historial ni sesión; insignia `Priv`; las privadas no se duermen ni se guardan y **nunca ejecutan extensiones**. |
| Ventana nueva | **Sí** | Comando `new_window` (abre otra instancia de KAZE); botón en Menú. |
| Ventanas aisladas y pestañas invitado (§3.1) | **No** | Solo privada InPrivate. |
| Barra de direcciones, URL, dominios, búsqueda web (§3.1) | **Sí** | `src/url.rs`; overlay con sugerencias de historial/marcadores; 7 motores + plantilla personalizada. |
| **Popups de acceso / OAuth** | **Sí** | Si `NewWindowRequested` trae `WindowFeatures` (tamaño), se deja abrir la ventana popup real de WebView2 conservando `window.opener` y `postMessage`; `target="_blank"` abre pestaña de KAZE. Probado con login por popup y `postMessage`. |
| **Autocompletado y contraseñas** | **Sí** | `IsGeneralAutofillEnabled` y `IsPasswordAutosaveEnabled` activados; cookies persistentes en `%LOCALAPPDATA%\KAZE\WebView2`. |
| **Barra de marcadores** | **Sí** | Opcional (Configuración → Apariencia); clic navega, clic central abre en pestaña nueva. |
| **Restauración de sesión** | **Sí** | Por defecto al iniciar; guarda pestañas, activa, zoom y dormidas con su estado de reanudación. |
| Historial, marcadores, descargas (§3.1) | **Sí** | Paneles en `ui/06-sidebar.js`; persistencia en `kaze-data.json` (guardado atómico + `.bak`); descargas nativas de WebView2 con pausar/reanudar/cancelar. |
| **Registro como navegador predeterminado** | **Sí** | Comando `set_default_browser`: registra `HKCU\Software\Clients\StartMenuInternet\KAZE` (`Capabilities`, `URLAssociations` http/https, `RegisteredApplications`) y abre Configuración de Windows. Windows exige la confirmación final del usuario. |
| Extensiones de Chrome/Edge (§3.1) | **Parcial** | **Nuevo en 0.3.0.** KAZE instala extensiones de Chrome Web Store (ID o URL), `.crx`/`.zip` por URL directa, `.crx`/`.zip` locales y carpetas desempaquetadas; ejecuta **content scripts** (JS y CSS) y el **popup** con un puente `chrome.*` básico. **No** ejecuta service workers/background, webRequest/declarativeNetRequest, nativeMessaging, alarms, notifications, páginas de opciones ni mensajería entre contextos. Cada extensión muestra su compatibilidad real («Compatible», «Parcial» o «Limitada»). Detalle en la sección 9. |
| Lector / guardar página / PDF (§3.1) | **No** | Hay impresión del sistema (`Ctrl+P`, que permite «Microsoft Print to PDF»); no hay modo lector ni guardado directo a PDF. |
| Zoom (§3.1) | **Sí** | `Ctrl +`, `Ctrl -`, `Ctrl 0`; chip de zoom en la barra; zoom por pestaña. |
| Atajos (§3.1) | **Parcial** | Set amplio en `docs/ARCHITECTURE.md`, Configuración → Atajos y barra de ayuda; no es personalizable. **Nuevo en 0.3.0:** `Ctrl+Shift+P` abre la paleta de comandos y pestañas. |

## 2. Interfaz

| Función de Opera Air (evidencia REA) | KAZE 0.3.0 | Detalle |
|---|---|---|
| Speed Dial / Acceso rápido (§3.2.1) | **Sí** | 6 accesos por defecto, añadir/quitar, restablecer; portada KAZE. |
| Barra lateral configurable (§3.2.3) | **Sí** | Riel con herramientas activables en Configuración → Barra lateral (ahora 14: incluye Micro-funciones, Importar datos y Extensiones); panel deslizante glass. |
| Temas y fondos (§3.2.4) | **Parcial** | Claro/Oscuro/Automático, 5 acentos, intensidad del cristal, bonsái claro/nocturno y niveles de viento. No hay editor de fondos ni fondos personalizados. |
| Modo oscuro (§3.2.5) | **Parcial** | UI y bonsái nocturno; no fuerza el modo oscuro en páginas web. |
| Pantalla dividida (§3.2.6) | **No** | Una página visible a la vez; las demás viven o se duermen/liberan. |
| Workspaces (§3.2.7) | **Sí** | Espacios de trabajo con pestañas propias; cambio desde el botón superior, la paleta o Configuración → Barra lateral. |
| Tab islands (§3.2.8) | **Parcial** | Los espacios de trabajo agrupan pestañas; no hay islas dentro de un mismo espacio. |
| Pinboards (§3.2.9) | **Sí** | Panel de tableros con título, URL y nota; guardar pestaña actual. |
| Snapshot (§3.2.10) | **Parcial** | Captura la página visible a PNG en `Imágenes\KAZE`; sin editor ni anotaciones. |
| Panel lateral / AI (§3.2.11) | **Sí** | Panel lateral con Air, Boosts, Respiro, Sonidos, Notas, Bibliotecas, Micro-funciones, Importar datos, Extensiones, KAZE AI (OpenAI-compatible) y Menú. |
| Apariencia Zen/Air (§3.2.12) | **Sí** | Inspirada en la disposición de Opera Air; paleta, cristal, logo y bonsái propios. El fondo cubre el 100 % de la ventana. |
| **Barra de búsqueda en página (`Ctrl+F`)** | **Sí** | Encuentra texto en la página activa; la página se recoloca justo bajo la barra (50 px). |

## 3. Funciones Air

| Función de Opera Air (evidencia REA) | KAZE 0.3.0 | Detalle |
|---|---|---|
| **Boosts** con 12 temas, 40 binaurales, música y 13 sonidos (§3.3.1) | **Parcial** | **Binaurales 1–40 Hz** en la interfaz (rango completo de Opera Air), 9 paisajes sonoros sintetizados, Noise Mute, Light Mute y Eye Support. Sin música ni temas con audio de Opera. |
| **Soundscapes**: 25 paisajes / 100 pistas (§3.3.2) | **Parcial** | 9 paisajes sintetizados offline: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café. Temporizador 15/30/60 min. |
| **Take a Break**: 16 ejercicios de 4 tipos (§3.3.3, §3.4) | **Parcial** | 4 patrones de respiración (Caja, 4·7·8, Coherente 5·5, Calma 4·2·6), duraciones 1/3/5 min, escaneo corporal en 4 zonas y grounding 5·4·3·2·1. Sin voz guiada ni audios originales. |
| **Head Cleanse** (§3.3.4) | **Sí (KAZE original)** | No existe en Opera Air 142 según la evidencia REA; KAZE ofrece una limpieza sonora propia de 60 s (pad + 3 campanas + acorde final). |
| **Eye Support** (§3.3.6) | **Sí** | Brillo (50–130 %), contraste (80–130 %) y filtros Normal / Cálido / Blanco y negro / Nocturno, persistentes y aplicados al cargar cada página; más Light Mute, temas y reducción de movimiento. |
| **Funciones de concentración / notas** (§3.3.5) | **Parcial** | Notas implementadas y persistentes; el Reproductor independiente no existe. **Nuevo en 0.3.0:** Modo enfoque. |
| **Inara (gato) y puntos de uso** (§3.3.7) | **No** | No se incluye mascota ni economía de puntos. |
| **Volume Booster, Lucid mode, video pop-out** (§3.3.8) | **No** | — |
| Botón de pánico (§3.3.8) | **Sí** | «Modo discreto» en el Menú: vuelve a la portada y oculta la página actual. |

## 4. Herramientas y productividad

| Función de Opera Air (evidencia REA) | KAZE 0.3.0 | Detalle |
|---|---|---|
| Notas (§3.5) | **Sí** | CRUD en panel lateral, persistente. |
| My Flow (§3.5) | **Sí (local)** | Añadir texto/enlaces, adjuntar página actual, eliminar; sin sincronización entre dispositivos. |
| Reproductor / mini reproductor (§3.5) | **No** | — |
| Captura de pantalla (§3.5) | **Sí** | Captura PNG de la vista activa; sin editor. |
| KAZE AI (sustituye a Opera AI/Aria) | **Parcial** | Panel y puente WinHTTP a `/chat/completions` con URL, modelo y clave propios. Sin funciones de agente/navegación autónoma. |
| VPN gratuita y VPN Pro | **No** | KAZE no incluye servidores VPN. Se puede configurar un proxy propio (`--proxy-server`) en Configuración → Privacidad y datos. |
| Sincronización de cuenta | **No** | Respaldo/importación local JSON (`Exportar datos` / `data_import_text`). |
| Cashback y servicios de Opera | **No** | Servicios propietarios de Opera. |
| Ad Blocker / Tracker Blocker | **Sí (propio)** | Filtro de peticiones en Rust con listas propias de dominios, dominios extra y excepciones por sitio. |
| Protección anti-criptominería, Paste Protect, etc. | **No** | No implementado. |
| Bloquear trackers con EasyList de Opera | **Parcial** | Listas propias más pequeñas y transparentes; no se redistribuyen las listas de Opera. |

## 5. Configuración

| Área | KAZE 0.3.0 |
|---|---|
| Apariencia | Tema, acento, cristal, barra de marcadores, **animaciones de pestañas**, ventisca, bonsái, animaciones, reducir movimiento, CSS propio por página. |
| Inicio y búsqueda | Nombre, comportamiento al iniciar (inicio, **restaurar sesión** o página propia), página de inicio, motor y plantilla personalizada. |
| Privacidad y datos | **DNT**, **Global Privacy Control (GPC)**, **Solo HTTPS**, **Limpiar datos al cerrar**, **Borrar caché, cookies e historial ahora**, ad/tracker block, dominios extra, excepciones, proxy, KAZE AI (URL/modelo/clave), exportar datos, apps predeterminadas (registro en `HKCU` + Configuración de Windows). |
| Rendimiento | RAM/vistas/pestañas, modo de memoria (**Equilibrado por defecto**, Ultra ligero, Completo), **Carga rápida de páginas**, zoom por defecto, liberar memoria. |
| Barra lateral | Herramientas visibles y espacios de trabajo. |
| Atajos | Lista completa (incluye `Ctrl+Shift+P` → paleta de comandos). |
| Acerca de | Versión, motor WebView2, ruta de datos, licencia, enlaces. |
| Restablecer ajustes | Botón con confirmación; no borra marcadores, notas, historial ni descargas. |

## 6. Servicios que no se pueden clonar sin servidores

La evidencia REA (§5) identifica los servicios en la nube de Opera: VPN gratuita/VPN Pro, Opera AI/Aria (`*.opera-api.com`), sincronización de cuenta, Cashback y CDN de medios `air.operacdn.com`. KAZE no los suplanta ni los simula: usa proxy propio opcional, IA opcional con clave del usuario, datos locales y audio sintetizado. **KAZE no es un clon literal de todos los servicios de Opera Air**: es un navegador propio, ligero y sereno, con las funciones locales reconstruidas en Rust/WebView2 y límites explícitos.

## 7. Las 30 micro-funciones (nuevo en 0.3.0)

Catálogo declarado en `src/micro.rs` (`CATALOG`, 30 entradas), servido a la interfaz por `bootstrap`/`micro_list` y dibujado en el panel **Micro-funciones** (`ui/08c-v03.js`). 10 de Bienestar, 10 de Pestañas y 10 de Privacidad. Las que tienen interruptor lo guardan en `Settings` (persistente en `kaze-data.json`); el resto abre su herramienta o ejecuta su acción al instante.

| # | ID | Micro-función | Categoría | Interruptor / ajuste | Acción y comportamiento real |
|---:|---|---|---|---|---|
| 1 | `break_reminder` | Pausa consciente programada | Bienestar | `break_reminder` + `break_interval` (5–120 min) | Aviso flotante con «Respirar» / «Luego» cada N minutos (`#break-banner`). |
| 2 | `breath_guide` | Respiración guiada | Bienestar | — | Abre el panel Respiro (4 patrones, 1/3/5 min, campanas). |
| 3 | `soundscapes` | Paisajes sonoros | Bienestar | — | Abre Paisajes sonoros (9 sonidos sintetizados, temporizador). |
| 4 | `head_cleanse` | Head Cleanse | Bienestar | — | Abre Boosts (limpieza sonora de 60 s). |
| 5 | `binaural_beats` | Binaural Beats | Bienestar | — | Abre Boosts (1–40 Hz, volumen). |
| 6 | `light_mute` | Light Mute | Bienestar | — | Ejecuta `light_mute`: atenúa brillo y saturación de la página activa. |
| 7 | `noise_mute` | Noise Mute | Bienestar | — | Ejecuta `noise_mute`: silencia todas las pestañas y pausa medios. |
| 8 | `eye_support` | Eye Support | Bienestar | — | Abre Boosts (brillo, contraste, filtros Normal/Cálido/B/N/Nocturno). |
| 9 | `bonsai_calm` | Bonsái y viento | Bienestar | — | Abre Configuración → Apariencia (ventisca y bonsái). |
| 10 | `focus_mode` | Modo enfoque | Bienestar | `focus_mode` | Oculta el riel y la barra de marcadores, silencia el audio y muestra «Salir de enfoque». |
| 11 | `tab_sleep` | Dormir pestañas (Sleep) | Pestañas | — | Duerme la pestaña activa (0 MB) conservando scroll, campos y vídeo. |
| 12 | `tab_reopen` | Deshacer cierre de pestaña | Pestañas | — | `tab_reopen` (equivalente a `Ctrl+Shift+T`). |
| 13 | `tab_duplicate` | Duplicar pestaña | Pestañas | — | `tab_duplicate` de la pestaña activa. |
| 14 | `tab_pin_mute` | Fijar y silenciar pestañas | Pestañas | — | Fija la pestaña activa y, si ya está fijada, la silencia/activa. |
| 15 | `tab_cleanup` | Limpieza de pestañas | Pestañas | — | `tab_close_duplicates` (cierra duplicadas; también existen `tab_close_others` y `tab_close_right`). |
| 16 | `tab_animations` | Animaciones de pestañas | Pestañas | `tab_animations` | Entrada (`tab-enter`), cambio activo (`just-activated`) y cierre (`closing`) animados; se desactivan con «Reducir movimiento». |
| 17 | `tab_drop_open` | Soltar enlaces en la barra de pestañas | Pestañas | — | Arrastrar URLs (`text/uri-list`, `text/plain`, `text/html`, `text/x-moz-url`) sobre `#tabstrip` → `tab_new`/`tab_new_many`. |
| 18 | `session_restore` | Restaurar sesión anterior | Pestañas | — | Abre Configuración → Inicio y búsqueda (comportamiento al iniciar). |
| 19 | `workspaces` | Espacios de trabajo | Pestañas | — | Cambia al siguiente espacio de trabajo. |
| 20 | `command_palette` | Paleta de comandos y pestañas | Pestañas | — | Abre la paleta (`Ctrl+Shift+P`): busca pestañas y ejecuta comandos. |
| 21 | `browser_import` | Importar datos de otro navegador | Privacidad | — | Abre el panel Importar datos. |
| 22 | `ad_block` | Bloqueo de anuncios | Privacidad | `ad_block` | Activa/desactiva el filtro nativo de anuncios. |
| 23 | `tracker_block` | Bloqueo de rastreadores | Privacidad | `tracker_block` | Activa/desactiva el filtro nativo de rastreadores. |
| 24 | `dnt_gpc` | Do Not Track + Global Privacy Control | Privacidad | `dnt` (+ `gpc`) | Envía `DNT: 1` y `Sec-GPC: 1` en todas las peticiones web (cabeceras añadidas en Rust). |
| 25 | `https_only` | Solo HTTPS | Privacidad | `https_only` | Actualiza `http://` a `https://` al navegar y bloquea subrecursos `http://` (excepto hosts locales). |
| 26 | `clear_on_exit` | Limpiar datos al cerrar | Privacidad | `clear_on_exit` | Al salir borra caché, cookies y almacenamiento web del perfil WebView2 (`ClearBrowsingDataAll`). |
| 27 | `clear_now` | Limpiar caché y cookies ahora | Privacidad | — | Comando `clear_browsing_data`: borra el perfil WebView2 y el historial/descargas de KAZE tras confirmar. |
| 28 | `private_tabs` | Pestañas privadas (InPrivate) | Privacidad | — | Abre una pestaña privada InPrivate. |
| 29 | `proxy` | Proxy propio | Privacidad | — | Abre Configuración → Privacidad (proxy HTTP/HTTPS/SOCKS). |
| 30 | `extensions` | Extensiones ligeras | Privacidad | — | Abre el panel Extensiones. |

Los 30 interruptores/acciones reciben pruebas unitarias en `src/micro.rs` (catálogo de 30, 10 por categoría, interruptores mapeados a `Settings`) y pruebas E2E en `scripts/dev/v03-check.mjs`.

## 8. Extensiones ligeras: qué hace KAZE y qué no

Implementado en `src/extensions.rs` (sin depender de APIs de extensiones de WebView2, que no existen) y `ui/08c-v03.js`:

| Capacidad | KAZE 0.3.0 | Detalle |
|---|---|---|
| Instalar desde ID o URL de Chrome Web Store | **Sí** | Descarga el CRX desde `clients2.google.com/service/update2/crx` (`prodversion=140.0`). |
| Instalar desde URL directa `.crx` / `.zip` | **Sí** | `install_from_value` descarga y detecta CRX2/CRX3/ZIP. |
| Instalar `.crx`, `.zip` o carpeta local (desempaquetada) | **Sí** | También `file:///…`; tamaño máximo 48 MB. |
| Leer `manifest.json` (v2 y v3), `default_locale` y `_locales`, nombre/descripción/título | **Sí** | `build_extension`; solo manifiestos v2/v3. Resuelve `__MSG_clave__` con `_locales/<default_locale>/messages.json` y conserva esos mensajes para `chrome.i18n.getMessage`. |
| Content scripts JS y CSS con `matches`, `exclude_matches`, `run_at` (`document_start`/`document_end`/`document_idle`) | **Sí** | Se registran con `AddScriptToExecuteOnDocumentCreated` por vista no privada; patrones de host con puerto opcional (`http://host/*` casa `http://host:8080/x`). |
| Popup (`action`/`browser_action`/`page_action.default_popup`) | **Sí** | Se materializa en un iframe `srcdoc` con `sandbox="allow-scripts allow-forms allow-modals"` (origen opaco). Incrusta `<script src>`, `<link rel="stylesheet">` e `<img src>` locales del paquete. |
| Puente `chrome.*` del popup | **Parcial** | `storage.local/sync/session` (get/set/remove/clear con callback y promesa), `runtime.id/getManifest/getURL/sendMessage(no-op)/lastError`, `i18n.getMessage` (con los mensajes del `default_locale`), `tabs.query` (vacío), `tabs.create` (abre pestaña http/https en KAZE). `window.chrome` existente se amplía sin sustituirse. |
| Almacenamiento del popup | **Parcial** | Se emula `localStorage` en el iframe aislado y se puentea al proceso de interfaz; persiste al reabrir el popup durante la sesión de KAZE. Los content scripts usan el `localStorage` de la página con clave `__kaze_ext_store_<id>__`. |
| Interruptor activar/desactivar y quitar extensión | **Sí** | Al desactivar se retira su CSS inyectado y deja de añadirse a páginas nuevas; su JS ya ejecutado no se deshace hasta recargar. |
| Pestañas privadas | **Nunca** | No reciben scripts ni CSS de extensiones. |
| Service workers / background / páginas de opciones | **No** | WebView2 no los ejecuta; se indica en la tarjeta («Usa background/service worker: KAZE no ejecuta procesos en segundo plano»). |
| `webRequest`, `declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications`, `scripting`, `contextMenus`, `chrome.runtime.sendMessage` real | **No** | Se anotan como limitación («Parcial»/«Limitada») cuando la extensión los pide. |
| Compatibilidad literal con «cualquier extensión» | **No** | No es posible sin la API de extensiones de Chrome/Edge; KAZE indica por extensión qué parte funciona. Las extensiones sin content scripts ni popup se guardan como registro sin efecto («Limitada»). |

## 9. Importar datos de otros navegadores (nuevo en 0.3.0)

`src/import.rs` + `src/sqlite.rs` (SQLite del sistema `winsqlite3.dll`) + panel **Importar datos** (`ui/08c-v03.js`).

| Navegador / fuente | Historial | Marcadores | Extensiones |
|---|---|---|---|
| Google Chrome, Chrome Beta, Microsoft Edge, Brave, Vivaldi, Chromium, Yandex | **Sí** (`History` → `urls`, SQLite) | **Sí** (`Bookmarks`, JSON en árbol) | **Parcial**: carpetas desempaquetadas en `Extensions/<id>/<versión>` (o ruta absoluta de `Secure Preferences`/`Preferences`). Si solo hay ID de Chrome Web Store, se descarga de la tienda en Chrome, Chrome Beta, Brave, Vivaldi, Chromium, Opera, Opera Air y Opera GX. En Edge/Yandex no se descarga (usan su propia tienda) y se indica. |
| Opera, Opera Air, Opera GX | **Sí** (busca en `%LOCALAPPDATA%` y `%APPDATA%`, sin duplicar perfiles) | **Sí** | **Parcial** (mismo criterio) |
| Mozilla Firefox | **Sí** (`places.sqlite` → `moz_places`) | **Sí** (`places.sqlite` → `moz_bookmarks` + `moz_places`) | **Parcial**: addons activos de `extensions.json` cuyo `path` sea una carpeta o `.xpi` local. |

- Solo lectura: KAZE copia las bases SQLite a una carpeta temporal antes de consultarlas (funciona con el otro navegador abierto) y nunca modifica los datos de origen.
- No se importan contraseñas, cookies, tarjetas, historial de formularios, almacenamiento local ni pestañas abiertas.
- Deduplicación por URL en marcadores e historial: reimportar el mismo perfil no duplica nada; reimportar una extensión local actualiza la existente (ID estable por origen) en lugar de duplicarla.
- Los marcadores e historial importados quedan guardados en `kaze-data.json` y sobreviven al reinicio.
- Los perfiles detectados muestran su ruta, si tienen historial/marcadores, cuántas extensiones de usuario se detectaron y notas (p. ej. si `winsqlite3.dll` no estuviera disponible).
- Para pruebas automáticas se pueden redirigir las rutas de origen con `KAZE_IMPORT_LOCALAPPDATA` y `KAZE_IMPORT_APPDATA`.

## 10. Privacidad y velocidad (nuevo en 0.3.0)

| Función | KAZE 0.3.0 | Detalle |
|---|---|---|
| Do Not Track | **Sí** (por defecto) | `DNT: 1` en todas las peticiones web mediante `WebResourceRequested` + `ICoreWebView2HttpRequestHeaders::SetHeader`. |
| Global Privacy Control | **Sí** (por defecto) | `Sec-GPC: 1` en todas las peticiones web. Interruptor conjunto con DNT. |
| Solo HTTPS | **Parcial** | Actualiza navegaciones `http://` a `https://` y responde 403 a subrecursos `http://`; quedan exentos hosts locales (`localhost`, `127.*`, `192.168.*`, `10.*`, `.local`…). No usa HSTS preload ni certificados propios. |
| Limpieza al salir | **Sí** | `clear_on_exit` borra caché, cookies y almacenamiento del perfil WebView2 al cerrar (`ICoreWebView2Profile2::ClearBrowsingDataAll`) y conserva marcadores, notas y extensiones. |
| Borrar ahora | **Sí** | Botón en Configuración → Privacidad y micro-función `clear_now`; limpia el perfil WebView2, historial, descargas terminadas y estadísticas de páginas visitadas. |
| Carga rápida | **Sí** (por defecto) | `fast_loads` añade a WebView2 `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings` y `--no-first-run`; las vistas se crean de forma perezosa; las páginas internas no crean WebView2. |
| Bloqueo de anuncios/rastreadores | **Sí** (por defecto) | Corte en Rust en `WebResourceRequested` antes de descargar o dibujar. |
| Telemetría / cuentas | **No existen** | KAZE no tiene cuentas, nube, publicidad ni telemetría. |

## 11. 30 → 30: resumen de lo pedido para 0.3.0

| Petición | Estado | Dónde |
|---|---|---|
| Arrastrar URLs de otras pestañas/apps a la barra de pestañas y abrirlas | **Sí** | `ui/08c-v03.js` (`bindTabStripDnD`, `parseDroppedUrls`), `tab_new_many` en `src/app.rs`. |
| Ventanas emergentes para inicios de sesión | **Sí** (0.2.0) | `NewWindowRequested` con `WindowFeatures` en `src/app.rs`. |
| Listar 30 micro-funciones estilo Opera Air e implementarlas | **Sí** | `src/micro.rs` (`CATALOG`: 30 implementadas), panel Micro-funciones. |
| Descargar e instalar extensiones y usarlas con normalidad | **Parcial** | `src/extensions.rs` + panel Extensiones; límites explícitos arriba. |
| Páginas más Rápidas | **Sí** | `fast_loads`, vistas perezosas, páginas internas sin WebView2, bloqueo en Rust. |
| Lo más privado posible | **Sí** | DNT/GPC, Solo HTTPS, limpiar al salir/ahora, bloqueo, privadas InPrivate sin extensiones, sin telemetría. |
| Mudar datos desde otro navegador (historial, extensiones, etc.) | **Sí / Parcial** | `src/import.rs` + panel Importar datos (historial, marcadores y extensiones locales; sin contraseñas ni cookies). |
| Animaciones al cambiar y borrar pestañas | **Sí** | `ui/05-chrome.js` (`renderTabs` por diferencias, `closeTabAnimated`), `ui/55-v03.css`, ajuste `tab_animations`. |

## 12. Evidencia de pruebas (release 0.3.0)

Binario probado: `dist/KAZE.exe` release 0.3.0, 4 450 816 bytes, SHA-256 `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`.

- `cargo test -j 1`: **22/22** pruebas unitarias (Rust), incluidas extensiones, importación y micro-funciones (`research/logs-cargo-test-0.3.0.txt`).
- Suite nueva E2E `scripts/dev/v03-check.mjs`: **116/116** (`EXIT=0`, `research/logs-release-0.3.0-v03.txt`, `research/v03-check-result.json`).
- Suites E2E existentes: features **23/23**, navigation **17/17**, ai **7/7**, air **26/26**, misc **18/18** (`research/logs-release-0.3.0-*.txt`).
- Instalación real desde Chrome Web Store: **OK** — `fihnjjcciajhdojfnbdddfaoknhalnja` («I don't care about cookies» 3.7.1) instalada en 956 ms (`research/logs-release-0.3.0-cws-live.txt`).
- Prueba manual real: **49/49** (`EXIT=0`, `research/logs-manual-release-0.3.0.txt`, `research/manual-e2e-release-0.3.0.json`).
- Memoria y tiempos: **228.4 MB** privados en portada y **230.1 MB** con `example.com`; arranque frío **4 638 ms**, caliente **2 602 ms** ([`docs/PERFORMANCE.md`](PERFORMANCE.md)).

Detalle completo de cada prueba en [`docs/TESTING.md`](TESTING.md).
