$ErrorActionPreference='Stop'
$canyonReport='E:\game\Project\reports\demon-dragon-wasteland-installed-20261105'
$canyonArgs=@('--no-sandbox','--enable-logging','--project','"E:\game\Project"','--build','"configPath=E:\game\Project\build-config.json"')
$canyonBuild=Start-Process -FilePath 'E:\CocosEditors\Creator\3.8.8\CocosCreator.exe' -ArgumentList $canyonArgs -WorkingDirectory 'E:\game\Project' -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput ($canyonReport+'\creator-build.log') -RedirectStandardError ($canyonReport+'\creator-stderr.log')
[IO.File]::WriteAllText(($canyonReport+'\creator-exit-code.txt'),[string]$canyonBuild.ExitCode)
if($canyonBuild.ExitCode -notin @(0,36)){throw "Creator failed: $($canyonBuild.ExitCode)"}
python tools/demon-dragon-wasteland.py restore_metadata
if($LASTEXITCODE -ne 0){throw 'Metadata preservation check failed'}
node tools/finish-build.cjs *> ($canyonReport+"\finish-build.log")
if($LASTEXITCODE -ne 0){throw 'Web packaging failed'}
