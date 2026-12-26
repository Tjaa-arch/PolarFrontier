$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Write-Host "=== Building Android APK ==="
powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'PolarFrontier\android\build.ps1')
if ($LASTEXITCODE -ne 0) { throw "Android build failed with $LASTEXITCODE" }

Write-Host "=== Building PC Edition ==="
powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'PolarFrontier\pc\build_pc.ps1')
if ($LASTEXITCODE -ne 0) { throw "PC build failed with $LASTEXITCODE" }

Write-Host "=== Both Android and PC builds are up to date ==="
