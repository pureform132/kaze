# Ejecuta las suites E2E existentes contra un KAZE.exe release con un perfil aislado por suite.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\dev\run-release-suites.ps1
# Las suites 0.3.0/0.4.0 (scripts\dev\v03-check.mjs y scripts\dev\v04-check.mjs) se ejecutan
# aparte porque arrancan y cierran sus propios procesos KAZE con perfiles temporales:
#   node scripts\dev\v04-check.mjs dist\KAZE.exe research\v04-check-result.json
#   node scripts\dev\v03-check.mjs dist\KAZE.exe research\v03-check-result.json
param([string]$Exe = "")
$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if (-not $Exe) { $Exe = Join-Path $root 'dist\KAZE.exe' }
Set-Location $root

$tmpExe = Join-Path $env:TEMP 'opencode\KAZE-suite.exe'
New-Item -ItemType Directory -Force (Split-Path -Parent $tmpExe) | Out-Null
Copy-Item $Exe $tmpExe -Force

$suites = @(
  @{ name = 'features';   file = 'scripts\dev\features-check.mjs';   log = 'research\logs-release-0.4.0-features.txt' },
  @{ name = 'navigation'; file = 'scripts\dev\navigation-check.mjs'; log = 'research\logs-release-0.4.0-navigation.txt' },
  @{ name = 'ai';         file = 'scripts\dev\ai-check.mjs';         log = 'research\logs-release-0.4.0-ai.txt' },
  @{ name = 'sound';      file = 'scripts\dev\sound-check.mjs';      log = 'research\logs-release-0.4.0-sound.txt' },
  @{ name = 'misc';       file = 'scripts\dev\misc-check.mjs';       log = 'research\logs-release-0.4.0-misc.txt' }
)

foreach ($s in $suites) {
  Get-Process KAZE-suite -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 600
  $iso = Join-Path $env:TEMP ("opencode\kaze-suite-" + $s.name)
  Remove-Item $iso -Recurse -Force -ErrorAction SilentlyContinue
  New-Item -ItemType Directory -Force "$iso\Roaming", "$iso\Local" | Out-Null
  $env:APPDATA = "$iso\Roaming"
  $env:LOCALAPPDATA = "$iso\Local"
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
  $env:KAZE_DEBUG = '1'
  Start-Process -FilePath $tmpExe | Out-Null
  Start-Sleep -Seconds 9
  $logFull = Join-Path $root $s.log
  cmd /c "node $($s.file) > `"$logFull`" 2>&1"
  $code = $LASTEXITCODE
  Write-Host "SUITE $($s.name) EXIT=$code"
  if (Test-Path $logFull) {
    Get-Content $logFull -Encoding UTF8 | Select-Object -Last 3
  }
  Get-Process KAZE-suite -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Milliseconds 700
}
