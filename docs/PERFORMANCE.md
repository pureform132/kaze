# Rendimiento y memoria

Objetivo de diseño: **correr en torno a 250 MB de RAM**, con un proceso Rust mínimo, el mínimo de vistas WebView2 necesarias y un **modo Sleep por pestaña** que libera la vista de una pestaña sin cerrarla ni perder su estado de lectura/vídeo.

## Resumen de resultados (release 0.3.0)

Binario: `dist/KAZE.exe` (release 0.3.0, 4 450 816 bytes, SHA-256 `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`).
Runtime: Microsoft Edge WebView2 **159.0.4402.78**.
Equipo: Windows x64, 4 GB de RAM, pantalla 1366×768, DPI 100 %.

Mediciones hechas con un perfil aislado (`APPDATA`/`LOCALAPPDATA` temporales) contando solo los procesos de ese perfil, para no interferir con otra instancia de KAZE abierta en el equipo.

| Escenario | Procesos KAZE + WebView2 | Working set sumado | Memoria privada sumada | Proceso Rust `kaze.exe` | Evidencia |
|---|---:|---:|---:|---|---|
| Portada `kaze://start` (perfil limpio), 10 s tras iniciar | 7 | **436.5 MB** | **228.4 MB** | 21.6 MB WS / 3.8 MB privada | `research/memory-release-0.3.0-start.json` |
| Página real `https://example.com`, 12 s tras iniciar | 8 | **487.6 MB** | **230.1 MB** | 22.2 MB WS / 3.9 MB privada | `research/memory-release-0.3.0-example.json` |

Desglose de la portada (`memory-release-0.3.0-start.json`):

| Proceso | Rol | Working set | Privada |
|---|---|---:|---:|
| `KAZE` | app Rust | 21.6 MB | 3.8 MB |
| `msedgewebview2` | browser | 127.5 MB | 57.6 MB |
| `msedgewebview2` | gpu-process | 140.4 MB | 103.6 MB |
| `msedgewebview2` | renderer (interfaz) | 86.7 MB | 45.1 MB |
| `msedgewebview2` | utility | 31.6 MB | 8.9 MB |
| `msedgewebview2` | utility | 19.0 MB | 7.0 MB |
| `msedgewebview2` | crashpad-handler | 9.7 MB | 2.4 MB |
| **Total** | | **436.5 MB** | **228.4 MB** |

El desglose de `https://example.com` está en `research/memory-release-0.3.0-example.json` (8 procesos; el renderer adicional es la página: 55.7 MB WS / 22.1 MB privada).

### Tiempos medidos

| Medición | Resultado | Cómo se midió |
|---|---|---|
| Arranque en frío → UI lista (`window.Kaze.state.ready`) | **4 638 ms** | Traza `KAZE_DEBUG=1`: `perf: main enter` → `perf: ui ready` (`research/logs-perf-0.3.0.txt`) |
| Segundo arranque (mismo perfil) → UI lista | **2 602 ms** | Misma traza, segundo inicio |
| Creación del WebView2 de la interfaz | 3 094 ms en frío / 1 305 ms en caliente | `perf: environment ready` → `perf: chrome webview ready` |
| Carga de una página local en pestaña nueva (release) | **3.7–4.0 s** en las ejecuciones de hoy | `scripts/dev/manual-e2e.mjs` (`local_page_ms`); p. ej. 4 044 ms, 3 735 ms, 3 804 ms |
| Despertar una pestaña dormida (recrear WebView2 + restaurar) | **3.4–4.6 s** | `scripts/dev/manual-e2e.mjs` (`wake_ms`: 4 648 ms, 3 415 ms, 3 442 ms) |

El coste dominante del arranque no es el código de KAZE (store + ventana: ~100–135 ms), sino la creación del controlador WebView2 de la interfaz por el runtime de Windows. El proceso Rust de KAZE pesa ~22 MB de working set y ~3.8 MB privados.

Comparado con 0.2.0 (portada: 7 procesos, 436.6 MB WS, 227.1 MB privada; `example.com`: 8 procesos, 444.9 MB WS, 209.0 MB privada), la memoria privada se mantiene en el mismo orden (las diferencias dependen de los procesos y la carga del momento): 0.3.0 añade micro-funciones, extensiones, importación, privacidad y animaciones sin crear procesos extra ni vistas WebView2 adicionales.

