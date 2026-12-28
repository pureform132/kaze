# Paridad de funciones: Opera Air 142 → KAZE 0.1.0

Referencia de origen: [`docs/REA-OPERA-AIR.md`](REA-OPERA-AIR.md) (evidencia, rutas, IDs de cadenas y hashes de Opera Air 142.0.6098.64).  
Estados: **Sí** = implementado y probado; **Parcial** = hay una versión funcional con límites explícitos; **No** = no implementado en 0.1.0.

## 1. Navegación base

| Función de Opera Air (evidencia REA) | KAZE 0.1.0 | Detalle |
|---|---|---|
| Pestañas, nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir cerrada (§3.1) | **Sí** | `src/app.rs` (`tab_*`), `ui/05-chrome.js`, arrastrar y soltar para reordenar; menú para fijar/silenciar/duplicar. |
| Pestaña privada / incógnito (§3.1) | **Sí** | WebView2 InPrivate (`ICoreWebView2Environment10::CreateCoreWebView2ControllerWithOptions`), sin historial ni sesión; insignia `Priv`. |
| Ventana nueva | **Sí** | Comando `new_window` (abre otra instancia de KAZE); botón en Menú. |
| Ventanas aisladas y pestañas invitado (§3.1) | **No** | Solo privada InPrivate. |
| Barra de direcciones, URL, dominios, búsqueda web (§3.1) | **Sí** | `src/url.rs`, overlay con sugerencias de historial/marcadores, 7 motores + plantilla personalizada. |
| Historial, marcadores, descargas (§3.1) | **Sí** | Paneles en `ui/06-sidebar.js`; persistencia en `kaze-data.json`; descargas nativas de WebView2 registradas por Rust. |
| Extensiones de Chrome/Edge (§3.1) | **No** | WebView2 de KAZE no carga la Chrome Web Store. Las extensiones integradas de Air se sustituyen por módulos nativos. |
| Lector / guardar página / PDF (§3.1) | **No** | Hay impresión del sistema (`Ctrl+P`) y DevTools; no hay modo lector ni «Guardar como PDF». |
| Zoom (§3.1) | **Sí** | Botones/atajo `Ctrl +`, `Ctrl -`, `Ctrl 0`; chip de zoom en la barra. |
| Atajos (§3.1) | **Parcial** | Set amplio en `docs/ARCHITECTURE.md` y en Configuración → Atajos; no es personalizable. |

## 2. Interfaz

| Función de Opera Air (evidencia REA) | KAZE 0.1.0 | Detalle |
|---|---|---|
| Speed Dial / Acceso rápido (§3.2.1) | **Sí** | 6 accesos por defecto, añadir/quitar, restablecer; portada KAZE. |
| Barra lateral configurable (§3.2.3) | **Sí** | Riel con 12 herramientas activables en Configuración → Barra lateral; panel deslizante glass. |
| Temas y fondos (§3.2.4) | **Parcial** | Claro/Oscuro/Automático, 5 acentos, intensidad de cristal, bonsái claro/nocturno y niveles de viento. No hay editor de fondos ni fondos personalizados. |
| Modo oscuro (§3.2.5) | **Parcial** | UI y bonsái nocturno; no fuerza el modo oscuro en páginas web. |
| Pantalla dividida (§3.2.6) | **No** | Una página visible a la vez; las demás viven o se hibernan según el modo de memoria. |
| Workspaces (§3.2.7) | **Sí** | Espacios de trabajo con pestañas propias; cambio desde el botón superior o Configuración → Barra lateral. |
| Tab islands (§3.2.8) | **Parcial** | Los espacios de trabajo agrupan pestañas; no hay islas dentro de un mismo espacio. |
| Pinboards (§3.2.9) | **Sí** | Panel de tableros con título, URL y nota; guardar pestaña actual. |
| Snapshot (§3.2.10) | **Parcial** | Captura la página visible a PNG en `Imágenes\KAZE`; sin editor ni anotaciones. |
| Panel lateral / AI (§3.2.11) | **Sí** | Panel lateral con Air, Boosts, Respiro, Sonidos, Notas, Bibliotecas, KAZE AI (OpenAI-compatible) y Menú. |
| Apariencia Zen/Air (§3.2.12) | **Sí** | Inspirada en la disposición de Opera Air; paleta, cristal, logo y bonsái propios. |

## 3. Funciones Air

