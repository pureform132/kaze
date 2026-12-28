# KAZE 0.1.0 — 風

**Aire. Una corriente de viento para navegar sin ruido.**

Primera versión pública de KAZE, un navegador de escritorio para Windows 10/11 (x64) escrito en Rust sobre Microsoft Edge WebView2, con una interfaz glassmorphism de paleta semifría y un bonsái pixel art animado.

## Descargar

- **`KAZE.exe`** · 3 798 528 bytes (3.62 MB) · Windows 10/11 x64.
- No necesita instalador ni DLLs extra: todo (UI, fuentes, icono y `WebView2Loader.dll`) está dentro del ejecutable.
- Requiere **Microsoft Edge WebView2 Runtime** (incluido en Windows 11 y en la mayoría de Windows 10 actualizados).
- SHA-256: `A285151CBBBB56A4412037D126439962CD498025FD904B34E9D8D295B9D9E87E`

## Novedades

- Ventana sin borde con controles propios, arrastre, maximizar/restaurar y pantalla completa.
- Pestañas (nueva, cerrar, duplicar, reordenar, fijar, silenciar, reabrir, privadas InPrivate), espacios de trabajo y barra de direcciones con sugerencias.
- Historial, marcadores, descargas, notas, tableros, My Flow y accesos rápidos persistentes en `%APPDATA%\KAZE\kaze-data.json`.
- Bloqueo nativo en Rust de anuncios y rastreadores con listas propias, dominios extra y excepciones por sitio.
- Módulos Air: respiración guiada (4 patrones, 1/3/5 min), escaneo corporal, grounding 5·4·3·2·1, 9 paisajes sonoros sintetizados, binaurales, Head Cleanse de 60 s, Noise Mute y Light Mute.
- Bonsái pixel art con ventisca, ráfagas, hojas, niebla y escena nocturna.
- Configuración completa con apariencia, inicio/búsqueda, privacidad, rendimiento, barra lateral, atajos y Acerca de; exportación/importación JSON.
- KAZE AI opcional con tu propia clave y endpoint compatible con OpenAI (WinHTTP en Rust).
- Interfaz en español con Sora + Manrope + JetBrains Mono incrustadas; icono y logo SVG propios.

## Rendimiento medido (release)

| Escenario | Procesos | Primera ventana | Memoria privada total | Working set sumado |
|---|---:|---:|---:|---:|
| Portada `kaze://start` | 7 | 1 551 ms | 219.5 MB | 320.3 MB |
| `https://example.com` | 8 | — | 179 MB | 412 MB |

El proceso Rust `kaze.exe` usa 18–19 MB de working set (3.6–4 MB privados). El objetivo de 250 MB se cumple en memoria privada total; el working set sumado de WebView2 es mayor porque Windows contabiliza páginas compartidas en cada proceso. Detalles en [`docs/PERFORMANCE.md`](https://github.com/pureform132/kaze/blob/main/docs/PERFORMANCE.md).

## Pruebas

- `cargo test`: 10/10.
- E2E sobre la UI real (release, CDP): funciones 23/23, navegación/descargas 17/17, KAZE AI 7/7, Air/respiro/sonido 26/26.
- Detalles y salidas en [`docs/TESTING.md`](https://github.com/pureform132/kaze/blob/main/docs/TESTING.md).

## Ingeniería inversa de Opera Air

El diseño de funciones parte del análisis de Opera Air 142.0.6098.64 con REA: 12 temas de Boosts, 40 binaurales, 25 Soundscapes, 16 ejercicios de Take a Break, extensiones integradas y servicios en la nube. El informe completo está en [`docs/REA-OPERA-AIR.md`](https://github.com/pureform132/kaze/blob/main/docs/REA-OPERA-AIR.md) y la paridad en [`docs/PARITY.md`](https://github.com/pureform132/kaze/blob/main/docs/PARITY.md).

## Límites conocidos

- Usa el motor WebView2 de Windows (no incluye su propio motor Chromium).
- No soporta extensiones de Chrome/Edge.
- No incluye servidores VPN (solo proxy manual), sincronización en la nube, reproductor independiente, pantalla dividida ni editor de capturas.
- Los servicios propietarios de Opera (Aria, VPN, Cashback, CDN de audio) no se han clonado; KAZE ofrece alternativas locales cuando es posible.

## Licencia

MIT · KAZE contributors. Tipografías bajo SIL OFL 1.1. Opera Air es marca de Opera Norway AS; KAZE no está afiliado a Opera.
