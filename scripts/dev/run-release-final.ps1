$ErrorActionPreference = 'Continue'
$base = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$exe = Join-Path $base 'dist\KAZE.exe'
Set-Location $base
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9223'
$env:KAZE_DEBUG = '1'

Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1
Remove-Item "$env:APPDATA\KAZE\kaze-data.json" -ErrorAction SilentlyContinue
Start-Process $exe | Out-Null
Start-Sleep -Seconds 10
node "scripts\dev\gallery.mjs" "$base\docs\screenshots" *> "$base\research\gallery-release.log"
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

Remove-Item "$env:APPDATA\KAZE\kaze-data.json" -ErrorAction SilentlyContinue
Start-Process $exe | Out-Null
Start-Sleep -Seconds 10
node "scripts\dev\misc-check.mjs" *> "$base\research\logs-release-misc.txt"
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1

Set-Content -Path "$base\research\release-final.done" -Value (Get-Date -Format o) -Encoding UTF8
