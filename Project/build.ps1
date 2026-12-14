param(
    [string]$Editor=$(if ($env:COCOS_CREATOR) { $env:COCOS_CREATOR } else { 'E:\CocosEditors\Creator\3.8.8\CocosCreator.exe' }),
    [switch]$DebugBuild
)
$ErrorActionPreference='Stop'
if (-not $DebugBuild) {
    python -X utf8 "$PSScriptRoot\tools\mobile-release.py" --editor $Editor
    exit $LASTEXITCODE
}
if (Test-Path -LiteralPath "$PSScriptRoot\art-source\ui\inventory-icons-active.json") {
    python -X utf8 "$PSScriptRoot\tools\inventory-redesign.py" verify
    if ($LASTEXITCODE -ne 0) { throw 'Inventory icon assets no longer match their registered generation. Reconcile before building.' }
}
if (Test-Path -LiteralPath "$PSScriptRoot\art-source\monsters\frame-animation-active.json") {
    python -X utf8 "$PSScriptRoot\tools\monster-frame-batch.py" guard
    if ($LASTEXITCODE -ne 0) { throw 'Active monster frame assets changed or reverted. Reconcile frame-animation-active.json and runtime assets before building.' }
}
$process=Start-Process -FilePath $Editor -ArgumentList @('--no-sandbox','--project',('"'+$PSScriptRoot+'"'),'--build',('"configPath='+$PSScriptRoot+'\build-config.json"')) -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput "$PSScriptRoot\build.log" -RedirectStandardError "$PSScriptRoot\build-stderr.log"
if($process.ExitCode -ne 36){throw "Creator failed: $($process.ExitCode)"}
node "$PSScriptRoot\tools\finish-build.cjs"
