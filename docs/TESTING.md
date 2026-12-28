# Pruebas y evidencias

Fecha de la ejecución final: **28 de diciembre de 2026**
Equipo: Windows de 64 bits (4 GB de RAM, pantalla 1366×768, DPI 100 %), Microsoft Edge WebView2 Runtime **159.0.4402.78**.
Binario final: `dist/KAZE.exe` (**release 0.2.0**, 3 886 592 bytes, SHA-256 `9CC1DAD6A79C30A1700E6294CE8E4AE58519FF7C6BAEB8293E5CCE47CBDDB483`).

## 1. Pruebas unitarias de Rust

Comando:

```powershell
cargo test -j 1
```

Resultado (`10 passed; 0 failed`, salida literal en `research/logs-cargo-test-0.2.0.txt`):

```
running 10 tests
test ai::tests::parses_urls ... ok
test blocklist::tests::classifies_ads_and_trackers ... ok
test blocklist::tests::parses_custom_domains ... ok
test blocklist::tests::suffix_matching_is_label_aware ... ok
test state::tests::defaults_are_sane ... ok
test state::tests::ids_are_unique ... ok
test url::tests::custom_engine_falls_back_when_template_invalid ... ok
test url::tests::extracts_hosts ... ok
test url::tests::resolves_domains_and_urls ... ok
test url::tests::resolves_search_terms ... ok

test result: ok. 10 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.58s
```

## 2. Suites E2E sobre la interfaz real (release 0.2.0)

Los scripts de `scripts/dev/` abren una conexión CDP al WebView2 de la interfaz de KAZE y operan como lo haría una persona: rellenan campos, pulsan botones, leen el estado que llega de Rust, navegan a páginas locales reales, descargan archivos, etc.

Ejecución reproducible con perfil aislado por suite:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1
```

(Cada suite arranca una copia del `.exe` con `APPDATA`/`LOCALAPPDATA` temporales y `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`.)

| Suite | Archivo | Qué comprueba | Resultado release 0.2.0 | Log literal |
|---|---|---|---|---|
| Funciones base y UI | `scripts/dev/features-check.mjs` | Crear nota desde el panel, navegar por la barra de direcciones, título real, marcador con estrella, historial, Find, zoom, Snapshot, IPC no bloqueado, Light/Noise Mute, pestañas (nueva, fijar, cambiar, cerrar), pestaña privada, accesos rápidos (añadir/quitar), ajuste de saludo, exportar datos, filtro de anuncios/rastreadores en página local | **23/23** | `research/logs-release-0.2.0-features.txt` |
| Navegación real | `scripts/dev/navigation-check.mjs` | Atrás/adelante, `target="_blank"` → nueva pestaña de KAZE, cierre y vuelta a la pestaña anterior, descarga real a disco (estado, bytes y contenido), overlay de direcciones con historial, Light Mute sobre la página, reabrir pestaña cerrada | **17/17** | `research/logs-release-0.2.0-navigation.txt` |
| KAZE AI | `scripts/dev/ai-check.mjs` | Llamada WinHTTP a un servidor local compatible con OpenAI, cabecera `Authorization`, modelo y mensajes, contexto de página, panel de chat, error claro sin clave | **7/7** | `research/logs-release-0.2.0-ai.txt` |
| Air / respiro / sonido | `scripts/dev/air-check.mjs` | Respiración (inicio, avance, parada), grounding 5·4·3·2·1, Head Cleanse (inicio/parada), binaurales (activar, cambiar Hz, detener), Noise/Light Mute, paisajes de lluvia/viento con temporizador y parada, edición/borrado de notas, crear pin, enviar a My Flow | **26/26** | `research/logs-release-0.2.0-air.txt` |
| Atajos, ventana y persistencia | `scripts/dev/misc-check.mjs` | Ctrl+T, Ctrl+W, Ctrl+L, Escape, Ctrl+F, maximizar/restaurar, `memory`, `trim_memory`, historial y marcador (crear/eliminar), silenciar y duplicar pestaña, guardado de ajustes en `kaze-data.json`, `new_window` | **18/18** | `research/logs-release-0.2.0-misc.txt` |

Líneas finales literales de cada suite:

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

## 3. Prueba manual real de usuario (release 0.2.0)

Guion y lista paso a paso: [`docs/MANUAL-TEST.md`](MANUAL-TEST.md). Script: `scripts/dev/manual-e2e.mjs`.

Comando:

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release.json > research\logs-manual-release.txt 2>&1"
"EXIT=$LASTEXITCODE"
```

Resultado: **EXIT=0 · 49/49 comprobaciones superadas**. Evidencia literal completa en `research/logs-manual-release.txt` y `research/manual-e2e-release.json`.

Líneas destacadas (texto literal del log):

