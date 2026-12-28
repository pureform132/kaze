# REA-OPERA-AIR — Análisis de Opera Air 142.0.6098.64 para KAZE

- **Fecha del análisis:** 2026-12-27
- **Objetivo:** documentar funciones, estilo, servicios y límites de Opera Air (instalación local en Windows) como referencia de ingeniería inversa para KAZE (navegador ligero en Rust + WebView2).
- **Alcance:** análisis estático y de solo lectura. No se ejecutó Opera Air en este pase, no se capturó tráfico de red y no se modificó código, assets ni otros archivos de KAZE. El único archivo escrito en el repositorio es este documento.
- **Ruta del documento:** `C:\Users\DAMSRIS NIBAL\Downloads\KAZE\docs\REA-OPERA-AIR.md`

## Convenciones de evidencia

| Marca | Significado |
|---|---|
| **[O]** | **Observado** directamente en un artefacto: archivo, byte, cadena con ID, captura, DOM o salida de herramienta. Se cita ruta y localizador. |
| **[I]** | **Inferido** a partir de observaciones; se indica siempre en qué se basa. |
| **[?]** | **Desconocido** o no verificado con la evidencia disponible. |

- `STR-EN #<id>` = línea `<id>` de `research/opera-air/strings/en-US.txt` (formato `id<TAB>texto`); `STR-ES #<id>` = `es.txt`; `STR-JA #<id>` = `ja.txt`.
- `[O]` en binarios: desplazamiento en bytes (offset) dentro del archivo indicado.
- Los **Evidence IDs** de REA se listan en §2.3.
- Abreviaturas de rutas usadas en tablas:
  - `INST` = `C:\Users\DAMSRIS NIBAL\AppData\Local\Programs\Opera Air\142.0.6098.64`
  - `PROBE` = `C:\Users\DAMSRIS NIBAL\AppData\Local\Temp\kaze-opera-probe3`
  - `RESEA` = `C:\Users\DAMSRIS NIBAL\Downloads\KAZE\research\opera-air`
  - `KAZE` = `C:\Users\DAMSRIS NIBAL\Downloads\KAZE`

## 0. Resumen ejecutivo

1. **Producto:** Opera Air, versión **142.0.6098.64**, canal Stable, de Opera Software / Opera Norway AS. [O] `C:\Users\DAMSRIS NIBAL\AppData\Local\Programs\Opera Air\installation_status.json` (`"product": "Opera Air"`, `"version": "142.0.6098.64"`, `"channel": "Stable"`, `"_subfolder": "142.0.6098.64"`), `STR-EN #101` = `Opera Air`, `opera.exe` (ProductName `Opera Air Internet Browser`).
2. **Base Chromium:** **159.0.8154.108** [O en constantes UA y versiones de perfil; **I** en cuánto a que sea la base exacta del motor]. El WebView2 Runtime instalado en la misma máquina es **159.0.4402.78** (misma rama 159, distinto build). Detalle en §1.3.
3. **Arquitectura de producto observada:** Opera Air = Chromium personalizado + capa de producto “zen/Air”:
   - Páginas internas `chrome://startpage/`, `chrome://startpageshared/`, `chrome://sidebar-setup/`, `chrome://address-bar-dropdown/` con `data-zen`, clases `zen light-wallpaper` y variables CSS `--air-*` (`--air-surface-low`, `--air-border-low`, `--air-fg-high`, `--air-modal-border-radius`, `--air-effect-focus-ring`, etc.). [O] `RESEA/logs/cdp-initial.json`.
   - Extensiones integradas: **Boosts 2.5**, **Take a Break 0.21**, **Opera AI 9.85**, **Rich Hints Agent 1.5.3** y la extensión de componente **Air Intro 0.14.4** (`INST\resources\zen_intro_extension`). [O] manifests en `PROBE\Default\Extensions\...` y `INST\resources\zen_intro_extension\manifest.json`.
   - Servicios en la nube de Opera: VPN gratuita y VPN Pro, Opera AI/Aria, sincronización con cuenta Opera (incluye My Flow/Pinboards/Workspaces), Cashback, CDN de medios `air.operacdn.com` y actualización de extensiones `extension-updates.opera.com`. [O] cadenas y manifests (§3.5, §5).
4. **Funciones Air cuantificadas:**
   - **Boosts:** 12 temas; 40 frecuencias binaurales (1–40 Hz), 13 sonidos ambientales y 64 pistas de música por tema (9 en `020_night_focus` y `021_flow_state`); `media.json` declara 164 pistas de música. [O] `PROBE\Default\Extensions\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\themes\...` y `offscreen_player.js`.
   - **Soundscapes:** 25 paisajes sonoros en 4 categorías (Focus 5, Work 5, Relax 4, Ambience 11), 100 pistas en total. [O] `Boosts\2.5_0\index.js` y `soundscapes\data\...`.
   - **Take a Break:** 4 tipos de práctica × 4 variantes = 16 ejercicios (respiración, meditación, escaneo corporal y ejercicio de cuello con cámara/MediaPipe). Duraciones calculadas en §3.4.
   - **Head Cleanse:** **no existe** en los artefactos de Opera Air 142.0.6098.64 analizados (0 coincidencias en cadenas, `.pak`, `opera_browser.dll` y extensiones). KAZE implementa su propia versión de 60 s (§3.3.4).
5. **Estética:** Opera Air en tema claro usa marco crema cálido (`#ede6de`–`#eee7e0`), píldoras blancas (`#ffffff`/`#fefefe`), barra de direcciones `#f6f5f3`, rail lateral crema con botones circulares, panel lateral `#eeece9`→`#e8e7e2`, glass con `backdrop-filter: blur(32px)` y fondo acuarela crema/salvia (`#eee6e0`→`#c7cab4`→`#96a189`→`#808b73`). KAZE toma la disposición calma (píldoras, rail + panel, búsqueda central, panel Air) y cambia a paleta semifría/niebla (`#f5f9f8`→`#e5f0f0`→`#cfe2e5`), bonsái pixel art, tipografías Sora/Manrope/JetBrains Mono y logo propio (§4).

## 1. Identidad y versiones verificadas

### 1.1 Producto

| Campo | Valor observado | Fuente |
|---|---|---|
| Nombre de producto | `Opera Air` | `STR-EN #101`; `installation_status.json` → `"product": "Opera Air"`; `opera.exe` → ProductName `Opera Air Internet Browser`, InternalName `Opera Air` |
| Versión | `142.0.6098.64` | `installation_status.json` → `"version"`, `"_subfolder"`; `opera.exe` y `OperaAirSetup.exe` → FileVersion/ProductVersion |
| Canal | `Stable` | `installation_status.json` → `"channel"` |
| Empresa | `Opera Software` (opera.exe); `Opera Norway AS` (extensiones) | `opera.exe` VersionInfo; `manifest.json` de Boosts/Take a Break/Opera AI/Air Intro; `#55387` `Copyright 1995-$1 Opera Software AS` |
| Directorio de instalación | `C:\Users\DAMSRIS NIBAL\AppData\Local\Programs\Opera Air` | `installation_status.json` → `"path"`; verificado en disco |
| Directorio de versión | `...\Opera Air\142.0.6098.64` | disco; `installation_status.json` → `"_subfolder"` |
| Directorio residual de versión anterior | `...\Opera Air\122.0.5643.188` (solo `assistant_package`, 3 067 016 bytes) | listado de disco [O] |
| Instalador | `C:\Users\DAMSRIS NIBAL\Downloads\OperaAirSetup.exe` | archivo presente; PE `Opera installer SFX` |
| Perfil de usuario | `C:\Users\DAMSRIS NIBAL\AppData\Roaming\Opera Software\Opera Air Stable` | disco [O] (solo se leyeron hechos de producto; ver §1.6) |
| Perfil temporal de pruebas | `C:\Users\DAMSRIS NIBAL\AppData\Local\Temp\kaze-opera-probe3` | existe [O]; contiene extensiones integradas y datos de adblocker |

### 1.2 Artefactos analizados (tamaño y SHA-256)

Todos los hashes son SHA-256 en hexadecimal minúscula.

| Artefacto | Ruta | Bytes | SHA-256 | Versión / descripción |
|---|---|---:|---|---|
| Instalador | `C:\Users\DAMSRIS NIBAL\Downloads\OperaAirSetup.exe` | 4 551 536 | `6b1e37499a514ef5938bf01de68a9634b87f584cb682aa39cbdde5c5901a0730` | FileVersion/ProductVersion `142.0.6098.64`; ProductName `Opera installer`; FileDescription `Opera installer SFX`; PE x86 (REA) |
| Ejecutable | `INST\opera.exe` (= `...\Opera Air\opera.exe`) | 3 769 800 | `a2a2dbc6f72205c318eb6021d156ad3f20dd5340d238846d51f6e6a24c8e01d6` | FileVersion/ProductVersion `142.0.6098.64`; CompanyName `Opera Software`; FileDescription/ProductName `Opera Air Internet Browser`; InternalName `Opera Air`; PE x86_64 (REA) |
| Biblioteca principal | `INST\opera_browser.dll` | 297 652 680 | `1ed55747ee975bc2c90eeb226249454e47d0e9be191768c177812bd70ed09af3` | PE x86_64 (REA); sin FileVersion legible por PowerShell; contiene UA `Chrome/159.0.8154.108` y `Edg/159.0.8154.108` |
| Recursos principales | `INST\opera.pak` | 31 847 871 | `d58081eaa5abccab51f417b6da144a615b45bcd455a73765c01be642799a6a3c` | ResourceBundle de Chromium |
| Localización en-US | `INST\localization\en-US.pak` | 517 283 | `e122ad54804ff03490a01acae6923800a0b535620481b653ab98dbb4f13680f3` | contiene `Opera Air` ×11, `Eye Support` ×2, `Soundscapes` ×3, `Take a Break` ×5 [O búsqueda de bytes] |
| Localización es | `INST\localization\es.pak` | 617 063 | `2796cd99b01bbd7be8da45c7dbd4d455e18d0f823553b8cc2392ebbb995f46e9` | contiene `Soporte visual`, `Toma un descanso`, `Funciones de concentración` [O] |
| Localización ja | `INST\localization\ja.pak` | 739 200 | `4890a6a0d7f802c4bf94e0b6e18148daff0b8fcc541e201e4aef76c1b5210ca3` | — |
| Instalador interno | `INST\installer.exe` | 10 035 656 | `a83902ca447e584eecca6f98e3615f447d0385a6aa429a0c037a2f5a5e0176bc` | CompanyName `Opera Software`; FileDescription/ProductName `Opera Air Installer`; `142.0.6098.64` |
| Air Intro (componente) | `INST\resources\zen_intro_extension\manifest.json` | 1 496 | `7c015524adab57d24b4c3248dd14dcc6589819e7e3c4def20cc9a5b9b0c15b5d` | `name: Air Intro`, `version: 0.14.4`, MV3, author `Opera Norway AS` |
| Boosts manifest | `PROBE\Default\Extensions\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\manifest.json` | 1 594 | `77e88a1b0c6e824520686c74ae03fbca4a3a9beda9f8ae1c5f8682eb0bdc455e` | `name: Boosts`, `description: Opera Air Boosts`, `version: 2.5` |
| Boosts UI bundle | `...\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\index.js` | 1 925 884 | `a84b49f8a3d50ef2463902fbf734c856c5cc00e1acd705ce49079372b660abfa` | panel `index.html`, i18n de 41 locales, code de temas/soundscapes |
| Boosts reproductor | `...\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\offscreen_player.js` | 1 289 044 | `1b6330fcf3e3078816499b0542c4ea42ddd07edc7e4fda5dd51c8a197ecc9e8d` | AudioContext + dos osciladores binaurales |
| Boosts service worker | `...\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\service_worker.js` | 265 503 | `6bf560b2493706d2c27e80d05b868a62859a2283bcc89d0c5c4292be4f550c0d` | carga `themes/<id>/manifest.json` y audio de `air.operacdn.com` |
| Boosts índice de temas | `...\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\themes\themes.json` | 278 | `66a6d8afc4e796e498525e08bcdb9882dcdb93de7cff5d2dce549f9229788832` | array con 12 IDs de tema (§Anexo A) |
| Take a Break manifest | `PROBE\Default\Extensions\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1\manifest.json` | 1 936 | `52e6ce35dce8a3fd7b8586b4abdd0779bf869b9f613a9b92fd5d10975e84d905` | `name/description: Take a Break`, `version: 0.21` (idéntico hash en `0.21_0`) |
| Take a Break UI bundle | `...\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1\index.js` | 7 151 166 | `5355bf04935bda0779627a60db56a23b415cdf450da7282ecc9f6cf7b8b9c5ec` | ejercicios, i18n de 44 locales, recordatorios |
| Take a Break popup | `...\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1\popup.js` | 2 199 080 | `955e9647a6d990b2227a244e40a3ae2e9d9c7db88f54fc5cf45a7205ac889fae` | recordatorio emergente |
| Take a Break service worker | `...\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1\service_worker.js` | 101 032 | `1f3408126b48f45f5c7869d93d081f56d658e4da28fe886bf420896bb2236d15` | alarmas y mensajería |
| Opera AI manifest | `PROBE\Default\Extensions\jifbgnmbgbdiedhdecealmlgmekpagde\9.85_0\manifest.json` | 3 738 | `98be9dd08ffcc28cf4374eaabcf219c903f0b9480b2cb88952f3eb9667219029` | `name/description: Opera AI`, `version: 9.85` |
| Opera AI service worker | `...\jifbgnmbgbdiedhdecealmlgmekpagde\9.85_0\service_worker.js` | 1 422 780 | `dda773d9a34e4540fb41b7b8a83b3e7762d36da07e9e49f078e43f741a4ff9e9` | — |
| Rich Hints Agent manifest | `PROBE\Default\Extensions\enegjkbbakeegngfapepobipndnebkdk\1.5.3_0\manifest.json` | 1 375 | `af87b77811c8fff1275d1f31c25ff01cf2370c9e2ac59d0a8ec40a3710c2d15a` | `name: Rich Hints Agent`, `version: 1.5.3` |
| Rich Hints main | `...\enegjkbbakeegngfapepobipndnebkdk\1.5.3_0\main.js` | 47 623 | `ebd34c6ba9af2862116caa330c24fad5f849037857d665903624dab4e99b9306` | — |
| Cadenas en-US | `RESEA\strings\en-US.txt` | 530 669 | `6070a4d0f64407d8ff66956df7b665cdf681fadb458c3b8fb3b453ef183d288b` | 11 323 entradas, ids 101–61504 |
| Cadenas es | `RESEA\strings\es.txt` | 626 286 | `9736018ba0dc9e32cacefab265f5fa32662ea78d45aca723a669a83ebcb67991` | 11 188 entradas |
| Cadenas ja | `RESEA\strings\ja.txt` | 745 315 | `3f4b401736ef6bce9dd8ebc80a7198dcc8cad01ba4e7aab9e7908e507535d929` | 11 005 entradas |
| Volcado CDP | `RESEA\logs\cdp-initial.json` | 124 919 | `498456231ca1304c1b2d5f4fac61f0b32b08d5bd4c0e02ee40487e9d69c5051d` | 5 objetivos (§1.5) |

Otros archivos relevantes del instalador (existentes en disco, no hasheados aquí): `INST\opera_elf.dll` (2 743 752), `INST\opera_gx_splash.exe` (3 268 040, nombre observado aunque el producto sea Air), `INST\notification_helper.exe` (2 861 000), `INST\installer_helper_64.exe` (650 696), `INST\assistant_package` (4 279 208), `INST\opera_100_percent.pak` (2 628 051), `INST\opera_125_percent.pak` (2 497 509), `INST\opera_150_percent.pak` (2 748 160), `INST\opera_200_percent.pak` (3 909 087), `INST\opera_250_percent.pak` (3 944 971), `INST\opera.exe.sig` y `INST\opera_browser.dll.sig` (1 471 bytes cada uno). [O listado de disco]

### 1.3 Motor Chromium y equivalente Edge WebView2

**Observado en `INST\opera_browser.dll` (búsqueda de bytes):**

| Offset aprox. | Bytes ASCII observados |
|---|---|
| 259 785 680 | `159.0.8154.108` (cadena aislada; cerca de `-64`, `-devel`) |
| 264 128 996 | `Edg/159.0.8154.108` |
| 264 129 026 | `e/159.0.8154.108Chrome/159.0.815Edg/159.0.8154.108` |
| 264 129 060 | `"Microsoft Edge";v="`, `Chrome/159.0.8154.108`, `"Google Chrome";v="`, `, "Chromium";v="`, `, "Not_A Brand";v="24";` |

**Confirmaciones cruzadas:**

- `PROBE\Default\Preferences` → `extensions.last_opera_version = "159.0.8154.108"`; `PROBE\Default\Preferences` → `extensions.pinned_extensions = ["dbekdmnaopdgflfbkodfbackiiggdlhb","mlgoafdnenppocminhopgjkicnieaodp","jifbgnmbgbdiedhdecealmlgmekpagde"]`. [O]
- `PROBE\Default\Secure Preferences` → `extensions.opsettings.<id>.last_loaded_browser_version = "159.0.8154.108"` (p. ej. `jifbgnmbgbdiedhdecealmlgmekpagde`, `bcibcaaakpeekhbnddgnajbmjdcemfkf`). [O]
- `C:\Users\DAMSRIS NIBAL\AppData\Roaming\Opera Software\Opera Air Stable\Default\Preferences` → `extensions.last_opera_version = "159.0.8154.108"`. [O]

**Inferencia:** [I] Opera Air 142.0.6098.64 está construido sobre Chromium **159.0.8154.108** (el número de producto de Opera, 142, no coincide con el número mayor de Chromium). No se encontró nota de versión oficial de Opera que lo confirme, por lo que la base exacta queda como inferencia reforzada por tres fuentes independientes.

**WebView2 / Edge en esta máquina (observado):**

| Componente | Versión | Fuente |
|---|---|---|
| Microsoft Edge WebView2 Runtime | `159.0.4402.78` | Registro `HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}` → `pv=159.0.4402.78`, `name=WebView2 Runtime de Microsoft Edge` |
| Directorios de runtime | `159.0.4402.55`, `159.0.4402.78` | `C:\Program Files (x86)\Microsoft\EdgeWebView\Application` |
| Microsoft Edge | `159.0.4402.78` | `C:\Program Files (x86)\Microsoft\Edge\Application\159.0.4402.78` |

[I] Misma rama mayor de Chromium (159) que Opera Air, pero build distinto: Opera compila su propio Chromium (`159.0.8154.108`) mientras KAZE usa el runtime WebView2 del sistema (`159.0.4402.78`). La diferencia de build implica que KAZE no hereda los parches de producto de Opera ni sus APIs privadas (`zenPrivate`, `operaBrowserPrivate`, etc.).

**KAZE (contexto):** `KAZE\Cargo.toml` declara `name = "kaze"`, `version = "0.1.0"`, `edition = "2021"`, `rust-version = "1.92"`, `description = "KAZE — a lightweight, glass-calm browser for Windows, built in Rust."`, dependencias `tao = "0.38.0"`, `webview2-com = "0.39.1"`, `windows = "0.62"`, y `assets/native/WebView2Loader.dll` (160 880 bytes) se incluye embebido (`src/engine.rs`, `const WEBVIEW2_LOADER: &[u8] = include_bytes!("../assets/native/WebView2Loader.dll");`). [O]

### 1.4 Extensiones integradas y de componente

#### Extensiones instaladas en el perfil temporal `PROBE\Default\Extensions`

