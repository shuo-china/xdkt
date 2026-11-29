$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskReport=Join-Path $taskRoot 'reports/equipment-enhancement-selected-second-20261115'
$taskConfig=Join-Path $taskRoot 'art-source/ui/equipment-enhancement-selected-second-20261115/build-config-independent.json'
$process=Start-Process -FilePath 'E:/CocosEditors/Creator/3.8.8/CocosCreator.exe' -ArgumentList @('--no-sandbox','--project',('"'+$taskRoot+'"'),'--build',('"configPath='+$taskConfig+'"')) -WorkingDirectory $taskRoot -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput "$taskReport/creator-independent.log" -RedirectStandardError "$taskReport/creator-independent-stderr.log"
if($process.ExitCode -ne 36){throw "Creator failed: $($process.ExitCode)"}
$taskOutput=(Get-Content -LiteralPath $taskConfig -Raw | ConvertFrom-Json).outputName
node "$PSScriptRoot/finish-build.cjs" "$taskRoot/build/$taskOutput"
if($LASTEXITCODE -ne 0){throw 'finish-build failed'}
Write-Output 'PASS independent Creator exit 36 and finish-build'
