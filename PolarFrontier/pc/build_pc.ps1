$ErrorActionPreference = 'Stop'

$pcDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Split-Path -Parent $pcDir
$rootDir = Split-Path -Parent $projectDir
$classesDir = Join-Path $pcDir 'classes'
$jarOut = Join-Path $pcDir 'PolarFrontierPC.jar'

function Find-JdkBin {
  $javac = Get-Command javac -ErrorAction SilentlyContinue
  if ($javac) { return Split-Path -Parent $javac.Source }
  $roots = @(
    'C:\Program Files\Eclipse Adoptium',
    'C:\Program Files\Java',
    'C:\Program Files\Microsoft'
  )
  foreach ($r in $roots) {
    if (Test-Path $r) {
      $hit = Get-ChildItem $r -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending |
        ForEach-Object { Join-Path $_.FullName 'bin' } |
        Where-Object { Test-Path (Join-Path $_ 'javac.exe') } |
        Select-Object -First 1
      if ($hit) { return $hit }
    }
  }
  throw 'JDK (javac) not found. Install JDK 11+ or add it to PATH.'
}

$jdkBin = Find-JdkBin
$javac = Join-Path $jdkBin 'javac.exe'
$jar = Join-Path $jdkBin 'jar.exe'

$srcFile = Join-Path $pcDir 'PolarFrontierPC.java'
$vpsFile = Join-Path $pcDir 'VpsDeployer.java'
$serverDir = Join-Path $projectDir 'server'
$sshJar = 'lib/jsch-0.2.21.jar'
$inputs = @($srcFile, $vpsFile, (Join-Path $serverDir 'relay.py'), (Join-Path $serverDir 'install.sh'), $MyInvocation.MyCommand.Path)
$newest = (Get-Item $inputs | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc
$needJar = -not (Test-Path $jarOut) -or ($newest -gt (Get-Item $jarOut).LastWriteTimeUtc)
if ($needJar) {
  if (Test-Path $classesDir) { Remove-Item $classesDir -Recurse -Force }
  New-Item -ItemType Directory -Path $classesDir | Out-Null

  Write-Host "JDK    : $jdkBin"
  Write-Host "Source : $srcFile"

  & $javac -encoding UTF-8 --release 11 -cp (Join-Path $pcDir $sshJar) -d $classesDir $srcFile $vpsFile
  if ($LASTEXITCODE -ne 0) { throw "javac failed with exit code $LASTEXITCODE" }

  # The installer uploads these files to the player's VPS.
  $resources = New-Item -ItemType Directory -Path (Join-Path $classesDir 'server')
  Copy-Item (Join-Path $serverDir 'relay.py'), (Join-Path $serverDir 'install.sh') $resources
  $manifest = Join-Path $classesDir 'MANIFEST.txt'
  Set-Content -Path $manifest -Value "Class-Path: $sshJar" -Encoding ASCII

  & $jar --create --file $jarOut --main-class PolarFrontierPC --manifest $manifest -C $classesDir .
  if ($LASTEXITCODE -ne 0) { throw "jar failed with exit code $LASTEXITCODE" }

  Remove-Item $classesDir -Recurse -Force
} else {
  Write-Host "PC JAR is already up to date (sources unchanged)."
}

$rootLauncher = Join-Path $rootDir 'PolarFrontier-PC.cmd'
$launcherContent = @"
@echo off
setlocal
set "ROOT=%~dp0"
set "JAR=%ROOT%PolarFrontier\pc\PolarFrontierPC.jar"
if not exist "%JAR%" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%ROOT%PolarFrontier\pc\build_pc.ps1"
)
where javaw >nul 2>&1
if %ERRORLEVEL%==0 (
  start "" javaw -jar "%JAR%" --web "%ROOT%PolarFrontier\web"
  exit /b 0
)
for /d %%D in ("C:\Program Files\Eclipse Adoptium\jdk-*" "C:\Program Files\Java\jdk-*") do (
  if exist "%%~D\bin\javaw.exe" (
    start "" "%%~D\bin\javaw.exe" -jar "%JAR%" --web "%ROOT%PolarFrontier\web"
    exit /b 0
  )
)
echo Java (JDK 11+) not found. Install Adoptium Temurin / OpenJDK and retry.
pause
"@
[System.IO.File]::WriteAllText($rootLauncher, $launcherContent, [System.Text.Encoding]::ASCII)

Write-Host "SUCCESS! PC JAR: $jarOut"
Write-Host "Launcher      : $rootLauncher"
