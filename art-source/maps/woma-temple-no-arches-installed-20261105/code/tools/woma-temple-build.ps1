$ErrorActionPreference='Stop'
$womaReport='E:\game\Project\reports\woma-temple-no-arches-installed-20261105'
$womaArgs=@('--no-sandbox','--enable-logging','--project','"E:\game\Project"','--build','"configPath=E:\game\Project\build-config.json"')
$womaBuild=Start-Process -FilePath 'E:\CocosEditors\Creator\3.8.8\CocosCreator.exe' -ArgumentList $womaArgs -WorkingDirectory 'E:\game\Project' -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput ($womaReport+'\creator-build.log') -RedirectStandardError ($womaReport+'\creator-stderr.log')
[IO.File]::WriteAllText(($womaReport+'\creator-exit-code.txt'),[string]$womaBuild.ExitCode)
if($womaBuild.ExitCode -notin @(0,36)){throw "Creator failed: $($womaBuild.ExitCode)"}
python tools/woma-temple.py restore_metadata
if($LASTEXITCODE -ne 0){throw 'Metadata preservation check failed'}
node tools/finish-build.cjs *> ($womaReport+'\finish-build.log')
if($LASTEXITCODE -ne 0){throw 'Web packaging failed'}
