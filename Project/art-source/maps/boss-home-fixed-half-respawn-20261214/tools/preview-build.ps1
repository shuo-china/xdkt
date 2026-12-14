$ErrorActionPreference='Stop'
$project=(Resolve-Path -LiteralPath "$PSScriptRoot/../../../..").Path
$id=Split-Path -Path (Split-Path -Path $PSScriptRoot -Parent) -Leaf
$out=(Resolve-Path -LiteralPath "$project/../outputs/$id").Path
$stage="$project/temp/$id"
node "$PSScriptRoot/stage.cjs"
if($LASTEXITCODE -ne 0){throw "stage failed"}
$editor='E:/CocosEditors/Creator/3.8.8/CocosCreator.exe'
$proc=Start-Process -FilePath $editor -ArgumentList @('--no-sandbox','--project',$stage,'--build',"configPath=$out/creator-config.json") -WindowStyle Hidden -RedirectStandardOutput "$out/creator.log" -RedirectStandardError "$out/creator-error.log" -PassThru -Wait
if($proc.ExitCode -ne 36){throw "Creator exit $($proc.ExitCode)"}
$build="$project/build/boss-home-fixed-half-respawn-20261214-review"
node "$project/tools/finish-build.cjs" $build
if($LASTEXITCODE -ne 0){throw 'finish-build failed'}
$entry="$build/index.html"
$html=[IO.File]::ReadAllText($entry)
$rule='<script>if(new URLSearchParams(location.search).get("view")==="scene")document.documentElement.classList.add("art-review")</script><style>.art-review #project-debug,.art-review #project-map-selection,.art-review #project-attribute-trial-launcher{display:none!important}html.art-review,html.art-review body{background:#0e1e2a!important}@media (min-aspect-ratio: 9/16){.art-review #GameDiv{box-shadow:0 0 0 1px #6d6248,0 0 56px #07131d99}}</style>'
[IO.File]::WriteAllText($entry,$html.Replace('</head>',$rule+'</head>'),(New-Object Text.UTF8Encoding($false)))
Set-Content -Encoding ascii -Path "$build/boss-home.txt" -Value $id
Write-Output "Built $build"
