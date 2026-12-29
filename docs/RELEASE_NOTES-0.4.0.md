# KAZE 0.4.0 — 風

**Más ligero, más rápido y más útil cada día: fuera lo que no se usaba, sitios anclados y extensiones en el riel, instalar desde Chrome Web Store, uso del navegador y Monte Fuji en la barra de pestañas.**

Versión para Windows 10/11 (x64), escrita en Rust sobre Microsoft Edge WebView2.

## Descargar

- **`KAZE.exe`** · **4 499 968 bytes (4.29 MB)** · Windows 10/11 x64.
- Un solo ejecutable: interfaz, fuentes, icono, lógica y `WebView2Loader.dll` van dentro.
- Requiere **Microsoft Edge WebView2 Runtime** (incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- **SHA-256:** `9A41102FA3031A02C4773D662949CE412F1DA4B411B9D48F1FFA1B7AC506350B`

## Lo que pediste, punto por punto

### 1. Quitar funciones que no se usan (menos peso, menos ruido)
- Se eliminan de KAZE: **Air**, **Tomar un respiro** (respiración guiada, escaneo corporal, grounding 5·4·3·2·1), **Boosts** (Head Cleanse, Binaural Beats, Eye Support, Light Mute, Noise Mute) y **Notas**.
- De las micro-funciones se retiran las **9 de bienestar** (pausa consciente programada, respiración guiada, Head Cleanse, binaurales, Light Mute, Noise Mute, Eye Support, Bonsái y viento, modo enfoque). Quedan **21**: Sonidos de fondo + 10 de Pestañas + 10 de Privacidad.
- Se conserva **Sonidos de fondo** con sus 9 paisajes sintetizados (lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café), volumen y temporizador.
- La portada, el menú, el riel lateral, la paleta y la configuración ya no muestran esos paneles. Los accesos rápidos de la portada son ahora «Sonidos de fondo», «Anclar web actual» y «Mi uso».
- Las capturas antiguas de esas funciones se retiran de la galería.

### 2. Anclar webs y poner extensiones en la barra lateral (riel)
- **Anclar webs**: botón «+» del riel, botón «Anclar pestaña actual» en la portada, panel **Sitios anclados** (con formulario para añadir a mano y quitar) o comando de la paleta. Cada sitio anclado es un botón en el riel que lo abre en una pestaña nueva.
  - Se guardan en `kaze-data.json` (`pinned_sites`) y siguen ahí tras reiniciar.
  - Comandos IPC nuevos: `pin_site_add`, `pin_site_remove`; evento `pinned_sites`.
- **Extensiones en el riel**: las extensiones activas aparecen como botones con su letra y color en el riel; un clic abre su popup. Si la extensión no tiene popup, se avisa («sus content scripts se ejecutan solos en las páginas»). El riel se redibuja al instalar, activar, desactivar o quitar extensiones.

### 3. Instalar extensiones entrando en Chrome Web Store
- Al abrir una ficha de extensión de **Chrome Web Store** en KAZE, incluida la URL normal `chromewebstore.google.com/detail/…/<ID>`, la barra de direcciones muestra el botón **«Añadir a KAZE»**. Al pulsarlo se descarga el CRX oficial de la tienda, se instala y se avisa de su compatibilidad real.
- El panel **Extensiones** tiene una tarjeta «Chrome Web Store» con el botón **«Abrir Chrome Web Store»** y la explicación; se mantienen el campo para pegar ID/URL/`.crx`/`.zip`/carpeta y la instalación por URL directa.
- Se instaló de verdad, como prueba, «I don't care about cookies» 3.7.1 por su ID (`fihnjjcciajhdojfnbdddfaoknhalnja`) en 956 ms: KAZE resolvió su nombre desde `_locales` y la marcó como «Parcial» porque depende de service worker y de reglas de red.
- **Límite honesto:** WebView2 no expone la API de extensiones de Chrome. KAZE ejecuta content scripts (JS/CSS) y el popup aislado con un puente `chrome.*` básico (`storage`, `runtime`, `i18n`, `tabs.create`/`tabs.query`); **no** ejecuta service workers/background, `webRequest`/`declarativeNetRequest`, `nativeMessaging`, `alarms`, `notifications` ni páginas de opciones. Cada tarjeta lo indica.

### 4. Ver el uso del navegador y las webs donde más tiempo pasas
- Nuevo panel **Uso de KAZE** y micro-función integrada:
  - Tiempo total en KAZE, tiempo de hoy y gráfica de los últimos 7 días.
  - Ranking de webs con tiempo, barra proporcional y porcentaje sobre el total.
  - Solo cuenta con la ventana de KAZE en primer plano y no minimizada; **nunca** registra pestañas privadas.
  - Se puede desactivar en Configuración → Privacidad → «Estadísticas de uso locales» y restablecer desde el propio panel (con confirmación).
  - Se guarda en `kaze-data.json` (`usage`); comandos `usage_list` y `usage_reset`; evento `usage`. «Borrar datos ahora» también borra estas estadísticas.

### 5. Modo incógnito comprobado
- Las pestañas privadas usan el perfil InPrivate de WebView2: no comparten cookies con la sesión normal, no guardan historial, no reciben extensiones, no se guardan en la sesión, no se reabren con «reabrir cerrada», no registran uso y sus descargas ya no se guardan en la lista persistente.
- Comprobado en la suite E2E: login con usuario «normal» en una pestaña normal y usuario «privado» en una pestaña privada a la vez; cada una ve su propia sesión; tras reiniciar, la normal conserva su cookie y una pestaña privada nueva vuelve a «Inicia sesión».

### 6. Monte Fuji pixel art en la barra de pestañas
- Escena pixel art propia (`ui/03b-fuji.js`) en el hueco libre de la barra de pestañas: cielo en degradado, sol o luna, nubes y bruma a la deriva, Monte Fuji nevado, pinos que se mecen con el viento y nieve suave. Cambia con el tema claro/oscuro y con el nivel de ventisca.
- 8 fps, se pausa al perder el foco, se desactiva con «Reducir movimiento» y tiene su propio interruptor («Monte Fuji en la barra de pestañas» en Configuración → Apariencia y en el vistazo rápido).
- No captura el ratón (`pointer-events: none`): se sigue arrastrando la ventana desde ese hueco, y las ventanas/paneles/overlays que se abren quedan por encima (barra superior z-index 40; paleta 64, popup de extensión 66, modal 70, avisos 85).

### 7. Mucho más rápido y liviano (lo medido)

| Qué | Antes (0.3.0) | Ahora (0.4.0) |
|---|---|---|
| Filtro `WebResourceRequested` con todo desactivado | siempre registrado | **no se registra** (0 llamadas por petición); se registra un único patrón `*` solo si hay privacidad o bloqueo activo |
| Dominios bloqueados de serie | 42 anuncios + 33 rastreadores | **60 anuncios + 45 rastreadores** (`blocklist.rs`, coincidencia sin reservar memoria) |
| Trabajo en el callback por petición | clonaba listas y cadenas de ajustes | sin clones, sin reservas al comparar dominios, cabeceras con cadenas estáticas, sin leer la URI si solo hay que poner DNT/GPC |
| Animación de la pestaña activa | barrido infinito `kazeSweep` dentro de un elemento con `backdrop-filter` | brillo estático (sin animación) |
| CPU de KAZE en una página externa (Intel UHD 605) | 50.5 % de un núcleo en la comparativa A/B (hasta 269.7 % con `kazeSweep` en otras mediciones) | **20.8 %** (GPU 10.9 %, renderer 9.4 %) |
| CPU de KAZE en portada (bonsái) | 251.6 % de un núcleo (GPU 202.6 %) | **21.4 %** (GPU 4.7 %) |
| Memoria privada en portada / con `example.com` | 228.4 MB / 230.1 MB | **202.5 MB / 218.5 MB** |
| Guardado de sesión al cargar una página | escribía `kaze-data.json` en cada navegación | diferido al tic de 5 s o al cierre |
| Bonsái | 30 fps siempre visible | **15 fps**, se pausa sin foco y no dibuja si está oculto |
| Monte Fuji en la barra | no existía | **8 fps**, se pausa sin foco, se oculta si no hay hueco |

- **Bloqueo nativo tipo Brave (red)**: filtro de anuncios y rastreadores en Rust sobre `WebResourceRequested`, con 60 dominios de anuncios y 45 de rastreadores ampliables en Ajustes. El bloqueo se hace antes de descargar el recurso. Los anuncios servidos desde el propio dominio del sitio (p. ej. los anuncios de búsqueda de Google o los de YouTube) no se pueden cortar solo por dominio; KAZE no instala extensiones de terceros para ello.
- **Ojo con el coste de registrar filtros**: registrar un patrón por dominio (108 patrones) para no interceptar cada recurso se probó y se descartó: `AddWebResourceRequestedFilter` cuesta ~10–25 ms por llamada en WebView2 (~2,8 s por vista nueva). Por eso se usa un único patrón `*` y un callback Rust ligero.
- **Privacidad**: DNT y GPC activos por defecto, Solo HTTPS opcional, limpiar al cerrar o ahora, bloqueo nativo, pestañas privadas InPrivate, sin cuentas ni telemetría, y estadísticas de uso solo locales y desactivables.

### 8. Estética y limpieza
- La barra de pestañas ya no está vacía: el Monte Fuji se mueve con el viento en estilo ventisca suave, a juego con el bonsái.
- Se quitan animaciones caras y spinners invisibles en bucle; el resultado se siente más ligero en equipos modestos sin renunciar al cristal, al bonsái ni al Fuji.

## Pruebas

- **`cargo test -j 1`:** **24/24** (incluye `extensions`, `import`, `micro`, `state`, `blocklist`).
- **Suite E2E 0.4.0 (`scripts/dev/v04-check.mjs`):** **80/80** (`EXIT=0`).
- **Suite E2E 0.3.0 actualizada (`scripts/dev/v03-check.mjs`):** **105/105** (`EXIT=0`).
- **Suites E2E existentes:** features **23/23** · navigation **17/17** · ai **7/7** · sound **13/13** · misc **18/18**.
- **Prueba manual real (`scripts/dev/manual-e2e.mjs`):** **48/48** (`EXIT=0`), con Google y YouTube reales, reinicio, sitio anclado y Monte Fuji.
- **Chrome Web Store en vivo (`scripts/dev/v03-cws-live.mjs`):** instalada «I don't care about cookies» 3.7.1 por su ID en 1 240 ms, con su nombre resuelto y popup operativo; `v04-check.mjs` repite la instalación desde la ficha de la tienda con el botón «Añadir a KAZE».
- Evidencia literal y comandos: [`docs/TESTING.md`](https://github.com/pureform132/kaze/blob/main/docs/TESTING.md).

## Límites conocidos

- Usa el motor Microsoft Edge WebView2 de Windows (no incluye su propio motor Chromium).
- Extensiones: solo el subconjunto descrito (content scripts + popup aislado). Muchas extensiones de Chrome Web Store dependen de service workers o APIs de red y no funcionarán completas; KAZE lo indica en cada tarjeta.
- El almacenamiento del popup de extensiones se conserva durante la sesión de KAZE (el popup va con `sandbox`); los content scripts usan el `localStorage` de la página con su clave.
- El bloqueo de anuncios es por dominio (red): no puede quitar anuncios servidos desde el mismo dominio del sitio ni aplicar listas cosméticas de EasyList.
- La importación desde otros navegadores no incluye contraseñas, cookies, tarjetas ni datos de formularios; las extensiones solo se importan si hay paquete local o ID de Chrome Web Store en navegadores compatibles con esa tienda.
- DNT/GPC y «Solo HTTPS» dependen de que el sitio respete las cabeceras; no hay VPN propia (solo proxy).
- Las estadísticas de uso miden el tiempo con KAZE en primer plano (con el tic de 5 s) y no incluyen el tiempo con la ventana detrás de otra aplicación.
- El modo Sleep conserva URL, título, scroll, campos no sensibles y posición/estado del vídeo, pero no el DOM JavaScript efímero de la página.

## Licencia

MIT · KAZE contributors. Tipografías bajo SIL OFL 1.1. Opera Air es marca de Opera Norway AS; KAZE no está afiliado a Opera.
