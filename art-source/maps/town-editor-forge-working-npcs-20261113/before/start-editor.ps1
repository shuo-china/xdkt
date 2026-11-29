$ErrorActionPreference = 'Stop'
$TownHarmonyReady = $false
try { $TownHarmonyReady = (Invoke-RestMethod -Uri 'http://127.0.0.1:18774/api/health' -TimeoutSec 2).revision -eq 'town-editor-harmonious-layout-20261113' } catch {}
if (-not $TownHarmonyReady) {
    $TownHarmonyScript = Join-Path $PSScriptRoot '../town-harmony-server.py'
    Start-Process -FilePath (Get-Command python).Source -ArgumentList @('-u', ('"' + $TownHarmonyScript + '"'), '--port', '18774') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'qa/overlap-backend.log') -RedirectStandardError (Join-Path $PSScriptRoot 'qa/overlap-backend-errors.log') | Out-Null
    for ($TownHarmonyAttempt = 0; $TownHarmonyAttempt -lt 20; $TownHarmonyAttempt++) {
        Start-Sleep -Milliseconds 200
        try { if ((Invoke-RestMethod -Uri 'http://127.0.0.1:18774/api/health' -TimeoutSec 1).revision -eq 'town-editor-harmonious-layout-20261113') { $TownHarmonyReady = $true; break } } catch {}
    }
}
if (-not $TownHarmonyReady) { throw '城镇布局保存服务未能启动，请检查 qa/overlap-backend-errors.log。' }
$TownEditorAddress = 'http://127.0.0.1:18768/'
$TownEditorRunning = $false
try {
    $TownEditorScene = Invoke-RestMethod -Uri ($TownEditorAddress + 'scene.json') -TimeoutSec 2
    $TownEditorRunning = $TownEditorScene.grid.id -eq 'town-harmony-centered-grid-v1'
} catch {}
if (-not $TownEditorRunning) {
    $TownEditorPython = (Get-Command python -ErrorAction Stop).Source
    $TownEditorScript = Join-Path $PSScriptRoot 'versions/town-editor-reference-axis-20261113/server.py'
    Start-Process -FilePath $TownEditorPython -ArgumentList @('-u', ('"' + $TownEditorScript + '"'), '--port', '18768', '--data-dir', ('"' + (Join-Path $PSScriptRoot 'layouts') + '"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'qa/server.log') -RedirectStandardError (Join-Path $PSScriptRoot 'qa/server-errors.log') | Out-Null
    for ($TownEditorAttempt = 0; $TownEditorAttempt -lt 20; $TownEditorAttempt++) {
        Start-Sleep -Milliseconds 200
        try {
            $TownEditorScene = Invoke-RestMethod -Uri ($TownEditorAddress + 'scene.json') -TimeoutSec 1
            if ($TownEditorScene.grid.id -eq 'town-harmony-centered-grid-v1') { $TownEditorRunning = $true; break }
        } catch {}
    }
}
if ($TownEditorRunning) { Start-Process $TownEditorAddress }
else { throw '城镇编辑器未能启动，请检查 qa/server-errors.log。' }
