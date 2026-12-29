# Changelog

## 0.4.0 — 2026-12-28

Versión más ligera y práctica: fuera funciones de relleno, sitios anclados y extensiones en el riel, instalar extensiones desde Chrome Web Store, estadísticas de uso locales, Monte Fuji pixel art en la barra de pestañas y una ruta de peticiones mucho más rápida.

### Eliminado (menos peso, menos ruido)
- Se retiran los módulos de bienestar: **Air**, **Tomar un respiro** (respiración guiada, escaneo corporal, grounding), **Boosts** (Head Cleanse, Binaural Beats, Eye Support, Light Mute, Noise Mute) y **Notas**.
- Del catálogo de micro-funciones desaparecen las 9 entradas de bienestar (pausa programada, respiración, Head Cleanse, binaurales, Light Mute, Noise Mute, Eye Support, Bonsái y viento, modo enfoque). Quedan **21**: Sonidos de fondo + 10 de Pestañas + 10 de Privacidad.
- La portada, el menú, el riel lateral, la configuración y la paleta ya no muestran esos paneles. Los accesos rápidos de la portada son ahora «Sonidos de fondo», «Anclar web actual» y «Mi uso».
- **Sonidos de fondo** (9 paisajes sintetizados) se conserva intacto.

### Añadido: sitios anclados y extensiones en el riel lateral
- Ancla cualquier web en el riel lateral (botón «+» del riel, panel «Sitios anclados», «Anclar pestaña actual» en la portada o comando de la paleta). Se guarda en `kaze-data.json` (`pinned_sites`) y sigue tras reiniciar; un clic la abre en una pestaña nueva.
- Las extensiones activas aparecen como botones en el riel: un clic abre su popup (si no tiene popup, se avisa en lugar de abrir una ventana vacía). El riel se actualiza al instalar, activar, desactivar o quitar extensiones.
- Nuevos comandos IPC: `pin_site_add`, `pin_site_remove`.

