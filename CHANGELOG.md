# Changelog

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
