# Pruebas y evidencias

Fecha de la ejecución final: **28 de diciembre de 2026**
Equipo: Windows de 64 bits (4 GB de RAM, pantalla 1366×768, DPI 100 %), Microsoft Edge WebView2 Runtime **159.0.4402.78**.
Binario final: `dist/KAZE.exe` (**release 0.3.0**, 4 450 816 bytes, SHA-256 `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`).

## 1. Pruebas unitarias de Rust

Comando:

```powershell
cargo test -j 1
```

Resultado (`22 passed; 0 failed`, salida literal en `research/logs-cargo-test-0.3.0.txt`):

```
running 22 tests
test ai::tests::parses_urls ... ok
test blocklist::tests::classifies_ads_and_trackers ... ok
test blocklist::tests::parses_custom_domains ... ok
test blocklist::tests::suffix_matching_is_label_aware ... ok
test extensions::tests::crx_header_offsets ... ok
test extensions::tests::disabled_extensions_are_not_injected ... ok
test extensions::tests::materializes_popup_resources ... ok
test extensions::tests::resolves_locale_messages_in_manifest_and_shims ... ok
test extensions::tests::store_ids_and_urls ... ok
test import::tests::converts_timestamps ... ok
test import::tests::detects_dnt_headers_constants_are_plain ... ok
test import::tests::imports_bookmarks_without_duplicates_into_data ... ok
test import::tests::parses_chromium_bookmarks_tree ... ok
test micro::tests::catalog_has_thirty_unique_functions_in_three_categories ... ok
test micro::tests::dnt_toggle_also_updates_gpc ... ok
test micro::tests::every_toggleable_function_maps_to_a_setting ... ok
test state::tests::defaults_are_sane ... ok
test state::tests::ids_are_unique ... ok
test url::tests::custom_engine_falls_back_when_template_invalid ... ok
test url::tests::extracts_hosts ... ok
test url::tests::resolves_domains_and_urls ... ok
test url::tests::resolves_search_terms ... ok

test result: ok. 22 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.04s
```

## 2. Suite E2E nueva de 0.3.0 (`scripts/dev/v03-check.mjs`)

Arranca y cierra dos veces el `KAZE.exe` real con un perfil aislado (`APPDATA`/`LOCALAPPDATA` temporales), un servidor HTTP local con páginas de prueba y perfiles sintéticos de Chrome y Firefox para importar (`KAZE_IMPORT_LOCALAPPDATA`/`KAZE_IMPORT_APPDATA`). No usa mocks del puente: opera la interfaz por CDP (WebView2), instala extensiones reales desde carpeta, `.zip` y `.crx`, lee el DOM real de las páginas cargadas y reinicia el proceso.

