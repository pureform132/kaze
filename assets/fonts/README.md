# Tipografías

Todas las fuentes están bajo **SIL Open Font License 1.1** y se incrustan como `data:` URIs en `kaze.exe` (build.rs → `kaze-fonts.css`), por lo que KAZE no necesita conexión a internet para mostrar su tipografía.

| Archivo | Familia | Uso | Origen | Licencia |
| --- | --- | --- | --- | --- |
| `Sora-var.woff2` | Sora (variable 100–900) | Títulos, marca, números grandes | Google Fonts | `LICENSE-Sora.txt` |
| `Manrope-var.woff2` | Manrope (variable 200–800) | Interfaz y textos | Google Fonts | `LICENSE-Manrope.txt` |
| `JetBrainsMono-var.woff2` | JetBrains Mono (variable 100–800) | Código, direcciones, etiquetas mono | Google Fonts | `LICENSE-JetBrainsMono.txt` |

Los archivos `.woff2` corresponden al subconjunto latino de Google Fonts, que cubre español (á, é, í, ó, ú, ñ, ü, ¿, ¡) y signos habituales. El kanji 風 de la marca usa la fuente del sistema (`Yu Gothic UI`, `Meiryo` o `Noto Sans JP`).
