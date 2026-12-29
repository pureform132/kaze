# Prueba manual de KAZE 0.4.0

Esta es la prueba de aceptación «como usuario real»: recorre lo que hace alguien que usa KAZE a diario
(abrir, buscar, leer, dormir pestañas, anclar webs, instalar una extensión desde Chrome Web Store,
iniciar sesión, descargar, cerrar y volver al día siguiente).
Existe en dos formas equivalentes:

1. **Lista manual** (para una persona, sección a sección).
2. **Ejecución automatizada real** con `scripts/dev/manual-e2e.mjs`, que arranca el `.exe`, opera la UI
   por CDP, levanta un servidor local con páginas, formulario de login, popup OAuth, descarga y un vídeo,
   y repite el ciclo cerrando y reabriendo KAZE.

La lista automatizada **no usa mocks del puente**: pulsa botones reales de la interfaz, escribe en la barra
de direcciones, navega con WebView2, lee el DOM de las páginas cargadas, comprueba la RAM que mide Rust y
reinicia el proceso. Usa un `APPDATA`/`LOCALAPPDATA` temporal, así que no toca tus datos personales.

Las novedades de 0.4.0 (limpieza de funciones, sitios anclados, extensiones en el riel, instalación desde
Chrome Web Store, Uso de KAZE, incógnito y Monte Fuji) se cubren con `scripts/dev/v04-check.mjs`
(evidencia en [`docs/TESTING.md`](TESTING.md)).

---

## 1. Cómo ejecutar la versión automatizada

Requisitos: Node 22 o superior, Windows 10/11 x64 con WebView2 Runtime y `ffmpeg` en el `PATH` (solo para
generar el vídeo de prueba; si no está, se salta únicamente la comprobación de posición del vídeo).

```powershell
cd "C:\Users\DAMSRIS NIBAL\Downloads\KAZE"
cmd /c "node scripts\dev\manual-e2e.mjs dist\KAZE.exe research\manual-e2e-release-0.4.0.json > research\logs-manual-release-0.4.0.txt 2>&1"
echo %ERRORLEVEL%
```

- Código de salida `0` = todas las comprobaciones superadas.
- Resultado estructurado: `research\manual-e2e-release-0.4.0.json` (`passed`, `total`, `metrics`, `results[]`).
- Salida literal completa: `research\logs-manual-release-0.4.0.txt`.

---

## 2. Lista manual (paso a paso)

### A. Primer inicio y cobertura de pantalla
| # | Paso | Resultado esperado |
|---|---|---|
| A1 | Borra (o aísla) `%APPDATA%\KAZE` y abre `KAZE.exe`. | Aparece la portada `kaze://start` con el bonsái animado y el Monte Fuji pixel art en el hueco libre de la barra de pestañas. La interfaz responde en pocos segundos. |
| A2 | Mira el borde superior de la ventana. | No hay ninguna franja blanca: el fondo del bonsái ocupa el 100 % de la ventana (`top: 0`, `height: 100vh`). |
| A3 | Escribe `bonsai viento` en la barra de direcciones y pulsa `Enter`. | Se abre la búsqueda (motor configurado) y la página real es visible, no el cartel de carga. |

### B. Navegación normal
| # | Paso | Resultado esperado |
|---|---|---|
| B1 | Pulsa `+` (nueva pestaña), escribe una URL y pulsa `Enter`. | La nueva pestaña muestra la página web real; el título de la pestaña y la barra de direcciones se actualizan. |
| B2 | Haz clic en un enlace de la misma pestaña, pulsa Atrás y luego Adelante. | Vuelve a la página anterior y regresa a la siguiente sin perder la pestaña. |
| B3 | Pulsa Recargar. | La página se recarga y sigue visible. |
| B4 | Busca en Google (`Ctrl+L`, escribe la búsqueda y `Enter`). | Google carga y muestra resultados. |
| B5 | Abre `youtube.com`. | YouTube carga y muestra su interfaz. La primera conexión puede abortarse por la red (error 9); recargar una vez lo resuelve. |
| B6 | Entra en una web con contraseña, inicia sesión, cierra KAZE y vuelve a abrirlo. Vuelve a esa web. | La sesión (cookie) sigue iniciada. |

### C. RAM por pestaña, modo Sleep y animaciones de pestañas
| # | Paso | Resultado esperado |
|---|---|---|
| C1 | Con una web abierta, deja el cursor sobre su pestaña. | Aparece una tarjeta flotante con el título, `RAM` en MB reales y el botón `Dormir`. |
| C2 | En una página con scroll, campos y un vídeo, escribe en un campo, baja y avanza el vídeo. | El vídeo está en esa posición y el scroll abajo. |
| C3 | Pulsa `Dormir` en la tarjeta de la pestaña. | La pestaña sigue abierta con su título y URL, aparece la insignia de luna, la tarjeta muestra `Dormida · 0 MB` y la página activa muestra «Pestaña en reposo». |
| C4 | Pulsa `Reanudar pestaña` (o la pestaña). | La página se recarga y se restauran el scroll, los valores de los campos y la posición del vídeo. |
| C5 | Abre una pestaña nueva, cambia entre pestañas y cierra una. | La nueva entra con animación, la activa late suavemente y la cerrada se pliega antes de desaparecer. Desactiva «Animaciones de pestañas» en Configuración → Apariencia y repite: sin animación. |
| C6 | En Configuración → Rendimiento, cambia entre Ultra ligero / Equilibrado / Completo. | El número de vistas vivas cambia; en Equilibrado y Completo el hover muestra la RAM de cada pestaña viva por separado. |

