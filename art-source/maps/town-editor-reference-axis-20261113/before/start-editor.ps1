$ErrorActionPreference = 'Stop'
$TownEditorAddress = 'http://127.0.0.1:18765/'
$TownEditorRunning = $false
try {
    $TownEditorScene = Invoke-RestMethod -Uri ($TownEditorAddress + 'scene.json') -TimeoutSec 2
    $TownEditorRunning = $TownEditorScene.grid.id -eq 'top-heroes-ground-0425-v1'
} catch {}
if (-not $TownEditorRunning) {
    $TownEditorPython = (Get-Command python -ErrorAction Stop).Source
    $TownEditorScript = Join-Path $PSScriptRoot 'server.py'
    Start-Process -FilePath $TownEditorPython -ArgumentList @('-u', ('"' + $TownEditorScript + '"'), '--port', '18765') -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $PSScriptRoot 'qa/server.log') -RedirectStandardError (Join-Path $PSScriptRoot 'qa/server-errors.log') | Out-Null
    for ($TownEditorAttempt = 0; $TownEditorAttempt -lt 20; $TownEditorAttempt++) {
        Start-Sleep -Milliseconds 200
        try {
            $TownEditorScene = Invoke-RestMethod -Uri ($TownEditorAddress + 'scene.json') -TimeoutSec 1
            if ($TownEditorScene.grid.id -eq 'top-heroes-ground-0425-v1') { $TownEditorRunning = $true; break }
        } catch {}
    }
}
if ($TownEditorRunning) { Start-Process $TownEditorAddress }
else { throw '城镇编辑器未能启动，请检查 qa/server-errors.log。' }