Comando:

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result.json > research\logs-release-0.3.0-v03.txt 2>&1
"EXIT=$LASTEXITCODE"
```

Resultado: **EXIT=0 · 116/116 comprobaciones superadas**. Evidencia literal completa en `research/logs-release-0.3.0-v03.txt` y `research/v03-check-result.json` (`passed: 116`, `total: 116`).

Áreas cubiertas:

| Área | Comprobaciones (literal del log) |
|---|---|
| Versión y catálogo de micro-funciones | `0.3.0: versión mostrada por el backend`, `catálogo de micro-funciones: 30 elementos`, `catálogo: 30 implementadas`, `catálogo: 10 Bienestar / 10 Pestañas / 10 Privacidad`, nombres únicos en español |
| Panel Micro-funciones | `panel Micro-funciones dibuja las 30 tarjetas · 30`, `panel Micro-funciones muestra 30/30 implementadas`, `filtro Bienestar deja 10 micro-funciones`, `filtro Pestañas deja 10` |
| Interruptores y acciones | `interruptor de micro-función: Bloq. anuncios se desactiva y persiste en el backend`, `modo enfoque: oculta el riel…`, `modo enfoque: el botón lo desactiva y restaura el riel · display=flex`, `aviso de pausa: intervalo configurable a 5 minutos`, `aviso de pausa: aparece el aviso con acciones`, `micro-función Light Mute: atenúa la página`, `micro-función «Respiración guiada» abre el panel Respiro`, `micro-función «DNT + GPC» lleva a Configuración → Privacidad` |
| Paleta de comandos | `Ctrl+Shift+P abre la paleta de comandos`, `la paleta lista pestañas y comandos · items=30`, `la paleta filtra al escribir`, `Enter ejecuta el comando seleccionado (Extensiones) y cierra la paleta`, `Escape cierra la paleta` |
| Animaciones de pestañas | `animación al abrir pestaña en segundo plano (tab-enter)`, `animación al cambiar de pestaña (just-activated)`, `animación al cerrar pestaña (closing)`, `sin animación: ni tab-enter ni closing` |
| Soltar URLs en la barra | `arrastrar un enlace sobre la barra muestra la zona de soltar · prevent=true hint=Suelta aquí para abrir como pestaña nueva`, `soltar una URL (text/uri-list) la abre como pestaña nueva`, `soltar una lista de URLs abre una pestaña por enlace · tabs=5 activa=http://127.0.0.1:…/drop?n=3`, `soltar un enlace HTML (<a href>) lo abre como pestaña`, `soltar formato Firefox (text/x-moz-url) lo abre como pestaña`, `soltar texto sin URL no abre pestañas`, `arrastrar una pestaña la reordena en KAZE` |
| Extensiones | `instalar carpeta desempaquetada desde el panel`, `detecta content script, popup y compatibilidad · 1 · popup=true · Compatible: scripts de contenido y/o popup`, `content script JS se inyecta en la página`, `content script JS crea el marcador y CSS se aplica`, `las pestañas privadas no ejecutan extensiones`, `el popup se abre en un diálogo con iframe aislado`, `el popup ejecuta su JS con chrome.storage y recibe el primer valor`, `chrome.tabs.create del popup abre una pestaña nueva`, `el almacenamiento del popup persiste al reabrirlo en la sesión`, `instalar un .zip local`, `instalar un .crx local`, `desactivar desde la tarjeta`, `extensión desactivada: no se inyecta en páginas nuevas y la otra sigue activa`, `reactivar desde la tarjeta`, `quitar pide confirmación`, `quitar elimina la extensión` |
| Importar datos | `detecta los perfiles sintéticos de Chrome y Firefox · Google Chrome/Default/h=true/b=true/e=2 · Mozilla Firefox/kaze-test.default/h=true/b=true/e=1`, `SQLite del sistema disponible`, `importar Chrome: historial y marcadores de Chrome llegan a KAZE · {"browser":"Google Chrome","bookmarks":2,"history":2,"ok":2,"queued":0,"failed":0}`, `importar Chrome: se instalan sus 2 extensiones locales`, `reimportar el mismo perfil no duplica marcadores, historial ni extensiones`, `importar Firefox: historial, marcadores y extensión`, `panel Importar lista las 3 importaciones` |
| Privacidad | `cabeceras DNT: 1 y Sec-GPC: 1 por defecto · {"dnt":"1","gpc":"1"}`, `al desactivar DNT/GPC dejan de enviarse · {}`, `al reactivar DNT/GPC vuelven las cabeceras`, `«Solo HTTPS» actualiza http://example.com a https://example.com`, `«Solo HTTPS» no bloquea localhost`, `borrar datos: historial y descargas vaciados y last_cleared_at guardado`, `borrar datos: conserva marcadores y extensiones`, `ajustes de privacidad: muestra la última limpieza` |
| Persistencia | `persistencia: las 5 extensiones siguen instaladas tras reiniciar`, `persistencia: micro-ajustes (aviso de pausa cada 15 min) tras reiniciar`, `persistencia: last_cleared_at se conserva`, `persistencia: marcadores importados siguen ahí`, `persistencia: los content scripts de la extensión se inyectan tras reiniciar` |
| Sin errores | `sin excepciones JavaScript en la primera sesión · []`, `sin excepciones JavaScript en la segunda sesión · []` |

Resumen literal:

```
RESUMEN: 116/116 comprobaciones superadas
```

## 3. Suites E2E existentes (release 0.3.0)

Ejecución reproducible con perfil aislado por suite:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1 -Exe dist\KAZE.exe
```

| Suite | Archivo | Resultado release 0.3.0 | Log literal |
|---|---|---|---|
| Funciones base y UI | `scripts/dev/features-check.mjs` | **23/23** | `research/logs-release-0.3.0-features.txt` |
| Navegación real | `scripts/dev/navigation-check.mjs` | **17/17** | `research/logs-release-0.3.0-navigation.txt` |
| KAZE AI | `scripts/dev/ai-check.mjs` | **7/7** | `research/logs-release-0.3.0-ai.txt` |
| Air / respiro / sonido | `scripts/dev/air-check.mjs` | **26/26** | `research/logs-release-0.3.0-air.txt` |
| Atajos, ventana y persistencia | `scripts/dev/misc-check.mjs` | **18/18** | `research/logs-release-0.3.0-misc.txt` |

Líneas finales literales:

```
features:   EXCEPTIONS: []
             SUMMARY: 23/23 passed
navigation: EXCEPTIONS: []
             SUMMARY: 17/17 passed
ai:          SUMMARY: 7/7 passed
air:         SUMMARY: 26/26 passed
misc:       EXCEPTIONS: []
             SUMMARY: 18/18 passed
