# Rendimiento, memoria y consumo

Objetivo de diseño: **ser ligero en equipos modestos** (4 GB de RAM, GPU integrada) con un proceso Rust mínimo, el mínimo de vistas WebView2 necesarias, animaciones económicas y un **modo Sleep por pestaña** que libera la vista de una pestaña sin cerrarla ni perder su estado de lectura/vídeo.

## Resumen de resultados (release 0.4.0)

Binario: `dist/KAZE.exe` (release 0.4.0, **4 499 968 bytes**, SHA-256 `9A41102FA3031A02C4773D662949CE412F1DA4B411B9D48F1FFA1B7AC506350B`).
Runtime: Microsoft Edge WebView2 **159.0.4402.78**.
Equipo: Windows x64, 4 GB de RAM, pantalla 1366×768, DPI 100 %, GPU integrada **Intel UHD Graphics 605**.
Mediciones con perfil aislado (`APPDATA`/`LOCALAPPDATA` temporales) contando solo los procesos de ese perfil.

### Memoria

| Escenario | Procesos KAZE + WebView2 | Working set sumado | Memoria privada sumada | Proceso Rust `kaze.exe` | Evidencia |
|---|---:|---:|---:|---|---|
| Portada `kaze://start` (perfil limpio), 10 s tras iniciar | 7 | **411.8 MB** | **202.5 MB** | 21.6 MB WS / 3.9 MB privada | `research/memory-release-0.4.0-start.json` |
| Página real `https://example.com`, 12 s tras iniciar | 8 | **473.5 MB** | **218.5 MB** | 22.1 MB WS / 3.8 MB privada | `research/memory-release-0.4.0-example.json` |

Desglose de la portada (`memory-release-0.4.0-start.json`):

| Proceso | Rol | Working set | Privada |
|---|---|---:|---:|
| `KAZE` | app Rust | 21.6 MB | 3.9 MB |
| `msedgewebview2` | browser | 130.4 MB | 59.0 MB |
| `msedgewebview2` | gpu-process | 109.8 MB | 74.1 MB |
| `msedgewebview2` | renderer (interfaz) | 88.7 MB | 46.5 MB |
| `msedgewebview2` | utility | 32.2 MB | 9.3 MB |
| `msedgewebview2` | utility | 19.5 MB | 7.3 MB |
| `msedgewebview2` | crashpad-handler | 9.6 MB | 2.4 MB |
| **Total** | | **411.8 MB** | **202.5 MB** |

El desglose de `https://example.com` está en `research/memory-release-0.4.0-example.json` (8 procesos; el renderer adicional es la página: 53.3 MB WS / 21.4 MB privada).

Frente a 0.3.0 (portada: 7 procesos, 436.5 MB WS, 228.4 MB privada; `example.com`: 8 procesos, 487.6 MB WS, 230.1 MB privada), la memoria privada baja a **202.5 MB** en portada y **218.5 MB** con una página real, ambas por debajo de 250 MB.

### Tiempos de arranque y navegación

| Medición | Resultado | Cómo se midió |
|---|---|---|
| Arranque en frío → UI lista (`window.Kaze.state.ready`) | **2 532 ms** | Traza `KAZE_DEBUG=1`: `perf: main enter` → `perf: ui ready` (`research/logs-perf-0.4.0.txt`) |
| Segundo arranque (mismo perfil) → UI lista | **2 233 ms** | Misma traza, segundo inicio |
| Creación del WebView2 de la interfaz | 1 402 ms en frío / 1 057 ms en caliente | `perf: environment ready` → `perf: chrome webview ready` |
| Cargar el HTML y arrancar la interfaz | 900 ms | `perf: ui html sent` → `perf: ui ready` |
| Carga de una página local en pestaña nueva | 4 259 ms | `scripts/dev/manual-e2e.mjs` (`local_page_ms` de la última ejecución; varía con la carga del equipo) |
| Despertar una pestaña dormida (recrear WebView2 + restaurar) | 3 554 ms | `scripts/dev/manual-e2e.mjs` (`wake_ms`) |
| Segundo arranque con restauración de sesión (prueba manual) | 9 388 ms | `scripts/dev/manual-e2e.mjs` (`restart_ms`) |

El coste dominante del arranque no es el código de KAZE (store + ventana: ~100–160 ms), sino la creación del controlador WebView2 de la interfaz por el runtime de Windows.

### CPU en reposo (porcentaje de un núcleo)

Medido con `research/cpu-states.mjs` (suma del tiempo de CPU de `KAZE.exe` y de todos los procesos `msedgewebview2.exe` de su perfil aislado, en ventanas de 6 s). Logs: `research/logs-cpu-0.3.0.txt` y `research/logs-cpu-0.4.0.txt`.

