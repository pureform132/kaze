<div align="center">

<img src="assets/icon-256.png" width="128" alt="Logo de KAZE: tres trazos de viento sobre un cuadrado redondeado de cristal">

# KAZE <span style="font-weight:400">風</span>

**Aire. Una corriente de viento para navegar sin ruido.**

Navegador de escritorio para Windows 10/11 (x64) escrito en **Rust** sobre **Microsoft Edge WebView2**.
Interfaz glassmorphism con un bonsái pixel art que se mece con una ventisca serena.
Código abierto bajo licencia MIT.

[**Descargar KAZE.exe**](https://github.com/pureform132/kaze/releases/latest) · [Ingeniería inversa de Opera Air (REA)](docs/REA-OPERA-AIR.md) · [Paridad de funciones](docs/PARITY.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Rendimiento](docs/PERFORMANCE.md) · [Pruebas](docs/TESTING.md)

</div>

---

## Vista rápida

| Inicio | Panel Air |
| :---: | :---: |
| ![Página de inicio de KAZE con bonsái pixel art](docs/screenshots/01-start.png) | ![Panel Air abierto sobre la portada](docs/screenshots/02-air-panel.png) |

| Configuración | Tema oscuro |
| :---: | :---: |
| ![Configuración de KAZE](docs/screenshots/07-settings-appearance.png) | ![KAZE en tema oscuro con bonsái nocturno](docs/screenshots/12-start-dark.png) |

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
- Pestañas con nueva, cerrar, duplicar, reordenar (arrastrar), fijar, silenciar, reabrir última cerrada y cambiar con `Ctrl+Tab`.
- **Pestañas privadas** con el modo InPrivate de WebView2: no se guardan en la sesión ni en el historial.
- Botones Atrás, Adelante, Recargar/Detener, Inicio y consola de desarrollador.
- Barra de direcciones inteligente: detecta URLs, dominios, `localhost`, rutas de Windows (`C:\...` → `file:///`), rutas internas `kaze://*` y búsquedas.
- Overlay de sugerencias con historial y marcadores, navegación con flechas y `Enter`.
- **Espacios de trabajo** (workspaces): cada uno con sus propias pestañas.
- Ventana sin borde con controles propios, arrastre, maximizar/restaurar, pantalla completa (`F11`) y tamaño adaptado a la pantalla.
- Atajos: `Ctrl+T`, `Ctrl+W`, `Ctrl+Shift+T`, `Ctrl+L`, `Ctrl+R`, `Ctrl+Shift+R`, `Alt+←/→`, `Ctrl+D`, `Ctrl+H`, `Ctrl+J`, `Ctrl+F`, `Ctrl+P`, `Ctrl+±/0`, `Ctrl+Tab`, `F11`, `Ctrl+,` y `Ctrl+Shift+N` (privada).
- Buscar en la página (`Ctrl+F`), zoom por pestaña, imprimir (`Ctrl+P`), captura de página (Snapshot → PNG en `Imágenes\KAZE`) y «Liberar memoria».

### Búsqueda, biblioteca y datos
- 7 motores de búsqueda (DuckDuckGo, Google, Bing, Brave, Ecosia, Startpage) + plantilla personalizada.
- **Historial** (máx. 2500 entradas; las pestañas privadas no dejan rastro), con búsqueda y borrado individual o total.
- **Marcadores** con estrella en la barra de direcciones y panel propio.
- **Descargas** registradas por Rust con estado, bytes y botón para abrir el archivo o la carpeta.
- **Notas**, **Tableros (Pinboards)** y **My Flow** locales.
- **Accesos rápidos** editables en la portada.
- Exportación e importación de todos los datos en JSON.

### Air: calma integrada
- **Air** como centro de pausas con accesos a respiro, sonidos, boosts y notas.
- **Tomar un respiro:** 4 patrones de respiración (Caja 4·4·4·4, 4·7·8, Coherente 5·5, Calma 4·2·6), 1/3/5 minutos, orbe de respiración animado con campanas suaves; además **escaneo corporal** en 4 zonas y **grounding 5·4·3·2·1**.
- **Paisajes sonoros sintetizados** con Web Audio, sin descargas ni archivos: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café; volumen y temporizador (sin límite, 15, 30 o 60 min).
- **Boosts:**
  - **Head Cleanse** (creación propia de KAZE): limpieza sonora de 60 s con pad, tres campanas y acorde final.
  - **Binaural Beats**: dos tonos suaves, uno por oído, con frecuencia ajustable (1–20 Hz en la interfaz; el motor admite 1–40 Hz).
  - **Noise Mute**: silencia el audio de las páginas abiertas y pausa sus medios.
  - **Light Mute**: atenúa y desatura la página activa para leer con calma.
- El bonsái responde a la **Ventisca** (En calma, Brisa, Ventisca, Ventarrón) y tiene un botón para lanzar una ráfaga; el tema oscuro cambia a una escena nocturna con luna, luciérnagas y estrellas.

### Privacidad y red
- **Bloqueador de anuncios y rastreadores en Rust** (`WebResourceRequested`), con listas propias de dominios publicitarios y de analítica, dominios extra configurables y **excepciones por sitio**.
- Contador de recursos bloqueados por pestaña en la barra de direcciones y estadísticas globales.
- Proxy opcional (`HTTP/HTTPS/SOCKS`) mediante argumento `--proxy-server` de WebView2 (se aplica al reiniciar).
- Sin cuentas, sin nube de KAZE, sin publicidad de KAZE, sin telemetría.

### KAZE AI (opcional, con tu clave)
- Panel de chat que llama desde Rust (WinHTTP) a un endpoint compatible con OpenAI: `URL base`, `modelo` y `clave API` configurables en Configuración → Privacidad y datos.
- La clave se guarda solo en tu `kaze-data.json` local; nunca se envía a servidores de KAZE.
- Si no hay clave, el panel lo explica y ofrece acceso directo a la configuración. Sin clave no hace ninguna llamada.

### Configuración completa
- **Apariencia:** tema Claro/Oscuro/Automático, 5 acentos (Kaze, Musgo, Glaciar, Sakura, Arena), intensidad del cristal, ventisca, bonsái de fondo, animaciones, reducir movimiento y CSS propio en páginas.
- **Inicio y búsqueda:** nombre del saludo, comportamiento al iniciar (inicio, restaurar sesión o página propia), página de inicio, motor de búsqueda y plantilla.
- **Privacidad y datos:** bloqueo de anuncios/rastreadores, listas extra, excepciones, proxy, KAZE AI, exportar/importar, apps predeterminadas de Windows.
- **Rendimiento:** consumo de memoria del proceso Rust, vistas WebView2 vivas, modo de memoria (Ultra ligero / Equilibrado / Completo), zoom por defecto, liberar memoria.
- **Barra lateral:** herramientas visibles y espacios de trabajo.
- **Atajos:** lista completa.
- **Acerca de:** versión, versión de WebView2, rutas de datos, licencia y créditos.

## Ligereza y objetivo de 250 MB

KAZE está diseñado para gastar lo mínimo: el proceso Rust es pequeño, las páginas internas no crean ningún WebView2, las vistas externas se crean de forma perezosa, el bonsái se pausa cuando no se ve y el **modo Ultra ligero** mantiene viva solo la pestaña activa.

**Medición real en este equipo (Windows, WebView2 159.0.4402.78):**

| Escenario | Procesos KAZE + WebView2 | Tiempo hasta la primera ventana | Memoria privada total | Working set sumado | Proceso Rust `kaze.exe` |
|---|---:|---:|---:|---:|---|
| Portada `kaze://start` (sin páginas externas) | 7 | **1 551 ms** | **219.5 MB** | 320.3 MB | 18.0 MB WS / 3.6 MB privados |
| Página real `https://example.com` | 8 | — | **179 MB** | 412 MB | 19 MB WS / 4 MB privados |

- **`KAZE.exe` release:** 3.62 MB (3 798 528 bytes), SHA-256 `A285151CBBBB56A4412037D126439962CD498025FD904B34E9D8D295B9D9E87E`.
- **Memoria privada del conjunto:** 219.5 MB en la portada y 179 MB con una página real, por debajo de 250 MB en las dos mediciones release.
- **Working set sumado:** 320.3 MB / 412 MB. Supera 250 MB porque Windows contabiliza las páginas compartidas de WebView2 en cada proceso; el mínimo práctico lo marca el runtime de Chromium que Windows ya trae instalado.

El detalle del método, los procesos implicados y los límites están en [`docs/PERFORMANCE.md`](docs/PERFORMANCE.md). En resumen: el proceso Rust pesa pocos megas, pero WebView2 (el motor Chromium que Windows proporciona) tiene su propio coste base que no depende de KAZE. No ocultamos esa cifra: el objetivo de 250 MB se cumple con holgura en **memoria privada del proceso Rust** y se acerca al límite en el **total privado del conjunto**; el **working set sumado** de todos los procesos de WebView2 es mayor porque Windows comparte páginas entre ellos y las cuenta en cada proceso.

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
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
Start-Process .\target\release\kaze.exe
node scripts\dev\features-check.mjs
node scripts\dev\navigation-check.mjs
node scripts\dev\ai-check.mjs
node scripts\dev\air-check.mjs
node scripts\dev\misc-check.mjs
```

Los resultados y la explicación de cada suite están en [`docs/TESTING.md`](docs/TESTING.md).

## Estructura del repositorio

```
KAZE/
├─ Cargo.toml, Cargo.lock, build.rs
├─ src/
│  ├─ main.rs        ventana tao, arranque WebView2, bucle de eventos, atajos
│  ├─ engine.rs      carga de WebView2, creación de controladores, navegación
│  ├─ app.rs         estado, pestañas, eventos, bloqueo, descargas, IPC
│  ├─ state.rs       modelos + persistencia kaze-data.json
│  ├─ url.rs         resolución de direcciones y búsqueda
│  ├─ blocklist.rs   listas de anuncios/rastreadores y clasificación
│  └─ ai.rs          puente WinHTTP compatible con OpenAI
├─ ui/                interfaz completa (HTML, CSS y JS propia)
│  ├─ index.html
│  ├─ 00-base.css … 70-responsive.css
│  ├─ 01-icons.js … 09-boot.js
│  ├─ 03-bonsai.js   bonsái pixel art animado
│  └─ 04-audio.js    audio Web Audio sintetizado
├─ assets/
│  ├─ icon.svg, icon.ico, icon-256.png, icon-512.png
│  ├─ fonts/         Sora, Manrope, JetBrains Mono (OFL) + licencias
│  └─ native/        WebView2Loader.dll (Microsoft) + README
├─ docs/              REA, paridad, arquitectura, rendimiento, pruebas y capturas
├─ research/          evidencia de la investigación de Opera Air
└─ scripts/           generar iconos, medir memoria y tests E2E (CDP)
```

## Licencia y créditos

- **KAZE**: © 2026 KAZE contributors, licencia [MIT](LICENSE).
- **Tipografías**: Sora, Manrope y JetBrains Mono bajo SIL Open Font License 1.1 (ver `assets/fonts/LICENSE-*.txt`).
- **WebView2 / WebView2Loader**: © Microsoft Corporation, según los términos de Microsoft Edge WebView2.
- **Tao**, **windows-rs**, **webview2-com**, **serde** y el resto de dependencias: sus licencias respectivas (ver `Cargo.lock`).
- **Opera Air**: marca de Opera Norway AS; este proyecto no está afiliado a Opera.

<p align="center"><sub>Hecho con calma, para que la pantalla sea un lugar más tranquilo. <span class="k-kanji">風</span></sub></p>