## ¿Cumple los 250 MB?

- **Memoria privada total del conjunto: sí.** 228.4 MB en la portada y 230.1 MB con `example.com`, por debajo de 250 MB en las dos mediciones release.
- **Working set sumado: no en sentido estricto.** 436.5 MB / 487.6 MB. Windows cuenta las páginas compartidas de WebView2 (DLLs de Chromium, GPU, etc.) en el working set de cada proceso, de modo que la suma sobrecuenta memoria física compartida. Aun así, la base de WebView2 supera 250 MB.
- **Por qué:** KAZE no reimplementa un motor de renderizado; usa WebView2, el Chromium que ya está en Windows. La base mínima de WebView2 (browser, GPU, utility, crashpad y el renderer de la interfaz) fija ese mínimo práctico.
- **Modo Sleep:** reduce la RAM de una pestaña a **0 MB de renderer** cuando se duerme, sin cerrarla. En la prueba manual, la pestaña activa consumía 67.5 MB y pasó a 0 MB; al reanudarse volvió a 66.9 MB y restauró scroll (700), campos y vídeo (5.20 s).
- **Modos de memoria** (Configuración → Rendimiento):
  - **Ultra ligero:** 1 vista de contenido viva; las demás pestañas externas se recargan al activarse.
  - **Equilibrado (por defecto):** hasta 2 vistas vivas.
  - **Completo:** todas las pestañas externas permanecen vivas hasta que se duermen o se cierran.

## Cómo mide la RAM de cada pestaña

La tarjeta que aparece al pasar el cursor sobre una pestaña no usa un número inventado ni el heap de JavaScript:

1. `ICoreWebView2Environment13::GetProcessExtendedInfos` (Rust, `src/app.rs`) devuelve los procesos WebView2 de KAZE y, por cada uno, su `ICoreWebView2ProcessInfo` (PID y tipo) y sus `AssociatedFrameInfos` (URL de origen de cada marco).
2. Solo se tienen en cuenta procesos `COREWEBVIEW2_PROCESS_KIND_RENDERER`.
3. Para cada renderer se lee la memoria real del proceso con `OpenProcess` + `GetProcessMemoryInfo` (`WorkingSetSize` y `PagefileUsage`).
4. Las URLs de los marcos se emparejan con la URL de cada pestaña (coincidencia exacta > mismo host > subdominio). Si solo hay una vista viva, los procesos de marcos de terceros (iframes) se atribuyen a esa pestaña. Si un proceso compartido coincide con varias, su memoria se reparte.
5. La UI muestra el resultado en MB (`Kaze.formatBytes`) en la tarjeta de hover y marca `0 MB` para pestañas dormidas o sin vista viva.

**Límites honestos:** la cifra por pestaña es la de sus procesos *renderer* (el contenido de la página). Los procesos *browser*, *GPU*, *utility* y *crashpad* de WebView2 son compartidos por todas las vistas y no se reparten por pestaña; el total del navegador (incluidos esos procesos compartidos) es el de las tablas de arriba.

## Cómo funciona el modo Sleep

- **Dormir una pestaña** (`Dormir` en la tarjeta de hover, o Menú → Dormir pestaña):
  1. Se ejecuta un script en la página que captura: `scrollX/scrollY`, el estado del primer `<video>`/`<audio>` con medio (`currentSrc`, `currentTime`, `paused`, `muted`, `volume`) y los valores de campos no sensibles (nunca `type=password`, `hidden` ni `file`).
  2. Se guarda un `ResumeState` en la pestaña y los campos no sensibles solo en memoria.
  3. Se cierra el controlador WebView2 de esa pestaña, lo que libera su proceso renderer (0 MB). La pestaña, su título, su URL y su entrada de historial permanecen.
  4. La pestaña muestra una pantalla «Pestaña en reposo» (si está activa) y una insignia de luna.
