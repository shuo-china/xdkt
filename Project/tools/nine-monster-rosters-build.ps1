$ErrorActionPreference='Stop'
$rosterReport='E:\game\Project\reports\nine-monster-map-rosters-20261105'
$rosterArgs=@('--no-sandbox','--enable-logging','--project','"E:\game\Project"','--build','"configPath=E:\game\Project\build-config.json"')
$rosterBuild=Start-Process -FilePath 'E:\CocosEditors\Creator\3.8.8\CocosCreator.exe' -ArgumentList $rosterArgs -WorkingDirectory 'E:\game\Project' -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput ($rosterReport+'\creator-build.log') -RedirectStandardError ($rosterReport+'\creator-stderr.log')
[IO.File]::WriteAllText(($rosterReport+'\creator-exit-code.txt'),[string]$rosterBuild.ExitCode)
if($rosterBuild.ExitCode -ne 36){throw "Creator failed: $($rosterBuild.ExitCode)"}
node tools/finish-build.cjs *> ($rosterReport+'\finish-build.log')
if($LASTEXITCODE -ne 0){throw 'Web packaging failed'}
Write-Output 'PASS Creator 36 and finish-build'