### D. Pestañas, acceso, biblioteca y modo incógnito
| # | Paso | Resultado esperado |
|---|---|---|
| D1 | Añade marcador con la estrella (`Ctrl+D`). Activa «Barra de marcadores» en Configuración → Apariencia. | El marcador aparece en la barra debajo de la dirección y al pulsarlo navega. |
| D2 | Abre el panel Historial. | Aparecen las visitas reales. |
| D3 | Abre el Menú: Fijar, Silenciar, Duplicar, Dormir. | Las pestañas cambian de estado correctamente (iconos/insignias) y duplicar crea una nueva. |
| D4 | En una web con «Entrar con Google» o `window.open` de acceso, pulsa el botón. | Se abre una ventana popup real de WebView2 que conserva `window.opener`; al terminar, la página principal recibe la respuesta. |
| D5 | Enlace con `target="_blank"`. | Se abre como nueva pestaña de KAZE. |
| D6 | Descarga un archivo. | Aparece en el panel Descargas; el archivo existe en `Descargas` con el contenido correcto. |
| D7 | Crea una pestaña privada (`Ctrl+Shift+N`), inicia sesión en una web y ciérrala. | La web funciona dentro de la pestaña privada; la pestaña privada no deja historial ni uso, no ejecuta extensiones y no se guarda en la sesión. La sesión normal no ve esas cookies. |
| D8 | Reinicia KAZE y abre otra pestaña privada en la misma web. | No conserva la sesión de la pestaña privada anterior (InPrivate se limpia al cerrar el proceso). La sesión normal sí sigue iniciada. |

### E. Persistencia y reinicio
| # | Paso | Resultado esperado |
|---|---|---|
| E1 | Con varias pestañas abiertas, una de ellas dormida y otra activa, cierra KAZE y vuelve a abrirlo. | Se restauran las pestañas, la activa anterior, la dormida, los marcadores, el historial, los sitios anclados y los ajustes. |
| E2 | Comprueba `%APPDATA%\KAZE\kaze-data.json`. | Existe, es JSON legible y contiene `settings`, `bookmarks`, `history`, `pinned_sites`, `usage`, `installed_extensions`, `downloads`, `session_tabs` y `stats`. Se guarda de forma atómica y deja copia `.bak`. |
| E3 | Inicia sesión en una web, cierra y reabre KAZE (mismo perfil) y vuelve a esa web. | La cookie persiste y la sesión sigue iniciada. |
| E4 | Abre un enlace `http://…` o `https://…` desde Windows con KAZE como predeterminado (Configuración → Privacidad → Apps predeterminadas → KAZE). | Windows abre KAZE con la URL. |

### F. Sonidos de fondo y limpieza de funciones
| # | Paso | Resultado esperado |
|---|---|---|
| F1 | Abre Sonidos de fondo desde el riel o el botón de la barra superior y pulsa Lluvia. | Suena la lluvia sintetizada; aparece «Sonando ahora», el ecualizador, el volumen y el temporizador. Al pulsar Detener se para. |
| F2 | Revisa el riel, el menú y la portada. | No existen Air, Boosts, Respiro ni Notas; solo queda Sonidos de fondo de aquel bloque. Los accesos de la portada son «Sonidos de fondo», «Anclar web actual» y «Mi uso». |
| F3 | Abre Micro-funciones. | Hay 21 tarjetas (Sonido 1, Pestañas 10, Privacidad 10) y «21 / 21 implementadas». No aparecen respiración, Head Cleanse, binaurales, Light/Noise Mute, Eye Support ni Modo enfoque. |

### G. Sitios anclados, extensiones en el riel y Chrome Web Store
| # | Paso | Resultado esperado |
|---|---|---|
| G1 | Con una web abierta, pulsa «Anclar web actual» en la portada (o el panel Sitios anclados → «Anclar pestaña actual»). | La web aparece como botón con su letra en el riel lateral y en el panel «Sitios anclados». |
| G2 | Reinicia KAZE. | El sitio anclado sigue en el riel; al pulsarlo se abre en una pestaña nueva. |
| G3 | Añade un sitio a mano desde el panel (nombre + URL) y quita otro con la papelera. | Se añade y se elimina correctamente; el riel se actualiza al instante. |
| G4 | Instala una extensión (carpeta local o `.crx`/`.zip` desde el panel Extensiones). | Aparece en la lista con compatibilidad real y como botón en el riel. Pulsar su botón del riel abre su popup (o avisa si no tiene). |
| G5 | Entra en una ficha de extensión en `chromewebstore.google.com`. | En la barra de direcciones aparece el botón **«Añadir a KAZE»**. Al pulsarlo se descarga el CRX de la tienda y se instala; se muestra su compatibilidad real (p. ej. «Parcial» si usa service worker). |
| G6 | Desactiva una extensión en el panel Extensiones. | Desaparece del riel, deja de inyectarse en páginas nuevas y su CSS se retira. Al reactivarla vuelve al riel y a inyectarse. |