- **Reanudar** (`Reanudar` en el hover, «Reanudar pestaña», clic en la pestaña o `Ctrl+R`): se crea una vista nueva, se navega a la URL guardada y, en `NavigationCompleted`, se inyecta el script de restauración: recoloca el scroll, rellena los campos y espera a que aparezca el medio para fijar `currentTime`, volumen y silencio; si estaba reproduciéndose intenta `play()`.
- **Persistencia:** las pestañas dormidas, su URL/título y el `ResumeState` (sin datos de formularios) se guardan en `session_tabs` dentro de `%APPDATA%\KAZE\kaze-data.json`. Al reabrir KAZE siguen dormidas y despiertan al pulsarlas.
- **Privacidad:** las pestañas privadas no se pueden dormir (se cierran para descartar sus datos) y nunca se guardan en la sesión. Los campos capturados no se escriben en disco.

¿Se pierde algo al dormir? El DOM vivo de la página no se conserva: al reanudar se vuelve a cargar la URL. Se restauran URL, título, scroll, campos no sensibles, posición/estado del vídeo y la sesión (cookies) del perfil. Un estado efímero puramente JavaScript que la web no guarde en su URL/almacenamiento puede perderse, igual que al recargar la página.

## Carga rápida y menos trabajo invisible (0.3.0)

- `fast_loads` (activado por defecto) añade a WebView2: `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings` y `--no-first-run`.
- Las vistas de contenido se crean de forma perezosa; las páginas internas no crean ningún WebView2.
- El bloqueo de anuncios y rastreadores ocurre en Rust (`WebResourceRequested`) antes de descargar o dibujar el recurso.
- La barra de pestañas se redibuja por diferencias (`renderTabs`), sin reconstruir todos los nodos en cada actualización.

## Cómo medir

### Memoria (script incluido)

```powershell
# Aislar el perfil para no tocar los datos del KAZE del usuario
$iso = "$env:TEMP\kaze-perf"; Remove-Item $iso -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$iso\Roaming","$iso\Local" | Out-Null
$env:APPDATA = "$iso\Roaming"; $env:LOCALAPPDATA = "$iso\Local"

powershell -NoProfile -ExecutionPolicy Bypass -File scripts\measure-memory.ps1 `
  -Exe dist\KAZE.exe -WaitSeconds 10 -FreshProfile `
  -OutFile research\memory-release-0.3.0-start.json
```

`scripts/measure-memory.ps1`:

1. Cierra procesos `kaze` previos y, con `-FreshProfile`, borra `%APPDATA%\KAZE\kaze-data.json`.
2. Lanza `KAZE.exe` y anota el tiempo hasta `MainWindowHandle != 0` (`StartupToFirstWindowMs`; este indicador puede adelantarse a que la interfaz esté dibujada, ver la tabla de tiempos medida con trazas).
3. Reúne todos los procesos `kaze.exe` y sus descendientes (árbol `ParentProcessId`), más los `msedgewebview2.exe` cuya línea de comandos contiene `KAZE\WebView2`; excluye `conhost.exe`.
4. Suma `WorkingSet64` y `PrivateMemorySize64` y guarda el JSON con el desglose por proceso y rol.

Para las cifras de 0.3.0 se usó la misma lógica con el perfil aislado y filtrando los procesos `msedgewebview2.exe` cuyo `--user-data-dir` apunta a ese perfil temporal, de modo que una instancia de KAZE abierta en paralelo no contamina la medición; el resultado tiene el mismo formato JSON.

### Tiempos de arranque

```powershell
$env:KAZE_DEBUG = '1'
Start-Process dist\KAZE.exe
# Espera unos segundos y lee %APPDATA%\KAZE\kaze.log:
#   perf: main enter → perf: store loaded → perf: window built → perf: environment ready
#   → perf: chrome webview ready → perf: ui html sent → perf: window visible → perf: ui ready
```

La traza literal de la medición en frío y en caliente está en `research/logs-perf-0.3.0.txt`.

## Límites de las mediciones

- Las cifras dependen de la versión del runtime WebView2, de la GPU y su controlador, del escalado, de la página cargada, de las extensiones de Windows y de la carga del sistema. Este equipo tiene 4 GB de RAM y otras aplicaciones abiertas.
- La memoria de WebView2 se reparte entre varios procesos; la suma de working sets no equivale a la memoria física incremental.
- La RAM por pestaña cubre los procesos renderer emparejados con sus marcos; no incluye los procesos compartidos browser/GPU/utility.
- El tiempo de carga de una página real depende de la red y del sitio; las páginas locales de prueba eliminan esa variable para medir el coste de KAZE/WebView2.