| Estado | KAZE 0.3.0 | KAZE 0.4.0 |
|---|---:|---:|
| Portada con bonsái (+ Fuji en 0.4.0) | 251.6 % (GPU 202.6 %, renderer 45.6 %) | **21.4 %** (GPU 4.7 %, renderer 15.6 %) |
| Portada con bonsái sin Fuji | 209.6 % (GPU 169.3 %) | **2.3 %** |
| Portada sin bonsái ni Fuji | 52.9 % (GPU 43.2 %) | **3.9 %** |
| Animaciones desactivadas | 3.1 % | **0.3 %** |
| Página externa activa, sin panel lateral | 50.5 % (GPU 45.8 %) | **20.8 %** (GPU 10.9 %, renderer 9.4 %) |
| Página externa + panel lateral abierto | 139.6 % (GPU 107.3 %) | **23.7 %** (GPU 13.8 %, renderer 9.9 %) |
| Ventana minimizada | 7.3 % | 16.9 % |

Estos porcentajes varían bastante entre ejecuciones según la carga del equipo y la GPU (la propia medición de 0.3.0 mostró entre 91 % y 451 % en la portada). La causa principal del consumo de 0.3.0 era el **barrido infinito `kazeSweep`** de la pestaña activa dentro de un elemento con `backdrop-filter`, que obligaba al proceso GPU a blanquear/recomponer en cada fotograma: en 0.4.0 ese brillo es estático. Además se eliminó el spinner en bucle del marcador de página externa, el bonsái baja a 15 fps y se pausa cuando la ventana pierde el foco (y no dibuja si está oculta), y el Monte Fuji va a 8 fps y también se pausa al perder el foco.

### Carga de página: 0.3.0 frente a 0.4.0

`research/perf-compare.mjs` (dos ejecuciones de cada binario, perfil aislado, página local con 190 recursos y una búsqueda real en Google). Log literal: `research/logs-perf-compare-0.4.0.txt`.

| Métrica | 0.3.0 | 0.4.0 |
|---|---|---|
| Interfaz lista (`readyMs`) | 3 749 / 3 619 ms | 3 466 / 3 795 ms |
| `perf: main enter` → `perf: ui ready` | 2 819 / 2 760 ms | 2 670 / 2 978 ms |
| `perf: ui html sent` → `perf: ui ready` | 988 / 994 ms | **920 / 811 ms** |
| Crear vista de contenido | 128 / 76 ms | 118 / 127 ms |
| Navegar a la página local de 190 recursos | 2 118 / 1 554 ms | 1 789 / 2 879 ms |
| Abrir pestaña + página de 190 recursos | 2 310 / 1 678 ms | 3 032 / 3 092 ms |
| Google real hasta el título final | 9 027 / 8 208 ms | 8 134 / 12 681 ms |

**Lectura honesta:** los tiempos de carga de una página concreta varían mucho entre ejecuciones en este equipo y no muestran una ventaja sistemática de 0.4.0; ambos binarios usan WebView2 y el mismo mecanismo de filtro `*`. Las mejoras verificadas de 0.4.0 son:

- **CPU/GPU en reposo**: de ~250 % a ~21 % en portada y de ~50 % a ~21 % en página externa (tabla anterior), por la retirada de animaciones caras.
- **Memoria privada**: ~203–219 MB frente a ~228–230 MB.
- **Filtro de peticiones solo cuando hace falta**: con DNT, GPC, Solo HTTPS y el bloqueo desactivados, KAZE no registra `WebResourceRequested` y no hay ninguna llamada al proceso de KAZE por petición (`debug_counters` → `filters: 0`). Con las protecciones activas se registra un solo patrón `*`, el callback no clona ajustes y compara dominios sin reservar memoria.
- **Bloqueo nativo ampliado**: 60 dominios de anuncios + 45 de rastreadores (`research/logs-filter-0.4.0.txt`: `filters: 1`, `adBlocked: 4` en la página de prueba).
- **Guardado diferido**: cargar una página ya no escribe `kaze-data.json`.

**Cuello de botella externo:** en esta máquina Google tarda 8–13 s hasta el título final porque, tras la primera respuesta, Google hace una segunda navegación (`&sei=…`) que tarda varios segundos; YouTube tarda ~18–21 s porque el primer acceso termina con un error transitorio de navegación (código 9) y YouTube redirige a `?themeRefresh=1`. Se midió exactamente igual con los binarios 0.2.0 y 0.3.0, así que no es algo que KAZE pueda acelerar más allá de no añadir trabajo propio.

## ¿Cumple los 250 MB?

- **Memoria privada total del conjunto: sí.** 202.5 MB en la portada y 218.5 MB con `example.com`.
- **Working set sumado: no en sentido estricto** (411.8 MB / 473.5 MB). Windows cuenta las páginas compartidas de WebView2 (DLLs de Chromium, GPU, etc.) en el working set de cada proceso.
- **Por qué:** KAZE no reimplementa un motor de renderizado; usa WebView2, el Chromium que ya está en Windows.

## Cómo mide la RAM de cada pestaña

La tarjeta que aparece al pasar el cursor sobre una pestaña no usa un número inventado ni el heap de JavaScript:

