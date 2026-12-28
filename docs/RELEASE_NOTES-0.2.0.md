# KAZE 0.2.0 — 風

**Ahora navega de verdad. Más rápido, más completo y con RAM por pestaña + modo Sleep.**

Versión de uso diario para Windows 10/11 (x64), escrita en Rust sobre Microsoft Edge WebView2.

## Descargar

- **`KAZE.exe`** · **3 886 592 bytes (3.71 MB)** · Windows 10/11 x64.
- Un solo ejecutable: interfaz, fuentes, icono, lógica y `WebView2Loader.dll` van dentro.
- Requiere **Microsoft Edge WebView2 Runtime** (incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- **SHA-256:** `9CC1DAD6A79C30A1700E6294CE8E4AE58519FF7C6BAEB8293E5CCE47CBDDB483`

## Lo más importante de 0.2.0

### 1. Arreglado: las páginas ya se ven
En 0.1.0 el WebView2 de la página se creaba **detrás** del WebView de la interfaz: la página cargaba en el motor, pero el usuario solo veía el cartel «El viento sigue cargando…». Ahora:
- El contenido se aloja en un **contenedor Win32 propio** (`content_hwnd`) que se coloca **delante** de la interfaz en el área de contenido y se redimensiona con la ventana, la barra lateral, la barra de búsqueda y la barra de marcadores.
- Google, YouTube, enlaces, búsquedas, formularios y páginas locales se ven y se usan como en un navegador normal.
- La vista de contenido ya no tapa la barra de direcciones ni los paneles.

### 2. Arreglado: la línea blanca de la parte superior
El lienzo del bonsái tenía `top: 14px` y `height: calc(100vh - 14px)`, dejando una franja superior sin cubrir. Ahora ocupa `top: 0` y `100vh`: el navegador cubre toda la ventana.

### 3. Nuevo: RAM real por pestaña + modo Sleep (función original)
- **Hover en una pestaña** → tarjeta flotante con la **RAM real del renderer** en MB (no un valor estimado): `ICoreWebView2Environment13::GetProcessExtendedInfos` + `GetProcessMemoryInfo`, emparejando los marcos con la URL de la pestaña.
- **Botón Dormir** → apaga el WebView2 de esa pestaña y la deja en **0 MB** sin cerrarla ni quitar su título, URL o pestaña.
- **No pierde dónde estabas**: al dormir guarda scroll, valores de campos no sensibles (nunca contraseñas) y el estado del vídeo (`currentTime`, pausa, silencio, volumen). Al reanudar se recarga la URL y se restauran automáticamente.
- La pestaña dormida se marca con una luna, muestra la pantalla «Pestaña en reposo» si está activa, y **sigue dormida tras reiniciar KAZE**.
- En modo **Equilibrado** (por defecto) o **Completo** la tarjeta muestra la RAM individual de cada pestaña viva. También funciona en **Ultra ligero**.
- Evidencia de la prueba manual: pestaña activa **65.5 MB → 0 MB** al dormir → **67.4 MB** al reanudar; scroll **700 → 700**, campos `recordar esto` / `borrador guardado` restaurados, vídeo **5.20 s → 5.20 s**. Dos pestañas vivas medidas por separado: **46.7 MB** y **65.5 MB**.

### 4. Más navegador normal
- **Popups de acceso/OAuth**: `window.open` con tamaño (por ejemplo «Entrar con Google» en muchos sitios) abre una ventana WebView2 real que conserva `window.opener`; `target="_blank"` abre pestaña de KAZE.
- **Autocompletado y guardado de contraseñas** activados (`IsGeneralAutofillEnabled`, `IsPasswordAutosaveEnabled`), además de cookies persistentes en el perfil de WebView2: una sesión iniciada sigue iniciada al cerrar y reabrir.
- **Restaurar sesión al iniciar por defecto**, conservando pestañas, la activa anterior, zoom, pestañas dormidas y su estado de reanudación.
- **Barra de marcadores opcional** en Configuración → Apariencia.
- **Registro como navegador predeterminado** en `HKCU` (`StartMenuInternet\KAZE`, `URLAssociations` http/https, `RegisteredApplications`) y apertura de Configuración de Windows para confirmar.
- **Descargas**: pausar, reanudar y cancelar.
- **Guardado atómico** de `kaze-data.json` con copia `.bak` y carga de respaldo si el último guardado se interrumpe.
- **Pestaña nueva**: enfoca el buscador de la portada; cambiar de pestaña cierra el overlay de direcciones si estaba abierto.
- **Find (`Ctrl+F`)**: la página baja solo los 50 px de la barra de búsqueda, sin el hueco de 104 px que dejaba antes.
- **Modo de memoria por defecto: Equilibrado** (hasta 2 vistas vivas) para que cambiar de pestaña sea inmediato y la RAM por pestaña sea visible; **Ultra ligero** (1 vista) y **Completo** (todas) siguen en Configuración → Rendimiento.

### 5. Air / Boosts más cerca de Opera Air
- **Eye Support** en Boosts: brillo (50–130 %), contraste (80–130 %) y filtros Normal / Cálido / Blanco y negro / Nocturno. Se guarda y se aplica a cada web.
- **Binaurales de 1 a 40 Hz** en la interfaz (antes 1–20 Hz), igual que el rango de Opera Air 142.

## Rendimiento medido (release 0.2.0)

| Escenario | Procesos KAZE + WebView2 | Working set sumado | Memoria privada total | Proceso Rust `kaze.exe` |
|---|---:|---:|---:|---|
| Portada `kaze://start` (perfil limpio) | 7 | 436.6 MB | **227.1 MB** | 19.4 MB WS / 3.7 MB privados |
| `https://example.com` | 8 | 444.9 MB | **209.0 MB** | 19.8 MB WS / 3.7 MB privados |

- **Arranque → interfaz lista:** 3 444 ms en frío y 1 211 ms en caliente (traza `KAZE_DEBUG=1`). La creación del WebView2 de la interfaz por el runtime de Windows supone ~2,8 s en frío / ~0,6 s en caliente; el store y la ventana de KAZE ~100 ms.
- **Carga de página local en pestaña nueva (release):** 1.08–2.90 s según la carga del equipo.
- **Despertar una pestaña dormida:** ≈ 3.1 s (recrear WebView2 + recargar + restaurar).
- **Objetivo de 250 MB:** se cumple en memoria privada total (227.1 MB / 209.0 MB). El working set sumado supera 250 MB porque Windows cuenta las páginas compartidas de WebView2 en cada proceso. Detalle completo en [`docs/PERFORMANCE.md`](https://github.com/pureform132/kaze/blob/main/docs/PERFORMANCE.md).

## Pruebas

- **`cargo test`:** 10/10.
- **Suites E2E release 0.2.0 (perfil aislado por suite):**
  - `features-check.mjs`: **23/23**
  - `navigation-check.mjs`: **17/17**
  - `ai-check.mjs`: **7/7**
  - `air-check.mjs`: **26/26**
  - `misc-check.mjs`: **18/18**
- **Prueba manual real (`scripts/dev/manual-e2e.mjs`, release 0.2.0):** **49/49**. Incluye búsqueda, artículo local, Eye Support, Find, hover con RAM, Sleep/Reanudar con scroll/campos/vídeo, atrás/adelante/recargar, marcadores y barra, historial, notas, menú de pestañas, popup OAuth, `target=_blank`, login real por POST + cookie, descarga, pestaña privada, persistencia en `kaze-data.json`, segundo arranque con restauración y cookie, Google y YouTube reales, y cero excepciones JS.
  - Evidencia literal: `research/logs-manual-release.txt`
  - Resultado estructurado: `research/manual-e2e-release.json`
  - Guion: [`docs/MANUAL-TEST.md`](https://github.com/pureform132/kaze/blob/main/docs/MANUAL-TEST.md)

## Ingeniería inversa de Opera Air

El diseño de funciones parte del análisis con REA de **Opera Air 142.0.6098.64** (base Chromium 159.0.8154.108; extensiones Boosts 2.5, Take a Break 0.21, Opera AI 9.85, Rich Hints Agent 1.5.3, Air Intro 0.14.4; 12 temas de Boosts, 40 binaurales de 1–40 Hz, 25 Soundscapes con 100 pistas, 16 ejercicios Take a Break y Eye Support). Informe completo: [`docs/REA-OPERA-AIR.md`](https://github.com/pureform132/kaze/blob/main/docs/REA-OPERA-AIR.md). Matriz de paridad actualizada: [`docs/PARITY.md`](https://github.com/pureform132/kaze/blob/main/docs/PARITY.md).

## Límites conocidos

- Usa el motor Microsoft Edge WebView2 de Windows (no incluye su propio motor Chromium).
- No soporta extensiones de Chrome/Edge.
- Sin servidores VPN propios (solo proxy manual), sin sincronización en la nube, sin reproductor independiente, sin pantalla dividida y sin editor de capturas.
- El modo Sleep conserva URL, título, scroll, campos no sensibles y posición/estado del vídeo, pero no el DOM JavaScript efímero de la página; al reanudar se recarga la URL. Las pestañas privadas no se duermen.
- Los sitios externos (Google, YouTube) dependen de la red: la prueba reintenta una recarga si la primera conexión se aborta.
- Los servicios propietarios de Opera (Aria, VPN, Cashback, CDN de audio) no se han clonado; KAZE ofrece alternativas locales cuando es posible.

## Licencia

MIT · KAZE contributors. Tipografías bajo SIL OFL 1.1. Opera Air es marca de Opera Norway AS; KAZE no está afiliado a Opera.
