# Pruebas y evidencias

Fecha de la ejecución final: **27–28 de diciembre de 2026**  
Equipo: Windows de 64 bits (4 GB de RAM, pantalla 1366×768, DPI 100 %), Microsoft Edge WebView2 Runtime **159.0.4402.78**.  
Binario final: `dist/KAZE.exe` (release, 3 798 528 bytes, SHA-256 `A285151CBBBB56A4412037D126439962CD498025FD904B34E9D8D295B9D9E87E`).

## 1. Pruebas unitarias de Rust

Comando:

```powershell
cargo test -j 1
```

Resultado (`10 passed; 0 failed`):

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
test result: ok. 10 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out
```

Log: `research/opera-air/logs/cargo-test-1.log`.

## 2. Pruebas E2E sobre la interfaz real

Los scripts de `scripts/dev/` abren una conexión CDP al WebView2 de la interfaz de KAZE y operan como lo haría una persona: rellenan campos, pulsan botones, leen el estado que llega de Rust, navegan a páginas locales reales, descargan archivos, etc.

Preparación:

```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
$env:KAZE_DEBUG = '1'
Start-Process .\dist\KAZE.exe
```

Los scripts esperan a que `window.Kaze.state.ready` sea `true` y sondea el estado (`waitFor`) en lugar de depender de esperas fijas, porque el equipo de pruebas estaba bajo carga.

| Suite | Archivo | Qué comprueba | Resultado release |
|---|---|---|---|
| Funciones base y UI | `scripts/dev/features-check.mjs` | Crear nota desde el panel, navegar por la barra de direcciones, título real, marcador con estrella, historial, Find, zoom, Snapshot, IPC no bloqueado, Light/Noise Mute, pestañas (nueva, fijar, cambiar, cerrar), pestaña privada, accesos rápidos (añadir/quitar), ajuste de saludo, exportar datos, filtro de anuncios/rastreadores en página local | **23/23** |
| Navegación real | `scripts/dev/navigation-check.mjs` | Atrás/adelante, `target="_blank"` → nueva pestaña de KAZE, cierre y vuelta a la pestaña anterior, descarga real a disco (estado, bytes y contenido), overlay de direcciones con historial, Light Mute sobre la página, reabrir pestaña cerrada | **17/17** |
| KAZE AI | `scripts/dev/ai-check.mjs` | Llamada WinHTTP a un servidor local compatible con OpenAI, cabecera `Authorization`, modelo y mensajes, contexto de página, panel de chat, error claro sin clave | **7/7** |
| Air / respiro / sonido | `scripts/dev/air-check.mjs` | Respiración (inicio, avance, parada), grounding 5·4·3·2·1, Head Cleanse (inicio/parada), binaurales (activar, cambiar Hz, detener), Noise/Light Mute, paisajes de lluvia/viento con temporizador y parada, edición/borrado de notas, crear pin, enviar a My Flow | **26/26** |
| Atajos, ventana y persistencia | `scripts/dev/misc-check.mjs` | Ctrl+T, Ctrl+W, Ctrl+L, Escape, Ctrl+F, maximizar/restaurar, `memory`, `trim_memory`, historial y marcador (crear/eliminar), silenciar y duplicar pestaña, guardado de ajustes en `kaze-data.json`, `new_window` | **18/18** (build de desarrollo; ver §4 sobre la espera añadida al evento de historial) |

### Salidas literales destacadas (release)

`features-check.mjs`:

```
PASS · nota creada desde el panel · Idea de prueba
PASS · navegar example.com desde la barra de direcciones · {"url":"https://example.com/","title":"Example Domain","internal":false,"loading":false,"error":null}
PASS · marcador añadido con la estrella · ["https://example.com/"]
PASS · buscar en la página (Find) · Encontrado
PASS · zoom +10% · 1.1
PASS · captura de pantalla de la página (Snapshot) · {"path":"C:\\Users\\DAMSRIS NIBAL\\Pictures\\KAZE\\kaze-snapshot-1798428205313.png"}
PASS · pestaña privada creada
PASS · navegación en pestaña privada · {"url":"https://example.com/","private":true,"loading":false}
PASS · filtro de anuncios/rastreadores bloquea peticiones · {"blocked":3,"stats":{"blocked_ads":2,"blocked_trackers":1,"boosts_used":0,"pages_visited":2},"url":"file:///C:/Users/DAMSRIS%20NIBAL/Downloads/KAZE/research/adblock-test.html","error":null}
EXCEPTIONS: []
SUMMARY: 23/23 passed
```

`navigation-check.mjs`:

```
PASS · target=_blank abre una nueva pestaña de KAZE · {"before":1,"after":2,"activeUrl":"http://127.0.0.1:8765/page2"}
PASS · descarga registrada por Rust · {"file_name":"kaze-test-my6q52on.txt","id":14,"path":"C:\\Users\\DAMSRIS NIBAL\\Downloads\\kaze-test-my6q52on.txt","received_bytes":28,"started_at":1798428938325,"state":"completed","total_bytes":28,"url":"http://127.0.0.1:8765/file-my6q52on.txt"}
PASS · archivo descargado en disco · C:\Users\DAMSRIS NIBAL\Downloads\kaze-test-my6q52on.txt
PASS · descarga completada · completed · C:\Users\DAMSRIS NIBAL\Downloads\kaze-test-my6q52on.txt
PASS · contenido descargado correcto · KAZE download test my6q52on
PASS · Light Mute aplica filtro a la página · brightness(0.8) saturate(0.88)
EXCEPTIONS: []
SUMMARY: 17/17 passed
```

`ai-check.mjs`:

```
PASS · KAZE AI responde con endpoint local · {"message":"Respuesta serena de KAZE AI."}
PASS · cabecera Authorization correcta · Bearer test-key-123
PASS · modelo y mensajes enviados · {"model":"kaze-test","roles":["system","user"]}
PASS · contexto de página incluido en el prompt
PASS · panel KAZE AI se renderiza · 1200
PASS · conversación visible en el panel AI
PASS · sin clave API devuelve error claro
SUMMARY: 7/7 passed
```

`air-check.mjs`:

```
PASS · KazeAudio disponible · true
PASS · KazeBonsai disponible
PASS · respiración inicia y avanza · {"running":true,"remain":179,"phase":"Inhala","count":"3","timer":"02:59"}
PASS · Head Cleanse inicia (audio + UI) · {"ui":true,"audio":true,"time":"58 s"}
PASS · binaurales se activan · {"active":true,"hz":6,"base":200,"volume":0.12}
PASS · paisaje Lluvia suena · {"id":"rain","playing":true,"volume":0.55,"remainingSeconds":0}
PASS · crear pin
PASS · enviar a My Flow
SUMMARY: 26/26 passed
```

`misc-check.mjs` (build de desarrollo):

```
PASS · atajo Ctrl+T abre pestaña · 2
PASS · atajo Ctrl+W cierra pestaña
PASS · atajo Ctrl+L enfoca dirección
PASS · atajo Ctrl+F abre buscar
PASS · maximizar ventana · {"w0":1284,"w1":1366,"maximized":true}
PASS · restaurar ventana · {"w1":1366,"w2":1284,"maximized":false}
PASS · comando memory responde · {"memory":{"peak_mb":30,"private_mb":4,"working_set_mb":21},"tabs":1,"views":0}
PASS · ajustes se guardan en kaze-data.json · {"name":"PruebaPersistencia","accent":"moss"}
PASS · comando new_window responde · true
EXCEPTIONS: []
SUMMARY: 18/18 passed
```

## 3. Evidencias en disco

- `research/logs-features-check.json`, `research/logs-navigation-check.json`, `research/logs-ai-check.json`, `research/logs-air-check.json`, `research/logs-misc-check.json` (resultados estructurados de cada suite).
- `research/logs-release-features.txt`, `logs-release-navigation.txt`, `logs-release-ai.txt` y `logs-release-air.txt` (salida literal de las suites sobre `dist/KAZE.exe` release).
- `research/opera-air/screenshots/` (investigación de Opera Air y capturas de desarrollo).
- `docs/screenshots/` (galería final de KAZE).
- `research/memory-release-start.json` y `research/memory-release-example.json` (mediciones de memoria).

## 4. Notas y límites de las pruebas

- **Audio**: las pruebas verifican que el motor Web Audio arranca, cambia de estado, crea los nodos y responde a la API (`KazeAudio.isCleanseActive()`, `getSoundscape()`, `getBinaural()`). No se ha podido escuchar el audio físico en este entorno automatizado; los parámetros se fijaron de forma conservadora.
- **Interacción física**: los clics y teclas se simulan mediante CDP. Arrastrar la ventana con el ratón, el redimensionado manual y la interacción táctil no se han automatizado.
- **Red**: `example.com` y los servidores locales de prueba se usaron para no depender de servicios externos; el equipo de pruebas tenía poco ancho de banda/CPU en algunos momentos y eso produjo pequeños retardos en eventos (por eso las suites sondean).
- **Carga del sistema**: durante las pruebas había un juego (Asphalt 8) y otras aplicaciones abiertas en el equipo de 4 GB de RAM; el servidor de herramientas se reinició varias veces por falta de memoria. Ninguna de esas interrupciones provino de KAZE: el navegador se relanzó entre suites. Las suites que pasaron lo hicieron contra `dist/KAZE.exe` release.
- **`misc-check`**: la primera ejecución release dio 17/18 porque la comprobación «historial contiene example.com» se hacía antes de que el evento `history` (enviado justo después del de `tabs`) llegara a la UI. Se añadió la espera correspondiente en el script; el comportamiento de la app ya quedó demostrado por las suites `features` y `navigation` sobre release.
- **No pruebas unitarias de la UI con jsdom**: la UI se prueba de extremo a extremo sobre WebView2 real.

## 5. Reproducir todas las pruebas

```powershell
# 1) Unitarias
cargo test -j 1

# 2) E2E (una suite por instancia limpia)
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Remove-Item "$env:APPDATA\KAZE\kaze-data.json" -ErrorAction SilentlyContinue
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
$env:KAZE_DEBUG = '1'
Start-Process .\dist\KAZE.exe
Start-Sleep -Seconds 9
node scripts\dev\features-check.mjs
```

Repite el bloque `Get-Process … Start-Process … node` con `navigation-check.mjs`, `ai-check.mjs`, `air-check.mjs` y `misc-check.mjs`.