| Función de Opera Air (evidencia REA) | KAZE 0.1.0 | Detalle |
|---|---|---|
| **Boosts** con 12 temas, 40 binaurales, música y 13 sonidos (§3.3.1) | **Parcial** | Binaurales 1–20 Hz en UI (motor 1–40), 9 paisajes sonoros sintetizados, Noise Mute y Light Mute. Sin música ni temas con audio de Opera. |
| **Soundscapes**: 25 paisajes / 100 pistas (§3.3.2) | **Parcial** | 9 paisajes sintetizados offline: lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café. Temporizador 15/30/60 min. |
| **Take a Break**: 16 ejercicios de 4 tipos (§3.3.3, §3.4) | **Parcial** | 4 patrones de respiración (Caja, 4·7·8, Coherente 5·5, Calma 4·2·6), duraciones 1/3/5 min, escaneo corporal en 4 zonas y grounding 5·4·3·2·1. Sin voz guiada ni audios originales. |
| **Head Cleanse** (§3.3.4) | **Sí (KAZE original)** | No existe en Opera Air 142 según la evidencia REA; KAZE ofrece una limpieza sonora propia de 60 s (pad + 3 campanas + acorde final). |
| **Funciones de concentración / notas** (§3.3.5) | **Parcial** | Notas implementadas y persistentes; el Reproductor independiente no existe. |
| **Eye Support** (§3.3.6) | **Parcial** | Light Mute atenúa la página activa; temas, cristal y reducción de movimiento. Sin controles de brillo/contraste/modos de color completos. |
| **Inara (gato) y puntos de uso** (§3.3.7) | **No** | No se incluye mascota ni economía de puntos. |
| **Volume Booster, Lucid mode, video pop-out** (§3.3.8) | **No** | — |
| Botón de pánico (§3.3.8) | **Sí** | «Modo discreto» en el Menú: vuelve a la portada y oculta la página actual. |

## 4. Herramientas y productividad

| Función de Opera Air (evidencia REA) | KAZE 0.1.0 | Detalle |
|---|---|---|
| Notas (§3.5) | **Sí** | CRUD en panel lateral, persistente. |
| My Flow (§3.5) | **Sí (local)** | Añadir texto/enlaces, adjuntar página actual, eliminar; sin sincronización entre dispositivos. |
| Reproductor / mini reproductor (§3.5) | **No** | — |
| Captura de pantalla (§3.5) | **Sí** | Captura PNG de la vista activa; sin editor. |
| KAZE AI (sustituye a Opera AI/Aria) | **Parcial** | Panel y puente WinHTTP a `/chat/completions` con URL, modelo y clave propios. Sin funciones de agente/navegación autónoma. |
| VPN gratuita y VPN Pro | **No** | KAZE no incluye servidores VPN. Permitido configurar un proxy propio (`--proxy-server`) en Configuración → Privacidad y datos. |
| Sincronización de cuenta | **No** | Respaldo/importación local JSON (`Exportar datos` / `data_import_text`). |
| Cashback y servicios de Opera | **No** | Servicios propietarios de Opera. |
| Ad Blocker / Tracker Blocker | **Sí (propio)** | Filtro de peticiones en Rust con listas propias de dominios, dominios extra y excepciones por sitio. |
| Protección anti-criptominería, Paste Protect, etc. | **No** | No implementado. |
| Bloquear trackers con EasyList de Opera | **Parcial** | Listas propias más pequeñas y transparentes; no se redistribuyen las listas de Opera. |

## 5. Configuración

| Área | KAZE 0.1.0 |
|---|---|
| Apariencia | Tema, acento, cristal, ventisca, bonsái, animaciones, reducir movimiento, CSS propio por página. |
| Inicio y búsqueda | Nombre, comportamiento al iniciar, página de inicio, motor y plantilla personalizada. |
| Privacidad y datos | Ad/tracker block, dominios extra, excepciones, proxy, KAZE AI (URL/modelo/clave), exportar datos, apps predeterminadas. |
| Rendimiento | RAM/vistas/pestañas, modo de memoria (Ultra ligero / Equilibrado / Completo), zoom por defecto, liberar memoria. |
| Barra lateral | Herramientas visibles, espacios de trabajo. |
| Atajos | Lista completa de atajos. |
| Acerca de | Versión, motor WebView2, ruta de datos, licencia, enlaces. |
| Restablecer ajustes | Botón con confirmación; no borra marcadores, notas, historial ni descargas. |
| Registro como navegador predeterminado | Abre Configuración de Windows → Aplicaciones predeterminadas (Windows 10/11 exige confirmación del usuario). |

## 6. Servicios que no se pueden clonar sin servidores

La evidencia REA (§5) identifica los servicios en la nube de Opera: VPN gratuita/VPN Pro, Opera AI/Aria (`*.opera-api.com`), sincronización de cuenta, Cashback y CDN de medios `air.operacdn.com`. KAZE no los suplanta ni los simula: usa proxy propio opcional, IA opcional con clave del usuario, datos locales y audio sintetizado. Esto significa que **KAZE 0.1.0 no es un clon literal de todos los servicios de Opera Air**: es un navegador propio, ligero y sereno, con las funciones locales reconstruidas en Rust/WebView2 y límites explícitos.

## 7. Evidencia de pruebas

- `cargo test`: 10/10 pruebas unitarias (Rust).
- Pruebas E2E sobre la UI real vía CDP: `scripts/dev/features-check.mjs`, `navigation-check.mjs`, `ai-check.mjs`, `air-check.mjs`, `misc-check.mjs`.
- Resultados y capturas: `docs/TESTING.md`, `research/logs-*.json` y `docs/screenshots/`.
- Memoria y rendimiento: `docs/PERFORMANCE.md`.
