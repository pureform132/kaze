# Rendimiento y memoria

Objetivo de diseño: **correr en torno a 250 MB de RAM**, con un proceso Rust mínimo y el menor número posible de vistas WebView2 vivas.

## Resumen de resultados (release)

Binario: `dist/KAZE.exe` (release, 3 798 528 bytes, SHA-256 `A285151CBBBB56A4412037D126439962CD498025FD904B34E9D8D295B9D9E87E`).  
Runtime: Microsoft Edge WebView2 **159.0.4402.78**.  
Equipo: Windows x64, 4 GB de RAM, pantalla 1366×768, DPI 100 %.

| Escenario | Procesos KAZE + WebView2 | Tiempo hasta primera ventana | Working set sumado | Memoria privada sumada | Proceso Rust `kaze.exe` |
|---|---:|---:|---:|---:|---|
| Portada `kaze://start` (sin páginas externas), 12 s tras iniciar | 7 | **1551 ms** | **320.3 MB** | **219.5 MB** | 18.0 MB WS / 3.6 MB privada |
| Página real `https://example.com`, 11 s tras iniciar | 8 | — | **412 MB** | **179 MB** | 19 MB WS / 4 MB privada |

El detalle de la portada (archivo `research/memory-release-start.json`):

| Proceso | Rol | Working set | Privada |
|---|---|---:|---:|
| `KAZE` | app Rust | 18.0 MB | 3.6 MB |
| `msedgewebview2` | browser | 107.3 MB | 50.6 MB |
| `msedgewebview2` | gpu-process | 65.4 MB | 89.5 MB |
| `msedgewebview2` | renderer (interfaz) | 69.1 MB | 55.1 MB |
| `msedgewebview2` | utility | 33.2 MB | 10.7 MB |
| `msedgewebview2` | utility | 16.7 MB | 7.0 MB |
| `msedgewebview2` | crashpad-handler | 10.6 MB | 3.0 MB |
| **Total** | | **320.3 MB** | **219.5 MB** |

La medición con `https://example.com` está en `research/memory-release-example.txt`.

## ¿Cumple los 250 MB?

- **Memoria privada total del conjunto: sí.** 219.5 MB en la portada y 179 MB con `example.com`, por debajo de 250 MB en las dos mediciones release. El proceso Rust de KAZE apenas usa 3.6–4 MB privados.
- **Working set sumado: no en sentido estricto.** 320.3 MB en la portada y 412 MB con una página. Windows cuenta las páginas compartidas (DLLs de WebView2, GPU, etc.) en el working set de cada proceso, de modo que sumar working sets sobrecuenta la memoria física real. Aun así, el total de WebView2 es el factor dominante y supera 250 MB.
- **Por qué:** KAZE no reimplementa un motor de renderizado; usa WebView2, el Chromium que ya está en Windows. WebView2 levanta como mínimo su proceso browser, GPU, utilidades, crashpad y un renderer por la interfaz; una página externa añade otro renderer. Esa base es la que fija el mínimo práctico. El objetivo de 250 MB se cumple en memoria privada y queda por encima en working set sumado.

Comparación con el build de desarrollo (`target/debug/kaze.exe`, con consola y sin optimizar): 437.6 MB de working set sumado y 223.9 MB privados en la portada (incluye `conhost`). El build release reduce el proceso Rust y elimina la consola.

## Qué hace KAZE para gastar poco

1. **Un solo proceso nativo Rust** para estado, pestañas, historial, marcadores, descargas, bloqueo de peticiones, persistencia e IPC.
2. **Páginas internas sin WebView2 de contenido**: portada, Configuración, Acerca de y Rendimiento se dibujan en el WebView de la interfaz.
3. **Creación perezosa** de vistas WebView2: una pestaña externa en segundo plano no crea proceso hasta que se activa.
4. **Modo Ultra ligero (por defecto)**: como máximo una vista de contenido viva. Al cambiar de pestaña se cierra la anterior y se recarga la nueva (Equilibrado = 2; Completo = todas).
5. **Bonsái pausable**: deja de animarse cuando no se ve (p. ej. en Configuración) y cuando una página externa ocupa el área de contenido sin barra lateral; en ese caso el canvas se oculta y no consume RAF.
- **Sin frameworks JS**: la interfaz es HTML/CSS/JS vanilla; las fuentes WOFF2 se incrustan una vez y las páginas internas no hacen peticiones de red.
6. **Sin actualizador, sin telemetría y sin procesos en segundo plano** tras cerrar: el proceso termina con la ventana.
7. **Release con `opt-level = "s"`, `strip = true`, `panic = "abort"`**: `KAZE.exe` pesa 3.62 MB.

## Cómo medir

### Portada (script incluido)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\measure-memory.ps1 `
  -Exe dist\KAZE.exe -WaitSeconds 12 -FreshProfile `
  -OutFile research\memory-release-start.json
```

`scripts/measure-memory.ps1`:

1. Cierra procesos `kaze` previos y, con `-FreshProfile`, borra `%APPDATA%\KAZE\kaze-data.json`.
2. Lanza `KAZE.exe` y mide el tiempo hasta que aparece la primera ventana (`MainWindowHandle != 0`).
3. Reúne todos los procesos `kaze.exe` y sus descendientes (árbol `ParentProcessId`), más los `msedgewebview2.exe` cuya línea de comandos contiene `KAZE\WebView2`; excluye `conhost.exe`.
4. Suma `WorkingSet64` y `PrivateMemorySize64` de `Get-Process` y guarda el JSON con el desglose por proceso y rol (`app`, `browser`, `gpu-process`, `renderer`, `utility`, `crashpad-handler`).

### Página real

```powershell
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep -Milliseconds 900
$start = Get-Date
Start-Process "dist\KAZE.exe" -ArgumentList "https://example.com"
Start-Sleep -Seconds 11
$ps = Get-Process kaze,msedgewebview2 -ErrorAction SilentlyContinue |
  Where-Object { $_.ProcessName -eq 'kaze' -or $_.StartTime -gt $start }
$ps | ForEach-Object { "{0} WS={1}MB Priv={2}MB" -f $_.ProcessName,[int]($_.WorkingSet64/1MB),[int]($_.PrivateMemorySize64/1MB) }
"TOTAL WS={0}MB PRIV={1}MB COUNT={2}" -f [int](($ps|Measure-Object WorkingSet64 -Sum).Sum/1MB),[int](($ps|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB),$ps.Count
```

## Límites de la medición

- Las cifras dependen de la versión del runtime WebView2, de la GPU y del controlador, del escalado, de la página cargada, de las extensiones de Windows y de la carga del sistema. Este equipo tenía 4 GB de RAM y otras aplicaciones abiertas (incluido un juego).
- La memoria de WebView2 se reparte entre varios procesos; la suma de working sets no equivale a la memoria física incremental.
- No se midió con decenas de pestañas abiertas: en modo Ultra ligero las pestañas inactivas no conservan proceso.
- El tiempo de arranque «hasta primera ventana» es 1551 ms en la medición del 28/12/2026; la UI puede tardar un poco más en estar lista en arranques fríos (la extracción del cargador embebido y la inicialización de WebView2 solo se hacen una vez por proceso).
