@echo off
setlocal
set "PCDIR=%~dp0"
set "JAR=%PCDIR%PolarFrontierPC.jar"
if not exist "%JAR%" (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%PCDIR%build_pc.ps1"
)
where javaw >nul 2>&1
if %ERRORLEVEL%==0 (
  start "" javaw -jar "%JAR%" --web "%PCDIR%..\web"
  exit /b 0
)
for /d %%D in ("C:\Program Files\Eclipse Adoptium\jdk-*" "C:\Program Files\Java\jdk-*") do (
  if exist "%%~D\bin\javaw.exe" (
    start "" "%%~D\bin\javaw.exe" -jar "%JAR%" --web "%PCDIR%..\web"
    exit /b 0
  )
)
echo Java (JDK 11+) not found. Install Adoptium Temurin / OpenJDK and retry.
pause