### Añadido: instalar extensiones desde Chrome Web Store
- Al entrar en una ficha de extensión de Chrome Web Store, la barra de direcciones muestra el botón **«Añadir a KAZE»**: descarga el CRX de la tienda, lo instala y muestra su compatibilidad real.
- El panel Extensiones añade una tarjeta «Chrome Web Store» con botón «Abrir Chrome Web Store»; sigue aceptando ID o URL de la tienda, URL directa `.crx`/`.zip`, `.crx`/`.zip` local y carpeta desempaquetada.
- Se mantiene el aviso honesto por extensión de lo que no se ejecuta (service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications`…).

### Añadido: Uso de KAZE (estadísticas locales)
- Mide el tiempo con KAZE en primer plano, el total, el de hoy, la gráfica de los últimos 7 días y el tiempo por web (host) con barras y porcentaje.
- Solo cuenta con la ventana en primer plano y no minimizada; **nunca** registra pestañas privadas. Se puede desactivar (Ajustes → Privacidad → «Estadísticas de uso locales») y restablecer desde el panel.
- Persistente en `kaze-data.json` (`usage`). Comandos `usage_list` y `usage_reset`; evento `usage`. La limpieza de datos también borra estas estadísticas.

### Añadido: Monte Fuji pixel art en la barra de pestañas
- Escena pixel art propia (`ui/03b-fuji.js`) en el hueco libre de la barra: cielo en degradado, sol o luna, nubes y bruma a la deriva, Monte Fuji nevado, pinos meciéndose con el viento y nieve suave. 8 fps, pausable, cambia con el tema y los niveles de ventisca, y nunca captura el ratón: arrastrar la ventana y las ventanas/paneles que se abran quedan por encima.
- Ajuste «Monte Fuji en la barra de pestañas» en Configuración → Apariencia y en el vistazo rápido; se desactiva con «Reducir movimiento».

### Rendimiento y ligereza
- **Filtro de peticiones solo cuando hace falta y más barato**: si DNT, GPC, Solo HTTPS y el bloqueo están desactivados no se registra `WebResourceRequested` y las páginas cargan sin pasar por KAZE. Cuando hay algo que aplicar se registra un único patrón `*` (registrar un patrón por dominio cuesta ~10–25 ms por llamada en WebView2 y se descartó tras medirlo: ~2,8 s por vista con 108 patrones), y el callback Rust ya no clona listas de ajustes en cada petición, coincide dominios sin reservar memoria y no lee la URI si solo hay que poner DNT/GPC. `debug_counters` muestra los filtros activos y las peticiones interceptadas (`filter_hits`).
- Bloqueo nativo ampliado: **60 dominios de anuncios** y **45 de rastreadores** (antes 42 y 33), con coincidencia por etiqueta sin asignar memoria (comparación directa sobre bytes).
- **Guardado de sesión diferido**: terminar de cargar una página ya no escribe `kaze-data.json`; se vuelca en el tic de 5 s o al cerrar.
- **Se elimina el barrido infinito de la pestaña activa** (`kazeSweep` dentro de un elemento con `backdrop-filter`), que mantenía al proceso GPU al ~200 % de un núcleo en reposo en una GPU integrada (Intel UHD 605). El brillo de la pestaña activa ahora es estático.
- **Placeholder de página externa**: el spinner solo gira mientras la página carga de verdad (antes seguía girando en bucle detrás del contenido).
- **Bonsái**: 15 fps (antes 30), se pausa cuando la ventana pierde el foco y nunca dibuja si no se ve. **Monte Fuji**: 8 fps y pausa al perder el foco.
- Comando de diagnóstico `debug_counters` (peticiones interceptadas, filtros activos, vistas vivas).
- Extensiones: por defecto los content scripts solo se ejecutan en el marco principal salvo `all_frames: true` (como en Chrome); `_locales` se resuelve para el nombre/descripción/título y para `chrome.i18n.getMessage` en popup y content scripts.

### Privacidad y modo incógnito
- Las descargas iniciadas desde una pestaña privada ya no se guardan en la lista persistente de Descargas.
- Verificado: las pestañas privadas no comparten cookies con la sesión normal, no guardan historial ni uso, no ejecutan extensiones, no se guardan en la sesión y no se reabren con «reabrir cerrada». Tras reiniciar, sus cookies desaparecen.
- Nuevos ajustes en `Settings`: `fuji` y `usage_tracking`.

### Corregido
- El filtro de peticiones ya no clona las listas de ajustes en cada petición.

## 0.3.0 — 2026-12-28

Versión de micro-funciones, extensiones ligeras, mudanza desde otros navegadores, privacidad reforzada, carga rápida y animaciones de pestañas.

### Añadido: soltar enlaces en la barra de pestañas
- **Arrastra una URL desde otra pestaña, otro navegador o una app y suéltala sobre la barra superior** (`#tabstrip`): se abre como pestaña nueva. Acepta `text/uri-list`, `text/plain`, `text/html` (`<a href>`) y `text/x-moz-url`; varias URLs abren una pestaña por enlace (`tab_new_many`, hasta 24); normaliza `www.dominio` a `https://` y descarta `javascript:`.
- Pista visual «Suelta aquí para abrir como pestaña nueva» y zona resaltada mientras arrastras.
- Reordenación de pestañas internas con línea de inserción; el índice enviado a `tab_reorder` tiene en cuenta la posición final real.
- Nuevos comandos IPC: `tab_new_many`, `tab_close_others`, `tab_close_right`, `tab_close_duplicates`.

### Añadido: 30 micro-funciones (inspiradas en Opera Air)
- Nuevo panel **Micro-funciones** con **30 funciones** en tres categorías (10 Bienestar, 10 Pestañas, 10 Privacidad), cada una con su interruptor persistente o su acción inmediata. Catálogo en `src/micro.rs` y pantalla en `ui/08c-v03.js`.
- **Bienestar (10):** Pausa consciente programada (aviso flotante con «Respirar» / «Luego», intervalo 5–120 min), Respiración guiada, Paisajes sonoros, Head Cleanse, Binaural Beats, Light Mute, Noise Mute, Eye Support, Bonsái y viento, Modo enfoque.
- **Pestañas (10):** Dormir pestañas (Sleep), Deshacer cierre de pestaña, Duplicar pestaña, Fijar y silenciar pestañas, Limpieza de pestañas (cierra duplicadas), Animaciones de pestañas, Soltar enlaces en la barra de pestañas, Restaurar sesión anterior, Espacios de trabajo, Paleta de comandos y pestañas.
- **Privacidad (10):** Importar datos de otro navegador, Bloqueo de anuncios, Bloqueo de rastreadores, Do Not Track + Global Privacy Control, Solo HTTPS, Limpiar datos al cerrar, Limpiar caché y cookies ahora, Pestañas privadas (InPrivate), Proxy propio, Extensiones ligeras.
- El panel indica «30 / 30 implementadas» y permite filtrar por categoría. Los interruptores se guardan en `Settings` (`kaze-data.json`).

### Añadido: extensiones ligeras
- Panel **Extensiones** para instalar desde **ID o URL de Chrome Web Store**, **URL directa `.crx`/`.zip`**, **`.crx`/`.zip` local** o **carpeta desempaquetada** (también `file:///…`), con soporte de manifiestos v2 y v3.
- Ejecuta **content scripts** JS y CSS con `matches`, `exclude_matches` y `run_at` (`document_start`, `document_end`, `document_idle`), y muestra el **popup** en un iframe aislado (`sandbox="allow-scripts allow-forms allow-modals"`) con un puente `chrome.*` básico: `storage` (`local`/`sync`/`session`), `runtime` (`id`, `getManifest`, `getURL`, `sendMessage`), `i18n.getMessage`, `tabs.query` y `tabs.create` (abre una pestaña http/https en KAZE). Los recursos locales del popup (`<script src>`, `<link rel="stylesheet">`, `<img src>`) se incrustan automáticamente.
- Activar, desactivar y quitar extensiones desde su tarjeta; el estado y las extensiones instaladas persisten en `kaze-data.json`. Reinstalar la misma extensión la actualiza (ID estable por origen).
- **Compatibilidad honesta:** WebView2 no expone la API de extensiones de Chrome. No se ejecutan service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications`, páginas de opciones ni mensajería real entre contextos; cada tarjeta lo indica («Compatible», «Parcial» o «Limitada») y explica por qué. Las pestañas privadas nunca ejecutan extensiones.
- El almacenamiento del popup se conserva al reabrirlo durante la sesión de KAZE mediante un puente de mensajes. No se afirma compatibilidad con «cualquier extensión»: solo funcionan las que se apoyan en content scripts y/o popup.

### Añadido: mudanza desde otros navegadores
- Panel **Importar datos** que detecta perfiles de **Chrome, Chrome Beta, Edge, Brave, Vivaldi, Chromium, Yandex, Opera, Opera Air, Opera GX y Firefox** (en `%LOCALAPPDATA%` y `%APPDATA%`), en modo **solo lectura** y copiando las bases SQLite antes de consultarlas.
- Importa **historial** (`History` / `places.sqlite`), **marcadores** (`Bookmarks` / `moz_bookmarks`) y **extensiones locales** (`Extensions/` o `extensions.json`); si una extensión de Chrome/Opera solo está como ID de Chrome Web Store, se descarga de la tienda (salvo Edge/Yandex, que usan su propia tienda y se avisa).
- Deduplicación por URL en marcadores e historial: reimportar no duplica nada. Los datos importados quedan en KAZE tras reiniciar.
- No se importan contraseñas, cookies, tarjetas, datos de formularios ni pestañas abiertas.
- Nuevos módulos Rust: `src/import.rs` y `src/sqlite.rs` (envoltorio de solo lectura sobre `winsqlite3.dll`).
- Variables de prueba `KAZE_IMPORT_LOCALAPPDATA` y `KAZE_IMPORT_APPDATA` para apuntar a perfiles sintéticos.

### Añadido: privacidad y velocidad
- **DNT y GPC por defecto:** KAZE añade `DNT: 1` y `Sec-GPC: 1` a todas las peticiones web mediante `WebResourceRequested` (`ICoreWebView2HttpRequestHeaders::SetHeader`), desactivables por separado de forma conjunta en ajustes/micro-funciones.
- **Solo HTTPS:** actualiza las navegaciones `http://` a `https://` y bloquea subrecursos `http://` con una respuesta 403; los hosts locales (`localhost`, `127.*`, `192.168.*`, `10.*`, `.local`, etc.) quedan exentos.
- **Limpiar datos al cerrar** (`clear_on_exit`): al salir borra caché, cookies y almacenamiento del perfil WebView2 con `ICoreWebView2Profile2::ClearBrowsingDataAll` antes de terminar el proceso (conserva marcadores, notas y extensiones).
- **Borrar caché, cookies e historial ahora:** botón en Configuración → Privacidad y micro-función `clear_now` (con confirmación); limpia el perfil WebView2, el historial, las descargas terminadas y las páginas visitadas; guarda `last_cleared_at` y lo muestra en la interfaz.
- **Carga rápida de páginas** (`fast_loads`, activada por defecto): añade a WebView2 `--disable-background-networking --disable-component-update --disable-domain-reliability --no-pings --no-first-run`; las vistas siguen siendo perezosas y las páginas internas no crean ningún WebView2.
- **Proxy propio** accesible desde el catálogo de micro-funciones y la configuración.

### Añadido: paleta de comandos, enfoque y avisos
- **Paleta de comandos y pestañas (`Ctrl+Shift+P`)**: busca cualquier pestaña del espacio activo o comando de KAZE, con filtrado instantáneo, navegación con flechas, `Enter` para ejecutar y `Escape` para cerrar. Incluye abrir paneles, activar enfoque/silencios, borrar datos, cambiar de espacio, abrir configuración de privacidad o rendimiento, etc.
- **Modo enfoque**: oculta el riel y la barra de marcadores, silencia el audio y muestra el botón «Salir de enfoque».
- **Aviso de pausa** configurable (5–120 min) con acciones «Respirar» y «Luego».
- **Modo silencioso para empezar a escribir** (`light_mute`/`noise_mute` desde la paleta y las micro-funciones).

### Añadido: animaciones de pestañas
- `renderTabs` ahora dibuja por diferencias (conserva los nodos existentes): animación de entrada de pestañas nuevas (`tab-enter`), pulso al activar (`just-activated`) y colapso suave al cerrar (`closing`, tanto con la × como con clic central y `Ctrl+W`).
- Nuevo ajuste **Animaciones de pestañas** en Configuración → Apariencia y en el catálogo de micro-funciones; se desactiva con «Reducir movimiento».

### Cambiado
- La interfaz conoce `extensions`, `imports`, `micro_functions` y `last_cleared_at` desde `bootstrap`.
- `Settings` añade `gpc`, `https_only`, `clear_on_exit`, `fast_loads`, `tab_animations`, `focus_mode`, `break_reminder`, `break_interval` y `micro`.
- Nueva dependencia: `zip` (descompresión ZIP/CRX). `Cargo.lock` actualizado.
- `build_ui_html` incluye las nuevas hojas `ui/55-v03.css` y `ui/08c-v03.js` automáticamente (orden alfabético de `ui/`).
- `docs/PARITY.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`, `docs/MANUAL-TEST.md` y `docs/PERFORMANCE.md` actualizados a 0.3.0; nueva suite E2E `scripts/dev/v03-check.mjs` y nota de release `docs/RELEASE_NOTES-0.3.0.md`.

## 0.2.0 — 2026-12-28

Versión de navegación real y uso diario. Corrige el bloqueo crítico de 0.1.0 por el que las páginas cargaban detrás de la interfaz y no se veían.

### Corregido
- **Las páginas web ya se muestran**: el WebView2 de contenido ahora vive en un contenedor Win32 propio, colocado por encima del WebView de la interfaz y ajustado al área de contenido. Se acabó el «El viento sigue cargando…» permanente; Google, YouTube, enlaces, búsquedas, formularios y páginas locales se ven y se usan.
- **Franja blanca superior eliminada**: el lienzo del bonsái ocupa `top: 0` y `100vh` (antes dejaba 14 px sin cubrir).
- **Barra de búsqueda en página (Ctrl+F)**: la vista de contenido baja solo 50 px (la altura de la barra) en vez de 154 px; ya no queda un hueco entre la barra y la página.
- **Guardado**: escritura atómica de `kaze-data.json` con copia `.bak` y recuperación automática si el guardado se interrumpe; la sesión se guarda también al navegar.
- **Pestaña activa**: se restaura la pestaña que estaba activa al cerrar, y las dormidas no se quedan con el spinner de carga.
- **Cerrar pestaña / restaurar**: la pestaña que vuelve a estar activa respeta su estado dormido.

### Añadido: RAM por pestaña y modo Sleep (función original de KAZE)
- Tarjeta flotante al pasar el cursor sobre una pestaña con la **RAM real del renderer** (MB, procesos), medida en Rust con `ICoreWebView2Environment13::GetProcessExtendedInfos` y `GetProcessMemoryInfo`, emparejando marcos con la URL de cada pestaña.
- Botón **Dormir**: apaga la vista WebView2 de la pestaña (0 MB) sin cerrarla. Se conserva título, URL, pestaña e historial.
- Al dormir se capturan scroll, campos no sensibles (nunca contraseñas) y estado del vídeo (`currentTime`, pausa, silencio, volumen). Al reanudar se restauran automáticamente.
- Pantalla «Pestaña en reposo» con RAM liberada, scroll y tiempo de vídeo guardados; insignia de luna en la pestaña.
- El estado dormido y la posición de reanudación sobreviven al reinicio de KAZE.
- Las pestañas privadas no se duermen ni se guardan en la sesión.
- Nuevos comandos IPC: `tab_sleep`, `tab_wake`, `tab_memory`.

### Añadido: navegador normal
- **Popups de acceso reales**: `window.open` con tamaño (OAuth, «Entrar con Google»…) conserva `window.opener` y `postMessage`; los enlaces `target="_blank"` siguen abriendo pestaña de KAZE.
- **Autocompletado y guardado de contraseñas** activados en WebView2 (`IsGeneralAutofillEnabled`, `IsPasswordAutosaveEnabled`), además de cookies persistentes en el perfil.
- **Restaurar sesión al iniciar por defecto** (se puede cambiar a página de inicio o página propia en Configuración → Inicio y búsqueda).
- **Barra de marcadores opcional** (Configuración → Apariencia), con navegación y apertura en pestaña nueva con clic central.
- **Eye Support** en Boosts (paridad Opera Air): brillo 50–130 %, contraste 80–130 %, filtros Normal/Cálido/Blanco y negro/Nocturno, persistente y aplicado al cargar cada página.
- **Binaurales de 1 a 40 Hz** en la interfaz (antes 1–20).
- **Descargas**: pausar, reanudar y cancelar desde el panel de Descargas.
- **Registro como navegador predeterminado** en `HKCU` (`StartMenuInternet\KAZE`, `URLAssociations` http/https, `RegisteredApplications`) y apertura de Configuración de Windows para confirmar.
- **Modo de memoria por defecto: Equilibrado** (hasta 2 vistas vivas) para que el cambio de pestaña sea inmediato y la RAM por pestaña sea visible; Ultra ligero (1) y Completo (todas) siguen disponibles.
- Atajo de nueva pestaña: enfoca el buscador de la portada; cambiar de pestaña mientras el overlay de direcciones está abierto lo cierra.

### Cambiado
- `SessionTab` guarda zoom, estado dormido, estado de reanudación y si era la pestaña activa.
- `DownloadEntry` guarda si la descarga se puede reanudar.
- Trazas opcionales de rendimiento con `KAZE_DEBUG=1` (`perf: main enter` … `perf: ui ready`).
- Nueva prueba manual de aceptación: `docs/MANUAL-TEST.md` y `scripts/dev/manual-e2e.mjs` (49 comprobaciones reales sobre el `.exe`, incluyendo cierre y reapertura).
- Runner de regresión: `scripts/dev/run-release-suites.ps1`.

## 0.1.0 — 2026-12-28

Primera versión pública de KAZE, un navegador ligero y sereno para Windows construido en Rust + WebView2.

### Añadido
- Ventana sin borde con controles propios, arrastre, maximizar/restaurar y pantalla completa.
- Pestañas: nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir cerrada, pestañas privadas (InPrivate), espacios de trabajo.
- Barra de direcciones con detección de URL/dominio/localhost/ruta de Windows y overlay de sugerencias con historial y marcadores.
- Navegación real sobre WebView2 con Atrás/Adelante propio, recarga, detener, zoom por pestaña, buscar en página, imprimir, DevTools y captura PNG.
- Historial, marcadores, descargas, notas, tableros (Pinboards), My Flow y accesos rápidos persistentes en `%APPDATA%\KAZE\kaze-data.json`.
- Filtro nativo en Rust para anuncios y rastreadores (`WebResourceRequested`) con listas propias, dominios extra y excepciones por sitio.
- Módulos Air: respiración guiada (4 patrones), escaneo corporal, grounding 5·4·3·2·1, 9 paisajes sonoros sintetizados, binaurales, Head Cleanse, Noise Mute y Light Mute.
- Escena de bonsái pixel art animado con viento, ráfagas, hojas, niebla y tema nocturno.
- Configuración completa (apariencia, inicio/búsqueda, privacidad, rendimiento, barra lateral, atajos, acerca de), exportación/importación JSON y restablecimiento.
- KAZE AI opcional con endpoint compatible con OpenAI y clave propia mediante WinHTTP.
- Interfaz glassmorphism en español con fuentes Sora, Manrope y JetBrains Mono incrustadas.
- Icono y logo SVG propios.
- Empaquetado en un único `KAZE.exe` (3.62 MB) con `WebView2Loader.dll` embebido.
- Documentación: análisis REA de Opera Air 142, matriz de paridad, arquitectura, rendimiento y pruebas.

### Limitaciones conocidas
- Usa el motor Microsoft Edge WebView2 (requiere WebView2 Runtime, incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- No soporta extensiones de Chrome/Edge.
- Sin VPN propia (solo proxy manual), sin sincronización en la nube, sin reproductor independiente, sin pantalla dividida, sin editor de capturas.
- El objetivo de 250 MB se cumple en memoria privada total; el working set sumado de WebView2 es mayor (ver `docs/PERFORMANCE.md`).
