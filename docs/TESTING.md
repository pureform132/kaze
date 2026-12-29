# Pruebas y evidencias — KAZE 0.4.0

Fecha de la ejecución final: **29 de diciembre de 2026**
Equipo: Windows de 64 bits (4 GB de RAM, pantalla 1366×768, DPI 100 %, GPU Intel UHD Graphics 605), Microsoft Edge WebView2 Runtime **159.0.4402.78**.
Binario final: `dist/KAZE.exe` (**release 0.4.0**, **4 499 968 bytes**, SHA-256 `9A41102FA3031A02C4773D662949CE412F1DA4B411B9D48F1FFA1B7AC506350B`).

> Nota sobre el entorno: el equipo tiene 4 GB de RAM y durante las pruebas se ejecutaron otras aplicaciones (navegador del usuario, juego, antivirus). Las suites E2E usan esperas activas (`waitFor`) en lugar de pausas fijas, y los tiempos varían entre ejecuciones. Los logs incluidos son de ejecuciones completas superadas sobre el binario final.

## 1. Pruebas unitarias de Rust

Comando:

```powershell
cargo test -j 1
```

Resultado (`24 passed; 0 failed`, salida literal en `research/logs-cargo-test-0.4.0.txt`):

```
running 24 tests
test ai::tests::parses_urls ... ok
test blocklist::tests::classifies_ads_and_trackers ... ok
test blocklist::tests::lists_are_sorted_and_substantial ... ok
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
test micro::tests::catalog_lists_useful_functions_by_category ... ok
test micro::tests::dnt_toggle_also_updates_gpc ... ok
test micro::tests::every_toggleable_function_maps_to_a_setting ... ok
test state::tests::defaults_are_sane ... ok
test state::tests::ids_are_unique ... ok
test state::tests::usage_accumulates_days_and_sites_with_limits ... ok
test url::tests::custom_engine_falls_back_when_template_invalid ... ok
test url::tests::extracts_hosts ... ok
test url::tests::resolves_domains_and_urls ... ok
test url::tests::resolves_search_terms ... ok

test result: ok. 24 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.09s
```

## 2. Suite E2E nueva de 0.4.0 (`scripts/dev/v04-check.mjs`)

Arranca y cierra dos veces el `KAZE.exe` real con un perfil aislado (`APPDATA`/`LOCALAPPDATA` temporales) y un servidor HTTP local con páginas de prueba (incluida una página de anuncios y un formulario de login con cookie). Opera la interfaz por CDP (WebView2), instala extensiones locales, navega a Chrome Web Store, mide las estadísticas de uso, reinicia el proceso y lee `kaze-data.json`.