```
PASS · Arranque: la interfaz está lista · 4131 ms
PASS · Primer inicio abre la portada de KAZE · kaze://start
PASS · Sin franja superior: el fondo cubre el 100% de la ventana · {"top":0,"left":0,"w":1284,"h":676,"iw":1284,"ih":676}
PASS · Buscar desde la barra de direcciones abre la búsqueda · http://127.0.0.1:55133/search?q=bonsai+viento
PASS · La página de búsqueda se dibuja de verdad en el WebView de contenido · Resultados para bonsai viento
PASS · Nueva pestaña + URL directa carga el artículo · 1618 ms · http://127.0.0.1:55133/article
PASS · El contenido real del artículo está cargado en el motor · Artículo KAZE
PASS · Eye Support está en el panel Boosts y aplica filtro a la página · filtro=grayscale(1)
PASS · Eye Support se restablece y quita el filtro · filtro=""
PASS · Buscar en la página encuentra el texto y deja visible la página justo bajo la barra (sin hueco de 104 px) · {"top":154,"shellTop":104,"open":true}
PASS · Hover en la pestaña muestra la RAM real consumida · Artículo KAZE | RAM | 65.5 MB | Dormir · {"bytes":68657152,"live":true,"mb":65.5,"private_bytes":29446144,"private_mb":28.1,"processes":1,"sleeping":false}
PASS · La pestaña activa consume memoria de renderizador > 0 · {"bytes":68657152,"live":true,"mb":65.5,"private_bytes":29446144,"private_mb":28.1,"processes":1,"sleeping":false}
PASS · Con dos pestañas vivas (modo Equilibrado), la RAM se mide por separado en cada una · [{"id":"1","mb":46.7,"processes":1},{"id":"2","mb":65.5,"processes":1}]
PASS · Dormir libera la vista y la RAM de la pestaña · bytes=0 live=false
PASS · La pestaña dormida sigue abierta (no se cierra ni pierde título/URL) · title=Artículo KAZE
PASS · El hover refleja el estado dormido y 0 MB · Artículo KAZE | Dormida | 0 MB | · RAM liberada | Reanudar
PASS · La pestaña activa dormida muestra la pantalla de reposo · Pestaña en reposo | Artículo KAZE | http://127.0.0.1:55133/article | 0 MB | en uso | Scroll guardado | Vídeo en | 0:05 | Reanudar pestaña | Ir al inicio |  | Se
PASS · Reanudar recarga la página y vuelve a consumir RAM real · 3157 ms · {"bytes":70676480,"live":true,"mb":67.4,"private_bytes":31920128,"private_mb":30.4,"processes":1,"sleeping":false}
PASS · Reanudar restaura el scroll · antes=700 después=700
PASS · Reanudar restaura los campos de formulario · {"note":"recordar esto","draft":"borrador guardado"}
PASS · Reanudar restaura la posición del vídeo · antes=5.20s después=5.20s
PASS · Enlace en la misma pestaña + Atrás + Adelante · {"secondOk":true,"backOk":true,"fwdOk":true}
PASS · Recargar mantiene la página · http://127.0.0.1:55133/second
PASS · Estrella: añade la página actual a marcadores · ["http://127.0.0.1:55133/second"]
PASS · Ajuste «Barra de marcadores» se activa desde Configuración y muestra el marcador · S
Segunda parada
PASS · Clic en la barra de marcadores navega al marcador · http://127.0.0.1:55133/second
PASS · Panel Historial lista las visitas reales · entradas=6
PASS · Crear una nota desde el panel · Nota manual persistente
PASS · Menú: fijar, silenciar y duplicar pestaña · pinned=true muted=true duplicada=4
PASS · Cerrar pestaña la elimina de la tira · pestañas=3
PASS · Popup de acceso (window.open con tamaño) conserva window.opener y responde al mensaje · popup=opener-ok|true main=oauth-ok
PASS · target=_blank abre una nueva pestaña de KAZE · pestañas=5
PASS · Iniciar sesión en un formulario real (POST + cookie) · Sesión iniciada, demo
PASS · Descarga desde un enlace del sitio · kaze-manual-kaze-my714yut.txt · 41/41 bytes
PASS · Pestaña privada navega e inicia sesión de forma aislada · Sesión iniciada, demo
PASS · Se puede dormir una pestaña y sigue en la lista antes de cerrar · id=10
PASS · Sin excepciones JavaScript durante la primera sesión · []
PASS · kaze-data.json se guarda en disco · C:\Users\DAMSRIS~1\AppData\Local\Temp\kaze-manual-my714yut\Roaming\KAZE\kaze-data.json
PASS · Se guardaron notas, marcadores, historial y ajustes · notas=1 marcadores=1 historial=12
PASS · La sesión guarda las pestañas, la activa y la dormida · session_tabs=7
PASS · Las pestañas privadas no se guardan en la sesión
PASS · Segundo arranque: la interfaz está lista · 3250 ms
PASS · Se restauran las pestañas y la activa anterior · pestañas=7 activa=http://127.0.0.1:55133/article
PASS · Se restauran nota, marcador, historial y ajustes
PASS · Una pestaña dormida sigue dormida tras reiniciar y despierta al pulsarla
PASS · La sesión iniciada (cookie) sobrevive al cierre y reapertura · Sesión iniciada, demo
PASS · Google: búsqueda real desde la barra de direcciones · https://www.google.com/search?q=navegador+kaze+rust&sei=SyEya9XvFrWMwbkP3pOfgQM · navegador kaze rust - Buscar con Google · texto=4416
PASS · YouTube: la página real carga y se renderiza · https://www.youtube.com/ · YouTube · error=ninguno · texto=139
PASS · Sin excepciones JavaScript durante la segunda sesión · []

RESUMEN: 49/49 comprobaciones superadas
MÉTRICAS: {"startup_ms":4131,"local_page_ms":1618,"wake_ms":3157,"restart_ms":3250}
```

