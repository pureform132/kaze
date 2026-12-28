# Changelog

## 0.2.0 — 2026-12-28

Versión de navegación real y uso diario. Corrige el bloqueo crítico de 0.1.0 por el que las páginas cargaban detrás de la interfaz y no se veían.

### Corregido
- **Las páginas web ya se muestran**: el WebView2 de contenido ahora vive en un contenedor Win32 propio, colocado por encima del WebView de la interfaz y ajustado al área de contenido. Se acabó el «El viento sigue cargando…» permanente; Google, YouTube, enlaces, búsquedas, formularios y páginas locales se ven y se usan.
- **Franja blanca superior eliminada**: el lienzo del bonsái ocupa `top: 0` y `100vh` (antes dejaba 14 px sin cubrir).
- **Barra de búsqueda en página (Ctrl+F)**: la vista de contenido baja solo 50 px (la altura de la barra) en vez de 154 px; ya no queda un hueco entre la barra y la página.
- **Guardado**: escritura atómica de `kaze-data.json` con copia `.bak` y recuperación automática si el guardado se interrumpe; la sesión se guarda también al navegar.
- **Pestaña activa**: se restaura la pestaña que estaba activa al cerrar, y las dormidas no se quedan con el spinner de carga.
- **Cerrar pestaña / restaurar**: la pestaña que vuelve a estar activa respeta su estado dormido.

### Añadido: RAM por pestaña y modo Sleep (función original de KAZE)
- Tarjeta flotante al pasar el cursor sobre una pestaña con la **RAM real del renderer** (MB, procesos), medida en Rust con `ICoreWebView2Environment13::GetProcessExtendedInfos` y `GetProcessMemoryInfo`, emparejando marcos con la URL de cada pestaña.
- Botón **Dormir**: apaga la vista WebView2 de la pestaña (0 MB) sin cerrarla. Se conserva título, URL, pestaña e historial.
- Al dormir se capturan scroll, campos no sensibles (nunca contraseñas) y estado del vídeo (`currentTime`, pausa, silencio, volumen). Al reanudar se restauran automáticamente.
- Pantalla «Pestaña en reposo» con RAM liberada, scroll y tiempo de vídeo guardados; insignia de luna en la pestaña.
- El estado dormido y la posición de reanudación sobreviven al reinicio de KAZE.
- Las pestañas privadas no se duermen ni se guardan en la sesión.
- Nuevos comandos IPC: `tab_sleep`, `tab_wake`, `tab_memory`.

### Añadido: navegador normal
- **Popups de acceso reales**: `window.open` con tamaño (OAuth, «Entrar con Google»…) conserva `window.opener` y `postMessage`; los enlaces `target="_blank"` siguen abriendo pestaña de KAZE.
- **Autocompletado y guardado de contraseñas** activados en WebView2 (`IsGeneralAutofillEnabled`, `IsPasswordAutosaveEnabled`), además de cookies persistentes en el perfil.
- **Restaurar sesión al iniciar por defecto** (se puede cambiar a página de inicio o página propia en Configuración → Inicio y búsqueda).
- **Barra de marcadores opcional** (Configuración → Apariencia), con navegación y apertura en pestaña nueva con clic central.
- **Eye Support** en Boosts (paridad Opera Air): brillo 50–130 %, contraste 80–130 %, filtros Normal/Cálido/Blanco y negro/Nocturno, persistente y aplicado al cargar cada página.
- **Binaurales de 1 a 40 Hz** en la interfaz (antes 1–20).
- **Descargas**: pausar, reanudar y cancelar desde el panel de Descargas.
- **Registro como navegador predeterminado** en `HKCU` (`StartMenuInternet\KAZE`, `URLAssociations` http/https, `RegisteredApplications`) y apertura de Configuración de Windows para confirmar.
- **Modo de memoria por defecto: Equilibrado** (hasta 2 vistas vivas) para que el cambio de pestaña sea inmediato y la RAM por pestaña sea visible; Ultra ligero (1) y Completo (todas) siguen disponibles.
- Atajo de nueva pestaña: enfoca el buscador de la portada; cambiar de pestaña mientras el overlay de direcciones está abierto lo cierra.

### Cambiado
- `SessionTab` guarda zoom, estado dormido, estado de reanudación y si era la pestaña activa.
- `DownloadEntry` guarda si la descarga se puede reanudar.
- Trazas opcionales de rendimiento con `KAZE_DEBUG=1` (`perf: main enter` … `perf: ui ready`).
- Nueva prueba manual de aceptación: `docs/MANUAL-TEST.md` y `scripts/dev/manual-e2e.mjs` (49 comprobaciones reales sobre el `.exe`, incluyendo cierre y reapertura).
- Runner de regresión: `scripts/dev/run-release-suites.ps1`.

## 0.1.0 — 2026-12-28

Primera versión pública de KAZE, un navegador ligero y sereno para Windows construido en Rust + WebView2.

### Añadido
- Ventana sin borde con controles propios, arrastre, maximizar/restaurar y pantalla completa.
- Pestañas: nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir cerrada, pestañas privadas (InPrivate), espacios de trabajo.
- Barra de direcciones con detección de URL/dominio/localhost/ruta de Windows y overlay de sugerencias con historial y marcadores.
- Navegación real sobre WebView2 con Atrás/Adelante propio, recarga, detener, zoom por pestaña, buscar en página, imprimir, DevTools y captura PNG.
- Historial, marcadores, descargas, notas, tableros (Pinboards), My Flow y accesos rápidos persistentes en `%APPDATA%\KAZE\kaze-data.json`.
- Filtro nativo en Rust para anuncios y rastreadores (`WebResourceRequested`) con listas propias, dominios extra y excepciones por sitio.
- Módulos Air: respiración guiada (4 patrones), escaneo corporal, grounding 5·4·3·2·1, 9 paisajes sonoros sintetizados, binaurales, Head Cleanse, Noise Mute y Light Mute.
- Escena de bonsái pixel art animado con viento, ráfagas, hojas, niebla y tema nocturno.
- Configuración completa (apariencia, inicio/búsqueda, privacidad, rendimiento, barra lateral, atajos, acerca de), exportación/importación JSON y restablecimiento.
- KAZE AI opcional con endpoint compatible con OpenAI y clave propia mediante WinHTTP.
- Interfaz glassmorphism en español con fuentes Sora, Manrope y JetBrains Mono incrustadas.
- Icono y logo SVG propios.
- Empaquetado en un único `KAZE.exe` (3.62 MB) con `WebView2Loader.dll` embebido.
- Documentación: análisis REA de Opera Air 142, matriz de paridad, arquitectura, rendimiento y pruebas.

### Limitaciones conocidas
- Usa el motor Microsoft Edge WebView2 (requiere WebView2 Runtime, incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- No soporta extensiones de Chrome/Edge.
- Sin VPN propia (solo proxy manual), sin sincronización en la nube, sin reproductor independiente, sin pantalla dividida, sin editor de capturas.
- El objetivo de 250 MB se cumple en memoria privada total; el working set sumado de WebView2 es mayor (ver `docs/PERFORMANCE.md`).
