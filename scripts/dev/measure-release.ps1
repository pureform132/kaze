$ErrorActionPreference = 'Continue'
$base = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$exe = Join-Path $base 'dist\KAZE.exe'
$measure = Join-Path $base 'scripts\measure-memory.ps1'
Remove-Item (Join-Path $base 'research\memory-release.done') -ErrorAction SilentlyContinue

& $measure -Exe $exe -WaitSeconds 12 -FreshProfile -OutFile (Join-Path $base 'research\memory-release-start.json') | Out-Null
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 2

& $measure -Exe $exe -WaitSeconds 16 -Url 'https://example.com' -FreshProfile -OutFile (Join-Path $base 'research\memory-release-example.json') | Out-Null
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1

Set-Content -Path (Join-Path $base 'research\memory-release.done') -Value (Get-Date -Format o) -Encoding UTF8