1. `ICoreWebView2Environment13::GetProcessExtendedInfos` (Rust, `src/app.rs`) devuelve los procesos WebView2 de KAZE y, por cada uno, su `ICoreWebView2ProcessInfo` (PID y tipo) y sus `AssociatedFrameInfos`.
2. Solo se tienen en cuenta procesos `COREWEBVIEW2_PROCESS_KIND_RENDERER`.
3. Para cada renderer se lee la memoria real con `OpenProcess` + `GetProcessMemoryInfo` (`WorkingSetSize` y `PagefileUsage`).
4. Las URLs de los marcos se emparejan con la URL de cada pestaña (exacta > mismo host > subdominio) y los procesos compartidos se reparten.
5. La UI muestra el resultado en MB (`Kaze.formatBytes`) y marca `0 MB` para pestañas dormidas o sin vista viva.

**Límites:** la cifra por pestaña es la de sus procesos renderer; los procesos browser, GPU, utility y crashpad son compartidos y no se reparten por pestaña.

## Cómo funciona el modo Sleep

- **Dormir (`tab_sleep`)**: captura scroll, estado del primer `<video>`/`<audio>` (`currentSrc`, `currentTime`, `paused`, `muted`, `volume`) y campos no sensibles (nunca `type=password`, `hidden` ni `file`); guarda `ResumeState`, cierra el controlador WebView2 de la pestaña (0 MB de renderer) y la marca como dormida (insignia de luna y pantalla «Pestaña en reposo»).
- **Reanudar (`tab_wake`)**: recrea la vista, navega a la URL y, en `NavigationCompleted`, inyecta `build_restore_script` para recolocar scroll, rellenar campos y fijar `currentTime`, volumen, silencio y `play()` si procede.
- **Persistencia**: las pestañas dormidas y su `ResumeState` (sin datos de formularios) se guardan en `session_tabs` de `%APPDATA%\KAZE\kaze-data.json` y siguen dormidas tras reiniciar.
- **Privacidad**: las pestañas privadas no se pueden dormir y nunca se guardan en la sesión.

## Carga rápida y menos trabajo invisible

- `fast_loads` (activado por defecto) añade a WebView2: `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings`, `--no-first-run` y `--disable-features=msSmartScreenProtection`.
- Las vistas de contenido se crean de forma perezosa; las páginas internas no crean ningún WebView2.
- El bloqueo de anuncios y rastreadores ocurre en Rust antes de descargar el recurso; con todo desactivado no se registra el filtro.
- La barra de pestañas se redibuja por diferencias (`renderTabs`), sin reconstruir todos los nodos en cada actualización.

## Cómo medir

### Memoria (script incluido)

```powershell
# Aislar el perfil para no tocar los datos del KAZE del usuario
$iso = "%TEMP%\kaze-perf"; Remove-Item $iso -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$iso\Roaming","$iso\Local" | Out-Null
$env:APPDATA = "$iso\Roaming"; $env:LOCALAPPDATA = "$iso\Local"

powershell -NoProfile -ExecutionPolicy Bypass -File scripts\measure-memory.ps1 `
  -Exe dist\KAZE.exe -WaitSeconds 10 -FreshProfile `
  -OutFile research\memory-release-0.4.0-start.json
```

`scripts/measure-memory.ps1` lanza KAZE, reúne todos los procesos `kaze.exe` y sus descendientes, más los `msedgewebview2.exe` cuya línea de comandos contiene `KAZE\WebView2`, suma `WorkingSet64` y `PrivateMemorySize64` y guarda el JSON con el desglose por proceso y rol. Para las cifras de 0.4.0 se usó la misma lógica con el perfil aislado y filtrando los `msedgewebview2.exe` cuyo `--user-data-dir` apunta a ese perfil temporal, para no mezclar una instancia de KAZE abierta en paralelo.

### Tiempos de arranque

```powershell
$env:KAZE_DEBUG = '1'
Start-Process dist\KAZE.exe
# Lee %APPDATA%\KAZE\kaze.log:
#   perf: main enter → browser args → perf: store loaded → window init → perf: window built
#   → perf: environment ready → perf: chrome webview ready → perf: ui html sent
#   → perf: window visible → perf: ui ready
```

La traza literal está en `research/logs-perf-0.4.0.txt`.

### CPU en reposo

```powershell
node research\cpu-states.mjs dist\KAZE.exe > research\logs-cpu-0.4.0.txt
```

## Límites de las mediciones

- Las cifras dependen de la versión del runtime WebView2, de la GPU y su controlador, del escalado, de la página y de la carga del sistema. Este equipo tiene 4 GB de RAM y otras aplicaciones abiertas.
- La suma de working sets no equivale a memoria física incremental.
- La RAM por pestaña cubre los procesos renderer emparejados con sus marcos.
- El tiempo de carga de una página real depende de la red y del sitio; las páginas locales eliminan esa variable.
- Los porcentajes de CPU son «porcentaje de un núcleo» (100 % = un hilo lógico saturado al 100 %).
