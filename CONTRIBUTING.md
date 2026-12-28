# Contribuir a KAZE

Gracias por querer mejorar KAZE. El proyecto busca un navegador **ligero, sereno y legible**: menos es más, tanto en la interfaz como en el código.

## Antes de empezar

- Usa Windows 10/11 x64 con Microsoft Edge WebView2 Runtime.
- Instala Rust 1.92+ (recomendado MSVC) y, si vas a regenerar iconos, Python con Pillow.
- Lee [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) para entender la separación entre el núcleo Rust, el WebView de interfaz y los WebView de contenido.

## Flujo de trabajo

1. Abre un issue describiendo el problema o la mejora (en español o inglés).
2. Crea una rama: `git checkout -b feat/mi-mejora`.
3. Cambia el código manteniendo el estilo existente (Rust idiomático, comentarios en español en la lógica de producto).
4. Añade o actualiza pruebas:
   - Unitarias: `cargo test`.
   - E2E: `scripts/dev/*.mjs` con KAZE abierto y `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9223`.
5. Comprueba que compila sin avisos: `cargo build` y `cargo build --release -j 1`.
6. Abre un Pull Request describiendo el cambio, las pruebas ejecutadas y, si afecta a la interfaz, una captura.

## Reglas de diseño

- **Sin dependencias de red para la interfaz**: todo CSS/JS/fuentes debe seguir funcionando offline y dentro de `kaze.exe`.
- **Un solo ejecutable**: cualquier recurso nuevo debe incrustarse en compilación.
- **Ligereza**: evita bibliotecas pesadas si una solución pequeña en Rust o WebView2 ya existe. Nada de frameworks JS.
- **Privacidad por defecto**: nada de telemetría, cuentas propias ni peticiones a servidores de KAZE.
- **Tono visual**: paleta semifría/clara, cristal, Sora + Manrope + JetBrains Mono, animaciones suaves. Evita colores saturados y ruido visual.
- **No copiar recursos propietarios** de Opera Air ni de terceros.

## Convención de commits

`feat:`, `fix:`, `docs:`, `test:`, `style:`, `refactor:`, `chore:` seguidas de una descripción breve en español.

## Código de conducta

Al participar aceptas el pacto de convivencia de [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md): respeto, calma y crítica constructiva.
