# Compila KAZE en modo release y copia el ejecutable a dist\KAZE.exe
# Uso: powershell -ExecutionPolicy Bypass -File scripts\build-release.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Asegura que las herramientas de Rust estén disponibles si rustup está instalado
$cargo = Get-Command cargo -ErrorAction SilentlyContinue
if (-not $cargo) {
  foreach ($candidate in @("$env:USERPROFILE\.cargo\bin\cargo.exe", "C:\kaze-tc\cargo\bin\cargo.exe")) {
    if (Test-Path $candidate) { $env:Path = (Split-Path $candidate) + ';' + $env:Path; $cargo = Get-Command cargo; break }
  }
}
if (-not $cargo) { throw 'No se encontró cargo. Instala Rust desde https://rustup.rs' }

cargo build --release -j 1
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

New-Item -ItemType Directory -Force (Join-Path $root 'dist') | Out-Null
Copy-Item (Join-Path $root 'target\release\kaze.exe') (Join-Path $root 'dist\KAZE.exe') -Force
$hash = Get-FileHash (Join-Path $root 'dist\KAZE.exe') -Algorithm SHA256
Write-Host ''
Write-Host "Listo: $($hash.Path)"
Write-Host "SHA-256: $($hash.Hash)"