```

## 4. Prueba manual real de usuario (release 0.3.0)

Guion y lista paso a paso: [`docs/MANUAL-TEST.md`](MANUAL-TEST.md). Script: `scripts/dev/manual-e2e.mjs`.

Comando:

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.3.0.json > research\logs-manual-release-0.3.0.txt 2>&1"
"EXIT=$LASTEXITCODE"
```

Resultado: **EXIT=0 · 49/49 comprobaciones superadas**. Evidencia literal completa en `research/logs-manual-release-0.3.0.txt` y `research/manual-e2e-release-0.3.0.json` (`passed: 49`, `total: 49`).

Líneas destacadas (texto literal del log):

```
PASS · Arranque: la interfaz está lista · 6411 ms
PASS · Nueva pestaña + URL directa carga el artículo · 2775 ms · http://127.0.0.1:…
PASS · Dormir libera la vista y la RAM de la pestaña · bytes=0 live=false
PASS · Reanudar recarga la página y vuelve a consumir RAM real · 3207 ms · {"bytes":…,"live":true,…,"sleeping":false}
PASS · Popup de acceso (window.open con tamaño) conserva window.opener y responde al mensaje · popup=opener-ok|true main=oauth-ok
PASS · Iniciar sesión en un formulario real (POST + cookie) · Sesión iniciada, demo
PASS · Descarga desde un enlace del sitio · kaze-manual-kaze-….txt · 41/41 bytes
PASS · Pestaña privada navega e inicia sesión de forma aislada · Sesión iniciada, demo
PASS · Segundo arranque: la interfaz está lista · 3824 ms
PASS · Google: búsqueda real desde la barra de direcciones · https://www.google.com/search?q=navegador+kaze+rust&sei=… · navegador kaze rust - Buscar con Google · texto=6142
PASS · YouTube: la página real carga y se renderiza · https://www.youtube.com/ · YouTube · error=ninguno · texto=126 · {"href":"https://www.youtube.com/","ready":"complete","inner":126,"text":63952,"vis":"visible"}
PASS · Sin excepciones JavaScript durante la segunda sesión · []

RESUMEN: 49/49 comprobaciones superadas
MÉTRICAS: {"startup_ms":6411,"local_page_ms":2775,"wake_ms":3207,"restart_ms":3824}
```

Nota sobre YouTube: el primer acceso a `youtube.com` en esta red termina con un error transitorio de navegación (código 9) y YouTube redirige a `?themeRefresh=1`; la página real se pinta después con el texto «DO / Omitir navegación / Acceder / Busca algo para comenzar / Comienza a mirar videos…». Se comprobó con una sonda aparte que **0.2.0 y 0.3.0 se comportan igual** (el texto visible aparece a los ~18–21 s), y la prueba acepta cualquiera de los rótulos reales de la portada sin sesión y espera hasta 45 s antes de reintentar la recarga.

## 5. Extensión real de Chrome Web Store (comprobación en vivo)

