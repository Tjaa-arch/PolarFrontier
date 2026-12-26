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