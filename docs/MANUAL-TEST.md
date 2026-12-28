# Prueba manual de KAZE

Esta es la prueba de aceptación «como usuario real»: recorre lo que hace alguien que usa KAZE a diario
(abrir, buscar, leer, dormir pestañas, iniciar sesión, descargar, cerrar y volver al día siguiente).
Existe en dos formas equivalentes:

1. **Lista manual** (para una persona, sección a sección).
2. **Ejecución automatizada real** con `scripts/dev/manual-e2e.mjs`, que arranca el `.exe`, opera la UI
   por CDP, levanta un servidor local con páginas, formulario de login, popup OAuth, descarga y un vídeo,
   y repite el ciclo cerrando y reabriendo KAZE.

La lista automatizada **no usa mocks del puente**: pulsa botones reales de la interfaz, escribe en la barra
de direcciones, navega con WebView2, lee el DOM de las páginas cargadas, comprueba la RAM que mide Rust y
reinicia el proceso. Usa un `APPDATA`/`LOCALAPPDATA` temporal, así que no toca tus datos personales.

---

## 1. Cómo ejecutar la versión automatizada

Requisitos: Node 22 o superior, Windows 10/11 x64 con WebView2 Runtime y `ffmpeg` en el `PATH` (solo para
generar el vídeo de prueba; si no está, se salta únicamente la comprobación de posición del vídeo).

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release.json > research\logs-manual-release.txt 2>&1"
echo %ERRORLEVEL%
```

- Código de salida `0` = todas las comprobaciones superadas.
- Resultado estructurado: `research/manual-e2e-release.json` (`passed`, `total`, `metrics`, `results[]`).
- Salida literal completa: `research/logs-manual-release.txt`.

---

## 2. Lista manual (paso a paso)

### A. Primer inicio y cobertura de pantalla
| # | Paso | Resultado esperado |
|---|---|---|
| A1 | Borra (o aísla) `%APPDATA%\KAZE` y abre `KAZE.exe`. | Aparece la portada `kaze://start` con el bonsái animado. La interfaz responde en pocos segundos. |
| A2 | Mira el borde superior de la ventana. | No hay ninguna franja blanca: el fondo del bonsái ocupa el 100 % de la ventana (`top: 0`, `height: 100vh`). |
| A3 | Escribe `bonsai viento` en la barra de direcciones y pulsa `Enter`. | Se abre la búsqueda (motor configurado) y la página real es visible, no el cartel de carga. |

### B. Navegación normal
| # | Paso | Resultado esperado |
|---|---|---|
| B1 | Pulsa `+` (nueva pestaña), escribe una URL (`https://…` o dominio) y pulsa `Enter`. | La nueva pestaña muestra la página web real; el título de la pestaña y la barra de direcciones se actualizan. |
| B2 | Haz clic en un enlace de la misma pestaña, pulsa Atrás y luego Adelante. | Vuelve a la página anterior y regresa a la siguiente sin perder la pestaña. |
| B3 | Pulsa Recargar. | La página se recarga y sigue visible. |
| B4 | Escribe en Google (`google.com` o el buscador por defecto) y busca algo. | Google carga y muestra resultados. |
| B5 | Abre `youtube.com`. | YouTube carga y muestra su interfaz. Si la red aborta la primera conexión, recargar una vez lo resuelve (la prueba automática lo hace). |
| B6 | Entra en una web con contraseña, inicia sesión, cierra KAZE y vuelve a abrirlo. Vuelve a esa web. | La sesión (cookie) sigue iniciada; no hay que volver a entrar. |

### C. RAM por pestaña y modo Sleep
| # | Paso | Resultado esperado |
|---|---|---|
| C1 | Con una web abierta, deja el cursor sobre su pestaña. | Aparece una tarjeta flotante con el título, `RAM` en MB reales (mayor que 0) y el botón `Dormir`. |
| C2 | En una página con scroll, campos y un vídeo, escribe en un campo, baja y avanza el vídeo (p. ej. 5 s). | El vídeo está en esa posición y el scroll abajo. |
| C3 | Pulsa `Dormir` en la tarjeta de la pestaña. | La pestaña sigue abierta con su título y URL, aparece una insignia de luna, la tarjeta muestra `Dormida · 0 MB`, la página activa muestra «Pestaña en reposo» y la RAM de su vista baja a 0. |
| C4 | Pulsa `Reanudar pestaña` (o la pestaña). | La página se recarga y se restauran el scroll, los valores de los campos y la posición del vídeo. Vuelve a consumir RAM real. |
| C5 | Duerme una pestaña, cierra KAZE y vuelve a abrirlo. | La pestaña sigue dormida; al pulsarla se reanuda. |
| C6 | En Configuración → Rendimiento, cambia entre Ultra ligero / Equilibrado / Completo. | El número de vistas vivas cambia; en Equilibrado y Completo el hover muestra la RAM de cada pestaña viva por separado. |