| ID | Nombre | Versión | Autor | Permisos destacados (del `manifest.json`) | Notas |
|---|---|---|---|---|---|
| `mlgoafdnenppocminhopgjkicnieaodp` | **Boosts** (`Opera Air Boosts`) | 2.5 | Opera Norway AS | `autoupdatePrivate`, `browserSidebarPrivate`, `feedbackPopupPrivate`, `offscreen`, `settingsPrivate`, `statsPrivate`, `storage`, `tabs`, `operaBrowserPrivate`, `zenPrivate` | `sidebar_action.default_panel: index.html`; `action.default_popup: compact.html`; `background.service_worker: service_worker.js`; `update_url: https://extension-updates.opera.com/api/omaha/update/`; 13 071 783 bytes, 118 archivos [O] |
| `dbekdmnaopdgflfbkodfbackiiggdlhb` | **Take a Break** | 0.21 | Opera Norway AS | `storage`, `tabs`, `zenPrivate`, `alarms`, `unlimitedStorage`, `settingsPrivate`, `statsPrivate`, `feedbackPopupPrivate`, `tabsPrivate`, `operaBrowserPrivate`, `power`, `zenPrivateZenBreak` | `sidebar_action.default_panel: index.html`; CSP `script-src 'self' 'wasm-unsafe-eval'`; 32 726 463 bytes, 24 archivos en `0.21_1` (33 108 264 bytes, 26 archivos en `0.21_0`) [O] |
| `jifbgnmbgbdiedhdecealmlgmekpagde` | **Opera AI** | 9.85 | Opera Norway AS | 42 permisos, entre ellos `localModelsPrivate`, `webAiPrivate`, `shodanPrivate`, `shodanKeyPrivate`, `localMCPPrivate`, `browserOperatorPrivate`, `browserSplitViewPrivate`, `operaAccountPrivate`, `userSubscriptionsPrivate`, `cdpActionsHandlerPrivate`, `aiBlocklistPrivate`, `sidePanel`, `offscreen`, `debugger`, `scripting`, `history`, `bookmarks` | `sidebar_action.default_title: "Aria"`, `default_panel: aria.html`, `panel_width: 604`, `minimum_panel_width: 604`, `maximum_panel_width: 755`; `side_panel.default_path: aria.html`; `auth_token_scopes: "user:read shodan:aria subscriptions nestore:browser"`; content script `spotify_frame_interceptor.js` sobre `https://open.spotify.com/*`; `opera_handled_cdp_actions: ["chat"]`; 14 098 160 bytes, 307 archivos [O] |
| `enegjkbbakeegngfapepobipndnebkdk` | **Rich Hints Agent** | 1.5.3 | Opera Software AS | `boosterPrivate`, `cashbackPrivate`, `browserSidebarPrivate`, `downloads`, `history`, `limitersPrivate`, `management`, `operaBrowserPrivate`, `powerSavePrivate`, `richHintsAgentPrivate`, `settingsPrivate`, `speeddialPrivate`, `storage`, `tabs`, `tabGroups`, `uiTrackerPrivate`, `vpnProPrivate`, `windows`, `alarms`, `scripting` | `main.js` registra variables como `adblocker_enabled` y un `AiHistoryCollector`; 51 005 bytes, 4 archivos [O] |

#### Extensión de componente “Air Intro” (en el instalador)

- Ruta: `INST\resources\zen_intro_extension\manifest.json` → `"name": "Air Intro"`, `"description": "Air Intro"`, `"version": "0.14.4"`, `"manifest_version": 3`, author/developer `Opera Norway AS`.
- Permisos: `palette`, `storage`, `tabs`, `browserSidebarPrivate`, `adblockerPrivate`, `addonsPrivate`, `contentFilterPrivate`, `defaultBrowserPrivate`, `importPrivate`, `introductionPrivate`, `operaIdentityPrivate`, `settingsPrivate`, `wallpapersPrivate`, `statsPrivate`, `operaBrowserPrivate`, `zenPrivate`. [O]
- Archivos: `index.html`/`index.js` (1 440 029 bytes), `upgraded.html`/`upgraded.js` (718 183 bytes), `408.js`, `622.js`, `527.js`, `908.js`, `extension-logo.png`, fuentes `.ttf` (2), imágenes.
- `upgraded.js` contiene textos de bienvenida/actualización de Opera Air que mencionan a **Inara**, el gato del navegador: `upgrade.section2.tileRight.title` = `A purrfect companion`; `upgrade.section2.tileRight.description` = `Your browser’s playful cat has been named Inara by the Air community. Use Breaks and Boosts to see Inara more often.` (cadena en inglés dentro del bundle). [O]

#### Extensiones de componente registradas en `PROBE\Default\Secure Preferences` → `extensions.opsettings`

Hay 25 entradas (registradas en el perfil de pruebas). Las de nombre y ruta visibles:

| ID | Nombre | Ruta declarada |
|---|---|---|
| `bcibcaaakpeekhbnddgnajbmjdcemfkf` | Opera Addons Portal | `INST\resources\addons_portal_app` |
| `bgpmiljelfnilfcfmoppijdkmccbccel` | **Stormcrow** (adblocker) | `INST\resources\adblocker` |
| `cbnpimmlikdmfccbjhbjlmonkehnlofh` | User CSS | `INST\resources\user_styles` |
| `cgloclgndbkhmjcaddholfcgghcgmmig` | Opera Welcome Page | `INST\resources\welcome_page_app` |
| `dbekdmnaopdgflfbkodfbackiiggdlhb` | Take a Break | `dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_0` |
| `dhenbdnfbgdadlbojchhimlmjlpcfpee` | Auth Helper | `INST\resources\auth_helper` |
| `dlkeifdhkecgglmjpdeiccjpcmhagffp` | Air Intro | `INST\resources\zen_intro_extension` |
| `ebongfbmlegepmkkdjlnlmdcmckedlal` | Opera Touch Background | `INST\resources\opera_touch_background` |
| `enegjkbbakeegngfapepobipndnebkdk` | Rich Hints Agent | `enegjkbbakeegngfapepobipndnebkdk\1.5.3_0` |
| `ffeocbomcpokpmjkkloomhnflpjmkjpi` | Default mod | `INST\resources\default_mod` |
| `gemikcofekbgchaopjcbkbejolnkehgk` | **Eye Support** | `INST\resources\eye_support` |
| `hhckidpbkbmoeejbddojbdgidalionif` | Video handler | `INST\resources\video_handler` |
| `jifbgnmbgbdiedhdecealmlgmekpagde` | Opera AI | `jifbgnmbgbdiedhdecealmlgmekpagde\9.85_0` |
| `knohfebhibeknbfioecpdmdkjkjdnjnl` | Marcadores | `INST\resources\bookmark_popup` |
| `lcmpcbiknifdfieonipkoebfppegdmpp` | Cashback Page | `INST\resources\cashback_page_app` |
| `llpiooofdeacaeccmkfmcolhpggemicb` | Opera Pinboard | `INST\resources\pinboard_app` |
| `mfglbjdihkhhnimlecioccjbjiepicip` | Opera Sync Auth Flow | `INST\resources\sync_auth_flow_private_app` |
| `mhjfbmdgcfjbbpaeojofohoefgiehjai` | Chromium PDF Viewer | `INST\resources\pdf` |
| `mjahececmjlmafhbafbbopnfgkigfdgc` | gx.store | `INST\resources\gx_store` |
| `mlgoafdnenppocminhopgjkicnieaodp` | Boosts | `mlgoafdnenppocminhopgjkicnieaodp\2.5_0` |
| `nmeeibajhbcldcphgjpmailfheoikbjn` | Help Opera Page | `INST\resources\help_opera_page_app` |
| `obhaigpnhcioanniiaepcgkdilopflbb` | Background worker | `INST\resources\background_worker` |
| `odndjkngipngdmdlfodecoelobjbidna` | Opera In-App Notification Portal | `INST\resources\hints_portal_app` |
| `onigllbobbpllnfcjanphobocbkcdghh` | Discord Notifications | `INST\resources\discord_notifications` |
| `pebomakhlodngdfjibemmpmbjgkcmboh` | Opera vpn pro page | `INST\resources\opera_vpn_product_app` |

[O] `PROBE\Default\Secure Preferences` → `extensions.opsettings`. Nota: en el disco de esta instalación, `INST\resources` solo contiene la carpeta `zen_intro_extension` además de iconos/JSON; el resto de rutas `resources\...` no existen como carpetas sueltas (probablemente se empaquetan/sirven desde los recursos del navegador). [O listado de disco; I sobre el empaquetado]

### 1.5 Objetivos CDP observados (`cdp-initial.json` y `targets-*.json`)

`RESEA\logs\cdp-initial.json` contiene 5 objetivos (capturados con Opera Air en español):

| # | target | URL | Título | Scripts destacados |
|---|---|---|---|---|
| 0 | `page` | `chrome://sidebar-setup/` | `Sidebar Setup` | `chrome://resources/js/load_time_data.js`, `chrome://sidebar-setup/strings.m.js`, `chrome://op-resources/js/css_flags.js`, `chrome://sidebar-setup/main.js` |
| 1 | `page` | `chrome://startpage/` | `Speed Dial` | `chrome://resources/js/load_time_data.js`, `chrome://startpage/strings.m.js`, `chrome://op-resources/js/css_flags.js`, `chrome://op-resources/bundles/libs_colors.js`, `chrome://op-resources/prototypes/fetch.js`, `chrome://startpage/main.js`, `chrome://startpage/createjs.js` |
| 2 | `page` | `chrome://startpageshared/` | `Acceso rápido` | (sin scripts; `html` de 235 bytes) |
| 3 | `other` | `chrome://address-bar-dropdown/` | `Address Bar Dropdown` | `load_time_data.js`, `address-bar-dropdown/strings.m.js`, `address-bar-dropdown/main.js`, `css_flags.js` |
| 4 | `background_page` | `chrome-extension://obhaigpnhcioanniiaepcgkdilopflbb/background_worker.html` | (vacío) | 30 scripts de `op-resources` y `background_worker` (`bookmarks_message_handler.js`, `startpage_message_handler.js`, `alarms_message_handler.js`, `background_color.js`, `cookie_consent_v1.js`, `background_worker.js`, `bookmark_api.js`, `image_manager`, `murmurhash3_32.js`, etc.) |

- Los archivos `targets-home.json`, `targets-boosts.json`, `targets-break.json`, `targets-air.json`, `targets-menu.json` listan además los service workers `chrome-extension://bgpmiljelfnilfcfmoppijdkmccbccel/service-worker.js` (Stormcrow/adblocker) y `chrome-extension://ebongfbmlegepmkkdjlnlmdcmckedlal/worker.js` (Opera Touch Background). [O; mapeo de IDs a nombres desde `opsettings`]
- `chrome://sidebar-setup/` en `cdp-initial.json` tiene 32 botones; el texto visible (500 caracteres) se transcribe en §3.2. [O]

### 1.6 Perfil real y perfil temporal: hechos de producto (sin datos personales)

Del perfil real `C:\Users\DAMSRIS NIBAL\AppData\Roaming\Opera Software\Opera Air Stable\Default\Preferences` solo se registraron hechos de producto [O]:
- `ui.dark_skin = false`, `ui.browser.sidebar.visible_proxy = 1`
- `wallpapers = {"source": 0}`
- `opera_addons_loader_installed_extensions`: las 3 extensiones (`Take a Break`, `Opera AI`, `Boosts`) a `true`
- `extensions.pinned_extensions`: los 3 IDs anteriores; `extensions.last_opera_version = "159.0.8154.108"`
- `vpn_pro.blacklisted = false`, `vpn_pro.migrated_to_v4 = true`

Del perfil temporal `PROBE\Default\Preferences` [O]:
- `extensions.sidebar = ["dbekdmnaopdgflfbkodfbackiiggdlhb","jifbgnmbgbdiedhdecealmlgmekpagde","mlgoafdnenppocminhopgjkicnieaodp"]`
- `ui.browser.sidebar.item_prefs` incluye los nombres internos: `Activity`, `Bluesky`, `Bookmarks`, `ChatGpt`, `ContextMenu`, `Discord`, `Downloads`, `DumpingNotes`, `FacebookMessenger`, `History`, `Instagram`, `OperaTouch`, `Pinboards`, `Player`, `Separator`, `Settings`, `Slack`, `SpeedDial`, `Telegram`, `TikTok`, `Twitter`, `Whatsapp`, `Workspace_0`…`Workspace_24`, los IDs de las 3 extensiones y `visibility`.
- `kitty = {"times_shown": 1}` (contador de Inara); `player_service = {"id": "home"}`; `startpage = {"background_color": "#a3a58c", "font_color": "black", ...}`.
- `PROBE\Default\Secure Preferences` → `extensions.opsettings` (25 entradas, §1.4), `adblocker = {"lists": {}, "whitelist_initialized": true, "whitelist_version": 7}`.

`PROBE` contiene además: `Default\Extensions` (4 IDs), `adblocker_data\*.easylist` (6 listas), `adblocker_rules.json` (6 624 368 bytes, contenido ofuscado/base64 con prefijo `// `), `siteprefs.json` (18 501 bytes, prefijo `*SPO*`), `default_partner_content.json` (148 025 bytes, prefijo `// `), `browser.js` (14 837 bytes, binario `*SPO*`), `Local State` (4 304 bytes), `Opera-spare.pma` (4 194 304 bytes), `themes_backup` (vacío), `extensions_crx_cache\metadata.json` (13 bytes), `component_crx_cache` (3 archivos), `Default\wallpapers_cache` (vacío), `es-ES-3-0.bdic` (785 066 bytes, diccionario de corrección ortográfica Hunspell de español). [O]

## 2. Metodología y evidencia

### 2.1 Fuentes consultadas

1. **Cadenas de localización extraídas de `.pak`:** `RESEA\strings\en-US.txt`, `es.txt`, `ja.txt` (formato `id<TAB>texto`). Comprobado que los textos existen también en `INST\localization\en-US.pak` y `es.pak` (búsqueda de bytes: `Soundscapes` ×3, `Take a Break` ×5 en en-US.pak; `Soporte visual` ×1 en es.pak).
2. **DOM y texto capturados por CDP:** `RESEA\logs\cdp-initial.json` (5 objetivos; `html` truncado a 40 000 caracteres por objetivo; `text`, `scripts`, `buttons`, `links`).
3. **Listas de objetivos:** `RESEA\logs\targets-{home,boosts,break,air,menu}.json`.
4. **Capturas:** `RESEA\screenshots\*.png` (inspección visual directa y medición de píxeles con Pillow 12.2.0). Se distinguen las capturas válidas de Opera Air y las que no lo son (§7).
5. **Perfil temporal `PROBE`:** manifests y bundles de las 4 extensiones, `themes\themes.json`, `themes\*\manifest.json` (12), `themes\000_media\media.json`, `soundscapes\data\**`, diccionarios i18next embebidos en `index.js`, `Preferences`/`Secure Preferences` (solo hechos de producto).
6. **Instalación `INST`:** `installation_status.json`, `installer_prefs.json`, `opera.exe` y `opera_browser.dll` (VersionInfo de PowerShell, SHA-256, búsqueda de cadenas ASCII en bytes), `localization\*.pak`, `resources\zen_intro_extension`.
7. **REA MCP:** `tools.rea.open_binary`, `tools.rea.inspect_artifact`, `tools.rea.binary_overview` (falló), `tools.rea.search_strings` (falló), `tools.rea.close_binary` (§2.3).
8. **Web oficial:** `https://www.opera.com/air` (§6).

### 2.2 Técnica