### H. Uso de KAZE
| # | Paso | Resultado esperado |
|---|---|---|
| H1 | Navega unos segundos por una web y abre Uso de KAZE. | Se ve el tiempo total, el tiempo de hoy, la gráfica de 7 días y la web con su tiempo, barra y porcentaje. |
| H2 | Abre una pestaña privada y espera unos segundos. | El tiempo total sigue contando, pero la web visitada en privado no aparece en la lista de webs. |
| H3 | Desactiva «Estadísticas de uso locales» en Configuración → Privacidad. | El contador se congela; el panel lo avisa. Al reactivarlo vuelve a contar. |
| H4 | Pulsa «Restablecer estadísticas» y confirma. | El contador vuelve a 0 y el panel muestra el estado vacío. |
| H5 | Pulsa «Borrar datos ahora» en Configuración → Privacidad. | Además de caché, cookies e historial, se borran las estadísticas de uso; marcadores y extensiones se conservan. |

### I. Monte Fuji en la barra de pestañas
| # | Paso | Resultado esperado |
|---|---|---|
| I1 | Abre KAZE con pocas pestañas. | En el hueco libre de la barra se ve la animación pixel art del Monte Fuji: cielo, sol/luna, bruma, montaña nevada, pinos meciéndose y nieve. |
| I2 | Abre muchos pestañas hasta que el hueco sea mínimo. | La animación se oculta sola cuando no cabe y las pestañas se ven bien. |
| I3 | Desactiva «Monte Fuji en la barra de pestañas» en Configuración → Apariencia (o activa «Reducir movimiento»). | La animación desaparece y la barra queda como antes. Al reactivarla vuelve. |
| I4 | Abre la paleta (`Ctrl+Shift+P`), un panel lateral o el popup de una extensión. | La ventana/overlay queda por encima de la animación sin romper nada; al cerrarla, el Fuji sigue ahí. |
| I5 | Arrastra la ventana desde el hueco del Fuji. | La ventana se mueve con normalidad (el lienzo no captura el ratón). |

---

## 3. Qué comprueba exactamente `manual-e2e.mjs`

El script imprime una línea `PASS`/`FAIL` por comprobación y genera `manual-e2e-release-0.4.0.json`:

- Arranque e interfaz lista; portada inicial; lienzo del bonsái a tamaño completo (sin franja superior).
- Monte Fuji: canvas montado, visible y con frames avanzando.
- Búsqueda desde la barra de direcciones con un motor local de prueba y renderizado real de la página de resultados.
- Nueva pestaña + URL directa; carga de artículo local y comprobación del DOM real dentro del WebView2 de contenido.
- Find (`Ctrl+F`): encuentra texto y la vista de contenido queda justo 50 px debajo de la barra.
- RAM por pestaña: hover, memoria del renderizador > 0, dos pestañas vivas medidas por separado, `Dormir` y vuelta a 0 MB.
- Sleep: la pestaña no se cierra ni pierde título/URL, pantalla «Pestaña en reposo», reanudación con RAM > 0 y restauración de scroll, campos y posición de vídeo.
- Navegación: enlace en la misma pestaña, Atrás, Adelante y Recargar.
- Marcador con estrella, activación de la barra de marcadores desde Configuración y navegación desde ella.
- Panel Historial, **anclar la web actual en el riel lateral**, Menú (fijar, silenciar, duplicar), cierre de pestaña.
- Popup OAuth real (`window.open` con tamaño) con `window.opener` y `postMessage`; `target="_blank"` como pestaña de KAZE.
- Login real por `POST` con cookie; descarga real y verificación del archivo; pestaña privada con login aislado.
- Cierre de KAZE, lectura de `kaze-data.json` (sitios anclados, marcadores, historial, ajustes, sesión, pestaña dormida, sin privadas).
- Segundo arranque: restauración de pestañas/activa/dormida, sitio anclado en el riel, datos y cookie de sesión.
- Google y YouTube reales (con reintento de recarga si la red aborta la primera conexión; el texto visible de YouTube se espera hasta 45 s).
- Cero excepciones JavaScript en la interfaz en ambas sesiones.

### Evidencia de la última ejecución release

Resultado final en `research/logs-manual-release-0.4.0.txt` y `research/manual-e2e-release-0.4.0.json` (ver [`docs/TESTING.md`](TESTING.md) para la salida literal completa y el binario probado).
