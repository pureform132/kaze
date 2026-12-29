<div align="center">

<img src="assets/icon-256.png" width="128" alt="Logo de KAZE: tres trazos de viento sobre un cuadrado redondeado de cristal">

# KAZE <span style="font-weight:400">風</span>

**Aire. Una corriente de viento para navegar sin ruido.**

Navegador de escritorio para Windows 10/11 (x64) escrito en **Rust** sobre **Microsoft Edge WebView2**.
Hecho para equipos modestos: ligero, rápido y bonito, con un bonsái pixel art y un Monte Fuji que respira con el viento.
Código abierto bajo licencia MIT.

[**Descargar KAZE.exe**](https://github.com/pureform132/kaze/releases/latest) · [Novedades 0.4.0](docs/RELEASE_NOTES-0.4.0.md) · [Paridad y funciones](docs/PARITY.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Rendimiento](docs/PERFORMANCE.md) · [Pruebas](docs/TESTING.md)

**Novedades 0.4.0:** fuera lo que no se usaba (Air, Respiro, Boosts y Notas; solo queda **Sonidos de fondo**), **sitios anclados y extensiones en el riel lateral**, **instalar extensiones desde Chrome Web Store** con el botón «Añadir a KAZE», **Uso de KAZE** (tu tiempo en el navegador y las webs donde más estás), modo incógnito verificado, **Monte Fuji pixel art** animado en la barra de pestañas, y una buena ración de optimizaciones para que todo cargue antes y pese menos. Detalle completo en [`docs/RELEASE_NOTES-0.4.0.md`](docs/RELEASE_NOTES-0.4.0.md).

</div>

---

## Vista rápida

| Inicio con Monte Fuji | Sitios anclados y extensiones en el riel | Uso de KAZE |
| :---: | :---: | :---: |
| ![Página de inicio de KAZE con Monte Fuji en la barra](docs/screenshots/01-start.png) | ![Panel de sitios anclados](docs/screenshots/22-pinned-panel.png) | ![Panel Uso de KAZE](docs/screenshots/23-usage-panel.png) |

| Micro-funciones | Extensiones | Instalar desde Chrome Web Store |
| :---: | :---: | :---: |
| ![Panel Micro-funciones](docs/screenshots/18-micro-functions.png) | ![Panel Extensiones](docs/screenshots/19-extensions-panel.png) | ![Botón Añadir a KAZE en Chrome Web Store](docs/screenshots/26-cws-add-to-kaze.png) |

| Importar datos | Paleta de comandos | Sonidos de fondo |
| :---: | :---: | :---: |
| ![Panel Importar datos](docs/screenshots/20-import-panel.png) | ![Paleta de comandos](docs/screenshots/21-command-palette.png) | ![Panel Sonidos de fondo](docs/screenshots/24-soundscapes.png) |

Más capturas en [`docs/screenshots/`](docs/screenshots/).

---

## ¿Qué es KAZE?

KAZE (風, «viento» o «corriente de aire» en japonés) nace de una idea sencilla: un navegador debería sentirse como una habitación tranquila. Tiene una paleta semifría de niebla, jade y azul hielo; cristal suave; tipografía Sora + Manrope + JetBrains Mono; un bonsái pixel art de fondo y un Monte Fuji pixel art en el hueco libre de la barra de pestañas.

- **Un solo ejecutable** `KAZE.exe`: interfaz, fuentes, icono, lógica y hasta el cargador de WebView2 van incrustados.
- **Núcleo en Rust**: estado, pestañas, historial, marcadores, descargas, bloqueo de peticiones, extensiones, importación, uso, persistencia, puente con WebView2 y WinHTTP para KAZE AI.
- **Hecho para Windows**: pestañas, privacidad, descargas, marcadores, historial, atajos, buscadores, espacios de trabajo, exportación de datos y configuración completa.

## Descargar y usar

1. Descarga **`KAZE.exe`** desde [Releases](https://github.com/pureform132/kaze/releases/latest).
2. Haz doble clic. No necesita instalador ni DLLs adicionales.
3. Requisitos: **Windows 10 u 11 de 64 bits** y **Microsoft Edge WebView2 Runtime** (incluido de serie en Windows 11 y en la mayoría de Windows 10 actualizados; si falta, KAZE te muestra el enlace oficial de instalación).
4. Los datos se guardan en `%APPDATA%\KAZE\kaze-data.json`; el perfil de WebView2 en `%LOCALAPPDATA%\KAZE\WebView2`. No hay cuentas ni telemetría de KAZE.

## Funciones

### Navegación y pestañas
- **Páginas web reales visibles**: el WebView2 de contenido vive en un contenedor Win32 propio situado por encima de la interfaz; la página cubre exactamente el área de contenido.
- Pestañas con nueva, cerrar, duplicar, reordenar (arrastrar, ahora con línea de inserción), fijar, silenciar, reabrir última cerrada y cambiar con `Ctrl+Tab`.
- **Suelta enlaces sobre la barra de pestañas**: arrastra URLs desde otra pestaña, navegador o app y suéltalas en la parte superior (`text/uri-list`, `text/plain`, `text/html`, `text/x-moz-url`, una o varias URLs) para abrirlas como pestaña(s) nueva(s).
- **RAM por pestaña al pasar el cursor + modo Sleep**: la tarjeta de la pestaña muestra la RAM real de su renderer. «Dormir» apaga la vista WebView2 de esa pestaña (0 MB) sin cerrarla; al reanudar se restauran scroll, campos no sensibles, posición/estado del vídeo y la sesión. Las pestañas dormidas sobreviven al reinicio.
- **Pestañas privadas (InPrivate)**: sin historial, sin cookies compartidas con la sesión normal, sin extensiones, sin uso registrado, no se guardan en la sesión ni se reabren con «reabrir cerrada».
- **Popups de acceso reales**: `window.open` con tamaño (OAuth, «Entrar con Google», etc.) abre una ventana WebView2 que conserva `window.opener`; los enlaces `target="_blank"` abren pestaña de KAZE.
- **Autocompletado y guardado de contraseñas** activados, más cookies persistentes en el perfil de WebView2.
- Barra de direcciones inteligente (URLs, dominios, `localhost`, rutas de Windows, `kaze://*` y búsquedas) con overlay de sugerencias de historial y marcadores.
- **Barra de marcadores opcional**, **espacios de trabajo**, ventana sin borde con controles propios, maximizar/restaurar y pantalla completa (`F11`).
- **Paleta de comandos y pestañas (`Ctrl+Shift+P`)**: salta a una pestaña o ejecuta acciones de KAZE desde el teclado.
- **Animaciones de pestañas**: entrada, activación y cierre (colapso) suaves; desactivables en Apariencia o con «Reducir movimiento».
- Buscar en la página (`Ctrl+F`), zoom por pestaña, imprimir (`Ctrl+P`), captura de página (Snapshot → PNG) y «Liberar memoria».
- **Sesión y datos persistentes** con guardado atómico de `kaze-data.json` (copia `.bak`).

### Riel lateral: herramientas, sitios anclados y extensiones
- **Sitios anclados**: ancla cualquier web en el riel (`+` del riel, «Anclar web actual» en la portada, panel **Sitios anclados** o comando de la paleta). Se guardan en `kaze-data.json` (`pinned_sites`) y siguen tras reiniciar; un clic los abre en una pestaña nueva.
- **Extensiones activas en el riel**: cada extensión activa tiene su botón en el riel; al pulsarlo se abre su popup (o se avisa si no tiene).
- Herramientas configurables en Configuración → Barra lateral: **Sonidos de fondo**, Marcadores, Historial, Descargas, **Uso de KAZE**, Sitios anclados, Extensiones, Micro-funciones, Importar datos, Tableros, My Flow, KAZE AI y Configuración.
- **Uso de KAZE**: panel con tu tiempo total en KAZE, el de hoy, gráfica de los últimos 7 días y ranking de webs por tiempo (con barras y porcentaje). Solo cuenta con KAZE en primer plano; nunca registra pestañas privadas; se puede desactivar y restablecer.

### Extensiones ligeras
- Instala extensiones desde **Chrome Web Store**: entra en la ficha de la extensión y pulsa **«Añadir a KAZE»** en la barra de direcciones. También desde el panel Extensiones pegando un ID/URL de la tienda, una URL directa `.crx`/`.zip`, un `.crx`/`.zip` local o una carpeta desempaquetada.
- Ejecuta **content scripts** (JS/CSS con `matches`, `exclude_matches`, `run_at`, `all_frames`) y el **popup** en un iframe aislado con un puente `chrome.*` básico (`storage`, `runtime`, `i18n`, `tabs.create`/`tabs.query`).
- Compatibilidad real indicada en cada tarjeta: **no** se ejecutan service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications` ni páginas de opciones. Las pestañas privadas nunca ejecutan extensiones.

### Búsqueda, biblioteca y datos
- 7 motores de búsqueda (DuckDuckGo, Google, Bing, Brave, Ecosia, Startpage) + plantilla personalizada.
- **Historial** (máx. 2500 entradas; las pestañas privadas no dejan rastro), **Marcadores**, **Descargas** (con pausar/reanudar/cancelar), **Tableros (Pinboards)** y **My Flow** locales.
- **Accesos rápidos** editables en la portada y **sitios anclados** en el riel.
- **Importar datos de otro navegador**: Chrome, Chrome Beta, Edge, Brave, Vivaldi, Chromium, Yandex, Opera, Opera Air, Opera GX y Firefox (historial, marcadores y extensiones locales en modo solo lectura).
- Exportación e importación de todos los datos en JSON.

### Sonido y calma
- **Sonidos de fondo** sintetizados con Web Audio, sin descargas: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café; volumen y temporizador (sin límite, 15, 30 o 60 min). Es lo único que queda del antiguo bloque Air: en 0.4.0 se retiraron las funciones de bienestar (respiración, escaneo corporal, grounding, Head Cleanse, binaurales, Eye Support, Light/Noise Mute, modo enfoque y Notas) para aligerar el navegador.
- El bonsái responde a la **Ventisca** (En calma, Brisa, Ventisca, Ventarrón) y cambia a escena nocturna en tema oscuro; el Monte Fuji de la barra cambia con el tema y el viento.

### Privacidad y red
- **Bloqueador nativo de anuncios y rastreadores en Rust** (`WebResourceRequested`) con 60 dominios de anuncios, 45 de rastreadores, dominios extra configurables y **excepciones por sitio**; el filtro solo se registra si hay alguna protección activa y la coincidencia de dominios no reserva memoria.
- **Do Not Track** (`DNT: 1`) y **Global Privacy Control** (`Sec-GPC: 1`) activados por defecto.
- **Solo HTTPS** (opcional): actualiza navegaciones `http://` a `https://` y bloquea subrecursos `http://` (salvo hosts locales).
- **Limpiar datos al cerrar** y **Borrar caché, cookies e historial ahora** (`ClearBrowsingDataAll`); «Borrar ahora» también borra las estadísticas de uso.
- **Carga rápida** activada por defecto: `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings`, `--no-first-run` y `--disable-features=msSmartScreenProtection`.
- Proxy opcional (`HTTP/HTTPS/SOCKS`) mediante `--proxy-server` de WebView2.
- Sin cuentas, sin nube de KAZE, sin publicidad de KAZE, sin telemetría.

### KAZE AI (opcional, con tu clave)
- Panel de chat que llama desde Rust (WinHTTP) a un endpoint compatible con OpenAI: `URL base`, `modelo` y `clave API` configurables en Configuración → Privacidad y datos. La clave se guarda solo en tu `kaze-data.json` local.

### Configuración completa
- **Apariencia:** tema Claro/Oscuro/Automático, 5 acentos, intensidad del cristal, barra de marcadores, **Monte Fuji en la barra de pestañas**, ventisca, bonsái, animaciones, **animaciones de pestañas**, reducir movimiento y CSS propio en páginas.
- **Inicio y búsqueda:** nombre del saludo, comportamiento al iniciar (inicio, restaurar sesión —por defecto— o página propia), página de inicio, motor y plantilla.
- **Privacidad y datos:** DNT, GPC, Solo HTTPS, limpiar al cerrar, estadísticas de uso locales, bloquear anuncios/rastreadores, listas extra, excepciones, proxy, KAZE AI, exportar/importar, apps predeterminadas de Windows.
- **Rendimiento:** memoria del proceso Rust, vistas WebView2 vivas, modo de memoria (**Equilibrado por defecto**, Ultra ligero, Completo), carga rápida, zoom por defecto, liberar memoria.
- **Barra lateral:** herramientas visibles y espacios de trabajo.
- **Atajos**, **Acerca de** y **Restablecer ajustes**.

## Ligereza y rendimiento

Objetivo: ser ligero en portátiles y equipos de 4 GB con GPU integrada, sin renunciar al cristal, al bonsái ni al Monte Fuji.

- **Sin trabajo de GPU inútil:** se eliminó el barrido infinito de la pestaña activa (`kazeSweep` dentro de un elemento con `backdrop-filter`), que mantenía al proceso GPU al ~200 % de un núcleo en reposo medido en una Intel UHD 605. El brillo de la pestaña activa es ahora estático.
- **Monte Fuji** a 8 fps y **bonsái** a 15 fps, ambos con pausa cuando la ventana pierde el foco; el bonsái no dibuja si está oculto. El marcador de página externa ya no gira en bucle detrás del contenido.
- **Guardado diferido de la sesión**: cargar una página ya no escribe `kaze-data.json`; se vuelca en el tic de 5 s o al cerrar.
- **Filtro de peticiones más barato**: un único patrón `*` solo cuando hay privacidad/bloqueo activo (con todo desactivado no se registra nada), sin clonar listas de ajustes por petición, coincidencia de dominios sin reservas de memoria y cabeceras con cadenas estáticas.
- **WebView2 reutilizado por pestaña**: las páginas internas no crean ningún WebView2 y las externas se crean de forma perezosa.
- **Modo Sleep** para liberar la vista de una pestaña sin cerrarla.

Los números finales medidos (memoria por proceso, arranque en frío/caliente, CPU en reposo, tiempo de carga) están en [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md).

## Pruebas

```powershell
# Unitarias de Rust
cargo test -j 1

# Suite 0.4.0 (arranca y cierra KAZE con perfiles aislados)
node scripts\dev\v04-check.mjs dist\KAZE.exe research\v04-check-result.json

# Suite 0.3.0 actualizada
node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result-0.4.0.json

# Suites existentes (perfil aislado por suite)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1 -Exe dist\KAZE.exe

# Prueba manual completa (arranca y cierra KAZE, login, RAM, Sleep, reinicio…)
node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.4.0.json
```

Resultados y evidencia literal: [`docs/TESTING.md`](docs/TESTING.md). Guion manual paso a paso: [`docs/MANUAL-TEST.md`](docs/MANUAL-TEST.md).

## Cómo compilar

Requisitos:

- Windows 10/11 x64 con Microsoft Edge WebView2 Runtime.
- Rust 1.92 o superior (probado con Rust 1.101). Se recomienda la toolchain MSVC (`x86_64-pc-windows-msvc`); también se ha compilado y probado con GNU (`x86_64-pc-windows-gnu` + MinGW-w64 UCRT).

```powershell
git clone https://github.com/pureform132/kaze.git
cd kaze
cargo test
cargo build --release -j 1
# El ejecutable queda en: target\release\kaze.exe
```

## Estructura del repositorio

```
KAZE/
├─ Cargo.toml, Cargo.lock, build.rs
├─ src/
│  ├─ main.rs        ventana tao, arranque WebView2, bucle de eventos, atajos
│  ├─ engine.rs      carga de WebView2, creación de controladores, navegación
│  ├─ app.rs         estado, pestañas, eventos, filtro, privacidad, uso, extensiones, IPC
│  ├─ state.rs       modelos + persistencia kaze-data.json
│  ├─ url.rs         resolución de direcciones y búsqueda
│  ├─ blocklist.rs   60 dominios de anuncios + 45 de rastreadores y clasificación
│  ├─ extensions.rs  extensiones ligeras: CRX/ZIP/carpeta, content scripts, popup + chrome.* básico
│  ├─ import.rs      importar historial, marcadores y extensiones de otros navegadores
│  ├─ sqlite.rs      lectura de winsqlite3.dll (SQLite del sistema)
│  ├─ micro.rs       catálogo de las 21 micro-funciones
│  └─ ai.rs          puente WinHTTP compatible con OpenAI
├─ ui/                interfaz completa (HTML, CSS y JS propia)
│  ├─ index.html
│  ├─ 00-base.css … 70-responsive.css (incluye 55-v03.css y 56-v04.css)
│  ├─ 01-icons.js … 09-boot.js (incluye 03b-fuji.js, 08b-tab-hover.js, 08c-v03.js y 08d-v04.js)
│  ├─ 03-bonsai.js   bonsái pixel art animado
│  └─ 04-audio.js    audio Web Audio sintetizado (Sonidos de fondo)
├─ assets/            iconos, fuentes y WebView2Loader.dll
├─ docs/              paridad, arquitectura, rendimiento, pruebas, notas de versión y capturas
├─ research/          evidencia de investigación y de las pruebas de KAZE
└─ scripts/           iconos, medición de memoria, suites E2E y prueba manual (CDP)
```

## Licencia y créditos

- **KAZE**: © 2026 KAZE contributors, licencia [MIT](LICENSE).
- **Tipografías**: Sora, Manrope y JetBrains Mono bajo SIL Open Font License 1.1.
- **WebView2 / WebView2Loader**: © Microsoft Corporation, según los términos de Microsoft Edge WebView2.
- **Tao**, **windows-rs**, **webview2-com**, **serde**, **zip** y el resto de dependencias: sus licencias respectivas (ver `Cargo.lock`).
- **Opera Air**: marca de Opera Norway AS; este proyecto no está afiliado a Opera.

<p align="center"><sub>Hecho con calma, para que la pantalla sea un lugar más tranquilo. <span class="k-kanji">風</span></sub></p>
