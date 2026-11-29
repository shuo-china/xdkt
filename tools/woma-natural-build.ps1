$ErrorActionPreference='Stop'
$taskRoot=Split-Path -Parent $PSScriptRoot
$taskArt=Join-Path $taskRoot 'art-source/maps/woma-forest-natural-integration-20261114'
$taskReport=Join-Path $taskRoot 'reports/woma-forest-natural-integration-20261114'
$taskConfig=Get-Content -LiteralPath (Join-Path $taskRoot 'build-config.json') -Raw | ConvertFrom-Json
$taskConfig.outputName='woma-natural-review'
$taskConfigPath=Join-Path $taskArt 'build-review.json'
$taskConfig | ConvertTo-Json -Depth 15 | Set-Content -LiteralPath $taskConfigPath -Encoding utf8
$taskProcess=Start-Process -FilePath 'E:/CocosEditors/Creator/3.8.8/CocosCreator.exe' -ArgumentList @('--no-sandbox','--project',('"'+$taskRoot+'"'),'--build',('"configPath='+$taskConfigPath+'"')) -WorkingDirectory $taskRoot -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput (Join-Path $taskReport 'creator-review.log') -RedirectStandardError (Join-Path $taskReport 'creator-review-stderr.log')
if($taskProcess.ExitCode -ne 36){throw "Creator failed: $($taskProcess.ExitCode)"}
node (Join-Path $taskRoot 'tools/finish-build.cjs') (Join-Path $taskRoot 'build/woma-natural-review')
if($LASTEXITCODE -ne 0){throw 'Review finish-build failed'}
Write-Output 'Creator exit 36 and review finish-build passed'