(La consola de PowerShell puede mostrar los acentos como `�` según su página de códigos; el archivo de log está en UTF-8.)

### Ejecución independiente por subagente
La misma prueba fue ejecutada por un subagente independiente sobre `dist/KAZE.exe` release 0.2.0 (3 886 592 bytes, SHA-256 `9CC1DAD6A79C30A1700E6294CE8E4AE58519FF7C6BAEB8293E5CCE47CBDDB483`), sin modificar el código, con el mismo comando y perfil aislado. Resultado final: **EXIT=0, 49 líneas PASS, 0 FAIL**, `research/manual-e2e-release.json` con `passed: 49` y `total: 49`. La salida literal citada arriba es la de esa ejecución y está íntegra en `research/logs-manual-release.txt`.

## 4. Rendimiento

- Traza de arranque (frío 3 444 ms / caliente 1 211 ms hasta UI lista): `research/logs-perf-0.2.0.txt`.
- Memoria portada: `research/memory-release-0.2.0-start.json` — 7 procesos, 436.6 MB WS, 227.1 MB privada, Rust 19.4/3.7 MB.
- Memoria con `https://example.com`: `research/memory-release-0.2.0-example.json` — 8 procesos, 444.9 MB WS, 209.0 MB privada, Rust 19.8/3.7 MB.
- Método, límites y explicación: [`docs/PERFORMANCE.md`](PERFORMANCE.md).

## 5. Evidencias en disco

- `research/logs-cargo-test-0.2.0.txt` — pruebas unitarias.
- `research/logs-release-0.2.0-{features,navigation,ai,air,misc}.txt` — suites E2E release 0.2.0.
- `research/logs-manual-release.txt` y `research/manual-e2e-release.json` — prueba manual real.
- `research/logs-perf-0.2.0.txt` — trazas de arranque.
- `research/memory-release-0.2.0-start.json` y `research/memory-release-0.2.0-example.json` — memoria.
- `research/opera-air/` — investigación REA de Opera Air (informe en `docs/REA-OPERA-AIR.md`).
- `docs/screenshots/` — galería de KAZE.

## 6. Notas y límites de las pruebas

- **Captura visual:** la prueba manual comprueba estado, DOM real de las páginas y el layout del chrome. La visibilidad de la página delante de la interfaz se verificó además con capturas de la ventana nativa (`PrintWindow`) durante el desarrollo: la página `https://example.com` se ve completa dentro del área de contenido y la tarjeta de hover se ve encima.
- **Audio:** las pruebas verifican que el motor Web Audio arranca, cambia de estado, crea los nodos y responde a la API (`KazeAudio.isCleanseActive()`, `getSoundscape()`, `getBinaural()`). No se ha podido escuchar el audio físico en este entorno automatizado; los parámetros se fijaron de forma conservadora.
- **Interacción física:** los clics, teclas y el hover se simulan mediante CDP (`Input`, eventos DOM y `Runtime.evaluate`). Arrastrar la ventana con el ratón, redimensionar a mano y la interacción táctil no se han automatizado.
- **Red:** las páginas locales del servidor de prueba eliminan la dependencia de Internet. Google y YouTube son reales y pueden tardar o fallar por la red del equipo; la prueba reintenta una recarga si la primera conexión se aborta (error 9) y espera al texto renderizado.
- **Carga del sistema:** el equipo tiene 4 GB de RAM y en algunos momentos hubo otros programas abiertos (incluido un juego); por eso las suites usan `waitFor` en vez de esperas fijas y los tiempos varían entre ejecuciones.
- **No pruebas unitarias de la UI con jsdom:** la interfaz se prueba de extremo a extremo sobre WebView2 real.
- **Historial de fallos corregidos:** en 0.1.0 el contenido se pintaba detrás del WebView de la interfaz y no se veía (corregido en 0.2.0 con `content_hwnd`); además se corrigió la franja superior de 14 px del lienzo, el hueco de 104 px al abrir Find y la pérdida de la pestaña activa al restaurar la sesión.

## 7. Reproducir todas las pruebas

```powershell
# 1) Unitarias (desde K:\ o desde la carpeta del proyecto)
cargo test -j 1

# 2) Suites E2E release con perfiles aislados
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1

# 3) Prueba manual real (arranca y cierra KAZE, usa perfil temporal y servidor local)
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release.json > research\logs-manual-release.txt 2>&1"
"EXIT=$LASTEXITCODE"
```
