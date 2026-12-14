@echo off
setlocal
cd /d "%~dp0.."
set "PORT=19431"
set "HOST=127.0.0.1"
set "DEMO_BUILD_ROOT=%CD%\build\boss-home-crypt-review"
if not exist "%DEMO_BUILD_ROOT%\index.html" (
  echo Boss Home review build is missing. Build it first.
  pause
  exit /b 1
)
powershell -NoProfile -Command "$url='http://127.0.0.1:19431/boss-home.txt'; $build=(Get-Content -Raw -LiteralPath (Join-Path $env:DEMO_BUILD_ROOT 'boss-home.txt')).Trim(); for($i=0;$i -lt 24;$i++){try{if((Invoke-RestMethod $url -TimeoutSec 1).Trim() -eq $build){exit 0}}catch{}; if($i -eq 0){Start-Process -FilePath 'node.exe' -ArgumentList 'tools/serve.cjs' -WindowStyle Hidden}; Start-Sleep -Milliseconds 240}; exit 1"
if errorlevel 1 (
  echo Local preview server did not start on port 19431.
  pause
  exit /b 1
)
start "" "http://127.0.0.1:19431/?test=1&map=bossHomeTomb&view=scene"
