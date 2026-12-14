$ErrorActionPreference='Stop'
$caveReport='E:\game\Project\reports\centipede-cave-installed-20261104'
$caveArgs=@('--no-sandbox','--enable-logging','--project','"E:\game\Project"','--build','"configPath=E:\game\Project\build-config.json"')
$caveBuild=Start-Process -FilePath 'E:\CocosEditors\Creator\3.8.8\CocosCreator.exe' -ArgumentList $caveArgs -WorkingDirectory 'E:\game\Project' -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput ($caveReport+'\creator-build.log') -RedirectStandardError ($caveReport+'\creator-stderr.log')
[IO.File]::WriteAllText(($caveReport+'\creator-exit-code.txt'),[string]$caveBuild.ExitCode)
if($caveBuild.ExitCode -notin @(0,36)){throw "Creator failed: $($caveBuild.ExitCode)"}
python tools/centipede-cave.py restore_metadata
if($LASTEXITCODE -ne 0){throw 'Metadata preservation check failed'}
node tools/finish-build.cjs
if($LASTEXITCODE -ne 0){throw 'Web packaging failed'}