`scripts/dev/v03-cws-live.mjs` arranca `KAZE.exe` con un perfil aislado, instala por ID real de Chrome Web Store (`fihnjjcciajhdojfnbdddfaoknhalnja`, «I don't care about cookies» 3.7.1) y abre su popup. Log literal en `research/logs-release-0.3.0-cws-live.txt`:

```
STORE_ID fihnjjcciajhdojfnbdddfaoknhalnja version 0.3.0
install_ms 956
install_result {"ok":true,"data":{"action_title":"I don't care about cookies","compatibility_note":"Parcial: Usa background/service worker: KAZE no ejecuta procesos en segundo plano; Reglas de red (webRequest/declarativeNetRequest) no se aplican","compatible":true,"content_blocks":0,"description":"","enabled":true,"has_popup":true,"icon_color":"moss","icon_letter":"I","id":"fihnjjcciajhdojfnbdddfaoknhalnja","installed_at":1798497572887,"manifest_version":3,"name":"I don't care about cookies","permissions":["tabs","storage","notifications","webRequest","webNavigation","declarativeNetRequest","scripting","alarms"],"source":"store","source_detail":"Chrome Web Store · fihnjjcciajhdojfnbdddfaoknhalnja","version":"3.7.1"}}
popup_open true
popup_modal { title: "I don't care about cookies", frame: true }
exceptions []
```

Se descarga el CRX real, se lee su `manifest.json`, se resuelve el nombre desde `_locales` (`__MSG_extensionName__` → «I don't care about cookies») y se marca honestamente como «Parcial» porque depende de service worker y de reglas de red.

## 6. Rendimiento

- Traza de arranque (frío 4 638 ms / caliente 2 602 ms hasta UI lista): `research/logs-perf-0.3.0.txt`.
- Memoria portada: `research/memory-release-0.3.0-start.json` — 7 procesos, 436.5 MB WS, 228.4 MB privada, Rust 21.6/3.8 MB.
- Memoria con `https://example.com`: `research/memory-release-0.3.0-example.json` — 8 procesos, 487.6 MB WS, 230.1 MB privada, Rust 22.2/3.9 MB.
- Método, límites y explicación: [`docs/PERFORMANCE.md`](PERFORMANCE.md).

## 7. Evidencias en disco

- `research/logs-cargo-test-0.3.0.txt` — pruebas unitarias (22).
- `research/logs-release-0.3.0-v03.txt` y `research/v03-check-result.json` — suite E2E 0.3.0 (116).
- `research/logs-release-0.3.0-{features,navigation,ai,air,misc}.txt` — suites E2E existentes.
- `research/logs-release-0.3.0-cws-live.txt` — instalación real desde Chrome Web Store.
- `research/logs-manual-release-0.3.0.txt` y `research/manual-e2e-release-0.3.0.json` — prueba manual real (49).
- `research/logs-perf-0.3.0.txt` — trazas de arranque.
- `research/memory-release-0.3.0-start.json` y `research/memory-release-0.3.0-example.json` — memoria.
- `docs/screenshots/17-…24-*.png` — capturas nuevas de 0.3.0 (micro-funciones, extensiones, importación, paleta, aviso de pausa, privacidad y modo enfoque).

## 8. Notas y límites de las pruebas

- **Captura visual:** la prueba manual comprueba estado, DOM real de las páginas y el layout del chrome. La visibilidad de la página delante de la interfaz se verificó además con capturas de la ventana nativa (`PrintWindow`) durante el desarrollo, y las capturas de 0.3.0 (`scripts/dev/gallery-v03.mjs`) se hicieron sobre la interfaz real.
- **Audio:** las pruebas verifican que el motor Web Audio arranca, cambia de estado, crea los nodos y responde a la API (`KazeAudio.isCleanseActive()`, `getSoundscape()`, `getBinaural()`). No se ha podido escuchar el audio físico en este entorno automatizado; los parámetros se fijaron de forma conservadora.
- **Interacción física:** los clics, teclas, el hover y arrastrar/soltar se simulan mediante CDP (`Input`, eventos DOM como `DragEvent`/`DataTransfer` y `Runtime.evaluate`). Arrastrar la ventana con el ratón, redimensionar a mano y la interacción táctil no se han automatizado.
- **Red:** las páginas locales del servidor de prueba eliminan la dependencia de Internet. Google y YouTube son reales y pueden tardar o fallar por la red del equipo; la prueba reintenta una recarga si la primera conexión se aborta (error 9) y espera al texto renderizado. La instalación de extensiones desde Chrome Web Store en `v03-check.mjs` no depende de la red (usa carpeta, `.zip` y `.crx` locales); la descarga real desde la tienda se prueba aparte en `v03-cws-live.mjs`.
- **Extensiones:** la suite 0.3.0 prueba content scripts, popup, almacenamiento del popup, activar/desactivar, quitar, pestañas privadas y persistencia tras reiniciar. Los límites del subconjunto (sin service workers, webRequest, etc.) están documentados en [`docs/PARITY.md`](PARITY.md) y se muestran en la propia interfaz.
- **Importación:** se prueba con perfiles sintéticos de Chrome y Firefox (SQLite real creado con `node:sqlite`, `Bookmarks` JSON, `Extensions/` y `extensions.json`). No se han leído los perfiles personales del equipo.
- **Carga del sistema:** el equipo tiene 4 GB de RAM y en algunos momentos hubo otros programas abiertos; por eso las suites usan `waitFor` en vez de esperas fijas y los tiempos varían entre ejecuciones.
- **No pruebas unitarias de la UI con jsdom:** la interfaz se prueba de extremo a extremo sobre WebView2 real.

## 9. Reproducir todas las pruebas

```powershell
# 1) Unitarias (desde K:\ o desde la carpeta del proyecto)
cargo test -j 1

# 2) Suite nueva 0.3.0 (arranca y cierra KAZE con perfiles aislados)
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result.json

# 3) Suites E2E release con perfiles aislados
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1 -Exe dist\KAZE.exe

# 4) Instalación real desde Chrome Web Store (requiere Internet)
node scripts\dev\v03-cws-live.mjs dist\KAZE.exe

# 5) Prueba manual real (arranca y cierra KAZE, usa perfil temporal y servidor local)
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.3.0.json > research\logs-manual-release-0.3.0.txt 2>&1"
"EXIT=$LASTEXITCODE"

# 6) Capturas de 0.3.0
node scripts\dev\gallery-v03.mjs docs\screenshots dist\KAZE.exe
```