- La mayoría de los diccionarios i18next de las extensiones no están en `_locales/*/messages.json`, sino embebidos como llamadas `VAR=JSON.parse('…')` dentro de `index.js`; se extrajeron con un parser propio en Python (temporal, en `%TEMP%\opencode\`) que respeta los escapes `\'` y `\\`, y se asociaron a cada locale mediante la tabla `resources:{…}` de i18next (p. ej. Boosts: 41 locales con 240 claves cada uno; Take a Break: 44 locales con 289–290 claves).
- Las duraciones de Take a Break se calcularon sumando los campos `duration` (segundos) de los `segments` y aplicando las `sequence` (ciclos tipo `["5.6.7", 13]` = 13 repeticiones de los segmentos 5, 6 y 7).
- Los colores se midieron sobre las capturas con Pillow (mediana y media por región); son valores aproximados de píxel, sujetos a compresión/antialiasing.
- No se ha ejecutado ningún binario de Opera Air en este pase ni se ha interceptado tráfico.

### 2.3 Resultados de REA y limitaciones de proveedor

Se abrieron tres binarios con `tools.rea.open_binary` (todos PE; SHA-256 coincide con `Get-FileHash`):

- `C:\Users\DAMSRIS NIBAL\Downloads\OperaAirSetup.exe` → `format: pe`, `kind: executable`, `architecture: x86`, `sha256: 6b1e37499a514ef5938bf01de68a9634b87f584cb682aa39cbdde5c5901a0730`.
- `C:\Users\DAMSRIS NIBAL\AppData\Local\Programs\Opera Air\142.0.6098.64\opera.exe` → `format: pe`, `kind: executable`, `architecture: x86_64`, `sha256: a2a2dbc6f72205c318eb6021d156ad3f20dd5340d238846d51f6e6a24c8e01d6`.
- `C:\Users\DAMSRIS NIBAL\AppData\Local\Programs\Opera Air\142.0.6098.64\opera_browser.dll` → `format: pe`, `kind: executable`, `architecture: x86_64`, `sha256: 1ed55747ee975bc2c90eeb226249454e47d0e9be191768c177812bd70ed09af3`.

**Evidence IDs devueltos por `tools.rea.inspect_artifact` (operation `inspect_analysis_view`, parent operation `inspect_artifact`, provider `rea-analysis-view` v1, authority `shipped-artifact`, confidence `derived`):**

| Objetivo | evidence_id | Datos asociados |
|---|---|---|
| `OperaAirSetup.exe` | `ev_b2aab7e742885c4ecc0571e1d5a3827d7798671383e0e58af95402988476fda6` | `inspection_id: ai_cb91c1bbafaaae3ab8fc3047e333f080038c885f3077d118eb1f9a1216c5c4ab`; manifest `agm_6a9e423cba453200d9d664174f5fb377cf950ca706583a1463c8e75a95a255dd`; root artifact `art_d544ca79b23369b656e4e0103c9286e60f6dc4286de7c796b2ae9b64ac700a32`; inventory evidence `ev_72e192ab647953cfb1478a19d44cd4b0f2dad2a7f18876c2cf94262db2b2a6e3` |
| `OperaAirSetup.exe` (vista resumen previa) | `ev_ad47a7735bd7e4360e04d61a52efd5b9d261c87f4d195ddee470a202362f11f2` | parent evidence `ev_828e21d3df06421bfde0e896a920e7bcac23a03d9e0536d86622545df5348dc4`; view digest `2a85e217dbf8699591bd48be917e6b69252deff4fe135c5b33ee81c5492c6948` |
| `opera.exe` | `ev_b5d58b936f8ef3a63b2c3cbbbec1b170478c00341aa4000f23259b6ec6b63ea6` | — |
| `opera_browser.dll` | `ev_8ed81ec45b5cfde0c0f080c56eca7059842f9a8a76e54bca79c7998c3b460c00` | — |

**Operaciones REA que fallaron (declaradas como limitación):**

- `tools.rea.binary_overview` y `tools.rea.search_strings` → `provider_unavailable` (`operation: search_strings` / `read_binary_inventory_summary`, `requested_provider_id: "auto"`). Motivos devueltos por el servidor:
  - `ghidra`: `not_configured` («Set GHIDRA_INSTALL_DIR to an extracted Ghidra 12.1.x release directory»).
  - `hopper`: `unsupported_host` («Hopper integration is not supported on win32»).
  - `ida`: `not_configured` («Set REA_IDA_MCP_CONFIG to an upstream IDA MCP JSON registration; see docs/ida-provider.md»).
  - `kuna`: `not_configured` («Set REA_KUNA_COMMAND to the absolute path of a caller-supplied kuna executable»); además `target_format_unsupported` («REA verified the Kuna provider on ELF and thin Mach-O images; pe is not admitted yet»).
- Consecuencia: no se obtuvieron descompilado, imports, exports, secciones, recursos PE ni cadenas tipadas vía REA. Las lecturas binarias complementarias se hicieron con PowerShell (`Get-FileHash`, `VersionInfo`) y búsqueda de bytes con Python, que se citan como [O] con ruta y offset.
- Se llamó a `tools.rea.close_binary({})` al terminar (resultado `{"result":null}`).

### 2.4 Estados y huecos

Al final del documento (§7) se listan las limitaciones y preguntas abiertas. En cada afirmación del inventario se indica [O], [I] o [?].

## 3. Inventario de funciones

> Nota sobre las cadenas: `en-US.txt`, `es.txt` y `ja.txt` provienen de los `.pak` de Opera Air 142.0.6098.64 (mismo espacio de IDs que comparten Opera One/GX/Air). Algunas cadenas del rango 42000–56000 son de Opera One/GX (p. ej. `#50033` Boosts convive con `#50223` Yandex Zen o `#50547` GX.games). Se han seleccionado las que tienen relación directa o contextual con Air y se indica el ID para verificación.

### 3.1 Navegación base

| Función | Evidencia observada [O] | Detalle / estado |
|---|---|---|
| **Pestañas** | `STR-EN #42075` `New tab`; `#48157` `New &tab`; `#42078` `New tab in island`; `#48160` `Ne&w tab in tab island`; `#42102` `Duplicate tab`; `#42117` `Close all duplicate tabs`; `#42032` `Close tab`; `#42074` `Reopen last closed tab or window`; `#50215` `Reopen last closed tab`; `#42053` `Cycle backward through tabs`; `#42086` `Cycle forward through tabs`; `#42090`-`#42099` `Switch to first…last tab`; `#48162` `&Search tabs`; `#52562`-`#52564` `Search tabs text box` / `Search tabs window` / `No matching results in your open tabs`; `#52576` `Search Tabs now searches $1 of open pages`; `#52577` `both title and content`; `#48292` `Show tab previews`; `#48293` `Show underline on tabs playing audio or recording`; `#48287` `Show emojis in tab tooltip`; `#48288` `Show tabs from the same domain in tab tooltip`; `#48291` `Show enhanced tab tooltips`; `#48285` `Enable tab scrolling when many tabs are open`; `#53956` `Automatically show tab scroll buttons when needed`; `#48228` `Restore all tabs`; `#48261` `Disable tab bar's top spacing when browser window is maximized`; `#48166` `{NUM_TABS, plural, =1 {Tab Island - 1 Tab} other {Tab Island - # Tabs}}` | También `#48303` `Warn on closing window with multiple tabs`, `#48304` `Warn on quitting Opera with multiple tabs open`, `#48302` `Automatically close tabs used to open external applications`. `chrome://startpageshared/` se titula `Acceso rápido` en español y `chrome://startpage/` `Speed Dial` en inglés. |
| **Pestaña privada / incógnito** | `STR-EN #42055` `New private window`; `#51294` `Open in new &private window`; `#55465` `New pr&ivate window`; `#55471`-`#55474` `Open link / Open in new / Open selected in new / Open all in new private window`; `#23596` `New Incognito Tab`; `#23599` `You’ve gone Incognito`; `#23600`/`#23602` texto de privacidad Incognito; `#23589` `Open page in a new Incognito window (Ctrl-Shift-N)`; `#45724` `Opera Incognito`; `#45265`/`#45266` `{=1 {Incognito} other {# open Incognito windows}}`. | Además existe modo **Private** con textos propios: `#51954` `You are in private mode`, `#51956`, `#51957` `Directly after closing the private window Opera will <b>remove</b>:`, `#51969` `Private mode only hides your browsing activity from others using Opera on this device.`, `#55475` `Private browsing`, `#55476` `As soon as you close all private windows, all the information connected with them will be erased.`, `#55479` `Private downloads`, `#51999` `Private`, `#51715`-`#51720`, `#55463` `$1 (Private)`. También hay **ventanas aisladas**: `#23623`-`#23637` (`Open a new Isolated window…`, `Close all Incognito windows…`), `#53767`-`#53776` (`Your Isolated window won't reopen`, `Sites you visit aren't saved in Isolated`, `Close Isolated`), y **Guest tabs (BETA)**: `#50894` `Guest tabs`, `#50895` `Guest tabs (BETA)`, `#50896` descripción (almacenamiento temporal separado de cookies/datos, se borra al cerrar la última pestaña invitado), `#50898` `guest`, `#50899` `Guest tab`. |
| **Ventanas** | `STR-EN #42047` `New window`; `#48161` `&New window`; `#42052` `Close window`; `#42055` `New private window`; `#42052` `Close window`; `#48303`/`#48304` avisos al cerrar. | La barra de título de las capturas (`01-launch.png`) muestra controles mínimos: minimizar, maximizar, cerrar (a la derecha), pill de pestaña activa y botón `+` de nueva pestaña a la izquierda. |
| **Barra de direcciones** | `chrome://address-bar-dropdown/` (target `other`, título `Address Bar Dropdown`, `cdp-initial.json`): HTML con `div#root > #mini-menu.MiniMenu_miniMenu__vnerh`, botón `span[title="Envíanos tu opinión"][data-type="feedback"]` e icono `chrome://op-resources/images/babe/feedback.svg`; el elemento raíz es `<html data-zen="" class="zen transparent-bg light-wallpaper" data-theme="light" data-theme-env="" data-light-wallpaper="">`. [O] | Cadenas: `#50186` `Enhanced address bar`; `#50187` `Show cities related address bar suggestions`; `#50188` `Show Promoted Suggestions`; `#50192` `Recent searches`; `#50194`-`#50201` (`Disable suggestions before typing`, `Enable suggestions before typing`, `Show recent searches`, `Show recently closed`, `Show top sites`, `Address bar search suggestions`, `Show suggestions before typing`, `Search instead for $1`); `#48266` `Show full URL in combined search and address bar`; `#42050` `Focus address bar`; `#42058` `Focus main menu button`; `#42070` `Paste and go`. La captura `01-launch.png` muestra el campo redondeado con texto `about:blank`; `02-startpage.png` muestra el placeholder `Escribir búsqueda o dirección web`. |
| **Búsqueda** | `STR-EN #46375` `Default Search Engine (DSE)`; `#46376`/`#46377` `Search engine`/`Default search engine`; `#46379`-`#46382` gestionar buscadores y atajos de sitio; `#46400`/`#46413` uso de atajos en la barra de direcciones; `#46405`/`#46409` editar/eliminar buscador; `#25985`-`#26007` diálogo de elección de buscador de Chromium; `#48286` `Search pop-up`; `#48327` `Enable the search pop-up when selecting text`; `#50004` `Powered by`; `#50339` `Search Engine on Start Page`; `#50340` `Yandex`; `#50341` `Google`; `#53957`-`#53960` `Search with Opera` (bandeja del sistema y atajo). | En la captura `02-startpage.png` el buscador de la página de inicio muestra el icono `G` (Google) y el texto `Buscar en la web`. |
| **Historial** | `STR-EN #23315` `History`; `#23316` `Show full history`; `#50216` `Open full History view`; `#50217` `Reopen recently closed tabs`; `#50218` `Use new history panel in sidebar`; `#22802` `Search history`; `#23258` `Delete all from history`; `#23259` `Delete from history`; `#23303` `Remove from history`; `#48860` `Opera history`. | En la página `chrome://sidebar-setup/` aparece `Historial` con icono de flecha externa (`↗`). |
| **Marcadores** | `STR-EN #23826` `Bookmarks`; `#42068` `Add to bookmarks`; `#42059` `Manage bookmarks`; `#42087` `Show bookmarks bar`; `#48549` `Manage your bookmarks`; `#48558` `Search bookmarks`; `#48569` `Import bookmarks`; `#48574` `Export bookmarks`; `#48565`/`#48584`/`#48588`/`#48591` mover a papelera / vaciar papelera / deshacer; `#50202` `All Bookmarks`; `#50212` `Import your bookmarks`; `#55321` `Add to Speed &Dial`; `#55322` `Remove from Speed &Dial`; `#55361`/`#55362` guardar pestañas en carpeta de la barra de marcadores. | En `chrome://sidebar-setup/` (texto CDP) aparece `Marcadores` con `↗`; `03-relaunch.png` muestra `Marcadores` en «Herramientas de Opera». |
| **Descargas** | `STR-EN #42039` `Downloads`; `#48225` `&Downloads`; `#49354`-`#49365` (categorías y estados: `All`, `Completed`, `Documents`, `Music`, `Archives`, `Others`, `Permanently delete the file "$1"?`, `All downloads`, `Downloaded to`, `No downloaded files`, `Download Interrupted`, etc.); `#51056` `Search downloads`; `#51068` `Clear downloads`; `#53267`/`#53268` `Recent Downloads`/`Show all downloads`; `#48357` `Download location:`; `#55479` `Private downloads`. | `03-relaunch.png` muestra `Descargas` en la barra de herramientas de Opera. |
| **Extensiones** | `STR-EN #421` `Extensions`; `#45152` `Search extensions`; `#45187` `My extensions`; `#42081` `Show extensions bar`; `#50858` `Sidebar Extensions`; `#45158` `$1 extensions`; `#45163` `Not allowed to use extensions`; `#53337` aviso de extensiones/temas de fuentes desconocidas; `#55409` `Add to Opera`; `#55406` bloqueo por lista negra; manifiestos con `update_url: https://extension-updates.opera.com/api/omaha/update/`. | En `chrome://sidebar-setup/` (texto CDP) aparece `Extensiones` y la sección `Extensiones de la barra lateral` con botón `Añadir extensión`. Las 4 extensiones de `PROBE` son extensiones empaquetadas de Opera; también hay soporte de Chrome Web Store en cadenas (`#45139`, `#45221`). |
| **Lector / imprimir** | `STR-EN #23713` `Reader Mode`; `#53126` `Exit Reader Mode`; `#53127` `Enter Reader Mode`; `#42104` `Distill page`; `#24466` `Print`; `#42044` `Print without preview`; `#26662` `&Print…`; `#48224` `P&rint.`; `#42026` `Save page`; `#42027` `Save page as PDF`; `#48172` `Save &as.`; `#48173` `Save as PDF.`; `#51521`-`#51570` diálogo de vista previa de impresión (`Print preview dialog`, `Print on both sides`, `Print as image`, etc.); `#55448` `Opera does not include the PDF viewer which is required for print preview to function.` | [O] cadenas; no se probó el lector ni la impresión en ejecución (no hay captura). |
| **Zoom** | `STR-EN #42054` `Reset zoom to 100%`; `#42056` `Zoom in by 100%`; `#42065` `Zoom out by 100%`; `#48178` `Zoom`; `#48181` `Reset zoom`; `#52081` `Zoom indicator`; `#52082` `Zoom: $1%`; `#52171` `Reset to default zoom level`; `#53517`/`#53518` `Zoom In`/`Zoom Out`; `#24471`-`#24473` `Zoom level`/`Zoom in`/`Zoom out`. | KAZE tiene `zoom-chip` en `ui/index.html` y `default_zoom` en `src/state.rs`. |
| **Atajos** | `STR-EN #42007` `Advanced shortcuts`; `#42008` `Basic shortcuts`; `#42010` `Messengers shortcuts`; `#42011` `Social Media shortcuts`; `#42012` `Special features shortcuts`; `#42013` `Workspaces shortcuts`; `#42014` `AI Services shortcuts`; `#42015` `Google Services shortcuts`; `#42129` `Air extensions shortcuts`; `#42130` `Open Notes`; `#42131` `Open Boosts extension`; `#42132` `Open Soundscapes extension`; `#42133` `Open Take a Break extension`; `#48346` `Configure shortcuts`; `#46385` `Shortcuts for features and extensions`; `#48400` `Shortcuts`. | Lista de comandos atajables en `STR-EN #42016`–`#42135` (p. ej. `#42018` Panic Button, `#42066` Send current page to My Flow, `#42067` Send to my devices, `#42080` Save tab to pinboard, `#42082` Snapshot, `#42083` Screenshot, `#42084` Show sidebar, `#42089` Show task manager, `#42119` Open Player in sidebar, `#42120` Open My Flow in sidebar, `#42128` Cycle in the most recently used theme configurations). Atajos de extensiones observados en bundles: Boosts `Ctrl + B` / `⌘ + B` (`zenmod.compactPlayer.shortcut.win/mac`); Take a Break `Ctrl + K` / `⌘ + K` (`compact.shortcut.windows/mac`). |

### 3.2 Interfaz

#### 3.2.1 Speed Dial / Acceso rápido

- **Observado [O]:** `chrome://startpage/` (título `Speed Dial`) y `chrome://startpageshared/` (título `Acceso rápido` en es-ES; `body` con `--theme-text-color: white; --theme-shadow-color: transparent`). La captura `02-startpage.png` muestra:
  - pestañas `Acceso rápido` (activa) y `Speed Dial`, botón `+`;
  - barra de direcciones con placeholder `Escribir búsqueda o dirección web`;
  - página de inicio con fondo acuarela y, en el centro, una píldora de búsqueda con icono `G` (`Buscar en la web`) y botón circular `+`;
  - debajo, una píldora de alta rápida con input `Escribe la dirección a añadir al acceso rápido` (borde verde) y botón `Añadir` deshabilitado;
  - rail lateral izquierdo con 4 iconos circulares (flor/Air, sliders, pluma, `⋯`);
  - gato Inara en la esquina inferior derecha (ver §3.3.7).
- **Cadenas [O]:** `#42073` `Speed Dial`; `#50174` `Speed dials`; `#50371` `Use bigger Speed Dial tiles`; `#50379` `Speed Dial effect`; `#50380` `Show Speed Dial names`; `#50382` `Show Weather`; `#50383` `Show News`; `#55332` `Hide Speed Dial`; `#55333` `Hide "Add a site" button`; `#55334` `Hide search box`; `#55335` `Automatically adjust the maximum number of columns`; `#55336` `Adjust Speed Dial animations for slower hardware`; `#55349` `Other Speed Dials`; `#55350` borrado de carpeta de dispositivo; `#55359`/`#55360`/`#55367`/`#55368` guardar pestañas como carpeta de Speed Dial; `#55385` `Press to open Speed Dial`; `#55401` `Go to Speed Dial`; `#55410` `Type address to add to your Speed Dial`; `#55412` `Add to Speed Dial`; `#48027` `Show Speed Dial suggestions`; `#48028` `Receive promotional Speed Dials, bookmarks and campaigns`.
- **HTML observado:** `<html data-zen="" class="zen light-wallpaper" data-light-wallpaper="" data-theme="light" data-dark-skin="false" data-wallpaper-light-for-quotes="false" data-theme-env="">`; CSS de `SpeedDialButton_outer__7XF5U`: `backdrop-filter: blur(4px)`, `background: var(--air-surface-low)`, `border-radius: 9999px`, `height/min/max-width: 56px`, sombra `inset 0 0 0 1px var(--air-border-low), 0 1px 3px rgb(17 17 17 / 0.12), 0 1px 2px -1px rgb(17 17 17 / 0.12)`, icono interior `48px` con `background-color: #ffffff` y `border-radius: 999px`. [O `RESEA\logs\cdp-initial.json`, objetivo `chrome://startpage/`]

#### 3.2.2 Favoritos / marcadores

Mismo conjunto que «Marcadores» en §3.1 (`#23826`, `#48549`, `#48558`, `#48569`, `#48574`, `#55321`/`#55322`). El icono de estrella aparece en la barra de direcciones de las capturas.

#### 3.2.3 Barra lateral configurable

- **Página:** `chrome://sidebar-setup/` (título `Sidebar Setup`). Texto completo capturado en `RESEA\logs\cdp-initial.json` (500 caracteres), transcrito literalmente por ser corto y ser la evidencia principal de la UI:
  > Tableros
  > Funciones de concentración
  > Notas
  > icon
  > Servicios de AI
  > ChatGPT
  > Messengers
  > Facebook Messenger
  > WhatsApp
  > Discord
  > Ver más
  > icon
  > Redes sociales
  > Instagram
  > TikTok
  > X
  > Ver más
  > icon
  > Funciones especiales
  > Reproductor
  > icon
  > Herramientas de Opera
  > Acceso rápido
  > ↗
  > icon
  > Marcadores
  > ↗
  > Historial
  > ↗
  > Descargas
  > ↗
  > Extensiones
  > ↗
  > icon
  > Configuración
  > ↗
  > icon
  > Extensiones de la barra lateral
  > Añadir extensión
  > Configuración
  > Ver barra lateral
  > Ocultar automáticamente la barra lateral
  > Activar las notificaciones para Messengers
- **Capturas:** `03-relaunch.png` muestra el panel abierto (~380 px de ancho, de x≈48 a x≈427 en 1366×768) con cabecera `Configuración de la barra lateral` y tres iconos a la izquierda (menú `⋮`, recargar, pin), secciones separadas por líneas finas y casillas; `11-break.png` muestra el menú contextual del icono `⋯` del rail: `Ocultar Notas`, `Administrar funciones de concentración…`, `Ocultar barra lateral`, `Ocultar automáticamente la barra lateral`, `Configuración de la barra lateral…`; `11-menu.png` muestra el tooltip `Configuración de la barra lateral`.
- **Cadenas [O]:** `#48533` `Sidebar`; `#48534` `Sidebar elements`; `#48535` `Manage sidebar`; `#48536` `Customize the elements in sidebar:`; `#48537` `Enable notification badges for messengers`; `#48539` `Automatically hide sidebar`; `#50494` `Autohide sidebar`; `#50821` `Sidebar Settings`; `#50822` `Custom site panels`; `#50824` `Add custom site panel`; `#50825` `Use site in panel`; `#50827` `Limit of custom sites reached`; `#50828`-`#50832` solicitud de más mensajería; `#50847` `Messengers`; `#50853` `Special Features`; `#50856` `Opera Tools`; `#50858` `Sidebar Extensions`; `#50859` `Other apps`; `#50868` `Open in panel`; `#50869` `Automatically hide the sidebar in Settings`; `#50873` `Reenable the sidebar in Settings`; `#50875` `Enable notifications for messengers`; `#52369`-`#52395` (`Sidebar settings`, `Options menu`, `Hide panel`, `Sidebar setup`, `Manage AI tools…`, `Manage Google Services…`, `Manage messengers…`, `Manage social media…`, `Manage Opera tools…`, `Manage workspaces…`, `Manage special features…`, `Manage extensions…`, `Add or remove sidebar site-panels…`, `Manage focus features…`, `Hide $1`, `Edit $1…`, `Move $1 to toolbar`, `Sidebar setup…`); `#52416` `Browser sidebar`; `#52417` `Browser sidebar content view overlay window`; `#52425`/`#52426` `Browser sidebar widget`/`popup`; `#52376` `Hide panel`; `#52377` `panel`.
- **Modelo de datos del sidebar (perfil `PROBE`) [O]:** `ui.browser.sidebar.item_prefs` con los ítems listados en §1.6; `extensions.sidebar` con el orden de las 3 extensiones.
- **Extensión Air Intro:** su botón de acción y sus permisos `browserSidebarPrivate` indican que el onboarding también gestiona la barra lateral. [O manifest; I uso]

#### 3.2.4 Temas / wallpapers

- **Cadenas [O]:** `#46719` `Themes`; `#48253` `Theme & Wallpaper`; `#45820` `Theme`; `#48284` `Enable dark theme`; `#50342` `Go to theme editor`; `#50343` `Just a heads-up that this theme and several others feature background music, keyboard and browser sounds!`; `#50549` `Background music`; `#50550` `Keyboard sounds`; `#50348`-`#50368` (`Wallpapers`, `Show wallpaper`, `Wallpaper`, `Recent wallpaper`, `Selected wallpaper`, `Show previous/next wallpapers`, `All wallpapers`, `Recent wallpapers`, `Daily Wallpapers`, `Add wallpaper`, `Get more wallpapers`, `Get wallpapers`); `#50360` `Daily`; `#50361` `This feature rotates your wallpaper every day.`; `#48525` `Add your wallpaper`; `#50670` `Enable wallpapers`; `#50672` `Remove wallpaper`; `#50673` `Pick a wallpaper file`; `#50674` `Wallpaper image`; `#50675` `Wallpaper archive`; `#50598` `Live Wallpapers`; `#50610` `Live Wallpaper`; `#50611` `Live Wallpaper is disabled due to lack of hardware acceleration`; `#48236` `Get wallpapers`; `#50491` `Quickly adjust your browser’s theme, wallpaper, Speed Dial tile size, turn on ad blocker and more…`.
- **Capturas:** `02-startpage.png`, `03-relaunch.png`, `11-break.png`, `11-menu.png` muestran el mismo wallpaper acuarela crema/verde salvia y tema claro.
- **Perfil:** `wallpapers = {"source": 0}`; `ui.dark_skin = false`; la startpage expone `data-dark-skin="false"` y `data-wallpaper-light-for-quotes="false"`. [O]

#### 3.2.5 Modo oscuro

- `#48284` `Enable dark theme`; `#48283` `Force dark mode on pages`; `#46713` `Force dark pages`; `#46714` `Force a dark color scheme on sites`; `#42028` `Force dark page`; `#50388` `Enable dark theme on any page when Opera is in dark mode. This feature is experimental and may not work correctly on all websites.` [O]
- `opera_browser.dll` incluye el nombre de feature `airForceDarkPagesSettingsFeatureName`. [O]

#### 3.2.6 Split screen (pantalla dividida)

- `STR-EN #48851` `Exit Split Screen`; `#49827` `Split Screen with $1 tabs`; `#53623` `Add tab to split screen`; `#53624` `Create split screen`; `#53625` `Exit split screen`; `#53626`-`#53629` `Grid layout`, `Horizontal layout`, `Vertical layout`; `#53645` `Drop tab here to split screen`; `#53646` `Split screen view`; `#53647` `Show split screen context menu`; `#53649` `Split screen menu`; `#53650` `Split screen domain chips`; `#53651` `Split screen drop target popup`; `#53652` `Swap pages in split screen`; `#48214`-`#48220` (`Side By Side Resize Handle`, `Open in split view`, `Reverse views`, `Switch to horizontal layout`, `Switch to vertical layout`, `Close this view`, `Seperate views` [sic]). [O]

#### 3.2.7 Workspaces (Tableros en es-ES)

- `STR-EN #42013` `Workspaces shortcuts`; `#48341` `Enable Workspaces`; `#50833` `Workspaces`; `#50835` `Edit workspace`; `#50836` `Create workspace`; `#50845` `Cannot hide active workspace`; `#50846` `Cannot hide this workspace`; `#50877` `Remove this workspace`; `#50878`/`#50879` confirmación de borrado; `#50881`/`#50882` desactivar; `#50887`-`#50889` ocultar; `#52387` `Manage workspaces…`; `#53004` `Workspace $1`; `#55481`/`#55482` `Open in &workspace`/`Open all in &workspace`; `#51984`-`#51990` relación con Cashback (ver §3.5); `#50617` `Use other Workspaces`; `#47297` `Synced tabs and workspaces are visible on Tabs page (accessible from sidebar)`. [O]
- En español se traduce como `Tableros` (`STR-ES #48341` «Activar Tableros», `#50833` «Tableros»; aparece en `cdp-initial.json` y en `03-relaunch.png`).

#### 3.2.8 Tab islands (islas de pestañas)

- `STR-EN #48160` `Ne&w tab in tab island`; `#48166` `{NUM_TABS, plural, =1 {Tab Island - 1 Tab} other {Tab Island - # Tabs}}`; `#48817` `Reopen last closed tab island`; `#48823` `Tab island`; `#48825` `Tab Island $1`; `#48838` `Create tab island`; `#48839` `Move out from tab island`; `#48840` `Create tab in Tab Island`; `#48841` `Tab island handle`; `#48850` `Close Tab Island · $1 Tabs`; `#48852` `Close tab island`; `#48897` `Tab island name editor`; `#48898` `Clear tab island name`; `#48899` `Tab island name`; `#49826` `Tab Island with $1 tabs`; `#49833` `Reopen as a tab island`; `#50370` `Automatically create tab islands`. [O]

#### 3.2.9 Pinboards

- `STR-EN #47298` `Pinboards`; `#42080` `Save tab to pinboard`; `#52494` `Add to Pinboards`; `#52622` `Enable Pinboards`; `#55354`-`#55356` `Send image/link/text to Pinboards`; `#55357`/`#55358` `tab to Pinboards`/`tabs to Pinboards`; `#21565` `Pinboard`; `#21566` `Unsynchronized Pinboard`. [O]
- Componente de navegador: `PROBE` `opsettings.llpiooofdeacaeccmkfmcolhpggemicb` → nombre `Opera Pinboard`, ruta `INST\resources\pinboard_app`, permisos `bookmarks`, `bookmarkManagerPrivate`, `history`, `tabs`, `browserSidebarPrivate`, `operaBrowserPrivate`, `operaResourcesPrivate`, `statsPrivate`, `palette`, `feedbackPopupPrivate`, `pinboardPrivate`. [O]

#### 3.2.10 Snapshot

- `STR-EN #42082` `Snapshot`; `#42083` `Screenshot`; `#48544` `Show Snapshot in toolbar`; `#48545` `Show Opera Account button`; `#48603` `Try new Snapshot tool`; `#52439` `Capture part of a website and edit it right in the browser when sidebar is pinned.`; `#52440` `Take snapshots and add reactions`; `#52441` `Snapshot hint`; `#52492` `Edit snapshot`; `#52501` `Capture visible page`; `#52502` `Capture full page`; `#52504` `Send snapshot`; `#52505` `Capture`; `#52506` `Crop to snap`; `#52507` `Plug in camera to make selfie`; `#52508` `Press space or click camera button to take selfie.`; `#52509`-`#52513` ventanas/vistas de edición; `#52516` `Image copied to clipboard`; `#52519`-`#52527` herramientas (`Arrow`, `Blur`, `Crop`, `Meme`, `Pencil`, `Selfie`, `Sticker`, `Text`); `#52536` `Take snapshots without using PrtScn.`; `#52537` `Add reactions and edit`; `#52538` `Type something…`; `#52539`-`#52545` generador de memes; `#52496`-`#52499` (`Snap minimize`, `Snap maximize`, `Snap restore`, `Snap close`); `#52500` `Copy and close`. [O]
- Editor de capturas: `#53505`-`#53536` (`Selection Tool`, `Crop Tool`, `Text Tool`, `Ellipse Tool`, `Rectangle Tool`, `Line Tool`, `Arrow Tool`, `Brush Tool`, `Emoji Tool`, `Highlighter Tool`, `Zoom In`/`Zoom Out`, `Confirm Crop`, `Cancel Crop`, `Download Image`, `Copy to Clipboard`, `Screenshot Image Editor`, `Clear Canvas`, `Align left/center/right`, `No shadow`/`Small shadow`/`Large shadow`, `Default font`, `Monospace font`, `Italic font`, `Outline font`). [O]

#### 3.2.11 Panel lateral (side panel)

- `STR-EN #53669` `AI`; `#53670` `AI Chat Panel`; `#53671`-`#53678` (`We are working on this function. Stay tuned!`, `AI is unavailable in Private Mode`, `Ask AI`, `Enable Opera AI, which is integrated directly into your browser and powered by top industry models.`, `AI button in the toolbar`, `Access AI chat right from the toolbar.`, `Neon Chat`, `From Question to Answer`, `From Prompt to Action`). [O]
- La extensión **Opera AI** define `side_panel.default_path: aria.html` y `sidebar_action.default_panel: aria.html` con título `Aria` y ancho 604–755 px. [O]
- En la barra lateral de `chrome://sidebar-setup/` hay categorías para servicios de AI, mensajería y redes sociales (ChatGPT, Facebook Messenger, WhatsApp, Discord, Instagram, TikTok, X, …). [O texto CDP]

#### 3.2.12 Apariencia Zen/Air

- Las páginas internas llevan `data-zen` y clase `zen`; `03-relaunch.png` y CSS observado usan `html[data-zen]` para un tema específico (`--air-*`, `--bg-invert-medium`, `--border-low`, `--surface-high`, `--fg-high`, `--backdrop-backdrop-blur-high`, `--air-modal-border-radius`, `--color-air-green-400`).
- Hojas de estilo cargadas por `chrome://sidebar-setup/`: `chrome://op-resources/styleguide/global.css`, `chrome://sidebar-setup/theme.css`, `chrome://sidebar-setup/colors.css`, `chrome://op-resources/styleguide/zen_theme.css`, `chrome://sidebar-setup/zen-ds.css`. [O HTML CDP]
- `opera_browser.dll` contiene los nombres de feature `airBreakFeatureName`, `airBoostFeatureName`, `airSoundscapesFeatureName`, `airForceDarkPagesSettingsFeatureName`, `earlyBirdZenEyeSupportFeatureName`, `zenBreakFeatureName`, y la descripción de flag `Soundscapes` = `Enables Soundscapes instead of the default Boosts UI.` y `Eye support` = `Provides a set of additional filters to modify the appearance of web pages.` [O]
- El código nativo incluye la ruta fuente `..\opera\desktop\browser\kitty\usage_points_kitty_flow.cc` y cadenas `KittyWelcomeFlow`, `BrowserUsagePoints`, `Zen Boost usage time`, `Take a Break usage time`, `Browser usage time`, `Required minutes of continuous listening of Boost for extra points`, `Zen Boost seconds per one point`, `Take a Break seconds per one point`, `Browser usage seconds per one point` → [O] existe un sistema de puntos de uso que combina tiempo de navegador, Zen Boost y Take a Break; [I] está ligado a la mascota Inara («kitty»), que se muestra según esos puntos y el contador `kitty.times_shown` del perfil.

### 3.3 Funciones Air

#### 3.3.1 Boosts (extensión `Boosts` 2.5)

**Manifiesto [O]** (`PROBE\Default\Extensions\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\manifest.json`): `name: "Boosts"`, `description: "Opera Air Boosts"`, `version: "2.5"`, `author: "Opera Norway AS"`, `manifest_version: 3`, `sidebar_action.default_panel: "index.html"`, `action.default_popup: "compact.html"`, `background.service_worker: "service_worker.js"`, `update_url: "https://extension-updates.opera.com/api/omaha/update/"`, `externally_connectable.ids: ["mchcgpoacfgcfeidgjhokjgiblhhpcgn","dbekdmnaopdgflfbkodfbackiiggdlhb","mhdcgookbjgghdfmpafecfakaadiieoa"]`.

**Estructura de datos observada [O]:**
- `themes/themes.json` contiene 12 IDs de tema; cada `themes/<id>/manifest.json` tiene las claves `title`, `info`, `description`, `descriptionShort`, `cover`, `timer`, `defaultTimer`, `settings` (y `latest: true` solo en `021_flow_state`). Los títulos/descripciones son claves i18n (`zenmod.<nombre>.title`, etc.) resueltas por los diccionarios embebidos de 41 locales (p. ej. `en-US`, `en-GB`, `es`, `es-419`, `ja`).
- Cada tema define 3 ajustes:
  - `binaurals`: 40 opciones (`binaurals_1hz` … `binaurals_40hz`), `defaultVolume: 0.1`.
  - `music`: 64 opciones en 10 temas; 9 en `020_night_focus` y `021_flow_state`; `defaultVolume: 0.5`.
  - `sounds`: 13 opciones (`sounds_birds_in_woods`, …, `sounds_soothing_fireplace_crackling`); `defaultVolume: 0.4`.
- `themes/000_media/media.json` declara 3 grupos: `binaurals` (40 pistas con `config: {baseFrequency: 120, binauralDifference: N}` para N=1..40), `music` (164 pistas `.ogg`/`.mp3`), `sounds` (13 pistas `.mp3`).
- **Síntesis binaural [O]** (`offscreen_player.js`, offsets ~1 142 761–1 145 000): `AudioContext` en documento offscreen; `leftOscillator` y `rightOscillator` (`createOscillator()`), dos `StereoPanner` con `pan = -1` (izquierda) y `pan = +1` (derecha), conectados a un `GainNode` (`createGain()`). `setConfig({baseFrequency, binauralDifference})` fija `left = baseFrequency - binauralDifference/2` y `right = baseFrequency + binauralDifference/2` con `setTargetAtTime`. Con `baseFrequency = 120`: el oído izquierdo recibe 119.5–100 Hz y el derecho 120.5–140 Hz para diferencias 1–40 Hz.
- **Etiquetas de bandas [O]** (`binaurals_<N>hz.title`, diccionario en-US):
  - Delta 1–3 Hz (claves `binaurals_1hz.title`…`binaurals_3hz.title`)
  - Theta 4–7 Hz (claves `binaurals_4hz.title`…`binaurals_7hz.title`)
  - Alpha 8–12 Hz (`binaurals_8hz.title` = `Alpha 8 Hz`, …, `Alpha 12 Hz`)
  - Beta 13–30 Hz
  - Gamma 31–40 Hz
- **Descarga de medios [O]:** `service_worker.js` → plantilla literal `https://air.operacdn.com/zen_boost/${e}/${n.track}` (función `Nr`; `e` = tipo de medio, `n.track` = archivo de `media.json`). Telemetría vía Sentry relay `sentry-relay.opera-api.com` (DSN visible en el bundle; no se reproduce).
- **Reproducción y controles [O]:** `zenmod.player.control.binaurals` (`Binaural volume`), `zenmod.player.control.music` (`Music volume`), `zenmod.player.control.sounds` (`Ambient volume`); `zenmod.compactPlayer.title` (`Explore Boosts`), `zenmod.compactPlayer.subtitle`, atajo `Ctrl + B` / `⌘ + B`; `zenmod.index.subtitle` (`Reset your mental state`), filtros `zenmod.index.filters.focus/relax/work` (`Focus`/`Relax`/`Work`), `zenmod.recentlyPlayed` (`Recent`), `zenmod.index.useDefault` (`Use Default`), `zenmod.index.resetAllChanges` (`Reset All Changes`), `zenmod.settings.title` (`Boost Settings`), `zenmod.settings.description` (`Configure your boost settings`), `zenmod.settings.duration` (`Duration`), `zenmod.setting.binaurals.title` (`Binaural beats`), `zenmod.setting.music.title` (`Music Track`), `zenmod.setting.sounds.title` (`Ambient Sound`), `boost.latestBadge` (`New!`), `boost.modifiedBadge` (`Modified`), `boost.hint` (`Boost modified. Original intent may not apply.`), `boosts.title` (`Boosts`).
- **Temporizador [O]:** `timer`/`defaultTimer` = `30` (minutos) o `Infinity` (`zenmod.infinity` = `∞`); en código, `t>=105 ? 105 : t` y `s = t > 90 ? "infinite" : t` (máximo 105 min; por encima de 90 min pasa a infinito), duración en segundos = `60 * L` si no es infinito.
- **Aviso inicial [O]:** `welcomePopup.sectionTitle` = `Before You Start`; `welcomePopup.sectionContent` = `We recommend using headphones for an enhanced and more immersive Boost experience`; botones `welcomePopup.cancel` (`Cancel`) y `zenmod.welcomePopup.gotIt` (`Got it`).
- **Compartir Boost [O]:** claves `shareBoost.section.title` (`Feel good? Share this boost:`), `shareBoost.popover.title` (`Like this Boost?`), `shareBoost.popover.description` (`Copy the link and share it with someone.`), `shareBoost.button.copy` (`Copy`), `shareBoost.button.copied` (`Copied`), `shareBoost.popover.button.copy` (`Copy link`). El código define `features: {shareBoost: false, qaDebug: false}` → la función está desactivada por defecto en este build.
- **Enlace con el navegador [O]:** `opera_browser.dll` contiene los nombres de feature `airBoostFeatureName`, `airSoundscapesFeatureName`, `zenBreakFeatureName`, `zenKittyTitle`, `zenKittyShow`, `zenKittyAutohide`, `zenQuickAccessBoostsEnabled`, `zenQuickAccessBreakEnabled`, `startPageQuickAccessBoostsEnabled`, `startPageQuickAccessBreakEnabled`, `zenQuickAccessBoostsButtonLabel`, `zenQuickAccessBreakButtonLabel`, `zenQuickAccessHideForToday`, `zenQuickAccessMoveToBin`.

**Los 12 temas de Boosts (nombres y títulos; Anexo A con tabla completa):** `001_dream_recall` (Dream Recall), `002_deep_relaxation` (Deep Relaxation), `005_calm_focus` (Calm Focus), `006_stress_relief` (Stress Relief), `007_positive_mood` (Positive Mood), `009_energized_focus` (Energized Focus), `010_mental_clarity` (Mental Clarity), `011_motivation_boost` (Motivation Boost), `012_analytical_focus` (Analytical Focus), `015_peak_focus` (Peak Focus), `020_night_focus` (Night Focus), `021_flow_state` (Flow State).

**Tipos de sonido [O]:** 3 capas combinables — binaurales (40), música (64 por tema; 164 pistas en `media.json`) y sonidos ambientales (13):
`Birds in Woods`, `Calm Sea Waves`, `Dawn Blackbirds at Countryside`, `Earl Spring Humming Forest`, `Falling and Melting Snow Under Roof`, `Rain on Fall Countryside Yard`, `Slow Burning Campfire`, `Sunday Morning Spring Village Birds`, `Vinyl Record Crackling`, `Wind and Ice Rain in Winter Woods`, `Winter Rain in Oak Forest`, `Woodlarks in Countryside Ambience`, `Soothing Fireplace Crackling` (claves `sounds_*`).

#### 3.3.2 Soundscapes (extensión `Boosts` 2.5)

- Descripción nativa del flag [O]: `Soundscapes` — `Enables Soundscapes instead of the default Boosts UI.` (`opera_browser.dll`).
- Cadenas [O]: `#42132` `Open Soundscapes extension`; `#50035` `Soundscapes`; `#52346` `Soundscapes ($1)`; `soundscapes.category.focus` (`Focus`), `soundscapes.category.relax` (`Relax`), `soundscapes.category.work` (`Work`), `soundscapes.category.ambience` (`Ambience`); `soundscapes.tooltip.repeatTrack` (`Repeat track`), `soundscapes.tooltip.soundSettings` (`Sound Settings`), `soundscapes.tooltip.timer` (`Timer`); `soundscapes.volumeSettings.binaural` (`Binaural beats volume`), `soundscapes.volumeSettings.music` (`Music volume`), `soundscapes.volumeSettings.binauralCopy` (`Adding binaural beat to the music will intensify your experience`); `soundscapes.latestBadge` (`New`); `soundscape.error.playback` (`Track currently unavailable. Try again later.`), `soundscape.error.settings` (`Could not save changes. Please try again.`).
- `themes/000_media` y `Boosts\2.5_0\soundscapes\data\<categoría>\<slug>\cover.jpg` (+ `cover_dark.jpg`). El `index.js` declara las categorías y los 25 soundscapes (con títulos, binaural por defecto y lista de pistas) — tabla en el Anexo B.
- 25 soundscapes, 100 pistas: los 11 de `ambience` son bucles de una sola pista (`durationMs: 0`, `defaultLoop: true`); los 14 restantes son listas de 4–10 pistas con duración en ms (p. ej. `flow_state`: 9 pistas; `hyperfocus`: 5; `peak_focus`: 10).
- `defaultSoundscapeBinaural` es `binaurals_<N>hz` en los 14 soundscapes musicales y un objeto `{baseFrequency, binauralDifference}` en los 11 de ambiente (p. ej. `birds`: 101/2; `fireplace`: 205/10; `jungle`: 220/40; `spring_forest`: 208/16; `winter_birdsong`: 107/2).

#### 3.3.3 Take a Break (extensión `Take a Break` 0.21)

Resumen; el detalle de prácticas, patrones y duraciones está en §3.4.

- `STR-EN #42133` `Open Take a Break extension`; `#50036` `Take a Break`; `#50346` `Show "Take a Break" shortcut`; `#52344` `Take a Break ($1)`; `#52347` `Take a Break sidebar popup`; `#50892` `Focus Features` / `STR-ES` `Funciones de concentración`; `#52391` `Manage focus features…`.
- Manifiesto [O]: `name: "Take a Break"`, `version: "0.21"`, `sidebar_action.default_panel: index.html`, permisos `zenPrivate`, `zenPrivateZenBreak`, `alarms`, `power`, `tabs`, `tabsPrivate`, `unlimitedStorage`, `storage`, `settingsPrivate`, `statsPrivate`, `feedbackPopupPrivate`, `operaBrowserPrivate`; CSP `script-src 'self' 'wasm-unsafe-eval'`.
- 4 tipos de ejercicio: `menu.breathing` (`Breathing`/`Respiración`), `menu.meditation` (`Meditation`/`Meditación`), `menu.fullbodyscan` (`Full Body Scan`/`Exploración completa del cuerpo`), `menu.neck-exercise` (`Neck Exercise`/`Ejercicio de Cuello`); subtítulos en `menu.*.subtitle` (p. ej. `menu.breathing.subtitle` = `Helps reduce stress and blood pressure.`).

#### 3.3.4 Head Cleanse

- **No encontrado** en los artefactos de Opera Air 142.0.6098.64 analizados:
  - 0 coincidencias de `Cleanse`/`cleansing`/`Head Cleanse` en `en-US.txt`, `es.txt`, `ja.txt` [O búsqueda de subcadenas];
  - 0 coincidencias en los `.pak` de localización, `opera.pak`, `opera_browser.dll`, `opera.exe`, `OperaAirSetup.exe` [O búsqueda de bytes];
  - 0 coincidencias en todos los archivos `.json/.js/.html/.css` de `PROBE\Default\Extensions` [O].
- [I] «Head Cleanse» no es un nombre de función interna de esta versión de Opera Air; podría ser un nombre divulgativo, una función de otra versión o una denominación de terceros. **[?]** origen exacto del nombre.
- KAZE sí implementa una función propia llamada `Head Cleanse` (ver §4 y §5).

#### 3.3.5 Modo enfoque / Funciones de concentración

- `STR-EN #50892` `Focus Features` (`STR-ES` `Funciones de concentración`); `#52391` `Manage focus features…`; en `chrome://sidebar-setup/` la sección `Funciones de concentración` contiene `Notas` (marcada en `03-relaunch.png`) y en `Funciones especiales` aparece `Reproductor`. [O texto CDP y captura]
- `PROBE` `ui.browser.sidebar.item_prefs` incluye `DumpingNotes` y `Player`. [O]
- [I] En Opera Air, «Focus Features» agrupa las herramientas de concentración (Notas, Reproductor y las extensiones Air Boosts/Take a Break/Soundscapes que se gestionan desde la barra lateral). No se observó una página de «modo enfoque» separada con ese nombre. **[?]** etiquetas exactas de todas las opciones de `Manage focus features…` (el diálogo no se capturó).

#### 3.3.6 Eye Support (Soporte visual)

- Descripción y controles [O, `STR-EN`]:
  - `#46717` `Eye Support` (`STR-ES` `Soporte visual`; `STR-JA` `目に優しいモード`); `#46718` `Adjust screen brightness and color filters to reduce eye strain`; `#50408` `Enable Eye Support`; `#50409` `Customize display settings for comfort`; `#46724` `Allows you to adjust display settings for comfort and productivity.`
  - Brillo `#46725` `Brightness`; Contraste `#46726` `Contrast`; `#46727` `Blue Light reduction`; `#46728` `Color:`; `#46729` `Select a color mode for a soothing visual experience.`
  - Modos de color: `#46731` `Inverted` (`#46739` `Opposite colors for spotting color issues in editing.`), `#46732` `Vibrant` (`#46737` `Bright colors for gaming, movies, and dynamic visuals.`), `#46733` `Soothing` (`#46735` `A calming tint for relaxation and reduced eye strain.`), `#46734` `Monochrome` (`#46738` `Black-and-white for low light and reading before sleep.`); `#46736` `Soft colors for mornings, evenings, and sensitive eyes.`
  - `#46719` `Themes`; `#46721` `Preview`; `#46722` `Gives you an immediate, visual summary of all the configurations and settings you have applied.`; `#46723` `Light:`
- `opera_browser.dll`: feature `earlyBirdZenEyeSupportFeatureName`; descripción `Eye support` — `Provides a set of additional filters to modify the appearance of web pages.` [O]
- Componente de navegador [O `opsettings`]: ID `gemikcofekbgchaopjcbkbejolnkehgk`, nombre `Eye Support`, ruta `INST\resources\eye_support`, permisos `activeTab`, `settingsPrivate`, `storage`, `tabs`, `scripting`, `offscreen`, `operaBrowserPrivate`, `shadersPrivate`.
- La captura `20-kaze-proto.png` (pantalla `Escribe tu PIN`) no tiene relación demostrada con Eye Support ni con Opera Air (§7).

#### 3.3.7 Inara (gato) y puntos de uso

- `STR-EN #53873` `Kitty context menu popup`; `#53874` `Cat Settings`; `#53875` `Show Inara`; `#53876` `Autohide Inara`; `#53877` `Inara context menu button`; `#53878` `Show context menu`. [O]
- `INST\resources\zen_intro_extension\upgraded.js` (`upgrade.section2.tileRight.title` = `A purrfect companion`; `upgrade.section2.tileRight.description` = `Your browser’s playful cat has been named Inara by the Air community. Use Breaks and Boosts to see Inara more often.`) menciona que el gato de Opera Air recibió el nombre **Inara** de la comunidad de Air y que se muestra usando Breaks y Boosts. [O]
- `opera_browser.dll`: `zenKittyTitle`, `zenKittyShow`, `zenKittyAutohide` (cadenas de preferencias) y `..\opera\desktop\browser\kitty\usage_points_kitty_flow.cc` con cadenas de puntos (`BrowserUsagePoints`, `Zen Boost usage time`, `Take a Break usage time`, `Required minutes of continuous listening of Boost for extra points`, …). [O]
- Captura: gato blanco con gorro rojo en la esquina inferior derecha de `02-startpage.png` y `11-boosts.png`. [O]

#### 3.3.8 Otros elementos Air/GX presentes en cadenas

- **Volume Booster:** `#46760` `Volume Booster`; `#46761` `Show Volume Booster`; `#46762` `Boosting above 100% may reduce quality or impact speakers/hearing. Adjust carefully.` [O]
- **Música/sonidos de tema:** `#50343`, `#50549` `Background music`, `#50550` `Keyboard sounds`, `#52290` `Sounds`, `#52301` `Browser sounds`, `#52173`-`#52175` (`Music muted automatically`, `Mute music`, `Unmute music`). [O]
- **Lucid mode:** `#48403`, `#48553`/`#48554`, `#48318` `Sharpen images on all sites`, `#48319` `Sharpen videos on all sites`. [O]
- **Video pop out / Picture in Picture:** `#48359`-`#48366` (`Video pop out`, `Automatically pop out videos when possible`, `Enable video pop out`, `Detach video`, `Show pop out button on videos`, `Make pop out transparent`), `#48208`-`#48211` (`Toggle video to play or pause`, `Next track`, `Previous track`, `Enter picture-in-picture automatically…`). [O]
- **Panic Button:** `#42018`, `#50560`, `#50563`. [O]
- **Paste Protect / Hijack Protection / Injection Protection:** `#53587`-`#53597`. [O]

### 3.4 Take a Break: prácticas, patrones y duraciones

#### 3.4.1 Localización y estructura

- **`_locales/es*/messages.json`: no existe** en la extensión `Take a Break` 0.21 (`PROBE\Default\Extensions\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1`): no hay carpeta `_locales` en ninguna de las 4 extensiones de `PROBE\Default\Extensions`. [O]
- En su lugar, `index.js`/`popup.js`/`compact.js` incluyen diccionarios i18next como `VAR=JSON.parse('…')` para **44 locales** (`bg`, `bn`, `ca`, `cs`, `da`, `de`, `el`, `en-GB`, `en-US`, `es-419`, `es-ES`, `fi`, `fr`, `hi`, `hr`, `hu`, `id`, `it`, `ja`, `ko`, `lt`, `lv`, `ms`, `nb`, `nl`, `pl`, `pt`, `pt-PT`, `pt-BR`, `ro`, `ru`, `sk`, `sr`, `sr-Latin`, `sv`, `sw`, `ta`, `te`, `th`, `tl`, `tr`, `uk`, `vi`, `zh-CN`, `zh-TW`), `fallbackLng: "en-GB"`. `en-US` y `en-GB` tienen 290 claves; `es-ES` y `es-419` tienen 289 (falta `popup.hour`, «hr»). [O parser Python sobre los bundles]
- Archivos de la extensión (0.21_1): `index.html`, `index.js`, `popup.html`, `popup.js`, `compact.html`, `compact.js`, `service_worker.js`, `icons/logo.{png,svg}`, `images/body.png` (820 932 bytes), `images/face.png` (693 421), `src/assets/images/breathing.png`, `full-body-scan.png`, `meditation.png`, `mediapipe/wasm/vision_wasm_internal.js` y `.wasm` (9 423 986 bytes), `vision_wasm_nosimd_internal.js` y `.wasm` (9 294 247 bytes), `models/face.glb` (957 156 bytes). [O]
- **Audio y modelo remotos [O]:** `index.js` define `Yt="https://air.operacdn.com"`, `Zt="${Yt}/zen_break/audios"`, `Jt="${Yt}/zen_break/mediapipe/face_landmarker.task"`, `Qt="en"`; los archivos de voz son `breathing/v2/${lang}_${voice}_${file}.mp3`, `meditation/v2/...`, `neck-exercise/v2/...`. [O]
- **Idiomas de voz [O]:** `nn=["en","pl","de","pt"]` (si el idioma de UI no está, usa `en`); voces: id 1 `Emma` (femenina), id 2 `Alex` (masculina) (`voiceTypes_1`, `voiceTypes_2`; `fD` mapea 1→female, 2→male). [O]
- **Valores por defecto [O]:** `tracksSettings: {sounds:{volume:.3}, speaker:{volume:.6}, music:{volume:.3}}`; `exercisesSettings`: `meditation` → `sound: sounds_dawn_blackbirds_at_countryside`, `music: music_harmonic_twilight`; `breathing` → `sound: sounds_calm_sea_waves`, `music: music_whispering_aurora`; `neck` → `sound: sounds_woodlarks_in_countryside_ambience`, `music: music_astral_calm`; `bodyScan` → `sound: sounds_soothing_fireplace_crackling`, `music: music_velvet_soundscapes`; `voiceSettings: {voiceId:1, voiceLanguage: <UI>}`; `subtitlesSettings: {size:"20px", subtitlesLocale: <UI> || "en-GB"}`; `exerciseIntro: true`.

#### 3.4.2 Respiración (4 variantes, IDs 0–3)

Segmentos base: `preintro` 8 s, `intro` 14 s, `outro` 19 s, `return` 7–8 s. Ciclos: `5` = inhalar (`breathe_in`), `6` = mantener (`hold`), `7` = exhalar (`breathe_out`).

| ID | Título EN / ES | Patrón | Ciclos | Cálculo | Total | Min (ceil) |
|---|---|---|---|---:|---:|---:|
| 0 | Destress / Antiestrés | inhala 4 s · exhala 6 s | 9 | 8+14+9×(4+6)+19+7 | 138 s | 3 min (2,30 min) |
| 1 | Refresh / Refrescar | inhala 4 s · mantén 3 s · exhala 4 s | 13 | 8+14+13×(4+3+4)+19+8 | 192 s | 4 min (3,20 min) |
| 2 | Box / Caja | inhala 4 · mantén 4 · exhala 4 · mantén 4 | 12 | 8+14+12×(4+4+4+4)+19+7 | 240 s | 4 min (4,00 min) |
| 3 | Relax / Relajar | inhala 4 s · mantén 7 s · exhala 8 s | 13 | 8+14+13×(4+7+8)+19+7 | 295 s | 5 min (4,92 min) |

Cadenas de descripción [O]:
- `breathing.destress.description`: `Used by athletes to lower noradrenaline levels caused by stress.`; `breathing.destress.instantBenefit`: `Lowers your stress level.`; `breathing.destress.longTermBenefit`: `Reduces panic response and calms the mind.`
- `breathing.refresh.description`: `Ideal for quick resets when working or studying.`; `instantBenefit`: `Balances the nervous system.`; `longTermBenefit`: `Increases focus and attention.`
- `breathing.box.description`: `Used by Navy Seals to activate the parasympathetic nervous system.`; `instantBenefit`: `Slows breathing and calms the mind.`; `longTermBenefit`: `Builds mental resilience and discipline.`
- `breathing.relax.description`: `Designed for deep relaxation and help sleeping.`; `instantBenefit`: `Lowers your heart rate and induces relaxation.`; `longTermBenefit`: `Improves sleep quality, reduces anxiety.`

#### 3.4.3 Meditación (4 variantes, IDs 10–13)

Segmentos disponibles (`meditation.*`): `PREINTRO`, `Welcome`, `Position`, `Relax`, `Breathe1`, `Thoughts`, `Visualize`, `Posture1`, `Surroundings`, `Breathe2`, `Sensations`, `Posture2`, `Light`, `Breathe3`, `Emerge`, `Thanks`.

| ID | Título EN / ES (clave i18n) | N.º segmentos | Total | Min (ceil) |
|---|---|---:|---:|---:|
| 10 | Mindfulness / Atención plena (`meditation.mindfulness.title`) | 16 | 441 s | 8 min (7,35 min) |
| 11 | Inner Calm / Calma Interior (`meditation.harmony.title`) | 16 | 492 s | 9 min (8,20 min) |
| 12 | Harmony / Armonía (`meditation.innerCalm.title`) | 19 | 632 s | 11 min (10,53 min) |
| 13 | Tranquility / Tranquilidad (`meditation.tranquility.title`) | 19 | 746 s | 13 min (12,43 min) |

Nota [O]: las claves `meditation.harmony.title` → «Inner Calm» y `meditation.innerCalm.title` → «Harmony» están invertidas respecto a su nombre interno; la tabla muestra la etiqueta visible en inglés (en-US) y en español (es-ES).
Beneficios [O]: `meditation.mindfulness.*` (breve meditación centrada en el momento presente), `meditation.harmony.*` (paz interior), `meditation.innerCalm.*` (equilibrio mente-cuerpo) y `meditation.tranquility.*` (meditación profunda); todos con `description`, `instantBenefit` y `longTermBenefit`.

#### 3.4.4 Escaneo corporal (Full Body Scan, 4 variantes, IDs 15–18)

Secuencia base de 22–25 segmentos (`H2` en `index.js`): `preintro`, `intro`, `preparation`, `breath`, `crown`, `forehead`, `eyes`, `lowerFace`, `neckAndShoulders`, `interludeA`, `arms`, `hands`, `chest`, `stomach`, `lowerBack`, `interludeB`, `hips`, `legs`, `feet`, `ending`, `waking`, `thanks`.

| ID | Título EN / ES | N.º segmentos | Total | Min (ceil) |
|---|---|---:|---:|---:|
| 15 | Body Check / Revisión corporal | 22 | 443 s | 8 min (7,38 min) |
| 16 | Head-to-Toe / De pies a cabeza | 22 | 536 s | 9 min (8,93 min) |
| 17 | Deep Awareness / Consciencia profunda | 23 | 671 s | 12 min (11,18 min) |
| 18 | Inner Body / Interior del Cuerpo | 25 | 903 s | 16 min (15,05 min) |

#### 3.4.5 Ejercicio de cuello (Neck Exercise, 4 variantes, IDs 5–8)

Secuencia de fases (`N1` en `index.js`): `INTRO` (`1_1.mp3`), `POSITION` (`2_1.mp3`), `TURN_LEFT` (`3_1.mp3`), `TURN_RIGHT` (`4_1.mp3`), `TILT_LEFT` (`5_1.mp3`), `TILT_RIGHT` (`6_1.mp3`), `REMINDER` (`7_1.mp3`), `TILT_FORWARD` (`8_1.mp3`), `RELAX` (`9_1.mp3`), `ROTATE_RIGHT` (`10_1.mp3`), `ROTATE_LEFT` (`11_1.mp3`), `FINISH` (`12_1.mp3`), `THANK_YOU` (`13_1.mp3`).

| ID | Título EN / ES | N.º segmentos | Total | Min (ceil) |
|---|---|---:|---:|---:|
| 5 | Unwind / Relajarse | 11 | 255 s | 5 min (4,25 min) |
| 6 | Pain Relief / Alivio del dolor | 19 | 454 s | 8 min (7,57 min) |
| 7 | Loosen Up / Soltar | 25 | 588 s | 10 min (9,80 min) |
| 8 | Tension Release / Liberar tensión | 35 | 825 s | 14 min (13,75 min) |

- **Seguimiento por cámara [O]:** usa MediaPipe (`mediapipe/wasm/vision_wasm_internal.wasm` local y `face_landmarker.task` desde `air.operacdn.com`), `models/face.glb`; umbrales de movimiento observados en `N1`/`_1`: giro de cabeza `yaw` −55° (`TURN_LEFT`) y +55° (`TURN_RIGHT`), inclinación lateral `roll` +55° (`TILT_LEFT`) y −55° (`TILT_RIGHT`), `pitch` +60° (`TILT_FORWARD`), y rotaciones compuestas (`ROTATE_RIGHT`/`ROTATE_LEFT`) con disparadores secuenciales `pitch 60`, `roll 50`, `pitch -35`, `roll -50`, `pitch 60` (en orden o invertido según dirección).
- **Texto de privacidad de la extensión [O]:** `BeforeYouStart.info`: `Allow camera access to monitor your head movements and guide you through the neck exercise. All data stays local, nothing is streamed or shared.`; `videoControls.cameraPermission_2`: `Enable camera access for guided head movement tracking. Your data stays local - nothing is streamed or shared.`; `BeforeYouStart.enableCameraButton`, `BeforeYouStart.continueOnCameraError`, `BeforeYouStart.continueWithout`, `BeforeYouStart.neverAllow`, `BeforeYouStart.allowThisTime`, `BeforeYouStart.allowWhileExercising`, `neck.warning.body`, `neck.faceNotDetectedPopup.*`.

#### 3.4.6 Recordatorios y estadísticas de Take a Break

- **Modos de recordatorio [O]** (`Vj`): `off`, `gentle`, `strong`. Textos: `settings.dialog.breakReminder` (`Break Reminders`), `.off` (`Reminders disabled`), `.gentle` (`Light visual cue to stay on track`), `.strong` (`Clear prompt to refocus your attention`); `settings.gentle` (`Gentle`), `settings.strong` (`Strong`), `disable` (`Disable`), `enable` (`Enable`). [O]
- **Frecuencia [O]:** `qj = [45, 60, 90, 120, 180]` minutos (en modo debug `[.1, 1, 5, 10, 45, 60, 90, 120, 180]`); intervalo por defecto `intervalMinutes: 60`; `reminderMode` por defecto `off` (`Wj={reminderMode:Vj.OFF,intervalMinutes:Gj?1:60}`). La alarma `reminder-next-step` se programa en `intervalMinutes/3*60*1000` ms y la «batería» de recordatorio va por `PROGRESS_STEPS = [100, 60, 30, 0]`. [O]
- **Popup de recordatorio [O]:** `popup.activeTime` (`You’ve been active for`), `popup.hour` (`hr`), `popup.minutes` (`min`), `popup.postpone` (`+5 min`), `popup.skip` (`Skip`), `popup.takeABreak` (`Take a Break`). Título de página `ReminderPopup`.
- **Estadísticas [O]:** base IndexedDB `BreakStats` versión 1, almacén `exercisesCompleted` con `keyPath: "timestamp"`; por cada sesión llama a `opr.zenPrivate.reportExtensionUsage(rn, [{item, timestamp, duration, trigger}])` con `trigger = FINISHED` o `STOPPED_BY_USER` (`ReportTrigger`). [O]
- **Otros ajustes [O]:** `breakSettings` (`Break Settings`), `settings.dialog.enableIntro` (`Exercise intro`) / `settings.dialog.enableIntro.description` (`Play intro before exercise`), `settings.dialog.voice` (`Voice`) / `settings.dialog.voiceDescription` (`Pick who you want to hear`), `settings.dialog.frequency` (`Reminder Frequency`), `audioSettings.title` (`Audio settings`), `audioSettings.lang` (`Language`), `audioSettings.volume` (`Volume`), `audioSettings.changeLanguageWarning` (`Changing the language will restart the exercise`), `subtitlesSettings.title` (`Subtitles`), `subtitlesSettings.lang` (`Language`), `subtitlesSettings.textSize` (`Text size`), `topBar.settings.title` (`Sound Settings`), `topBar.setting.musicSounds.title` (`Music`), `topBar.setting.ambientSounds.title` (`Ambient Sound`), `topBar.setting.reset` (`Reset all changes`), `exerciseConfigPopup.exerciseType` (`Exercise Type`), `exerciseConfigPopup.voiceGuide` (`Voice Guide`), `exerciseDescription.instantly` (`Instantly`), `exerciseDescription.longTerm` (`Long term`), `button.skip-step` (`Skip This Step`), `button.done` (`Done`), `skip.intro` (`Skip Intro`), `mnu.early-access.title` (`Early access`). [O]
- Textos de mindfulness/frases [O]: `breathing.fact_1` (`Breathing exercises lower cortisol levels by up to 50%.`), `bodyScan.fact_*`, `meditation.fact_*`, `neck.fact_*`, y afirmaciones `*.affirmation_*`. Son textos locales estáticos sin servicio externo. [O]

### 3.5 Herramientas

> Columna «¿Nube de Opera?»: **Sí** = depende de servidores/cuenta/servicios de Opera o de terceros; **No** = funciona en local; **Mixto** = funciona local pero algunas funciones (sync/actualizaciones de listas) usan servidores.

| Herramienta | Evidencia observada [O] | ¿Nube de Opera? | Estado/tratamiento en KAZE (leído el 2026-12-27) |
|---|---|---|---|
| **Mi Flow (My Flow)** | `#50392` `My Flow`; `#42066` `Send current page to My Flow`; `#42120` `Open My Flow in sidebar`; `#52472` `Send to My Flow`; `#52474` `Enable My Flow`; `#52475` `My Flow is your personal space for links, videos, images and notes that you want to have on your computer and phone at the same time.`; `#52476` `Disabling My Flow doesn’t remove any content or connections.`; `#52477`-`#52480` `Send image/video/text/link to My Flow`; `#52471` reset de emergencia; `#42067` `Send to my devices`. | **Sí** (sincroniza ordenador y móvil; «Send to my devices») | KAZE: panel `flow` local en `ui/06-sidebar.js` (`renderFlowPanel`; acciones `flow_add`, `flow_delete`, `flow_clear` en `src/app.rs`); persiste en `%APPDATA%\KAZE\kaze-data.json` (`PersistedData.flow`, `FlowItem` en `src/state.rs`). Sin sincronización entre dispositivos. |
| **Notas (Notes / DumpingNotes)** | `#52245` `Notes`; `#52246` `Notes ($1)`; `#52247` `Close Notes`; `#52248` `Send feedback about Notes`; `#52249` `Write a note`; `#52250` `15,000 character limit exceeded`; `#52251` `A minimalistic space for notes`; `#52252` `Jot down thoughts for later to free up some mental space.`; `#52253` `Start`; `#47750` `Notes can save up to $1 characters.` | **No** (notas locales; integrada en «Funciones de concentración») | KAZE: panel `notes` (`renderNotesPanel` en `ui/06-sidebar.js`; acciones `note_add`/`note_update`/`note_delete` en `src/app.rs`); estructura `Note` en `src/state.rs`. |
| **Pinboards** | `#47298`, `#42080`, `#52494`, `#52622`, `#55354`-`#55358`; `#21566` `Unsynchronized Pinboard`; componente `Opera Pinboard` (`opsettings.llpiooofdeacaeccmkfmcolhpggemicb`). | **Sí / Mixto** (sincronización vía cuenta Opera; existe variante «Unsynchronized») | KAZE: panel `pinboards` local (`PinItem` en `src/state.rs`, acciones `pin_add`/`pin_delete` en `src/app.rs` y panel en `ui/06-sidebar.js`). |
| **Reproductor (Player)** | `#52236` `Player`; `#49300` `Close player`; `#49302` `Detach player`; `#52406`-`#52410` `Player control panel`, `Close/Detach Player control panel`, `Player control panel playback time`; `#53035` `Unpin it to use Player in this window.`; `#53039` `Enable Player`; `#53040` `The Player feature can handle your music and podcast playback for you. It integrates popular platforms and plays music in the background.`; `#53045` `Show miniplayer background`; `#53056`-`#53078` ofertas de Spotify Premium; `#53059` `Listen to Spotify as you browse with Opera's detachable Music Player`; `#42119` `Open Player in sidebar`. | **Sí / Terceros** (integra plataformas de streaming como Spotify; requiere internet) | KAZE: sin integración con Spotify; audio propio sintetizado en `ui/04-audio.js` (Web Audio) y panel de sonidos/boost en `ui/06-sidebar.js`. |
| **Snapshot (instantáneas)** | `#42082` `Snapshot`; `#52440`/`#52536`/`#52537`; `#52501` `Capture visible page`; `#52502` `Capture full page`; `#52504` `Send snapshot`; herramientas `#52519`-`#52527`; editor `#53505`-`#53536`. | **No** (captura y edición local; existe además una cadena heredada de Chromium/Windows sobre OneDrive, `#25283` `Sign in to Microsoft OneDrive to save screenshot`, no verificada en ejecución) | KAZE: acción `snapshot` en `ui/06-sidebar.js` (menú `Captura de pantalla`); implementación nativa en Rust (`src/app.rs`, `take_snapshot`, guarda `kaze-snapshot-<timestamp>.png` en `Pictures\KAZE`). [?] paridad exacta de edición no verificada. |
| **Captura de pantalla / editor** | `#42083` `Screenshot`; `#51501` `Screenshot copied to clipboard`; `#53525` `Screenshot Image Editor`; `#53505`-`#53536` herramientas de edición y texto. | **No** | KAZE: `snapshot` + menú `Imprimir` (`ui/06-sidebar.js` línea 728: `['snapshot','camera','Captura de pantalla'], ['print','printer','Imprimir']`). |
| **Sincronización (Opera Account)** | `#46926` `Synchronization`; `#50625`-`#50648` (`Synchronize browsing data with $1 account`, `Turn on synchronization`, `Synchronize`, `Choose what to synchronize`, …); `#55425` `Sync with Opera`; `#55427`-`#55429`; `#50627` `Turn on synchronization`; `#50629` `Sync your bookmarks, tabs, passwords…`; `#50643` `You will now synchronize your bookmarks, passwords, open tabs and much more between all your connected devices.`; `#47296`/`#47297` `Synced tabs … visible on Tabs page`; `#51190`/`#51191` recuperación tras cuelgue. | **Sí** (servidores de Opera; también hay sincronización de Workspaces/Pinboards/My Flow) | KAZE: sin sincronización; datos locales en `%APPDATA%\KAZE\kaze-data.json` (`ProfileStore` en `src/state.rs`). |
| **IA (Aria / Opera AI)** | `#50781` `Opera AI`; `#50782` `AI Services`; `#50783` `Enables AI prompts in the address bar and text highlight popup, connected to services such as ChatGPT in Opera Browser's sidebar.`; `#50785` `ChatGPT in the sidebar`; `#50789` `AI Services in sidebar`; `#50790`-`#50802` `AI domain access`, `AI access settings`, `Read only`, etc.; `#53669`-`#53678` `AI`, `AI Chat Panel`, `AI is unavailable in Private Mode`, `Ask AI`, `Enable Opera AI, which is integrated directly into your browser and powered by top industry models.`, `AI button in the toolbar`, `Access AI chat right from the toolbar.`; extensión `Opera AI` 9.85, `sidebar_action.default_title: "Aria"`, `auth_token_scopes: "user:read shodan:aria subscriptions nestore:browser"`. | **Sí** (backend de Opera; en `service_worker.js`/`aria.js`/`prompt.js` hay hosts `*.opera-api.com` como `ai-lab.opera-api.com`, `composer.opera-api.com`, `shodan*.opera-api.com`, `subscriptions.opera.com`; también `neon.opera.com`) | KAZE: `src/ai.rs` — puente opcional a un endpoint OpenAI-compatible `/chat/completions` mediante WinHTTP con la clave del usuario; en `src/state.rs`: `ai_base_url` por defecto `https://api.openai.com/v1`, `ai_model` por defecto `gpt-4o-mini`, `ai_api_key` vacío. UI: panel `ai` (`KAZE AI`) en `ui/06-sidebar.js`; sin servidores de Opera. |
| **VPN (gratuita y VPN Pro)** | `#48411` `VPN`; `#51961` `Turn on VPN`; `#51967` `Turn on Opera’s Free VPN to encrypt your browsing traffic.`; `#51968` `Free VPN`; `#51971` `Get device-wide protection and faster VPN servers.`; `#51972` `VPN PRO`; `#51974` `A VPN keeps you anonymous and safe from everybody on the internet, including websites and your ISP.`; `#51644` `VPN Pro`; `#51645` `Get device-wide VPN protection`; `#52014` `Connect to VPN when starting browser`; `#52016` `Enable VPN`; `#52017` `Enable default search engines by bypassing VPN`; `#52019` `Manage additional VPN bypass rules`; `#52020` `VPN bypass rules`; `#52025`/`#52026`; `#52029` `VPN Connected`; `#52036`/`#52037` VPN desactivada para sitios locales/FTP; `#52051`-`#52066` VPN Pro; `#42135` `Opera VPN Pro \| Complete VPN Protection`; `#53466` `VPN Pro protects your entire device even when Opera Browser is closed`. | **Sí** (servidores VPN de Opera; VPN Pro es suscripción con cliente externo) | KAZE: no incluye VPN. `src/state.rs` tiene solo configuración de proxy manual: `proxy_enabled: false`, `proxy_host: ""`, `proxy_port: 8080` (usable con proxy propio del usuario). |
| **Bloqueador de anuncios / rastreadores** | `#48118` `Enable Ad Blocker`; `#48121` `Ad Blocker is enabled`; `#48132` `Turn on Ad Blocker to remove distractions`; `#48133` `Ad Blocker is on`; `#49507` `Opera Ad Blocker`; `#49508` `Block ads and surf the web up to three times faster.`; `#50390` `Block ads`; `#50391` `Block trackers`; `#51847` `Block ads and surf the web up to three times faster`; `#51848`/`#51913` `Block ads/trackers - exceptions`; `#51851`/`#51915` `- manage lists`; `#51872` `Opera Ad Blocker Site Fixes`; `#51884`-`#51887` `Block Ads`, `Turn off/on Ad Blocker for this site`, `Ad Blocker is turned off for this site`; `#51891` `Block Trackers`; `#51892`-`#51899` tracker blocker por sitio y lista; `#51946` `The $1 site wants to turn off ad and tracker blocking for $2.`; `#53560`-`#53578` consentimiento de anuncios. En `PROBE\adblocker_data\*.easylist` hay 6 listas en formato EasyList/uBlock de `uBlockOrigin/uAssets` (Badware risks, Resource abuse, uBlock filters, Quick fixes, Unbreak, Annoyances); `adblocker_rules.json` = 6 624 368 bytes ofuscados; componente `Stormcrow` (`INST\resources\adblocker`). | **Mixto** (listas descargadas y «site fixes» actualizados desde servidores de Opera; filtrado local) | KAZE: `src/blocklist.rs` — listas estáticas locales (`AD_DOMAINS`, comentario: «Small, transparent, offline-first block lists used by KAZE's Rust request filter…»), más `blocklist_extra` y `site_exceptions` del usuario en `src/state.rs`; `ad_block: true`, `tracker_block: true`, `dnt: true` por defecto. Sin listas de Opera. |
| **Opera Cashback** | `#51642` `Opera Cashback`; `#51976` `cashback`; `#51978` `Cashback is active for this site`; `#51979` `Start collecting cashback on this site`; `#51980` `You are not collecting cashback right now`; `#51981` `Cashback`; `#51985` `You are about to disable Workspaces which means you cannot collect your Opera Cashback while shopping…`; `#51990` `Show cashback badge in all workspaces`; `#51992` `Get paid when shopping in Opera with Opera Cashback`; `#51994` `You’re signed in to Opera Cashback`; `#53001` `Shop with Opera Cashback`; componente `Cashback Page` (`INST\resources\cashback_page_app`). | **Sí** (programa comercial de Opera con socios) | KAZE: no implementado. |
| **Servicios de terceros en barra lateral (Messengers, Redes sociales, ChatGPT, etc.)** | `#52429`-`#52438` (`Open Instagram…`, `Open Facebook Messenger…`, `Open Telegram…`, `Open X…`, `Open WhatsApp…`); texto de `chrome://sidebar-setup/` (ChatGPT, Facebook Messenger, WhatsApp, Discord, Instagram, TikTok, X); `PROBE` `item_prefs` con `ChatGpt`, `Bluesky`, `Slack`, `Telegram`, etc. | **Sí** (servicios de terceros; requieren web/cuenta) | KAZE: no hay paneles embebidos de terceros; la lista de paneles de KAZE es `air, boosts, break, soundscapes, notes, bookmarks, history, downloads, pinboards, flow, ai, settings` (`ui/07-start.js` línea 4). |
| **Easy Setup / onboarding** | `#49297` `Easy setup`; `#50489` `Easy Setup`; `#50491` `Quickly adjust your browser’s theme, wallpaper, Speed Dial tile size, turn on ad blocker and more…`; `#48134`-`#48149` (`Clear the path`, `Put your AI tools in reach`, `Make it happen`, `Pick a theme`, `Curate your space`, `1 min setup`, `Set things up your way.`, `Stay connected to everyone and everything.`, `Make Opera Yours`, `Fine-tune Opera and discover more features`, `Add Google Apps to your sidebar`, `Add social apps to your sidebar`, `Turn on Ad Blocker to remove distractions`); `#50810`-`#50817` `Early Bird`. | **No** (local) | KAZE: página de inicio y panel de configuración propios (`ui/07-start.js`, `ui/index.html`). |
| **Pestañas invitado / ventanas aisladas** | `#50894`-`#50899` Guest tabs (BETA); `#42076`/`#42077`/`#48158`; `#23623`-`#23637`, `#53767`-`#53776` Isolated windows. | **No** | KAZE: no observado en el código leído; `[?]` |
| **Panic Button** | `#42018`, `#50560`, `#50563`, `#42017`. | **No** | KAZE: no observado. |
| **Lucid mode** | `#48403`, `#48553`/`#48554`, `#48318`/`#48319`. | **No** | KAZE: no observado. |
| **Video pop out** | `#48359`-`#48366`, `#48208`-`#48211`. | **No** | KAZE: no observado. |
| **Paste Protect / Hijack / Injection Protection** | `#53587`-`#53597`. | **No** | KAZE: no observado. |
| **GX Store / Mods / GX.games** | `#50547`-`#50589`, `#52262`-`#52340`, componente `gx_store`. | **Sí / GX** (fuera del foco de Air) | KAZE: no aplica. |
| **Búsqueda con Opera / consentimiento de anuncios** | `#53547`-`#53580` («Cómo Opera sigue siendo gratis», ingresos por buscador por defecto, sugerencias y tiles de marcadores; anuncios relevantes); `#53957`-`#53960` `Search with Opera`. | **Sí** (modelo comercial de Opera) | KAZE: no implementado; KAZE declara en su página «Acerca de» que no usa servidores de Opera ni servicios de suscripción (`ui/07-start.js` línea 153). |

#### Marcado explícito de servicios en la nube de Opera que KAZE no puede replicar sin servidor
- **VPN gratuita y VPN Pro** (servidores/proxy y suscripciones de Opera): necesitaría infraestructura de servidores. KAZE solo permite proxy manual.
- **Opera AI / Aria** (extensión `Opera AI`, backend `*.opera-api.com`, cuentas y suscripciones): necesitaría modelos y backend. KAZE ofrece un puente a un endpoint OpenAI-compatible con clave del usuario (`src/ai.rs`).
- **Sincronización de Opera Account** (marcadores, pestañas, contraseñas, Workspaces, Pinboards sincronizados, My Flow entre dispositivos, página de pestañas `opera://activity`): necesitaría servicio de sincronización. KAZE guarda todo en local.
- **Opera Cashback** (programa con socios comerciales): necesitaría acuerdos y servidores.
- **CDN de contenidos Air** (`air.operacdn.com/zen_boost/...` y `/zen_break/audios/...`, `/zen_break/mediapipe/face_landmarker.task`): KAZE sintetiza el audio localmente con Web Audio y no descarga medios de Opera.
- **Infraestructura de extensiones y actualizaciones** (`extension-updates.opera.com/api/omaha/update/`, Chrome Web Store): KAZE (WebView2) no es compatible con extensiones de Chrome en el código leído. [I]
- **Búsqueda con Opera, anuncios/partner content, `default_partner_content.json`**: monetización de Opera, no replicada.

### 3.6 Configuración: secciones y opciones observadas

> El rango 42000–56000 de `en-US.txt` mezcla cadenas de Opera One, GX y Air. Distribución de entradas en `en-US.txt`: 42000–44000: 119; 44000–46000: 806; 46000–48000: 1 618; 48000–50000: 1 253; 50000–52000: 1 210; 52000–54000: 1 229; 54000–56000: 133; 56000–60000: 0. [O conteo propio]
> Se incluyen las secciones observadas en `chrome://sidebar-setup/` (captura `03-relaunch.png` y texto CDP) y en las cadenas de ajustes de uso de Opera/Air.

| Bloque / sección | IDs representativos [O] | Opciones observadas |
|---|---|---|
| **Apariencia** | `#45816` `Appearance`; `#48253` `Theme & Wallpaper`; `#45820` `Theme`; `#48284` `Enable dark theme`; `#48283` `Force dark mode on pages`; `#46719` `Themes`; `#50342` `Go to theme editor`; `#46713`/`#46714` `Force dark pages`; `#48118`/`#50390`/`#50391` Ad Blocker; `#50491` Easy Setup. | Tema, fondo de pantalla, tamaño de mosaicos de Speed Dial, modo oscuro, forzar modo oscuro en páginas, ad blocker, tema de color (`#46937` `Pick a theme color`), `#50343` aviso de música/sonidos del tema. |
| **Tema y fondo de pantalla (wallpapers)** | `#50348`-`#50368`, `#48525`, `#50670`-`#50675`, `#50332` `Daily Wallpapers`, `#50360`/`#50361`, `#50598`/`#50610`/`#50611` Live Wallpapers, `#48236` `Get wallpapers`. | Añadir/quitar/cambiar wallpaper, Daily, Live, archivo `.jpg/.png/.webp` hasta 20 MB (`#50863` `Only JPG, PNG, WEBP - up to 20 MB`), `#50864`/`#50865` errores de tipo/tamaño. |
| **Página de inicio / Speed Dial** | `#50338` `Start Page`; `#50339` `Search Engine on Start Page`; `#50340`/`#50341` Yandex/Google; `#50371`-`#50383` (`Use bigger Speed Dial tiles`, `Speed Dial effect`, `Show Speed Dial names`, `Show Weather`, `Show News`); `#55332`-`#55336` (`Hide Speed Dial`, `Hide "Add a site" button`, `Hide search box`, `Automatically adjust the maximum number of columns`, `Adjust Speed Dial animations for slower hardware`); `#55359`-`#55368` guardar pestañas como carpeta; `#55385`/`#55401`/`#55410`/`#55412`. | Mostrar/ocultar Speed Dial y caja de búsqueda, nombres, weather, news, tamaño, animaciones, columnas automáticas, guardar todas las pestañas como carpeta. |
| **Búsqueda** | `#46375`-`#46439`; `#50186`-`#50201`; `#50339`-`#50341`; `#48266` `Show full URL in combined search and address bar`; `#48286` `Search pop-up`; `#48327` `Enable the search pop-up when selecting text`; `#53957`-`#53960` `Search with Opera`. | Motor por defecto, atajos de sitio, sugerencias, búsqueda al seleccionar texto, popup de búsqueda. |
| **Privacidad y seguridad** | `#48258` `Privacy & security`; `#48259` `Advanced configuration`; `#46700`-`#46712` cookies de terceros y permisos de sitio; `#42036` `Clear browsing data`; `#48308`-`#48313` `Clear data on exit` y `On exit`; `#48238` `&Clear browsing data`; `#50214` `Clear Browsing Data`; `#53587`-`#53597` Paste Protect; `#50790`-`#50802` AI access; `#46365`-`#46368` `Reset settings?`, `Reset settings`, `Reset all settings`, `Restore settings to their original defaults`; `#49447`-`#49464` reset parcial/completo; `#48355` `Allow use of computer's dedicated GPU`. | Cookies, datos de navegación, borrar al salir, protección de portapapeles, acceso de IA por dominio, reset de ajustes, GPU. |
| **Ad blocker** | `#48118`, `#48121`, `#48132`, `#48133`, `#49507`/`#49508`, `#51847`-`#51851`, `#51872` `Opera Ad Blocker Site Fixes`, `#51884`-`#51915`, `#51946`-`#51949`. | Activar en general, desactivar por sitio, excepciones, gestionar listas, aviso al sitio, protección de rastreadores. |
| **VPN** | `#48411` `VPN`; `#51644`-`#51646`; `#51961`-`#51974`; `#52014`-`#52037`; `#52051`-`#52066`; `#42135`. | Activar VPN, conectar al iniciar, bypass de buscadores, reglas de bypass (`Add/Edit VPN bypass rule`), ubicación, VPN Pro y suscripción. |
| **Sincronización** | `#46926`; `#50625`-`#50648`; `#55425`-`#55429`; `#47271`-`#47329` (parte Chromium sync); `#50637` `Passphrase needed`; `#50648` `Choose what to synchronize`. | Iniciar sesión en cuenta Opera, sincronizar marcadores/pestañas/contraseñas, elegir qué sincronizar, contraseña/frase de paso. |
| **AI / IA** | `#50781` `Opera AI`; `#50782` `AI Services`; `#50783`-`#50789`; `#50790`-`#50802` `AI domain access`, `AI access settings`, `Read only`; `#53669`-`#53678` `AI`, `AI Chat Panel`, `Ask AI`, `Enable Opera AI…`, `AI button in the toolbar`, `Access AI chat right from the toolbar.`, `AI is unavailable in Private Mode`. | Activar Opera AI, botón en la barra de herramientas, acceso por dominio (lectura/escritura/bloqueado), servicios de IA en la barra lateral (ChatGPT). |
| **Barra lateral** | `#48533`-`#48536`; `#48539` `Automatically hide sidebar`; `#50494` `Autohide sidebar`; `#50821`-`#50875`; `#52369`-`#52395`; `#52416`-`#52438`. | Personalizar elementos, autoocultar, notificaciones de messengers, añadir extensión, gestionar paneles de sitio, mostrar/ocultar sección `Ver más`. |
| **Funciones de concentración** | `#50892` `Focus Features`; `#52391` `Manage focus features…`; `#52245`-`#52253` Notes; `#52236` Player; `#50033` Boosts; `#50035` Soundscapes; `#50036` Take a Break; `#50346` `Show "Take a Break" shortcut`. | Notas y Reproductor en la barra lateral; accesos a Boosts, Soundscapes y Take a Break (extensiones). |
| **Eye Support (Soporte visual)** | `#46717`-`#46739`; `#50408` `Enable Eye Support`; `#50409` `Customize display settings`. | Activación, Brillo, Contraste, Reducción de luz azul, modos de color (Inverted, Vibrant, Soothing, Monochrome), temas y vista previa. |
| **Atajos** | `#48400` `Shortcuts`; `#42007`-`#42015` categorías; `#42129` `Air extensions shortcuts`; `#42130`-`#42133` extensiones Air; `#48346` `Configure shortcuts`; `#46385` `Shortcuts for features and extensions`. | Atajos de pestañas, privacidad, herramientas, Boosts (`Ctrl+B`), Take a Break (`Ctrl+K`), etc. |
| **Descargas** | `#48357` `Download location:`; `#42039` `Downloads`; `#49354`-`#49365`; `#51056`/`#51068` buscar/limpiar descargas; `#55479` `Private downloads`. | Ubicación de descarga, búsqueda, limpiar, descargas privadas. |
| **Extensiones** | `#45187` `My extensions`; `#45152` `Search extensions`; `#42081` `Show extensions bar`; `#50858` `Sidebar Extensions`; `#55409` `Add to Opera`; `#53337` aviso de seguridad. | Lista de extensiones, buscar, mostrar barra, extensiones de barra lateral. |
| **Sistema / avanzado** | `#22920` `System`; `#21391` `Advanced`; `#48259` `Advanced configuration`; `#48261`-`#48294` toggles de navegador (`Disable tab bar's top spacing…`, `Show full URL…`, `Show popup with clipboard…`, `Show Video Skip button…`, `Enable tab scrolling…`, `Show emojis in tab tooltip`, `Show tabs from the same domain…`, `Show enhanced tab tooltips`, `Show tab previews`, `Show underline on tabs playing audio…`, `Cycle tabs in most recently used order`, `Scroll to the top…`, `Automatically close tabs…`, `Warn on closing window…`, `Warn on quitting Opera…`); `#48318`/`#48319` Lucid mode; `#48323`/`#48324` mouse gestures; `#48325` advanced keyboard shortcuts; `#48326` Chromecast; `#48327` search pop-up; `#48338` delay background tabs; `#48339` snooze inactive tabs; `#48355` GPU dedicada; `#48357` descargas; `#53707` `Reduce animations`; `#51507`-`#51509` navegador predeterminado. | Parámetros de pestañas, barra, búsqueda, gestos, GPU, ahorro de memoria/energía (`#45706`-`#45708` descripciones Memory Saver, Energy Saver, Preload pages). |
| **Sistema / Acerca de / actualización** | `#55386` `About Opera Air`; `#55324` `&About Opera Air`; `#55387` `Copyright 1995-$1 Opera Software AS. All rights reserved.`; `#55388` `The Opera Authors`; `#55398` `Restart Opera Air to update to version $1`; `#55399` `Opera Air is running in another user account. Close all Opera Air instances for applying update.`; `#49439` `Update & Recovery`; `#49441`-`#49443` `Your version is`, `Check for update`, `Last checked on`; `#49405` `Chromium version:`; `#49406` `Core:`; `#49407` `Browser identification`; `#49408`-`#49412` `Paths`, `Install:`, `Profile:`, `Cache:`, `Installation type`; `#49413`-`#49417` tipos de instalación; `#49418`-`#49424` información legal y créditos; `#50810`-`#50817` Early Bird. | Información de versión, actualizaciones, canales (`#49397`-`#49402` `Update stream:`, `nightly`, `developer`, `beta`, `Stable`, `Last update:`), rutas, reinicio para actualizar. |
| **Ajustes propios de Boosts** | `zenmod.settings.title` (`Boost Settings`), `zenmod.settings.description` (`Configure your boost settings`), `zenmod.settings.duration` (`Duration`), `zenmod.index.useDefault` (`Use Default`), `zenmod.index.resetAllChanges` (`Reset All Changes`), `zenmod.player.control.binaurals/music/sounds`, `welcomePopup.sectionTitle/sectionContent`. | Selección de tema (12), frecuencia binaural (40), pista de música (64/9), sonido ambiental (13), volúmenes, duración (30 min por defecto o ∞; máx. 105 min; >90 → ∞), filtros Focus/Relax/Work, recientes, badges New/Modified. |
| **Ajustes propios de Take a Break** | `breakSettings` (`Break Settings`), `settings.dialog.breakReminder` (`Break Reminders`) + `.off/.gentle/.strong`, `settings.dialog.frequency` (`Reminder Frequency`), `settings.dialog.enableIntro` (`Exercise intro`), `settings.dialog.voice` (`Voice`) + voces `Emma`/`Alex`, `audioSettings.title/lang/volume`, `subtitlesSettings.title/lang/textSize`, `topBar.settings.title` (`Sound Settings`), `topBar.setting.musicSounds.title`, `topBar.setting.ambientSounds.title`, `topBar.setting.reset`. | Recordatorios Off/Gentle/Strong; frecuencia 45/60/90/120/180 min (por defecto 60); intro; voz; subtítulos (idioma y tamaño); audio (idioma y volumen); música y sonido ambiental de fondo; reset. |
| **Ajustes propios de Opera AI** | `#53675`-`#53677`; `#50790`-`#50802`; en la extensión: `sidebar_action` `aria.html`, permisos listados en §1.4; hosts `*.opera-api.com`. | Activar Opera AI, botón de barra de herramientas, control de acceso por dominio, panel lateral `Aria` de 604–755 px. |

## 4. Paleta y estética observada; qué inspira a KAZE y qué cambia

> No se copian assets propietarios de Opera (logo, wallpapers, iconos, sonidos, música, fuentes). Los valores de color son muestras de píxel (mediana/media) de las capturas, aproximados.

### 4.1 Opera Air (tema claro, capturas 1366×768)

| Elemento | Color/medida observada | Fuente |
|---|---|---|
| Marco y cabecera de pestañas | `#ede6de` (mediana en `01-launch.png`) a `#eee8e1` (mediana en `02-startpage.png`); fila y≈2–41 | Pillow sobre `01-launch.png`, `02-startpage.png` |
| Pestaña activa | Píldora `#ffffff`/`#fefefe`, x≈52–219, y≈10–34 (alto ~25–27 px), radio completo; texto `#111111` | `01-launch.png` |
| Barra de direcciones | Campo `#f6f5f3`, y≈44–71 (~28 px de alto), radio píldora; iconos de navegación oscuros a la izquierda; botón de menú/ajustes a la derecha | `01-launch.png` |
| Rail lateral izquierdo | Fondo `#ece6de`–`#eeebe7`, x≈8–48; botones circulares ~36 px con fondo `#e1deda`/`#eeebe7`; 4 iconos (flor/Air, sliders, pluma, `⋯`) en y≈327, 360, 393, 426 | `01-launch.png` |
| Área de contenido | `#ffffff`, desde y≈77, x≈52–1353, esquinas superiores redondeadas | `01-launch.png` |
| Panel «Configuración de la barra lateral» | x≈48–427 (~380 px de ancho); fondo `#eeece9` arriba → `#e8e7e2` abajo (mediana `#efece9`); casillas ~20 px: activa `#2c2c2c` con marca blanca, inactiva `#f6f5f3`; separadores `#dbdad8`/`#eae8e5`; scrollbar fina | `03-relaunch.png` |
| Menú contextual del rail | `#f1f1f1`, esquinas ~14 px, texto oscuro (~13–14 px), ítems de ~40 px con separador | `11-break.png` |
| Tooltip | Píldora blanca `Configuración de la barra lateral` | `11-menu.png` |
| Glass / blur | `backdrop-filter: blur(32px)` en `Modal_modal__1pNg0` bajo `html[data-zen]`; `backdrop-filter: blur(var(--backdrop-backdrop-blur-high))` en `InputSelect_options__QBmuC`; `backdrop-filter: blur(4px)` en `SpeedDialButton_outer__7XF5U`; listas desplegables `border-radius: 12px`; variable `--air-modal-border-radius` | HTML CDP (`RESEA\logs\cdp-initial.json`) |
| Fondo de inicio (wallpaper) | `#eee6e0` arriba-izquierda → `#c7cab4` centro → `#96a189` derecha → `#808b73` esquina inferior derecha (acuarela de colinas verdes/salvia sobre papel crema) | `02-startpage.png` |
| Píldora de búsqueda central | `#eeebe7`–`#efebe7`, x≈434–852, y≈287; icono `G`; botón `+` circular a la derecha | `02-startpage.png` |
| Alta rápida en Speed Dial | Campo `#efece9` con borde verde `#89a98b`; botón `Añadir` `#c4c8c0` (deshabilitado) | `02-startpage.png` |
| Tipografía | Sans-serif de UI; secciones ~14–15 px seminegrita, ítems ~13–14 px, pestañas ~11–12 px. La familia exacta no se pudo determinar: el CSS observado usa `var(--opera-font-family)` y `var(--font-family)` | HTML CDP; [?] familia real |

Otras pistas de estilo [O en HTML/CSS de `chrome://sidebar-setup/` y `chrome://startpage/`]: sistema de diseño con tokens `--air-*` (`--air-surface-low`, `--air-surface-medium`, `--air-border-low`, `--air-fg-high`, `--air-fg-medium`, `--air-bg-high`, `--air-bg-hover`, `--air-modal-border-radius`, `--air-effect-focus-ring`, `--air-shadow-*`, `--air-fg-disabled`…), radios tipo píldora (`9999px`, `999px`), tarjetas con borde de 1 px y sombras suaves, animaciones de apertura (`Expand_wrapper__`, `transition: grid-template-rows 0.2s ease-in-out`; `Modal` con blur). El modo oscuro existe (`Enable dark theme` `#48284`, `data-dark-skin`).

### 4.2 KAZE: qué toma como inspiración y qué cambia

**Estado observado en el repositorio KAZE (leído el 2026-12-27):**

| Aspecto | KAZE (observado) | Fuente |
|---|---|---|
| Paleta clara | `--bg-0: #f5f9f8`, `--bg-1: #e5f0f0`, `--bg-2: #cfe2e5`; tinta `--ink-0: #172a31`, `--ink-1: #2d464f`, `--ink-2: #5c777e`, `--ink-3: #8ba2a7`; líneas `rgba(35,70,80,.11)` / `.19`; glass `--glass-alpha: .62`, `--glass-alpha-soft: .40`; superficie `--surface-solid: #f3f8f7`, `--surface-raised: #ffffff` | `ui/00-base.css` |
| Paleta oscura | `--bg-0: #0d1a1f`, `--bg-1: #12262d`, `--bg-2: #1b3640`; tinta `--ink-0: #edf6f5`; `color-scheme: dark` | `ui/00-base.css` |
| Acentos | `kaze`: `#4f93a6` / `#33798d` / `#c5e3e9` / `#235667`; `moss`: `#6f9785`; `sakura`: `#c98d8c`; `glacier`: `#6d9fc4`; `sand`: `#b39a7a` | `ui/00-base.css` (`html[data-accent=...]`) |
| Tipografías | Sora (display), Manrope (UI), JetBrains Mono (mono), Yu Gothic UI/Meiryo/Noto Sans JP (japonés); archivos `assets/fonts/Sora-var.woff2` (33 652 B), `Manrope-var.woff2` (24 532 B), `JetBrainsMono-var.woff2` (40 404 B) con licencias OFL | `ui/00-base.css`, `build.rs`, `assets/fonts/` |
| Radios y formas | `--r-xs: 10px`, `--r-sm: 14px`, `--r-md: 20px`, `--r-lg: 26px`, `--r-xl: 32px`; píldoras `999px`; glass blur 16/26/34 px | `ui/00-base.css` |
| Fondo y bonsái | `<canvas id="bonsai-canvas">` fijo, `image-rendering: pixelated`; `ui/03-bonsai.js` («Fondo animado de un bonsái solitario en pixel art (sin dependencias)»), viento configurable (`wind_level`: 0–3 → «En calma», «Brisa», «Ventisca», «Ventarrón»), animación `kazeSway`; `@media (prefers-reduced-motion: reduce)` y `html[data-motion="off"]` | `ui/index.html`, `ui/00-base.css`, `ui/03-bonsai.js`, `src/state.rs` (`wind_level: 2`, `bonsai: true`) |
| Logo | `assets/icon.svg` 512×512: rect redondeado `rx=132` con gradiente `#fbfdfc`→`#e3f0f1`→`#bfd9df`, tres trazos de viento (`#234f5c`→`#3f8294`→`#74b3c2` y `#4f7b6a`→`#82ac99`), destellos `#7cb6c2` y `#a8cfd6`; wordmark `KAZE` (`.k-wordmark`: Sora, peso 640, `letter-spacing: .34em`) y kanji `風` (`.k-kanji`) | `assets/icon.svg`, `ui/00-base.css`, `ui/index.html` |
| Capturas de la UI KAZE | `21-kaze-cdp.png` (fondo `#dfeef2`), `22-kaze-bootstrap.png` (fondo `#eaf3f3`), `27-kaze-start-fixed.png`, `28-air-panel.png`, `30-panel-boosts.png`, `30-panel-break.png`, `30-panel-soundscapes.png`, `32-settings.png`, `33-settings-dark.png` | `RESEA\screenshots\` |
| Ajustes de KAZE (capturas 32/33) | Secciones: Apariencia, Inicio y búsqueda, Privacidad y datos, Rendimiento, Barra lateral, Atajos, Acerca de; tema Claro («niebla fría»)/Oscuro («noche de niebla»)/Automático; 5 acentos; intensidad del cristal 62 %; ventisca del bonsái; bonsái de fondo; animaciones; reducir movimiento | `32-settings.png`, `33-settings-dark.png`, `ui/07-start.js` línea 326 |

**Qué toma KAZE como inspiración de Opera Air [I, a partir de la UI KAZE y de la documentación interna del propio KAZE]:**
- La **disposición serena**: tira de pestañas con pestaña activa en píldora, barra de direcciones combinada en píldora debajo, rail vertical izquierdo de iconos circulares que abre un panel lateral con superficies de cristal, búsqueda central en la página de inicio, tarjetas de acceso rápido y panel «Air» con respiración/sonidos/boosts.
- El **concepto Air**: pausas cortas integradas en el navegador, respiración guiada, paisajes sonoros, tonos binaurales, «Head Cleanse» y notas rápidas.
- El uso del **kanji 風 (viento)** y la estética calma/minimalista; KAZE declara en su página «Acerca de»: «KAZE se inspira en la calma y las pausas de Opera Air, pero su interfaz, su paleta semifría, su bonsái pixel art y su núcleo están escritos desde cero. No usa servidores de Opera, no incluye VPN propia ni servicios de suscripción.» (`ui/07-start.js` línea 153).

**Qué cambia KAZE (concreto):**
1. **Paleta**: pasa del crema cálido + acuarela salvia de Opera Air (`#ede6de`, `#eeece9`, `#96a189`) a una paleta semifría de niebla azul-verdosa (`#f5f9f8`→`#e5f0f0`→`#cfe2e5`, tinta `#172a31`, acento jade `#4f93a6`), con modo oscuro azul profundo (`#0d1a1f`→`#1b3640`).
2. **Tipografía**: Sora + Manrope + JetBrains Mono (embebidas, OFL) frente a la familia de UI de Opera.
3. **Fondo**: bonsái pixel art animado propio (`ui/03-bonsai.js`, controlado por viento) en lugar del wallpaper acuarela de colinas; la paleta de capturas (`#dfeef2`, `#eaf3f3`) es fría frente al crema de Opera.
4. **Logo**: marca propia de trazos de viento y wordmark `KAZE · 風` (`assets/icon.svg`), sin usar el «O» de Opera.
5. **Arquitectura**: Rust + WebView2 (`tao`, `webview2-com`, `windows-rs`) en lugar de Chromium parcheado con extensiones y APIs privadas de Opera.
6. **Funciones Air locales**: «Head Cleanse» de 60 s (campanas en 0/20/40 s y acorde final a 58 s, `ui/04-audio.js`), binaurales 1–20 Hz con base 200 Hz por defecto (`ui/06-sidebar.js`: slider `min=1 max=20`, `base: 200`, `hz: 6`, `volume: 12`), 9 sonidos sintetizados (`ui/06-sidebar.js`: Lluvia, Viento, Olas, Bosque, Chimenea, Nieve, Ruido marrón, Ruido rosa, Café; descritos en la UI como «Sonido sintetizado, sin descargas»), 4 patrones de respiración (`Caja 4·4·4·4`, `4·7·8`, `Coherente 5·5`, `Calma 4·2·6`) con duraciones de 1/3/5 min, notas (`Notes`), tableros (`Pinboards`), `My Flow` local, marcadores, historial, descargas y ajustes propios. En comparación con Opera Air: 40 binaurales (1–40 Hz, base 120) frente a 1–20 Hz (base 200); 25 Soundscapes frente a 9; 16 ejercicios Take a Break frente a las opciones propias de KAZE.
7. **Privacidad/datos**: todo local en `%APPDATA%\KAZE\kaze-data.json` (`src/state.rs` → `data_dir()`); la búsqueda por defecto es DuckDuckGo (`search_engine: "duckduckgo"`, `search_custom: "https://duckduckgo.com/?q=%s"`), sin servidores de Opera.
8. **IA**: opcional con clave propia del usuario (`src/ai.rs`, `ai_base_url` por defecto `https://api.openai.com/v1`, `ai_model` `gpt-4o-mini`), no la Aria de Opera.

## 5. Servicios propietarios o inviables de clonar literalmente y su tratamiento

| Servicio de Opera | Evidencia [O] | Por qué no se puede clonar literalmente | Tratamiento en KAZE (observado) |
|---|---|---|---|
| **VPN gratuita** | `#51967`, `#51968`, `#51961`, `#51974`, `#48408`, `#48409`, `#52014`-`#52037`, `#48411` | Requiere red de servidores proxy de Opera; la VPN gratuita y la VPN Pro son servicios gestionados por Opera | KAZE no incluye VPN. Solo ofrece proxy manual: `Settings.proxy_enabled` (`false`), `proxy_host` (`""`), `proxy_port` (`8080`) en `src/state.rs`; no hay UI de VPN en las capturas. [O] |
| **VPN Pro** | `#51644`-`#51646`, `#51971`-`#51974`, `#52051`-`#52066`, `#53466`, `#42135` | Servicio de suscripción con cliente externo (`resources\opera_vpn_product_app`, permiso `vpnProPrivate`) y servidores propios | No implementado. [O] |
| **Opera AI / Aria** | Extensión `Opera AI` 9.85 (`sidebar_action.default_title: "Aria"`, `auth_token_scopes: "user:read shodan:aria subscriptions nestore:browser"`); hosts `*.opera-api.com`, `neon.opera.com`, `subscriptions.opera.com`; `#50781`-`#50802`, `#53669`-`#53678` | Modelo y backend propietarios, cuenta Opera, suscripciones y autenticación | `src/ai.rs`: puente opcional a un endpoint OpenAI-compatible `/chat/completions` con la clave del usuario, implementado con WinHTTP FFI; panel `ai` (`KAZE AI`) en `ui/06-sidebar.js`; sin datos ni servidores de Opera. [O] |
| **Sincronización de Opera Account** (marcadores, pestañas, contraseñas, Workspaces, Pinboards, My Flow entre dispositivos) | `#46926`, `#50625`-`#50648`, `#55425`-`#55429`, `#52475` (My Flow ordenador+móvil), `#47297` (pestañas y workspaces sincronizados), `#21566` `Unsynchronized Pinboard` | Requiere servicio de cuentas y sincronización en servidores de Opera | Sin sincronización: `ProfileStore` guarda todo en `%APPDATA%\KAZE\kaze-data.json` (`src/state.rs`: `Settings`, `Bookmark`, `HistoryEntry`, `DownloadEntry`, `Note`, `PinItem`, `FlowItem`, `SpeedDial`, `Stats`, `SessionTab`, `workspaces`). My Flow, Pinboards y Workspaces son locales. [O] |
| **Opera Cashback** | `#51642`, `#51976`-`#51994`, `#53001`; componente `Cashback Page` (`INST\resources\cashback_page_app`) | Programa comercial con socios, cuenta y backend de Opera | No implementado. [O] |
| **Contenido multimedia Air en CDN** | Boosts: `https://air.operacdn.com/zen_boost/${tipo}/${track}` (`service_worker.js`); Take a Break: `https://air.operacdn.com/zen_break/audios`, `/zen_break/mediapipe/face_landmarker.task` (`index.js`) | Los archivos de audio/voz y el modelo de MediaPipe son recursos propietarios servidos por Opera; copiarlos no sería lícito | KAZE sintetiza sonidos y respiración con Web Audio (`ui/04-audio.js`: osciladores binaurales, campanas, ruido, paisajes sonoros) y no descarga medios de Opera. [O] |
| **Reproductor (Player) con plataformas** | `#53040` (`The Player feature can handle your music and podcast playback for you. It integrates popular platforms and plays music in the background.`), `#53059`, `#53066` `Open Spotify`, `#53056`-`#53078` | Depende de servicios de streaming de terceros y de sus cuentas/suscripciones | KAZE no integra Spotify ni otros servicios; su reproductor es el motor de audio local de `ui/04-audio.js` (sonidos/boosts/ruido). [O] |
| **Ad blocker de Opera con listas y site fixes** | `#49507`, `#49508`, `#51847`-`#51851`, `#51872` `Opera Ad Blocker Site Fixes`, `#51884`-`#51915`; `PROBE\adblocker_data\*.easylist` (6 listas `uBlockOrigin/uAssets`), `PROBE\adblocker_rules.json` (6,6 MB ofuscados), componente `Stormcrow` | Las listas son públicas (`uBlockOrigin/uAssets`, con la licencia indicada en el propio repositorio), pero los «site fixes», reglas ofuscadas y actualizaciones vienen de Opera | KAZE usa listas estáticas locales en `src/blocklist.rs` (`AD_DOMAINS`, etc.) más `blocklist_extra` y `site_exceptions` del usuario (`src/state.rs`); `ad_block: true`, `tracker_block: true`, `dnt: true` por defecto. [O] |
| **Extensiones / Chrome Web Store / servidor de actualizaciones de Opera** | `update_url: https://extension-updates.opera.com/api/omaha/update/` en los 4 manifests; `#45139`, `#45221` (Chrome Web Store); `#55409` `Add to Opera` | KAZE usa WebView2, sin soporte de extensiones de Chrome en el código leído | No implementado. [I] |
| **Paneles de terceros en la barra lateral** (ChatGPT, WhatsApp, Instagram, TikTok, X, Discord, Slack, Telegram, etc.) | `#52429`-`#52438`; texto CDP de `chrome://sidebar-setup/`; `PROBE` `item_prefs` | Son servicios web de terceros que requieren cuenta y red | KAZE no los embebe; los paneles de KAZE son propios: `air`, `boosts`, `break`, `soundscapes`, `notes`, `bookmarks`, `history`, `downloads`, `pinboards`, `flow`, `ai`, `settings` (`ui/07-start.js` línea 4). [O] |
| **Modelo comercial: Search with Opera, anuncios/partner content, `default_partner_content.json`** | `#53547`-`#53580`; `INST\resources\default_partner_content.json` (148 025 bytes) | Depende de acuerdos con socios y de servidores de Opera | No implementado; KAZE usa DuckDuckGo por defecto y declara no usar servidores de Opera (`ui/07-start.js` línea 153). [O] |
| **Inara y puntos de uso** | `#53873`-`#53878`; `opera_browser.dll` (`usage_points_kitty_flow.cc`, `KittyWelcomeFlow`, `Zen Boost usage time`, `Take a Break usage time`, `Browser usage time`…) | Sistema propietario de gamificación/puntos y mascota | No observado en KAZE; `[?]` si se replicará. |

**Resumen de tratamiento:** KAZE conserva el concepto de calma y las funciones offline (respiración, binaurales sintetizados, sonidos sintetizados, Head Cleanse, notas, tableros, Flow local, marcadores, historial, descargas, ajustes), y evita todo lo que exige servidores de Opera o de terceros: no hay VPN, Aria, sincronización, Cashback, reproductor de streaming, extensiones Chrome ni CDN de Opera. La IA se ofrece como puente opcional con clave propia del usuario.

## 6. Web oficial consultada

- **URL:** `https://www.opera.com/air` (consultada el 2026-12-27 con `webfetch` en formato Markdown y HTML).
- **Título y meta descripción [O]:** `<title>Opera Air | The Internet, With Less Noise</title>`; `<meta name="description" content="Browser with less noise, fewer distractions, and gentle support when your focus starts to slip. Open Opera Air, get it done, and move on.">`.
- **Afirmaciones de la página (citas literales breves) [O]:**
  - «Opera Air — Simple. Minimalist. Uninterrupted. — A browser that fades into your flow.»
  - «FREE TO USE. FOREVER.»
  - «Designed to control your online time better»
  - «Pure Focus — By default, ads and notifications stay out of sight. Your attention stays where you want it.»
  - «Everything in balance — Soundscapes for when you need a little more energy. Gentle support when your focus starts to slip.»
  - «Clear your mind — Quick pauses when you need to reset. A clearer head, without breaking your flow.»
  - «Ready for a quieter internet?»
  - «Opera Air FAQ»
    - «Why would I switch to Opera Air? — Most browsers help you stay online. Opera Air is built to help you get what you came for and move on. It reduces distractions, helps you avoid rabbit holes, and supports better browsing habits without adding more work to your day.»
    - «Is Opera Air another mindfulness app? — No. … Mindfulness isn't the product. It's how the browser works on your behalf.»
    - «How does Opera Air help me avoid getting lost online? — … Opera Air helps you notice when a quick search turns into endless scrolling or when your focus starts to slip, making it easier to come back before minutes become hours.»
    - «Will Opera Air interrupt me while I'm browsing? — No. … Guidance appears when it matters and stays out of the way when it doesn't.»
    - «Do I lose control over my browsing? — Never. … the final choice is always yours.»
    - «Is my browsing data private? — Your privacy stays yours. …»
    - «Will Opera Air slow down my computer? — … support happens quietly in the background instead of becoming another thing competing for resources.»
    - «Is switching difficult? — No. You can quickly import your passwords, bookmarks and browser data…»
    - «What are Boosts? — Boosts are subtle moments of support designed to help you stay focused, clear your head, or keep your energy up when you need it.»
    - «What are Breaks? — Breaks are short guided pauses designed to help you reset, breathe, and come back feeling more refreshed.»
    - «Is Opera Air free? — Yes. Opera Air is free to download and use.»
    - «Why does Opera Air exist? — Because people already spend enough of their lives in a browser. We believe the browser should help you stay focused, avoid getting pulled under, and get back to your life feeling better than when you opened it.»
  - Enlaces de descarga observados en la página: `https://www.opera.com/computer/thanks?ni=opera_air&os=windows`.
- **Discrepancias entre la web y el producto instalado [O]:**
  - La página no menciona «binaural», «1–40 Hz», «Take a Break», «Eye Support» ni «Head Cleanse»: búsqueda en el HTML descargado → `Boosts` 4 coincidencias, `Breaks` 2, `Soundscapes` 2, `binaural` 0, `Head Cleanse` 0, `Eye Support` 0. Las funciones concretas (12 temas, 40 Hz, 25 Soundscapes, 16 ejercicios) solo se obtuvieron de los artefactos instalados.
  - `installer_prefs.json` (`INST\..\installer_prefs.json`) contiene una URL de bienvenida de primer arranque hacia `https://redir.opera.com/www.opera.com/air/firstrun/?…` [O; no se abrió].

## 7. Limitaciones del análisis y preguntas abiertas

### Limitaciones
1. **REA sin proveedor nativo:** `binary_overview` y `search_strings` fallaron por `provider_unavailable` (Ghidra/IDA/Kuna no configurados, Hopper no soportado en win32, Kuna no admite PE). No hay descompilación, imports/exports, secciones, recursos PE ni cadenas tipadas de REA. Solo se obtuvieron hashes/formatos PE vía `open_binary` e `inspect_artifact` (§2.3).
2. **Sin ejecución ni captura de red en este pase:** las funciones de nube (VPN, Aria, sincronización, Cashback) se documentan por manifests, cadenas y constantes de código, no por tráfico observado.
3. **HTML de CDP truncado a 40 000 caracteres por objetivo:** en `chrome://startpage/` y `chrome://sidebar-setup/` el volcado se corta antes de `<body>`; la UI visible se reconstruyó con `text`/`buttons` (sidebar-setup) y con la captura `02-startpage.png` (startpage, cuyo `text` estaba vacío). `chrome://address-bar-dropdown/` sí tiene body completo (solo un botón de feedback). `chrome://startpageshared/` tiene `html` de 235 bytes y texto vacío.
4. **Capturas con contenido no correspondiente:** de las 12 capturas originales del directorio:
   - `01-launch.png`, `02-startpage.png`, `03-relaunch.png`, `11-boosts.png` (solo muestra «Cargando…»), `11-break.png` (menú contextual de la barra lateral), `11-menu.png` (tooltip) sí corresponden a Opera Air.
   - `04-air-popup.png` es una ventana del **Explorador de Windows** (menú contextual de archivos), no Opera Air.
   - `10-home-fresh.png` y `11-air.png` muestran la ventana de **OpenCode** (sesión del agente), no Opera Air.
   - `20-kaze-proto.png` muestra una pantalla `Escribe tu PIN` sobre un collage monocromo de monumentos con bolas de discoteca y un avión; no se encontró la cadena «Escribe tu PIN» en los artefactos de Opera Air analizados y su nombre sugiere prototipo KAZE, por lo que **no se usa como evidencia de Opera Air**.
   - Capturas añadidas posteriormente (`23-kaze-ui-1.png` … `34-settings-look.png`) son de KAZE, no de Opera Air.
5. **«Head Cleanse»:** 0 coincidencias en todos los artefactos de Opera Air analizados (§3.3.4). No se pudo verificar de dónde viene el nombre.
6. **«Modo enfoque»:** la correspondencia con `Focus Features` / «Funciones de concentración» (`#50892`) es [I]; no se capturó el diálogo `Manage focus features…`.
7. **Base Chromium:** `159.0.8154.108` es [O] como cadena en `opera_browser.dll` y como `last_opera_version`/`last_loaded_browser_version` en perfiles, pero no se confirmó con una nota oficial de Opera. El campo `extensions.last_opera_version` del perfil real contiene `159.0.8154.108`, no `142.0.6098.64`, lo que conviene tener presente.
8. **Tipografía de Opera Air:** no determinada ([?]); el CSS usa `var(--opera-font-family)` y `var(--font-family)` y no se hallaron nombres de fuentes en las cadenas ni en los paquetes analizados.
9. **Archivos ofuscados no decodificados:** `PROBE\adblocker_rules.json`, `siteprefs.json`, `default_partner_content.json`, `browser.js` (prefijos `// ` y `*SPO*`); no se intentó su descifrado.
10. **Perfil real:** solo se leyeron claves de producto; no se incluyen marcadores, historial, contraseñas, tokens, cookies ni identificadores personales.
11. **Traducciones/errores de la extensión Take a Break:** con los diccionarios extraídos, `es-ES`/`es-419` tienen 289 claves frente a 290 de `en-US`/`en-GB` (falta `popup.hour`); `zenmod.start`/`zenmod.pause` en Boosts están traducidos de forma cruzada al español (`Start`→«Pausar», `Pause`→«Reanudar»). Son observaciones [O] del bundle, no necesariamente errores visibles en la UI.
12. **KAZE en desarrollo activo:** las afirmaciones sobre KAZE corresponden a los archivos leídos el 2026-12-27; pueden haber cambiado después.

### Preguntas abiertas
- ¿De dónde procede el nombre «Head Cleanse» y existe en otra versión de Opera Air o en documentación de Opera?
- ¿Cuál es la lista completa de opciones de `Manage focus features…` y de los diálogos de `chrome://sidebar-setup/` (más allá de lo capturado)?
- ¿Qué APIs expone `zenPrivate` / `zenPrivateZenBreak` exactamente? (Se ve su uso: `zenPrivate.setExtensionTimerInfo`, `ExtensionTimerState`, `reportExtensionUsage`, `ReportTrigger.FINISHED/STOPPED_BY_USER`, `zenPrivate` en Boosts y Take a Break; el conjunto completo no se enumeró.)
- ¿Qué determina el orden y la visibilidad de los ítems de la barra lateral (`item_prefs`) y cómo se sincroniza con `extensions.sidebar`?
- ¿Cuál es el proveedor/fuente de las listas de adblocker y de los «site fixes» de Opera, y se actualizan desde `opera.com`?
- ¿Opera Air usa la misma base que Opera One 142 (y por qué la versión de Chromium es 159.0.8154.108)?
- ¿Qué ocurre con `resources\*` de las extensiones de componente que no existen como carpetas en disco (¿se sirven desde `opera.pak`/`opera_browser.dll`)?
- ¿El sistema de puntos de Inara (`usage_points_kitty_flow.cc`) tiene contrapartida visual fuera de la mascota?
- ¿KAZE adoptará las 1–40 Hz (base 120 Hz) o mantiene 1–20 Hz (base 200 Hz) y los 9 sonidos sintetizados?

## Anexo A — Los 12 temas de Boosts

Datos de `PROBE\Default\Extensions\mlgoafdnenppocminhopgjkicnieaodp\2.5_0\themes\themes.json` y `themes\<id>\manifest.json` (títulos EN/ES de los diccionarios i18next del bundle; no se vuelca el JSON completo). Todos los temas tienen 40 opciones binaurales y 13 sonidos ambientales; `defaultVolume` binaural 0.1, música 0.5, sonido ambiental 0.4.

| Carpeta (`themes/<id>`) | Título EN | Título ES | `timer`/`defaultTimer` | Opciones música | Binaural por defecto | Música por defecto | Sonido por defecto | `latest` |
|---|---|---|---|---:|---|---|---|---|
| `001_dream_recall` | Dream Recall | Recuerdo de sueños | 30 | 64 | `binaurals_4hz` | `music_serene_sunset_glow` | `sounds_calm_sea_waves` | — |
| `002_deep_relaxation` | Deep Relaxation | Relajación profunda | `Infinity` | 64 | `binaurals_5hz` | `music_tranquil_evening_vibes` | `sounds_wind_and_ice_rain_in_winter_woods` | — |
| `005_calm_focus` | Calm Focus | Calma enfocada | `Infinity` | 64 | `binaurals_8hz` | `music_moonlit_dreamscape` | `sounds_calm_sea_waves` | — |
| `006_stress_relief` | Stress Relief | Alivio del Estrés | 30 | 64 | `binaurals_9hz` | `music_serendipity_sound_waves` | `sounds_earl_spring_humming_forest` | — |
| `007_positive_mood` | Positive Mood | Estado de ánimo positivo | 30 | 64 | `binaurals_10hz` | `music_silent_midnight_nights` | `sounds_rain_on_fall_countryside_yard` | — |
| `009_energized_focus` | Energized Focus | Enfoque energizado | 30 | 64 | `binaurals_12hz` | `music_comfort_zone_chill` | `sounds_birds_in_woods` | — |
| `010_mental_clarity` | Mental Clarity | Claridad mental | `Infinity` | 64 | `binaurals_14hz` | `music_peaceful_pause_moments` | `sounds_calm_sea_waves` | — |
| `011_motivation_boost` | Motivation Boost | Impulso de motivación | 30 | 64 | `binaurals_15hz` | `music_zen_garden_harmony` | `sounds_sunday_morning_spring_village_birds` | — |
| `012_analytical_focus` | Analytical Focus | Pensamiento analítico | 30 | 64 | `binaurals_16hz` | `music_soothed_soul_rhythms` | `sounds_woodlarks_in_countryside_ambience` | — |
| `015_peak_focus` | Peak Focus | Concentración máxima | `Infinity` | 64 | `binaurals_32hz` | `music_warm_sunset_embrace` | `sounds_calm_sea_waves` | — |
| `020_night_focus` | Night Focus | Enfoque Nocturno | 30 | 9 | `binaurals_6hz` | `music_forest` | `sounds_soothing_fireplace_crackling` | — |
| `021_flow_state` | Flow State | Estado de Flow | `Infinity` | 9 | `binaurals_14hz` | `music_forward_motion` | `sounds_calm_sea_waves` | `true` |

Notas de estructura [O]:
- Cada tema tiene claves `title`, `info`, `description`, `descriptionShort`, `cover`, `timer`, `defaultTimer`, `settings`; `021_flow_state` añade `latest: true`.
- Las descripciones cortas en inglés (claves `descriptionShort` resueltas en el diccionario) son, por tema: Dream Recall «Awaken memory.», Deep Relaxation «Unwind completely.», Calm Focus «Stay relaxed.», Stress Relief «Release tension.», Positive Mood «Lift your spirits.», Energized Focus «Power through.», Mental Clarity «Clear your mind.», Motivation Boost «Build momentum.», Analytical Focus «Clarify thinking.», Peak Focus «Sharpen attention.», Night Focus «Work quietly.», Flow State «Stay immersed.». [O; se citan solo las frases cortas]

## Anexo B — Soundscapes (25) y pistas

Declarados en `Boosts\2.5_0\index.js` (categorías `focus`, `work`, `relax`, `ambience`). Total: 25 soundscapes, 100 pistas.

| Categoría | Slug | Título | Binaural por defecto | Pistas |
|---|---|---|---:|---:|
| Focus | `flow_state` | Flow State | `binaurals_10hz` | 9 |
| Focus | `icebound_ambience` | Icebound Ambience | `binaurals_10hz` | 4 |
| Focus | `hyperfocus` | Hyperfocus | `binaurals_40hz` | 5 |
| Focus | `peak_focus` | Peak Focus | `binaurals_40hz` | 10 |
| Focus | `motivation_boost` | Motivation Boost | `binaurals_6hz` | 8 |
| Work | `matcha_in_the_system` | Matcha in the System | `binaurals_16hz` | 7 |
| Work | `where_we_meet` | Where We Meet | `binaurals_6hz` | 4 |
| Work | `notebook_full_of_sketches` | Notebook Full of Sketches | `binaurals_10hz` | 6 |
| Work | `calm_focus` | Calm Focus | `binaurals_10hz` | 8 |
| Work | `night_focus` | Night Focus | `binaurals_2hz` | 9 |
| Relax | `warm_hug` | Warm Hug | `binaurals_1hz` | 4 |
| Relax | `ethereal_ambience` | Ethereal Ambience | `binaurals_2hz` | 4 |
| Relax | `stress_relief` | Stress Relief | `binaurals_10hz` | 5 |
| Relax | `positive_mood` | Positive Mood | `binaurals_16hz` | 6 |
| Ambience | `babbling_brook` | Babbling Brook | 153 Hz / Δ6 | 1 |
| Ambience | `birds` | Birds | 101 Hz / Δ2 | 1 |
| Ambience | `fireplace` | Fireplace | 205 Hz / Δ10 | 1 |
| Ambience | `jungle` | Jungle | 220 Hz / Δ40 | 1 |
| Ambience | `night_river` | Night River | 205 Hz / Δ10 | 1 |
| Ambience | `ocean` | Ocean | 220 Hz / Δ40 | 1 |
| Ambience | `sea_waves` | Sea Waves | 101 Hz / Δ2 | 1 |
| Ambience | `spring_forest` | Spring Forest | 208 Hz / Δ16 | 1 |
| Ambience | `summer_night` | Summer Night | 153 Hz / Δ6 | 1 |
| Ambience | `winter_birdsong` | Winter Birdsong | 107 Hz / Δ2 | 1 |
| Ambience | `winter_rain` | Winter Rain | 208 Hz / Δ16 | 1 |

`isNew: true` en: `icebound_ambience`, `hyperfocus`, `matcha_in_the_system`, `where_we_meet`, `notebook_full_of_sketches`, `warm_hug`, `ethereal_ambience`, `night_river`, `summer_night`, `winter_birdsong`. [O]

## Anexo C — Take a Break: resumen numérico

| Tipo | Variantes (ID) | Totales (s) | Totales redondeados a min (ceil) |
|---|---|---|---:|
| Respiración | Destress (0), Refresh (1), Box (2), Relax (3) | 138, 192, 240, 295 | 3, 4, 4, 5 |
| Meditación | Mindfulness (10), Inner Calm (11), Harmony (12), Tranquility (13) | 441, 492, 632, 746 | 8, 9, 11, 13 |
| Escaneo corporal | Body Check (15), Head-to-Toe (16), Deep Awareness (17), Inner Body (18) | 443, 536, 671, 903 | 8, 9, 12, 16 |
| Cuello | Unwind (5), Pain Relief (6), Loosen Up (7), Tension Release (8) | 255, 454, 588, 825 | 5, 8, 10, 14 |

Totales calculados por el autor a partir de los `segments`/`sequence` de `PROBE\Default\Extensions\dbekdmnaopdgflfbkodfbackiiggdlhb\0.21_1\index.js` (duraciones en segundos; el código usa `Math.ceil(duration/60)` para mostrar minutos en varios lugares). Los valores pueden variar ligeramente porque el código incluye/omite la intro (`AFTER_INTRO_INDEX` / `updateExerciseVariants`) según el ajuste `Exercise intro`.

