@echo off
setlocal
cd /d "%~dp0.."
set "HOST=127.0.0.1"
set "PORT=19437"
set "DEMO_BUILD_ROOT=%CD%\build\boss-home-gate-review"
set "URL=http://127.0.0.1:19437/?test=1&map=mengzhong&view=scene"
if not exist "%DEMO_BUILD_ROOT%\plaza-gate.txt" (
  echo Build the plaza preview with art-source\maps\boss-home-plaza-gate-20261214\tools\preview-build.ps1 first.
  pause
  exit /b 1
)
node -e "fetch('http://127.0.0.1:19437/plaza-gate.txt',{signal:AbortSignal.timeout(1400)}).then(async r=>process.exit((await r.text()).trim()==='boss-home-plaza-gate-20261214'?0:2)).catch(()=>process.exit(1))"
if errorlevel 2 (
  echo Port 19437 is in use by another service.
  pause
  exit /b 1
)
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)
echo Open "%URL%" in your browser.
echo Keep this window open while playing. Press Ctrl+C to stop the preview.
node tools/serve.cjs