### D. Pestañas, acceso y biblioteca
| # | Paso | Resultado esperado |
|---|---|---|
| D1 | Añade marcador con la estrella (`Ctrl+D`). Activa «Barra de marcadores» en Configuración → Apariencia. | El marcador aparece en la barra debajo de la dirección y al pulsarlo navega. |
| D2 | Abre el panel Historial. | Aparecen las visitas reales. |
| D3 | Abre Notas, crea una nota y ciérrala. | La nota aparece en la lista al instante. |
| D4 | Abre el Menú: Fijar, Silenciar, Duplicar, Dormir. | Las pestañas cambian de estado correctamente (iconos/insignias) y duplicar crea una nueva. |
| D5 | En una web con «Entrar con Google» o `window.open` de acceso, pulsa el botón. | Se abre una ventana popup real de WebView2 que conserva `window.opener`; al terminar, la página principal recibe la respuesta y completa el acceso. |
| D6 | Enlace con `target="_blank"`. | Se abre como nueva pestaña de KAZE. |
| D7 | Descarga un archivo. | Aparece en el panel Descargas; el archivo existe en `Descargas` con el contenido correcto. Mientras descarga se puede pausar, reanudar o cancelar. |
| D8 | Crea una pestaña privada (`Ctrl+Shift+N`), inicia sesión en una web y ciérrala. | La web funciona dentro de la pestaña privada; la pestaña privada no se guarda en la sesión. |

### E. Persistencia y reinicio
| # | Paso | Resultado esperado |
|---|---|---|
| E1 | Con varias pestañas abiertas, una de ellas dormida y otra activa, cierra KAZE y vuelve a abrirlo. | Se restauran las pestañas, la activa anterior, la pestaña dormida, los marcadores, el historial, las notas y los ajustes. |
| E2 | Comprueba `%APPDATA%\KAZE\kaze-data.json`. | Existe, es JSON legible y contiene `settings`, `bookmarks`, `history`, `notes`, `downloads`, `session_tabs` y `stats`. Se guarda de forma atómica y deja copia `.bak`. |
| E3 | Inicia sesión en una web, cierra y reabre KAZE (mismo perfil) y vuelve a esa web. | La cookie persiste y la sesión sigue iniciada. |
| E4 | Abre un enlace `http://…` o `https://…` desde Windows con KAZE como predeterminado (Configuración → Privacidad → Apps predeterminadas → KAZE). | Windows abre KAZE con la URL. El registro en `HKCU` se hace desde KAZE; la elección final la confirma Windows. |

### F. Air / Boosts / Eye Support
| # | Paso | Resultado esperado |
|---|---|---|
| F1 | Abre Air → Boosts → Eye Support, mueve Brillo/Contraste y elige «Blanco y negro». | La página activa cambia al instante y el ajuste se guarda. «Restablecer vista» lo deja normal. |
| F2 | Prueba Light Mute, Noise Mute, respiración y un paisaje sonoro. | Luz atenuada, audio silenciado, orbe de respiración animado y sonido sintetizado funcionando. |

### G. Novedades 0.3.0
| # | Paso | Resultado esperado |
|---|---|---|
| G1 | Arrastra un enlace desde otra pestaña, otro navegador o una app y suéltalo sobre la barra de pestañas. | La barra se resalta con «Suelta aquí para abrir como pestaña nueva» y al soltar se abre una pestaña nueva con esa URL. Si sueltas varias URLs a la vez se abre una pestaña por enlace. |
| G2 | Arrastra una pestaña para reordenarla. | Aparece una línea de inserción y la pestaña queda en la nueva posición. |
| G3 | Abre el panel Micro-funciones desde el riel. | Se ven **30 tarjetas** (10 Bienestar, 10 Pestañas, 10 Privacidad) y el contador «30 / 30 implementadas». Los filtros de categoría dejan 10 cada uno. |
| G4 | Activa «Pausa consciente programada», cambia el intervalo y pulsa «Silenciar todo» o «Light Mute». | El aviso flotante aparece con «Respirar» / «Luego»; Light Mute atenúa la página y se quita al pulsar de nuevo; los interruptores siguen activos tras reiniciar. |
| G5 | Activa «Modo enfoque». | Desaparecen el riel y la barra de marcadores, el audio se silencia y aparece «Salir de enfoque» en la barra superior; al pulsarlo se restaura todo. |
| G6 | Abre Extensiones, pega la ruta de una carpeta desempaquetada con `manifest.json` (o un `.zip`/`.crx`, o un ID/URL de Chrome Web Store) y pulsa Instalar. | La extensión aparece con su nombre, versión, número de content scripts, popup sí/no, permisos y nota de compatibilidad real. La página local donde coincida `matches` recibe su JS y CSS; «Abrir popup» muestra el popup en un diálogo aislado. |
| G7 | En Extensiones desactiva la extensión y recarga una página que coincida. | Deja de inyectarse su JS/CSS. Al volver a activarla se inyecta de nuevo en páginas nuevas. El botón «Quitar» pide confirmación y la elimina. |
| G8 | Abre Importar datos. | Se listan los perfiles detectados de Chrome/Edge/Brave/Opera/Vivaldi/Firefox con su ruta, historial, marcadores y extensiones. Al importar aparecen los marcadores, el historial y las extensiones locales en KAZE; reimportar no duplica nada. |
| G9 | Pulsa `Ctrl+Shift+P`, escribe el nombre de una pestaña o un comando y pulsa `Enter`. | La paleta filtra al instante, ejecuta el comando o activa la pestaña y se cierra; `Escape` la cierra. |
| G10 | Abre una pestaña nueva, cambia entre pestañas y cierra una pestaña. | La pestaña nueva entra con animación, la activa late suavemente y la cerrada se pliega antes de desaparecer. En Configuración → Apariencia, desactiva «Animaciones de pestañas» y repite: todo cambia sin animación. |
| G11 | Configuración → Privacidad: comprueba DNT, GPC y Solo HTTPS; pulsa «Borrar datos ahora» y confirma. | Las cabeceras `DNT: 1` y `Sec-GPC: 1` llegan al servidor; «Solo HTTPS» sube `http://example.com` a `https://example.com` sin bloquear localhost; tras borrar, historial y descargas quedan vacíos, se conservan marcadores y extensiones y se muestra la última limpieza. |

