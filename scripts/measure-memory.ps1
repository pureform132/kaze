param(
  [string]$Exe = "$PSScriptRoot\..\dist\KAZE.exe",
  [string]$Url = "",
  [int]$WaitSeconds = 8,
  [switch]$FreshProfile,
  [string]$OutFile = ""
)

# Mide el uso de memoria de KAZE + todos sus procesos WebView2 hijos.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\measure-memory.ps1 -Exe dist\KAZE.exe -WaitSeconds 8

$ErrorActionPreference = 'Continue'
Get-Process kaze -ErrorAction SilentlyContinue | Stop-Process -Force | Out-Null
Start-Sleep -Milliseconds 600
if ($FreshProfile) {
  Remove-Item "$env:APPDATA\KAZE\kaze-data.json" -ErrorAction SilentlyContinue
}

$start = Get-Date
$argsList = @()
if ($Url) { $argsList += $Url }
$proc = if ($argsList.Count -gt 0) { Start-Process -FilePath $Exe -ArgumentList $argsList -PassThru } else { Start-Process -FilePath $Exe -PassThru }
$firstWindow = $null
for ($i = 0; $i -lt ($WaitSeconds * 10); $i++) {
  Start-Sleep -Milliseconds 100
  $p = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
  if ($p -and $p.MainWindowHandle -ne 0 -and -not $firstWindow) { $firstWindow = ((Get-Date) - $start).TotalMilliseconds }
  if (((Get-Date) - $start).TotalSeconds -ge $WaitSeconds) { break }
}
Start-Sleep -Milliseconds 500

$all = Get-CimInstance Win32_Process
$kazePids = @($all | Where-Object { $_.Name -eq 'kaze.exe' } | ForEach-Object { $_.ProcessId })
$set = New-Object System.Collections.Generic.HashSet[int]
$cmdById = @{}
foreach ($p in $all) { $cmdById[[int]$p.ProcessId] = [string]$p.CommandLine }
foreach ($id in $kazePids) { [void]$set.Add([int]$id) }
do {
  $added = $false
  foreach ($p in $all) {
    if ($p.Name -eq 'conhost.exe') { continue }
    if ($set.Contains([int]$p.ParentProcessId) -and -not $set.Contains([int]$p.ProcessId)) { [void]$set.Add([int]$p.ProcessId); $added = $true }
  }
} while ($added)
foreach ($p in $all) {
  if ($p.Name -eq 'msedgewebview2.exe' -and $p.CommandLine -like '*KAZE*WebView2*') { [void]$set.Add([int]$p.ProcessId) }
}

$rows = @()
foreach ($id in $set) {
  $gp = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($gp) {
    $cmd = if ($cmdById.ContainsKey([int]$id)) { $cmdById[[int]$id] } else { '' }
    $role = if ($gp.ProcessName -eq 'kaze') { 'app (Rust)' }
            elseif ($cmd -match '--type=([a-z-]+)') { $Matches[1] }
            elseif ($gp.ProcessName -eq 'msedgewebview2') { 'browser' }
            else { $gp.ProcessName }
    $rows += [pscustomobject]@{ Id = $gp.Id; Name = $gp.ProcessName; Role = $role; WorkingSetMB = [math]::Round($gp.WorkingSet64 / 1MB, 1); PrivateMB = [math]::Round($gp.PrivateMemorySize64 / 1MB, 1) }
  }
}
$totalWS = [math]::Round((($rows | Measure-Object WorkingSetMB -Sum).Sum), 1)
$totalPriv = [math]::Round((($rows | Measure-Object PrivateMB -Sum).Sum), 1)
$result = [pscustomobject]@{
  When = (Get-Date).ToString('o')
  Exe = (Resolve-Path $Exe).Path
  Url = $Url
  StartupToFirstWindowMs = if ($firstWindow) { [math]::Round($firstWindow) } else { $null }
  ProcessCount = $rows.Count
  TotalWorkingSetMB = $totalWS
  TotalPrivateMB = $totalPriv
  Processes = $rows
}
$result | ConvertTo-Json -Depth 4
if ($OutFile) {
  $dir = Split-Path -Parent $OutFile
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
  $result | ConvertTo-Json -Depth 4 | Set-Content -Encoding UTF8 $OutFile
}
