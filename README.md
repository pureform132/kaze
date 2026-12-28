<div align="center">

<img src="assets/icon-256.png" width="128" alt="Logo de KAZE: tres trazos de viento sobre un cuadrado redondeado de cristal">

# KAZE <span style="font-weight:400">風</span>

**Aire. Una corriente de viento para navegar sin ruido.**

Navegador de escritorio para Windows 10/11 (x64) escrito en **Rust** sobre **Microsoft Edge WebView2**.
Interfaz glassmorphism con un bonsái pixel art que se mece con una ventisca serena.
Código abierto bajo licencia MIT.

[**Descargar KAZE.exe**](https://github.com/pureform132/kaze/releases/latest) · [Ingeniería inversa de Opera Air (REA)](docs/REA-OPERA-AIR.md) · [Paridad de funciones](docs/PARITY.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Rendimiento](docs/PERFORMANCE.md) · [Pruebas](docs/TESTING.md) · [Prueba manual](docs/MANUAL-TEST.md)

**Novedades 0.3.0:** **suelta enlaces sobre la barra de pestañas** para abrirlos como pestaña nueva, **30 micro-funciones** inspiradas en Opera Air (panel propio, 10 de Bienestar + 10 de Pestañas + 10 de Privacidad), **extensiones ligeras** (Chrome Web Store por ID/URL, `.crx`/`.zip` por URL o locales y carpetas desempaquetadas; content scripts + popup), **importar historial, marcadores y extensiones** de Chrome, Edge, Brave, Opera, Vivaldi, Firefox y más, **DNT/GPC, Solo HTTPS, limpiar al cerrar/ahora y carga rápida**, **paleta de comandos (`Ctrl+Shift+P`)**, modo enfoque, aviso de pausa y **animaciones al abrir, cambiar y cerrar pestañas**. Detalle completo en [`docs/RELEASE_NOTES-0.3.0.md`](docs/RELEASE_NOTES-0.3.0.md).

</div>

---

## Vista rápida

| Inicio | Panel Air |
| :---: | :---: |
| ![Página de inicio de KAZE con bonsái pixel art](docs/screenshots/01-start.png) | ![Panel Air abierto sobre la portada](docs/screenshots/02-air-panel.png) |

| Configuración | Tema oscuro |
| :---: | :---: |
| ![Configuración de KAZE](docs/screenshots/07-settings-appearance.png) | ![KAZE en tema oscuro con bonsái nocturno](docs/screenshots/12-start-dark.png) |

| Página web real visible | RAM por pestaña + Dormir | Pestaña en reposo (0 MB) |
| :---: | :---: | :---: |
| ![example.com dentro de KAZE](docs/screenshots/14-external-page-example.png) | ![Tarjeta de hover con la RAM real de la pestaña](docs/screenshots/15-tab-hover-ram.png) | ![Pantalla de pestaña dormida](docs/screenshots/16-sleep-screen.png) |

| Micro-funciones (30) | Extensiones ligeras | Importar datos |
| :---: | :---: | :---: |
| ![Panel Micro-funciones de KAZE](docs/screenshots/17-micro-functions.png) | ![Panel Extensiones de KAZE](docs/screenshots/19-extensions-panel.png) | ![Panel Importar datos de KAZE](docs/screenshots/20-import-panel.png) |

| Paleta de comandos | Aviso de pausa | Modo enfoque |
| :---: | :---: | :---: |
| ![Paleta de comandos de KAZE](docs/screenshots/21-command-palette.png) | ![Aviso de pausa de KAZE](docs/screenshots/22-break-reminder.png) | ![Modo enfoque de KAZE](docs/screenshots/24-focus-mode.png) |

Más capturas en [`docs/screenshots/`](docs/screenshots/): respiro guiado, paisajes sonoros, notas, privacidad, rendimiento, atajos, overlay de direcciones y Acerca de.

---

## ¿Qué es KAZE?

KAZE (風, «viento» o «corriente de aire» en japonés) nace de una idea sencilla: un navegador debería sentirse como una habitación tranquila. Toma la calma y las pausas de **Opera Air** como inspiración, pero reconstruye la experiencia con identidad propia: una paleta semifría de niebla, jade y azul hielo; cristal suave; tipografía Sora + Manrope + JetBrains Mono; y un bonsái pixel art que reacciona al viento con ráfagas, hojas y niebla.

- **Un solo ejecutable** `KAZE.exe`: interfaz, fuentes, icono, lógica y hasta el cargador de WebView2 van incrustados.
- **Núcleo en Rust**: estado, pestañas, historial, marcadores, descargas, bloqueo de peticiones, búsqueda, persistencia, puente con WebView2 y WinHTTP para KAZE AI.
- **Hecho para usarse a diario en Windows**: pestañas, privacidad, descargas, marcadores, historial, atajos, buscadores, workspaces, exportación de datos y configuración completa.

## Descargar y usar

1. Descarga **`KAZE.exe`** desde [Releases](https://github.com/pureform132/kaze/releases/latest).
2. Haz doble clic. No necesita instalador ni DLLs adicionales.
3. Requisitos: **Windows 10 u 11 de 64 bits** y **Microsoft Edge WebView2 Runtime** (incluido de serie en Windows 11 y en la mayoría de Windows 10 actualizados; si falta, KAZE te muestra el enlace oficial de instalación).
4. Los datos se guardan en `%APPDATA%\KAZE\kaze-data.json`; el perfil de WebView2 en `%LOCALAPPDATA%\KAZE\WebView2`. No hay cuentas ni telemetría de KAZE.

> **Nota sobre el primer inicio:** KAZE extrae su cargador WebView2 embebido en `%LOCALAPPDATA%\KAZE\bin` y prepara el perfil de WebView2. Los siguientes inicios son más rápidos.

## Funciones

### Navegación y pestañas
- **Páginas web reales visibles**: el WebView2 de contenido vive en un contenedor Win32 propio situado por encima de la interfaz; la página cubre exactamente el área de contenido (y se desplaza con la barra lateral, la barra de búsqueda o la barra de marcadores).
- Pestañas con nueva, cerrar, duplicar, reordenar (arrastrar, con línea de inserción), fijar, silenciar, reabrir última cerrada y cambiar con `Ctrl+Tab`.
- **Arrastra URLs desde otra pestaña, navegador o app y suéltalas sobre la barra de pestañas**: se abren como pestaña(s) nueva(s) (`tab_new` / `tab_new_many`, hasta 24 enlaces; acepta `text/uri-list`, `text/plain`, `text/html` y `text/x-moz-url`).
- **Animaciones de pestañas**: entrada de pestañas nuevas, pulso al activar y colapso suave al cerrar (ajuste «Animaciones de pestañas» + «Reducir movimiento»).
- **Paleta de comandos y pestañas (`Ctrl+Shift+P`)**: salta a cualquier pestaña o ejecuta comandos de KAZE desde el teclado.
- **30 micro-funciones** en un panel propio: Bienestar (pausa consciente programada, respiración guiada, paisajes sonoros, Head Cleanse, Binaural Beats, Light Mute, Noise Mute, Eye Support, Bonsái y viento, Modo enfoque), Pestañas (dormir, deshacer cierre, duplicar, fijar/silenciar, limpieza de duplicadas, animaciones, soltar enlaces, restaurar sesión, espacios de trabajo, paleta) y Privacidad (importar datos, bloqueo de anuncios/rastreadores, DNT+GPC, Solo HTTPS, limpiar al cerrar/ahora, privadas InPrivate, proxy propio, extensiones ligeras).
- **RAM por pestaña al pasar el cursor + modo Sleep (función original de KAZE):** la tarjeta de la pestaña muestra la RAM real de su renderer en MB. «Dormir» apaga la vista WebView2 de esa pestaña (0 MB) sin cerrarla; al reanudar se restauran scroll, campos no sensibles, posición/estado del vídeo y la sesión. Las pestañas dormidas sobreviven al reinicio.
- **Pestañas privadas** con el modo InPrivate de WebView2: no se guardan en la sesión ni en el historial.
- **Popups de acceso reales**: `window.open` con tamaño (OAuth, «Entrar con Google», etc.) abre una ventana WebView2 que conserva `window.opener`; los enlaces `target="_blank"` abren pestaña de KAZE.
- **Autocompletado y guardado de contraseñas** activados en las vistas de contenido, más cookies persistentes en el perfil de WebView2 para que las sesiones iniciadas sigan activas tras cerrar y reabrir.
- Botones Atrás, Adelante, Recargar/Detener, Inicio y consola de desarrollador.
- Barra de direcciones inteligente: detecta URLs, dominios, `localhost`, rutas de Windows (`C:\...` → `file:///`), rutas internas `kaze://*` y búsquedas.
- Overlay de sugerencias con historial y marcadores, navegación con flechas y `Enter`.
- **Barra de marcadores opcional** bajo la barra de direcciones (Configuración → Apariencia).
- **Espacios de trabajo** (workspaces): cada uno con sus propias pestañas.
- Ventana sin borde con controles propios, arrastre, maximizar/restaurar, pantalla completa (`F11`) y tamaño adaptado a la pantalla; el fondo del bonsái cubre el 100 % de la ventana.
- Atajos: `Ctrl+T`, `Ctrl+W`, `Ctrl+Shift+T`, `Ctrl+L`, `Ctrl+Shift+P` (paleta de comandos), `Ctrl+R`, `Ctrl+Shift+R`, `Alt+←/→`, `Ctrl+D`, `Ctrl+H`, `Ctrl+J`, `Ctrl+F`, `Ctrl+P`, `Ctrl+±/0`, `Ctrl+Tab`, `F11`, `Ctrl+,` y `Ctrl+Shift+N` (privada).
- Buscar en la página (`Ctrl+F`, con la página visible justo debajo de la barra), zoom por pestaña, imprimir (`Ctrl+P`), captura de página (Snapshot → PNG en `Imágenes\KAZE`) y «Liberar memoria».
- **Sesión y datos persistentes**: al cerrar se guardan las pestañas, la activa, las dormidas y sus estados; al abrir se restauran por defecto. El guardado de `kaze-data.json` es atómico y deja copia `.bak`.

### Búsqueda, biblioteca y datos
- 7 motores de búsqueda (DuckDuckGo, Google, Bing, Brave, Ecosia, Startpage) + plantilla personalizada.
- **Historial** (máx. 2500 entradas; las pestañas privadas no dejan rastro), con búsqueda y borrado individual o total.
- **Marcadores** con estrella en la barra de direcciones y panel propio.
- **Descargas** registradas por Rust con estado, bytes y botón para abrir el archivo o la carpeta.
- **Notas**, **Tableros (Pinboards)** y **My Flow** locales.
- **Accesos rápidos** editables en la portada.
- Exportación e importación de todos los datos en JSON.
- **Importar datos de otro navegador** (panel Importar datos): detecta Chrome, Chrome Beta, Edge, Brave, Vivaldi, Chromium, Yandex, Opera, Opera Air, Opera GX y Firefox e importa en solo lectura su historial, marcadores y extensiones locales; también descarga de Chrome Web Store las extensiones que solo tienen ID (en Chrome, Brave, Vivaldi, Chromium, Opera y Opera GX). Sin duplicados y sin tocar los datos de origen.
- **Extensiones ligeras** (panel Extensiones): instala desde ID/URL de Chrome Web Store, URL `.crx`/`.zip`, archivo local o carpeta desempaquetada; ejecuta content scripts JS/CSS y el popup en un iframe aislado con `chrome.*` básico (`storage`, `runtime`, `i18n`, `tabs.create`/`tabs.query`). La compatibilidad real se indica por extensión: **no** se ejecutan service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications` ni páginas de opciones; las pestañas privadas nunca ejecutan extensiones. Ver [`docs/PARITY.md`](docs/PARITY.md).

### Air: calma integrada
- **Air** como centro de pausas con accesos a respiro, sonidos, boosts y notas.
- **Tomar un respiro:** 4 patrones de respiración (Caja 4·4·4·4, 4·7·8, Coherente 5·5, Calma 4·2·6), 1/3/5 minutos, orbe de respiración animado con campanas suaves; además **escaneo corporal** en 4 zonas y **grounding 5·4·3·2·1**.
- **Paisajes sonoros sintetizados** con Web Audio, sin descargas ni archivos: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café; volumen y temporizador (sin límite, 15, 30 o 60 min).
- **Boosts:**
  - **Head Cleanse** (creación propia de KAZE): limpieza sonora de 60 s con pad, tres campanas y acorde final.
  - **Binaural Beats**: dos tonos suaves, uno por oído, con frecuencia ajustable de **1 a 40 Hz** (igual que Opera Air) y volumen.
  - **Noise Mute**: silencia el audio de las páginas abiertas y pausa sus medios.
  - **Light Mute**: atenúa y desatura la página activa para leer con calma.
  - **Eye Support**: brillo (50–130 %), contraste (80–130 %) y filtros Normal / Cálido / Blanco y negro / Nocturno sobre la página; se guarda y se aplica a cada web que abras.
- El bonsái responde a la **Ventisca** (En calma, Brisa, Ventisca, Ventarrón) y tiene un botón para lanzar una ráfaga; el tema oscuro cambia a una escena nocturna con luna, luciérnagas y estrellas.

### Privacidad y red
- **Bloqueador de anuncios y rastreadores en Rust** (`WebResourceRequested`), con listas propias de dominios publicitarios y de analítica, dominios extra configurables y **excepciones por sitio**.
- Contador de recursos bloqueados por pestaña en la barra de direcciones y estadísticas globales.
- **DNT y GPC activados por defecto**: `DNT: 1` y `Sec-GPC: 1` en todas las peticiones web (desactivables juntos).
- **Solo HTTPS** (opcional): actualiza las navegaciones `http://` a `https://` y bloquea subrecursos `http://` (salvo hosts locales).
- **Limpiar datos al cerrar** (caché, cookies y almacenamiento del perfil WebView2 vía `ClearBrowsingDataAll`) y **Borrar caché, cookies e historial ahora** con confirmación y fecha de última limpieza.
- **Carga rápida** activada por defecto (argumentos WebView2 que desactivan red en segundo plano, actualización de componentes, informes de dominio y pings).
- Proxy opcional (`HTTP/HTTPS/SOCKS`) mediante argumento `--proxy-server` de WebView2 (se aplica al reiniciar).
- **Registro como navegador predeterminado**: el botón de Configuración → Privacidad registra KAZE en `HKCU` (StartMenuInternet, `URLAssociations` http/https) y abre Configuración de Windows para que el usuario confirme la elección.
- Sin cuentas, sin nube de KAZE, sin publicidad de KAZE, sin telemetría.

### KAZE AI (opcional, con tu clave)
- Panel de chat que llama desde Rust (WinHTTP) a un endpoint compatible con OpenAI: `URL base`, `modelo` y `clave API` configurables en Configuración → Privacidad y datos.
- La clave se guarda solo en tu `kaze-data.json` local; nunca se envía a servidores de KAZE.
- Si no hay clave, el panel lo explica y ofrece acceso directo a la configuración. Sin clave no hace ninguna llamada.

### Configuración completa
- **Apariencia:** tema Claro/Oscuro/Automático, 5 acentos (Kaze, Musgo, Glaciar, Sakura, Arena), intensidad del cristal, barra de marcadores opcional, **animaciones de pestañas**, ventisca, bonsái de fondo, animaciones, reducir movimiento y CSS propio en páginas.
- **Inicio y búsqueda:** nombre del saludo, comportamiento al iniciar (inicio, restaurar sesión —por defecto— o página propia), página de inicio, motor de búsqueda y plantilla.
- **Privacidad y datos:** **DNT**, **GPC**, **Solo HTTPS**, **Limpiar datos al cerrar**, **Borrar caché, cookies e historial ahora**, bloqueo de anuncios/rastreadores, listas extra, excepciones, proxy, KAZE AI, exportar/importar, apps predeterminadas de Windows.
- **Rendimiento:** consumo de memoria del proceso Rust, vistas WebView2 vivas, modo de memoria (Ultra ligero / **Equilibrado por defecto** / Completo), **Carga rápida de páginas**, zoom por defecto, liberar memoria.
- **Barra lateral:** herramientas visibles (incluye Micro-funciones, Importar datos y Extensiones) y espacios de trabajo.
- **Atajos:** lista completa.
- **Acerca de:** versión, versión de WebView2, rutas de datos, licencia y créditos.

## Ligereza y objetivo de 250 MB

KAZE está diseñado para gastar lo mínimo: el proceso Rust es pequeño, las páginas internas no crean ningún WebView2, las vistas externas se crean de forma perezosa, el bonsái se pausa cuando no se ve y las pestañas se pueden **dormir** para liberar su RAM. El modo de memoria por defecto es **Equilibrado** (hasta 2 vistas de contenido vivas); en Configuración → Rendimiento puedes elegir **Ultra ligero** (1 vista) o **Completo** (todas).

**Medición real en este equipo (Windows, WebView2 159.0.4402.78, release 0.3.0, perfil aislado):**

| Escenario | Procesos KAZE + WebView2 | Working set sumado | Memoria privada total | Proceso Rust `kaze.exe` |
|---|---:|---:|---:|---|
| Portada `kaze://start` (sin páginas externas) | 7 | 436.5 MB | **228.4 MB** | 21.6 MB WS / 3.8 MB privados |
| Página real `https://example.com` | 8 | 487.6 MB | **230.1 MB** | 22.2 MB WS / 3.9 MB privados |

- **`KAZE.exe` release 0.3.0:** 4 450 816 bytes (4.24 MB), SHA-256 `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`.
- **Arranque → interfaz lista:** 4 638 ms en frío y 2 602 ms en caliente (traza `KAZE_DEBUG=1`, `research/logs-perf-0.3.0.txt`). La mayor parte es la creación del WebView2 de la interfaz por el runtime de Windows; el store y la ventana de KAZE tardan ~100 ms.
- **Carga rápida:** `fast_loads` (activo por defecto) añade `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings` y `--no-first-run` al motor; el bloqueo de anuncios/rastreadores y las cabeceras DNT/GPC se hacen en Rust.
- **RAM por pestaña + Sleep:** la tarjeta al pasar el cursor muestra la RAM real del renderer de esa pestaña. Dormir la pestaña activa de prueba la llevó de **67.5 MB a 0 MB**; al reanudarla volvió a **66.9 MB** y restauró scroll (700), campos y vídeo (5.20 s).
- **Memoria privada del conjunto:** 228.4 MB en la portada y 230.1 MB con una página real, por debajo de 250 MB en las dos mediciones release.
- **Working set sumado:** 436.5 MB / 487.6 MB. Supera 250 MB porque Windows contabiliza las páginas compartidas de WebView2 (GPU, browser, DLLs de Chromium) en cada proceso; el mínimo práctico lo marca el runtime de WebView2 que Windows ya trae instalado.

El detalle del método, el reparto de memoria por proceso y los límites están en [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md).

## Ingeniería inversa de Opera Air con REA

El punto de partida fue analizar **Opera Air 142.0.6098.64** instalado en este equipo, su instalador y sus extensiones integradas con las herramientas REA (`open_binary`, `inspect_artifact`) y lectura de recursos/paquetes de localización. El informe completo, con hashes, rutas, IDs de cadenas y Evidence IDs, está en [`docs/REA-OPERA-AIR.md`](docs/REA-OPERA-AIR.md).

Hallazgos destacados:

- Opera Air 142.0.6098.64 está construido sobre una base Chromium **159.0.8154.108** e incluye extensiones empaquetadas: **Boosts 2.5**, **Take a Break 0.21**, **Opera AI 9.85** y **Rich Hints Agent 1.5.3**.
- **Boosts** combina 12 temas con 40 binaurales (1–40 Hz), 64 pistas de música y 13 sonidos ambientales; **Soundscapes** ofrece 25 paisajes en 4 categorías; **Take a Break** tiene 16 ejercicios en 4 tipos; **Eye Support** añade filtros de brillo/contraste/color.
- «Head Cleanse» **no** aparece en los artefactos de Opera Air 142 analizados: la versión de KAZE es una creación propia.
- Servicios como VPN, Aria, sincronización, Cashback o el CDN de audio dependen de servidores de Opera y no se pueden clonar localmente; KAZE los sustituye (o los omite) de forma explícita.
- La paridad función por función está en [`docs/PARITY.md`](docs/PARITY.md).

**Atribución:** Opera Air es una marca de Opera Norway AS. KAZE no está afiliado a Opera ni incluye sus binarios, recursos, música, fuentes ni listas de filtros. La inspiración es funcional y de experiencia; la implementación es original.

## Cómo compilar

Requisitos:

- Windows 10/11 x64 con Microsoft Edge WebView2 Runtime.
- Rust 1.92 o superior (probado con Rust 1.101). Se recomienda la toolchain MSVC (`x86_64-pc-windows-msvc`); también se ha compilado y probado con GNU (`x86_64-pc-windows-gnu` + MinGW-w64 UCRT).
- Para MSVC: Visual Studio Build Tools con «Desarrollo para escritorio con C++» y Windows SDK.
- Para GNU: MinGW-w64 en el `PATH` (con `windres` para incrustar el icono). Si la ruta del proyecto o de MinGW contiene espacios, el enlazador GNU puede fallar; usa una ruta sin espacios o la toolchain MSVC.

```powershell
git clone https://github.com/pureform132/kaze.git
cd kaze

# Pruebas unitarias de Rust
cargo test

# Compilar en modo desarrollo
cargo build

# Compilar el ejecutable final optimizado
cargo build --release -j 1

# El ejecutable queda en:
#   target\release\kaze.exe
```

Para generar los iconos PNG/ICO desde el diseño (requiere Pillow):

```powershell
python scripts\make_icon.py
```

### Tests de extremo a extremo

Los scripts de `scripts/dev/` se conectan a la UI real mediante el puerto de depuración de WebView2:

```powershell
# Batería de suites (cada una con perfil aislado)
powershell -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1

# Prueba manual completa de usuario real (arranca y cierra KAZE, login, RAM, Sleep, reinicio…)
node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release.json

# Suite 0.3.0 (micro-funciones, extensiones, importación, arrastrar URLs, privacidad, animaciones…)
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result.json
```

También puedes ejecutar las suites una a una con `--remote-debugging-port=9223`:

```powershell
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
Start-Process .\target\release\kaze.exe
node scripts\dev\features-check.mjs
node scripts\dev\navigation-check.mjs
node scripts\dev\ai-check.mjs
node scripts\dev\air-check.mjs
node scripts\dev\misc-check.mjs
```

Los resultados y la explicación de cada suite están en [`docs/TESTING.md`](docs/TESTING.md); el guion de la prueba manual está en [`docs/MANUAL-TEST.md`](docs/MANUAL-TEST.md).

## Estructura del repositorio

```
KAZE/
├─ Cargo.toml, Cargo.lock, build.rs
├─ src/
│  ├─ main.rs        ventana tao, arranque WebView2, bucle de eventos, atajos
│  ├─ engine.rs      carga de WebView2, creación de controladores, navegación
│  ├─ app.rs         estado, pestañas, eventos, bloqueo, privacidad, extensiones, IPC
│  ├─ state.rs       modelos + persistencia kaze-data.json
│  ├─ url.rs         resolución de direcciones y búsqueda
│  ├─ blocklist.rs   listas de anuncios/rastreadores y clasificación
│  ├─ extensions.rs  extensiones ligeras: CRX/ZIP/carpeta, content scripts, popup + chrome.* básico
│  ├─ import.rs      importar historial, marcadores y extensiones de otros navegadores
│  ├─ sqlite.rs      lectura de winsqlite3.dll (SQLite del sistema)
│  ├─ micro.rs       catálogo de las 30 micro-funciones
│  └─ ai.rs          puente WinHTTP compatible con OpenAI
├─ ui/                interfaz completa (HTML, CSS y JS propia)
│  ├─ index.html
│  ├─ 00-base.css … 70-responsive.css (incluye 15-tab-hover.css, 16-bookmarks-bar.css y 55-v03.css)
│  ├─ 01-icons.js … 09-boot.js (incluye 08b-tab-hover.js y 08c-v03.js)
│  ├─ 03-bonsai.js   bonsái pixel art animado
│  └─ 04-audio.js    audio Web Audio sintetizado
├─ assets/
│  ├─ icon.svg, icon.ico, icon-256.png, icon-512.png
│  ├─ fonts/         Sora, Manrope, JetBrains Mono (OFL) + licencias
│  └─ native/        WebView2Loader.dll (Microsoft) + README
├─ docs/              REA, paridad, arquitectura, rendimiento, pruebas, prueba manual y capturas
├─ research/          evidencia de la investigación de Opera Air y de las pruebas de KAZE
└─ scripts/           generar iconos, medir memoria, suites E2E y prueba manual (CDP)
```

## Licencia y créditos

- **KAZE**: © 2026 KAZE contributors, licencia [MIT](LICENSE).
- **Tipografías**: Sora, Manrope y JetBrains Mono bajo SIL Open Font License 1.1 (ver `assets/fonts/LICENSE-*.txt`).
- **WebView2 / WebView2Loader**: © Microsoft Corporation, según los términos de Microsoft Edge WebView2.
- **Tao**, **windows-rs**, **webview2-com**, **serde** y el resto de dependencias: sus licencias respectivas (ver `Cargo.lock`).
- **Opera Air**: marca de Opera Norway AS; este proyecto no está afiliado a Opera.

<p align="center"><sub>Hecho con calma, para que la pantalla sea un lugar más tranquilo. <span class="k-kanji">風</span></sub></p>
