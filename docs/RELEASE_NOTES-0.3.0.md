# KAZE 0.3.0 — 風

**30 micro-funciones, extensiones ligeras, mudanza desde otros navegadores, más privacidad, carga rápida y pestañas con vida.**

Versión para Windows 10/11 (x64), escrita en Rust sobre Microsoft Edge WebView2.

## Descargar

- **`KAZE.exe`** · **4 450 816 bytes (4.24 MB)** · Windows 10/11 x64.
- Un solo ejecutable: interfaz, fuentes, icono, lógica y `WebView2Loader.dll` van dentro.
- Requiere **Microsoft Edge WebView2 Runtime** (incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- **SHA-256:** `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`

## Lo que pediste, punto por punto

### 1. Arrastrar URLs de otras pestañas a la barra superior y abrirlas como pestaña
- Arrastra un enlace desde otra pestaña, otro navegador o una aplicación y suéltalo sobre la **barra de pestañas** (`#tabstrip`): aparece la pista **«Suelta aquí para abrir como pestaña nueva»** y al soltar se abre una pestaña nueva y activa.
- Acepta `text/uri-list`, `text/plain`, `text/html` (`<a href>`) y `text/x-moz-url`. Si sueltas **varias URLs**, se abre una pestaña por enlace (hasta 24, comando `tab_new_many`).
- Normaliza dominios sin esquema (`www.ejemplo.com` → `https://www.ejemplo.com`), descarta `javascript:` y texto que no sea un enlace.
- Extra: reordenar pestañas arrastrándolas ahora muestra una **línea de inserción** y calcula bien el índice final (`tab_reorder`).
- Evidencia E2E: `scripts/dev/v03-check.mjs` (soltar 1 URL, lista de URLs, enlace HTML, formato Firefox, texto inválido, reordenar).

### 2. Ventanas emergentes para inicios de sesión
- Se mantiene la mejora de 0.2.0: `window.open` con tamaño (OAuth, «Entrar con Google», etc.) abre una **ventana popup real de WebView2** que conserva `window.opener` y `postMessage`; `target="_blank"` abre una pestaña de KAZE.
- Evidencia: prueba manual `scripts/dev/manual-e2e.mjs` (popup OAuth + `postMessage`, login por POST + cookie, `target=_blank`).

### 3. Las 30 micro-funciones estilo Opera Air (listadas e implementadas)
Panel **Micro-funciones** con **30/30 implementadas**, filtrables por categoría. Catálogo en `src/micro.rs`:

**Bienestar (10)**
1. **Pausa consciente programada** — aviso flotante cada 5–120 minutos con «Respirar» / «Luego».
2. **Respiración guiada** — 4 patrones (Caja 4·4·4·4, 4·7·8, Coherente 5·5, Calma 4·2·6), 1/3/5 min.
3. **Paisajes sonoros** — 9 sonidos sintetizados offline con temporizador.
4. **Head Cleanse** — limpieza sonora de 60 s.
5. **Binaural Beats** — 1–40 Hz, volumen ajustable.
6. **Light Mute** — atenúa brillo y saturación de la página activa.
7. **Noise Mute** — silencia todas las pestañas y pausa sus vídeos/música.
8. **Eye Support** — brillo, contraste y filtros Normal / Cálido / Blanco y negro / Nocturno.
9. **Bonsái y viento** — escena pixel art con 4 niveles de viento.
10. **Modo enfoque** — oculta el riel y la barra de marcadores, silencia el audio y muestra «Salir de enfoque».

**Pestañas (10)**
11. **Dormir pestañas (Sleep)** — libera la vista WebView2 (0 MB) y restaura scroll, campos y vídeo.
12. **Deshacer cierre de pestaña** — reabre la última cerrada (`Ctrl+Shift+T`).
13. **Duplicar pestaña** — copia la activa en el mismo espacio.
14. **Fijar y silenciar pestañas** — fija la activa y alterna el silencio.
15. **Limpieza de pestañas** — cierra duplicadas (`tab_close_duplicates`; también existen `tab_close_others` y `tab_close_right`).
16. **Animaciones de pestañas** — entrada, cambio de activa y cierre, desactivables.
17. **Soltar enlaces en la barra de pestañas** — ver punto 1.
18. **Restaurar sesión anterior** — comportamiento al iniciar.
19. **Espacios de trabajo** — cambia al siguiente espacio.
20. **Paleta de comandos y pestañas** — `Ctrl+Shift+P`.

**Privacidad (10)**
21. **Importar datos de otro navegador** — abre el panel de mudanza.
22. **Bloqueo de anuncios** — filtro nativo en Rust.
23. **Bloqueo de rastreadores** — dominios de analítica y seguimiento.
24. **Do Not Track + Global Privacy Control** — cabeceras `DNT: 1` y `Sec-GPC: 1`.
25. **Solo HTTPS** — actualiza navegaciones y bloquea subrecursos `http://` (hosts locales exentos).
26. **Limpiar datos al cerrar** — `ClearBrowsingDataAll` al salir.
27. **Limpiar caché y cookies ahora** — borrado inmediato con confirmación.
28. **Pestañas privadas (InPrivate)** — sin historial, sin sesión, sin extensiones.
29. **Proxy propio** — HTTP/HTTPS/SOCKS.
30. **Extensiones ligeras** — ver punto 4.

Las que tienen interruptor lo guardan en `kaze-data.json` y sobreviven al reinicio; el resto abre su herramienta o ejecuta su acción al momento.

### 4. Descargar e instalar extensiones y usarlas
Panel **Extensiones**:
- Instala desde **ID o URL de Chrome Web Store**, **URL directa a `.crx`/`.zip`**, **`.crx`/`.zip` local** o **carpeta desempaquetada**.
- Ejecuta **content scripts** (JS y CSS; `matches`, `exclude_matches`, `run_at`) y el **popup** de la extensión en un iframe aislado con un puente `chrome.*` básico (`storage`, `runtime`, `i18n`, `tabs.create`/`tabs.query`).
- **Límite honesto:** WebView2 no expone la API de extensiones de Chrome. **No** se ejecutan service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications`, páginas de opciones ni mensajería real entre contextos. Cada extensión muestra su compatibilidad real («Compatible», «Parcial» o «Limitada») y qué le falta. No se anuncia compatibilidad literal con «cualquier extensión».
- Activación/desactivación, eliminación, persistencia en `kaze-data.json` y aislamiento de pestañas privadas (nunca ejecutan extensiones).

### 5. Páginas más rápidas
- **Carga rápida** activada por defecto: argumentos de WebView2 `--disable-background-networking`, `--disable-component-update`, `--disable-domain-reliability`, `--no-pings`, `--no-first-run`.
- Bloqueo de anuncios/rastreadores en Rust antes de descargar el recurso; vistas de contenido perezosas; páginas internas sin WebView2; render de pestañas por diferencias (sin reconstruir toda la barra).
- Tiempos medidos: ver [`docs/PERFORMANCE.md`](https://github.com/pureform132/kaze/blob/main/docs/PERFORMANCE.md).

### 6. Lo más privado posible
- **DNT** y **GPC** activados por defecto (`DNT: 1`, `Sec-GPC: 1`).
- **Solo HTTPS** opcional (actualiza a HTTPS y bloquea recursos `http://`).
- **Limpiar datos al cerrar** y **Borrar caché, cookies e historial ahora**, con fecha de última limpieza visible.
- Pestañas privadas InPrivate sin extensiones, sin historial ni sesión.
- Proxy propio, bloqueo de anuncios/rastreadores, sin cuentas, nube, publicidad ni telemetría de KAZE.
- Límites: DNT/GPC son peticiones que los sitios pueden ignorar; no hay VPN propia; «Solo HTTPS» no sustituye a HSTS.

### 7. Mudanza de datos desde otro navegador
Panel **Importar datos**:
- Detecta **Chrome, Chrome Beta, Edge, Brave, Vivaldi, Chromium, Yandex, Opera, Opera Air, Opera GX y Firefox**.
- Importa **historial**, **marcadores** y **extensiones locales** (carpetas desempaquetadas o `extensions.json`); si una extensión de Chrome/Opera solo tiene ID de Chrome Web Store, se descarga de la tienda (en Edge/Yandex no se descarga y se avisa).
- Solo lectura, con copia temporal de las bases SQLite (`winsqlite3.dll` del sistema); nunca modifica los datos de origen.
- Sin duplicados: reimportar no duplica marcadores, historial ni extensiones.
- Rellena una lista de importaciones recientes con lo que se añadió, lo que estaba en cola y las notas/errores reales.
- **No** se importan contraseñas, cookies, tarjetas, datos de formularios ni pestañas abiertas.

### 8. Animaciones al cambiar y borrar pestañas
- `renderTabs` conserva los nodos existentes y anima solo lo que cambia: **entrada** (`tab-enter`), **activación** (`just-activated`) y **cierre** (`closing`: las pestañas se pliegan antes de desaparecer, también con clic central y `Ctrl+W`).
- Ajuste **Animaciones de pestañas** en Configuración → Apariencia y en el catálogo de micro-funciones; «Reducir movimiento» las desactiva todas.

## Pruebas

- **`cargo test -j 1`:** **22/22** (incluye extensions, import y micro).
- **Suite E2E 0.3.0 (`scripts/dev/v03-check.mjs`, ejecutable release + perfil aislado):** **116/116** (`EXIT=0`).
- **Suites E2E existentes (release 0.3.0):** features **23/23** · navigation **17/17** · ai **7/7** · air **26/26** · misc **18/18**.
- **Prueba manual real (`scripts/dev/manual-e2e.mjs`):** **49/49** (`EXIT=0`), incluye reinicio, Google y YouTube reales.
- **Instalación real desde Chrome Web Store (`scripts/dev/v03-cws-live.mjs`):** instalada «I don't care about cookies» 3.7.1 por su ID en 956 ms, con su nombre resuelto y popup operativo.
- Evidencia literal y comandos: [`docs/TESTING.md`](https://github.com/pureform132/kaze/blob/main/docs/TESTING.md).

## Límites conocidos

- Usa el motor Microsoft Edge WebView2 de Windows (no incluye su propio motor Chromium).
- Extensiones: solo el subconjunto descrito (content scripts + popup). Muchas extensiones de la Chrome Web Store dependen de service workers o APIs de red y no funcionarán completas; KAZE lo indica en cada tarjeta.
- Importación: sin contraseñas, cookies, tarjetas ni datos de formularios; extensiones solo si hay paquete local o ID de Chrome Web Store en navegadores compatibles con esa tienda.
- Almacenamiento del popup de extensiones: se conserva durante la sesión de KAZE (el popup va aislado con `sandbox`); los content scripts usan el `localStorage` de la página con su propia clave.
- DNT/GPC y «Solo HTTPS» dependen de que el sitio respete las cabeceras; no hay VPN propia (solo proxy).
- La sesión iniciada y las cookies persisten en el perfil WebView2 salvo que actives «Limpiar datos al cerrar» o «Borrar ahora».
- El modo Sleep conserva URL, título, scroll, campos no sensibles y posición/estado del vídeo, pero no el DOM JavaScript efímero de la página.

## Licencia

MIT · KAZE contributors. Tipografías bajo SIL OFL 1.1. Opera Air es marca de Opera Norway AS; KAZE no está afiliado a Opera.