La versión automatizada de esta sección es `scripts/dev/v03-check.mjs` (ver [`docs/TESTING.md`](TESTING.md)).

---

## 3. Qué comprueba exactamente `manual-e2e.mjs`

El script imprime una línea `PASS`/`FAIL` por comprobación y genera `manual-e2e-result.json`:

- Arranque e interfaz lista; portada inicial; lienzo del bonsái a tamaño completo (sin franja superior).
- Búsqueda desde la barra de direcciones con un motor local de prueba y renderizado real de la página de resultados.
- Nueva pestaña + URL directa; carga de artículo local y comprobación del DOM real dentro del WebView2 de contenido.
- Eye Support: apertura del panel Boosts, cambio a «Blanco y negro», filtro aplicado en la página y restablecimiento.
- Find (`Ctrl+F`): encuentra texto en la página y la vista de contenido queda justo 50 px debajo de la barra de búsqueda (sin el hueco de 104 px).
- RAM por pestaña: hover sobre la pestaña, tarjeta visible con `RAM` y `MB`, memoria del renderizador > 0, dos pestañas vivas medidas por separado en modo Equilibrado, modo `Dormir` y vuelta a 0 MB.
- Sleep: la pestaña no se cierra ni pierde título/URL, pantalla «Pestaña en reposo», reanudación con RAM > 0 y restauración de scroll, campos y posición de vídeo.
- Navegación: enlace en la misma pestaña, Atrás, Adelante y Recargar.
- Marcador con estrella, activación de la barra de marcadores desde Configuración y navegación desde ella.
- Panel Historial, creación de nota, Menú (fijar, silenciar, duplicar), cierre de pestaña.
- Popup OAuth real (`window.open` con tamaño) con `window.opener` y `postMessage`; `target="_blank"` como pestaña de KAZE.
- Login real por `POST` con cookie; descarga real y verificación del archivo; pestaña privada con login aislado.
- Cierre de KAZE, lectura de `kaze-data.json` (notas, marcadores, historial, ajustes, sesión, pestaña dormida, sin privadas).
- Segundo arranque: restauración de pestañas/activa/dormida, datos y cookie de sesión.
- Google y YouTube reales (con reintento de recarga si la red aborta la primera conexión).
- Cero excepciones JavaScript en la interfaz en ambas sesiones.

### Evidencia de la última ejecución release

Ejecutada el 28/12/2026 sobre `dist/KAZE.exe` (release 0.3.0, 4 450 816 bytes,
SHA-256 `755E4EB0CADC4EB366B8C3FFE5A284F7C49034D556FD663985A62C277BD90D44`):

```
EXIT=0
RESUMEN: 49/49 comprobaciones superadas
MÉTRICAS: {"startup_ms":6411,"local_page_ms":2775,"wake_ms":3207,"restart_ms":3824}
```

- Salida literal completa (49 líneas `PASS`, 0 `FAIL`): `research/logs-manual-release-0.3.0.txt`
- Resultado estructurado (`passed: 49`, `total: 49`): `research/manual-e2e-release-0.3.0.json`
- La salida completa también está en `docs/TESTING.md`.

### Prueba específica de 0.3.0

Las novedades de 0.3.0 (30 micro-funciones, extensiones ligeras, importación desde otros navegadores, arrastrar URLs a la barra de pestañas, paleta de comandos, animaciones de pestañas, DNT/GPC, Solo HTTPS, borrar datos y persistencia tras reiniciar) están cubiertas además por `scripts/dev/v03-check.mjs` (**116/116** en release 0.3.0; ver [`docs/TESTING.md`](TESTING.md)).
