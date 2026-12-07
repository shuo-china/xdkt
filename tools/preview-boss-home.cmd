@echo off
setlocal
cd /d "%~dp0.."
set "PORT=19427"
set "HOST=127.0.0.1"
set "DEMO_BUILD_ROOT=%CD%\build\boss-home-rounded-walls-review"
if not exist "%DEMO_BUILD_ROOT%\index.html" (
  echo Boss Home review build is missing. Build it first.
  pause
  exit /b 1
)
start "Boss Home local preview" /min cmd /k node tools\serve.cjs
powershell -NoProfile -Command "$ok=$false; for($i=0;$i -lt 20;$i++){try{if((Invoke-WebRequest 'http://127.0.0.1:19427/__demo_health' -UseBasicParsing -TimeoutSec 1).StatusCode -eq 200){$ok=$true;break}}catch{};Start-Sleep -Milliseconds 240}; if(-not $ok){exit 1}"
if errorlevel 1 (
  echo Local preview server did not start on port 19427.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:19427/?test=1&map=bossHome"
