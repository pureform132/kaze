# Política de seguridad

## Versiones soportadas

| Versión | Soportada |
|---|---|
| 0.1.x | Sí |

## Cómo reportar una vulnerabilidad

- Usa **GitHub Security Advisories** del repositorio (pestaña *Security* → *Report a vulnerability*) o abre un issue **sin incluir datos sensibles** si no hay ruta privada disponible.
- Incluye: versión de KAZE y de WebView2, versión de Windows, pasos para reproducir, impacto y, si aplica, una prueba de concepto mínima.
- Evita publicar detalles explotables antes de que haya un arreglo.
- Se intentará responder en un plazo razonable y se dará crédito público en el arreglo salvo que prefieras el anonimato.

## Modelo de seguridad

- La UI de KAZE se carga localmente con `NavigateToString`; las páginas web se ejecutan en WebView2 (sandbox de Chromium).
- Solo el WebView de la interfaz puede enviar comandos IPC al proceso Rust; las páginas web no tienen acceso a `WebMessageReceived` del host.
- Las pestañas privadas usan el modo InPrivate de WebView2 y no se guardan en sesión ni historial.
- KAZE no tiene servidores propios, cuentas ni telemetría.
- La clave de KAZE AI se guarda en texto claro en `%APPDATA%\KAZE\kaze-data.json`; si compartes tu equipo o haces copias de seguridad, protege ese archivo.
- KAZE no incluye VPN propia. La opción de proxy envía el argumento `--proxy-server` a WebView2; no cifra por sí sola el tráfico.

## Alcance

Quedan dentro del alcance los fallos en el código de KAZE (`src/`, `ui/`, `build.rs`, `scripts/`). Las vulnerabilidades de Microsoft Edge WebView2, del runtime de Windows o de páginas web concretas deben reportarse a sus responsables; aun así, se agradece un aviso si afectan a KAZE.