Comando:

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
node scripts\dev\v04-check.mjs dist\KAZE.exe research\v04-check-result.json > research\logs-release-0.4.0-v04.txt 2>&1
```

Resultado: **EXIT=0 · 80/80 comprobaciones superadas**. Evidencia literal completa en `research/logs-release-0.4.0-v04.txt` y `research/v04-check-result.json` (`passed: 80`, `total: 80`).

Áreas y líneas literales destacadas:

```
PASS · 0.4.0: arranque con la interfaz lista · 7686 ms
PASS · 0.4.0: versión mostrada por el backend · 0.4.0
PASS · micro-funciones: catálogo reducido a 21 elementos · total=21
PASS · micro-funciones: 21 implementadas y 3 categorías (Sonido 1, Pestañas 10, Privacidad 10) · {"Pestañas":10,"Privacidad":10,"Sonido":1}
PASS · micro-funciones: retiradas respiración, Head Cleanse, binaurales, Eye Support, Light/Noise Mute, pausa y enfoque · Sonidos de fondo | Dormir pestañas (Sleep) | …
PASS · micro-funciones: se conserva Sonidos de fondo
PASS · paneles retirados: Air, Boosts, Respiro y Notas ya no existen en la interfaz · ["soundscapes","bookmarks","history","downloads","pinboards","flow","ai","usage","pinned","micro","import","extensions","menu","settings"]
PASS · riel por defecto: sin Air, Boosts, Respiro ni Notas · ["soundscapes","bookmarks","history","downloads","usage","pinned","extensions","micro","import","settings"]
PASS · portada: accesos directos útiles (Sonidos de fondo, Anclar web actual, Mi uso) · ["Sonidos de fondo","Anclar web actual","Mi uso"]
PASS · menú: sin Air, Boosts, Respiro ni Notas · …
PASS · Configuración → Barra lateral: solo herramientas vigentes · […]
PASS · Configuración → Apariencia: interruptor del Monte Fuji y sin modo enfoque
PASS · Configuración → Apariencia: textos sin respiración ni bienestar
PASS · panel Sonidos de fondo: 9 sonidos disponibles · 9
PASS · sonido de fondo: Lluvia suena · "rain"
PASS · sonido de fondo: se detiene
PASS · botón de la barra superior abre Sonidos de fondo · sidebar=soundscapes
PASS · Monte Fuji: lienzo montado y visible en la barra de pestañas · {"mounted":true,"enabled":true,"motion":true,"theme":"light","wind":2,"width":716,"height":34,"frames":62,"running":true,"visible":true,"cssWidth":716}
PASS · Monte Fuji: dentro del hueco libre de la barra y sin capturar el ratón
PASS · Monte Fuji: animación en marcha (frames avanzan) · 62 → 70
PASS · Monte Fuji: las ventanas/overlays quedan por encima de la animación · {"top":"40","palette":"64","modal":"70","toast":"85"}
PASS · Monte Fuji: el ajuste lo apaga y oculta · enabled=false
PASS · Monte Fuji: el ajuste lo vuelve a encender
PASS · Monte Fuji: con «Reducir movimiento» se detiene · …
PASS · Monte Fuji: cambia con el tema oscuro · theme=dark
PASS · anclar la pestaña actual desde el panel · [{"created_at":1798520904624,"id":8,"title":"Página de uso","url":"http://127.0.0.1:55915/uso"}]
PASS · la web anclada aparece en el riel lateral · Página de uso
PASS · añadir un sitio anclado manualmente (normaliza https://) · ["Página de uso|http://127.0.0.1:55915/uso","Ejemplo|https://example.com"]
PASS · pulsar un sitio anclado del riel lo abre en una pestaña nueva · pestañas=3
PASS · quitar un sitio anclado desde el panel · ["http://127.0.0.1:55915/uso"]
PASS · las extensiones aparecen como botones en el riel lateral · ["cbialanlfdialbnlmoialonlpaialpnl|KAZE Test Ext","mihoocfbpkhoodfbclhooefbfnhooffb|KAZE Sin Popup"]
PASS · pulsar la extensión en el riel abre su popup y ejecuta su JS · {"source":"kaze-ext-popup","type":"probe","event":"loaded","count":1,"extId":"cbialanlfdialbnlmoialonlpaialpnl","name":"KAZE Test Ext","msg":""}
PASS · extensión sin popup: avisa en lugar de abrir una ventana vacía · … «KAZE Sin Popup» no tiene popup: sus content scripts se ejecutan solos en las páginas.
PASS · desactivar una extensión la quita del riel
PASS · content script de la extensión se ejecuta en páginas locales · marcadores=1
PASS · Chrome Web Store: al entrar en la ficha aparece «Añadir a KAZE» en la barra · url=https://chromewebstore.google.com/detail/i-dont-care-about-cookies/fihnjjcciajhdojfnbdddfaoknhalnja
PASS · Chrome Web Store: pulsar «Añadir a KAZE» descarga e instala la extensión real · {"name":"I don't care about cookies","version":"3.7.1","source":"store"}
PASS · Chrome Web Store: la compatibilidad se indica honestamente (Parcial por service worker/reglas de red) · Parcial: Usa background/service worker: KAZE no ejecuta procesos en segundo plano; Reglas de red (webRequest/declarativeNetRequest) no se aplican
PASS · panel Extensiones: «Abrir Chrome Web Store» abre la tienda en una pestaña
PASS · panel Extensiones: explica cómo instalar desde la tienda y los límites reales
PASS · uso: mide tiempo en KAZE y hoy mientras el navegador está activo · {"total":25,"today":25,"key":"2026-12-29"}
PASS · uso: registra la web activa y su tiempo · {"host":"127.0.0.1","seconds":5,"title":"127.0.0.1"}
PASS · panel Uso: muestra tiempo total, hoy, 7 días y webs con barras · {"total":"25 s","today":"25 s","sites":2,"days":7,"first":"127.0.0.1\n5 s\n127.0.0.1 · 20% del tiempo total"}
PASS · pestaña privada abierta · Página privada
PASS · uso: la pestaña privada no registra la web · ["127.0.0.1","chromewebstore.google.com"]
PASS · uso: el tiempo total en KAZE sigue contando con una pestaña privada activa · 25 → 32
PASS · incógnito: no ejecuta extensiones · marcadores=0
PASS · incógnito: no guarda historial de la pestaña privada · []
PASS · sesión normal inicia sesión con cookie · Sesión iniciada, normal
PASS · incógnito: no comparte cookies con la sesión normal · Inicia sesión
PASS · incógnito: la pestaña privada puede iniciar su propia sesión · Sesión iniciada, privado
PASS · incógnito: la sesión normal queda intacta tras iniciar sesión en la privada · Sesión iniciada, normal
PASS · incógnito: reabrir pestaña cerrada nunca reabre una privada · activa=http://127.0.0.1:55915/uso?reabrir=1
PASS · incógnito: ninguna visita privada acaba en el historial global · privadas_abiertas=0
PASS · bloqueo nativo: corta anuncios y rastreadores antes de cargar (doubleclick, googletagmanager, google-analytics, hotjar) · bloqueados=4
PASS · bloqueo nativo: suma en las estadísticas globales de anuncios y rastreadores · {"ads":1,"trackers":5}
PASS · privacidad: DNT: 1 y Sec-GPC: 1 en las peticiones · {"dnt":"1","gpc":"1"}
PASS · carga rápida: argumentos de WebView2 activos (sin red de fondo, sin componentes, sin pings, sin SmartScreen) · browser args: --disable-background-mode --disable-background-networking --disable-component-update --disable-domain-reliability --no-pings --no-first-run --disable-features=msSmartScreenProtection
PASS · uso: desactivar las estadísticas congela el contador · 44 → 44
PASS · uso: «Restablecer estadísticas» pide confirmación y pone el contador a cero · {"days":[],"sites":[],"today_key":"","today_seconds":0,"total_seconds":0}
PASS · uso: vuelve a medir después de restablecer · {"usageTotal":9,"pinned":1,"exts":3}
PASS · sin excepciones JavaScript en la primera sesión · []
PASS · kaze-data.json guarda pinned_sites y usage · {"pinned":1,"usageTotal":9}
PASS · kaze-data.json no guarda pestañas privadas
INFO · Segundo arranque: 4002 ms
PASS · persistencia: los sitios anclados siguen tras reiniciar · [{"created_at":1798520904624,"id":8,"title":"Página de uso","url":"http://127.0.0.1:55915/uso"}]
PASS · persistencia: las 3 extensiones siguen instaladas tras reiniciar · ["KAZE Test Ext","KAZE Sin Popup","I don't care about cookies"]
PASS · persistencia: el riel muestra el sitio anclado y las 3 extensiones tras reiniciar
PASS · persistencia: las estadísticas de uso siguen y vuelven a contar tras reiniciar · {"total":9,"sites":["127.0.0.1:9"]}
PASS · persistencia: micro-funciones siguen en 21 · total=21
PASS · persistencia: la cookie de la sesión normal sobrevive al reinicio · Sesión iniciada, normal
PASS · incógnito: tras reiniciar, la pestaña privada no conserva cookies · Inicia sesión
PASS · sin excepciones JavaScript en la segunda sesión · []

RESUMEN: 80/80 comprobaciones superadas
```

La medición de uso usa `KAZE_USAGE_FORCE_FOCUS=1` (gancho de pruebas documentado en `usage_tick`) porque en una sesión desatendida la ventana de KAZE no puede pasar a primer plano encima de otras aplicaciones; en uso normal se exige `GetForegroundWindow() == hwnd` y que la ventana no esté minimizada.

## 3. Suite E2E de 0.3.0 actualizada (`scripts/dev/v03-check.mjs`)

La suite de 0.3.0 se actualizó para 0.4.0 (micro-funciones 21, sin bienestar, versión 0.4.0) y se ejecutó sobre el binario final:

Comando:

```powershell
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result-0.4.0.json > research\logs-release-0.4.0-v03.txt 2>&1
```

Resultado: **EXIT=0 · 105/105 comprobaciones superadas** (`research/logs-release-0.4.0-v03.txt`, `research/v03-check-result-0.4.0.json`).

Cubre: arranque, catálogo de 21 micro-funciones (filtros Sonido 1 / Pestañas 10 / Privacidad 10, interruptor `ad_block`), paleta de comandos (`Ctrl+Shift+P`, filtrado, Enter, Escape), animaciones de pestañas (enter / just-activated / closing y su desactivación), soltar URLs en la barra (text/uri-list, lista, HTML, Firefox, texto inválido, reordenar), extensiones (carpeta, `.zip`, `.crx`, content scripts, CSS, privadas sin extensiones, popup con storage y `tabs.create`, desactivar/reactivar/quitar), importación sintética de Chrome y Firefox sin duplicados, DNT/GPC, Solo HTTPS, borrar datos y persistencia tras reiniciar.

```
RESUMEN: 105/105 comprobaciones superadas
```

## 4. Suites E2E existentes (release 0.4.0)

Ejecución con perfil aislado por suite:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1 -Exe dist\KAZE.exe
```

| Suite | Archivo | Resultado | Log literal |
|---|---|---|---|
| Funciones base y UI | `scripts/dev/features-check.mjs` | **23/23** | `research/logs-release-0.4.0-features.txt` |
| Navegación real | `scripts/dev/navigation-check.mjs` | **17/17** | `research/logs-release-0.4.0-navigation.txt` |
| KAZE AI | `scripts/dev/ai-check.mjs` | **7/7** | `research/logs-release-0.4.0-ai.txt` |
| Sonidos de fondo, Tableros y Flow | `scripts/dev/sound-check.mjs` | **13/13** | `research/logs-release-0.4.0-sound.txt` |
| Atajos, ventana y persistencia | `scripts/dev/misc-check.mjs` | **18/18** | `research/logs-release-0.4.0-misc.txt` |

Líneas finales literales:

```
features:   EXCEPTIONS: []
             SUMMARY: 23/23 passed
navigation: EXCEPTIONS: []
             SUMMARY: 17/17 passed
ai:          SUMMARY: 7/7 passed
sound:       EXCEPTIONS: []
             SUMMARY: 13/13 passed
misc:       EXCEPTIONS: []
             SUMMARY: 18/18 passed
```

La antigua `air-check.mjs` (respiración, boosts, notas) se sustituyó por `sound-check.mjs`, que prueba lo único que queda de ese bloque: Sonidos de fondo (inicio, cambio, volumen, temporizador, parada, botón de la barra superior) además de Tableros y My Flow.

## 5. Prueba manual real de usuario (release 0.4.0)

Guion y lista paso a paso: [`docs/MANUAL-TEST.md`](MANUAL-TEST.md). Script: `scripts/dev/manual-e2e.mjs`.

Comando:

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.4.0.json > research\logs-manual-release-0.4.0.txt 2>&1"
```

Resultado: **EXIT=0 · 48/48 comprobaciones superadas**. Evidencia literal en `research/logs-manual-release-0.4.0.txt` y `research/manual-e2e-release-0.4.0.json` (`passed: 48`, `total: 48`).

Líneas finales literales:

```
PASS · Google: búsqueda real desde la barra de direcciones · https://www.google.com/search?q=navegador+kaze+rust&sei=… · navegador kaze rust - Buscar con Google · texto=478
PASS · YouTube: la página real carga y se renderiza · https://www.youtube.com/ · YouTube · error=ninguno · texto=126 · {"href":"https://www.youtube.com/","ready":"complete","inner":126,"text":64168,"vis":"visible"}
PASS · Sin excepciones JavaScript durante la segunda sesión · []

RESUMEN: 48/48 comprobaciones superadas
MÉTRICAS: {"startup_ms":4334,"local_page_ms":4259,"wake_ms":3554,"restart_ms":9388}
```

Cambios respecto a la versión 0.3.0 de esta prueba: se quitaron las comprobaciones de Eye Support y Notas (funciones retiradas en 0.4.0), se añadió la del Monte Fuji animado en la barra y la de anclar la web actual en el riel, y se actualizaron las de persistencia (sitio anclado en vez de nota). El total pasa de 49 a 48 comprobaciones.

## 6. Instalación real desde Chrome Web Store

`scripts/dev/v03-cws-live.mjs` arranca `KAZE.exe` con un perfil aislado, instala por ID real de Chrome Web Store (`fihnjjcciajhdojfnbdddfaoknhalnja`, «I don't care about cookies» 3.7.1) y abre su popup. Log literal en `research/logs-release-0.4.0-cws-live.txt`:

```
STORE_ID fihnjjcciajhdojfnbdddfaoknhalnja version 0.4.0
install_ms 1240
install_result {"ok":true,"data":{"action_title":"I don't care about cookies","compatibility_note":"Parcial: Usa background/service worker: KAZE no ejecuta procesos en segundo plano; Reglas de red (webRequest/declarativeNetRequest) no se aplican","compatible":true,"content_blocks":0,"description":"","enabled":true,"has_popup":true,"icon_color":"moss","icon_letter":"I","id":"fihnjjcciajhdojfnbdddfaoknhalnja","installed_at":…,"manifest_version":3,"name":"I don't care about cookies",…,"source":"store","source_detail":"Chrome Web Store · fihnjjcciajhdojfnbdddfaoknhalnja","version":"3.7.1"}}
popup_open true
popup_modal { title: "I don't care about cookies", frame: true }
exceptions []
```

Además, `v04-check.mjs` instala esa misma extensión real desde la ficha de Chrome Web Store abierta en KAZE pulsando el botón «Añadir a KAZE» de la barra (`PASS · Chrome Web Store: pulsar «Añadir a KAZE» descarga e instala la extensión real · {"name":"I don't care about cookies","version":"3.7.1","source":"store"}`).

## 7. Rendimiento

Detalle completo y método en [`docs/PERFORMANCE.md`](PERFORMANCE.md). Resumen de las mediciones sobre el binario final (`research/logs-perf-0.4.0.txt`, `research/logs-cpu-0.4.0.txt`, `research/logs-cpu-0.3.0.txt`, `research/logs-perf-compare-0.4.0.txt`, `research/memory-release-0.4.0-*.json`):

| Medición | 0.3.0 | 0.4.0 |
|---|---|---|
| Memoria privada en portada / con `example.com` | 228.4 MB / 230.1 MB | **202.5 MB / 218.5 MB** |
| Working set en portada / con `example.com` | 436.5 MB / 487.6 MB | **411.8 MB / 473.5 MB** |
| Arranque del proceso (`perf: main enter` → `perf: ui ready`) | 4 638 / 2 602 ms (medición 0.3.0) | **2 532 / 2 233 ms** (frío / segundo arranque) |
| CPU en portada (bonsái) | 251.6 % de un núcleo | **21.4 %** |
| CPU en página externa sin panel | 50.5 % (hasta 269.7 % con el barrido de 0.3.0) | **20.8 %** |
| CPU en página externa con panel lateral | 139.6 % | **23.7 %** |
| Tiempo con una página local en pestaña nueva | 2 775–4 044 ms (manual 0.3.0) | 4 259 ms (manual 0.4.0, con el equipo cargado) |
| Despertar pestaña dormida | 3 207–4 648 ms (0.3.0) | 3 554 ms |

Líneas literales de `research/logs-perf-0.4.0.txt`:

```
Resumen:
- Fresh: main enter -> ui ready = 1798521754044 - 1798521751512 = 2532 ms
- Second: main enter -> ui ready = 1798521757535 - 1798521755302 = 2233 ms
```

Y de `research/logs-cpu-0.4.0.txt` (frente a `research/logs-cpu-0.3.0.txt`):

```
0.4.0:
{"state":"A_cover_default_bonsai_fuji","totalPct":21.4,"roles":{"gpu-process":4.7,"renderer":15.6,"browser":0.8,"app":0.3}}
{"state":"D_external_no_sidebar","totalPct":20.8,"roles":{"gpu-process":10.9,"renderer":9.4,"browser":0.3,"app":0.3}}
{"state":"E_external_sidebar_open","totalPct":23.7,"roles":{"gpu-process":13.8,"renderer":9.9}}
0.3.0:
{"state":"A_cover_default_bonsai_fuji","totalPct":251.6,"roles":{"gpu-process":202.6,"renderer":45.6,"browser":3.4}}
{"state":"D_external_no_sidebar","totalPct":50.5,"roles":{"gpu-process":45.8,"renderer":4.4,"browser":0.3}}
{"state":"E_external_sidebar_open","totalPct":139.6,"roles":{"gpu-process":107.3,"renderer":31.8,"browser":0.5}}
```

**Límites de estas métricas:** los tiempos de CPU y de carga varían bastante entre ejecuciones en este equipo de 4 GB (por ejemplo, la portada de 0.3.0 se midió entre 91 % y 451 % en diferentes momentos). Los tiempos de Google/YouTube dependen de la red y de sus propias redirecciones (medidos igual en 0.2.0, 0.3.0 y 0.4.0). La comparativa de carga de páginas 0.3.0 vs 0.4.0 está en `docs/PERFORMANCE.md`.

## 8. Evidencias en disco

- `research/logs-cargo-test-0.4.0.txt` — pruebas unitarias (24).
- `research/logs-release-0.4.0-v04.txt` y `research/v04-check-result.json` — suite E2E 0.4.0 (80).
- `research/logs-release-0.4.0-v03.txt` y `research/v03-check-result-0.4.0.json` — suite E2E 0.3.0 actualizada (105).
- `research/logs-release-0.4.0-{features,navigation,ai,sound,misc}.txt` — suites E2E existentes.
- `research/logs-release-0.4.0-cws-live.txt` — instalación real desde Chrome Web Store.
- `research/logs-manual-release-0.4.0.txt` y `research/manual-e2e-release-0.4.0.json` — prueba manual real (48).
- `research/logs-perf-0.4.0.txt`, `research/logs-cpu-0.4.0.txt`, `research/logs-perf-compare-0.4.0.txt`, `research/memory-release-0.4.0-*.json` — métricas.
- `docs/screenshots/` — capturas de la interfaz 0.4.0.

## 9. Notas y límites de las pruebas

- **Captura visual:** las capturas de `docs/screenshots/` se generan con `scripts/dev/gallery-v04.mjs` sobre la interfaz real (CDP) con datos de ejemplo.
- **Audio:** las pruebas verifican que el motor Web Audio arranca, cambia de estado, crea los nodos y responde a la API (`KazeAudio.getSoundscape()`). No se ha podido escuchar el audio físico en este entorno automatizado.
- **Interacción física:** clics, teclas, hover y arrastrar/soltar se simulan mediante CDP (`Input`, eventos DOM como `DragEvent`/`DataTransfer` y `Runtime.evaluate`). El arrastre real con el ratón de la ventana no se automatiza.
- **Red:** las páginas locales del servidor de prueba eliminan la dependencia de Internet. Google y YouTube son reales y pueden tardar o fallar por la red del equipo; el primer acceso a YouTube en esta red termina a menudo con un error transitorio (código 9) y YouTube redirige a `?themeRefresh=1`; la prueba espera hasta 45 s el texto visible y reintenta una recarga.
- **Estadísticas de uso:** en las pruebas automáticas se usa `KAZE_USAGE_FORCE_FOCUS=1` porque la ventana de KAZE no puede pasar a primer plano en una sesión desatendida; el código real exige `GetForegroundWindow() == hwnd` y ventana no minimizada.
- **Carga del sistema:** el equipo tiene 4 GB de RAM y otras aplicaciones abiertas (el navegador del usuario, un juego, Windows Defender), por lo que algunos tiempos varían mucho entre ejecuciones; se indica el rango real medido.
- **No pruebas unitarias de la UI con jsdom:** la interfaz se prueba de extremo a extremo sobre WebView2 real.

## 10. Reproducir todas las pruebas

```powershell
# 1) Unitarias
cargo test -j 1

# 2) Suite nueva 0.4.0 (arranca y cierra KAZE con perfiles aislados)
node scripts\dev\v04-check.mjs dist\KAZE.exe research\v04-check-result.json

# 3) Suite 0.3.0 actualizada
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result-0.4.0.json

# 4) Suites E2E release con perfiles aislados
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1 -Exe dist\KAZE.exe

# 5) Instalación real desde Chrome Web Store (requiere Internet)
node scripts\dev\v03-cws-live.mjs dist\KAZE.exe

# 6) Prueba manual real
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.4.0.json > research\logs-manual-release-0.4.0.txt 2>&1"

# 7) Capturas de 0.4.0
node scripts\dev\gallery-v04.mjs docs\screenshots dist\KAZE.exe
```
