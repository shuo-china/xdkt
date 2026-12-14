param([string]$Config)
$ErrorActionPreference = 'Stop'
$plan=Get-Content -LiteralPath $Config -Raw | ConvertFrom-Json
$o = (Resolve-Path -LiteralPath (Split-Path -Parent $Config)).Path.Replace('\','/')
$root = (Get-Location).Path.Replace('\','/')
if (!$o.StartsWith("$root/outputs/") -or $o -notmatch '^E:/[a-zA-Z0-9_./-]+$') {throw 'Use a dedicated E drive QA workspace'}
$db=$env:QA_MYSQL_BIN
$qa = Get-CimInstance Win32_Process -Filter "ProcessId=$($plan.mysqlPid)"
if ($qa.CommandLine -notlike "*--datadir=$o/db0 --port=33262*" -or $env:DB_PORT -ne '33262' -or $env:DB_HOST -ne '127.0.0.1' -or $env:NODE_ENV -ne 'test') { throw 'Unexpected QA DB process' }
$mysqlProcess = Get-Process -Id $qa.ProcessId
$original=$mysqlProcess.ProcessorAffinity
try {
  $mysqlProcess.ProcessorAffinity = [IntPtr]80
  foreach ($task in $plan.tasks) {
    $testScene = $task.name
    if ($testScene -notmatch '^[a-zA-Z0-9_]+$'){throw 'Unsafe fixture name'}
    $env:DB_NAME = "v2_bench_$testScene"
    $env:MONSTER_REWARD_DIR = "$o/db-limit-$testScene"
    $env:STAGES = $task.stages
    $env:PORT = '19684'
    $env:SCENE = $task.scene
    $env:SECONDS_PER_STAGE = $task.seconds
    $env:QA_MBPS=$task.rate
    $env:QA_LATENCY=$task.latency
    $env:QA_JITTER=$task.jitter
    $env:QA_STALL=$task.stall
    $env:QA_EVENTS=$task.events
    $env:QA_EVENT_PERIOD=$task.period
    $env:QA_RUN='rc2qa'
    $env:QA_STOP="$o/log/$testScene.stop"
    $work=if ($task.baseline) {"$o/baseline/server"} else {"$root/server"}
    & "$db/mysql.exe" --no-defaults '--host=127.0.0.1' --port=33262 --user=root -e "CREATE DATABASE $env:DB_NAME CHARACTER SET utf8mb4"
    if ($LASTEXITCODE) {throw 'QA schema failed'}
    if($env:DB_NAME -notmatch '^v2_bench_\w+$'){throw 'Unsafe fixture name'}
    $driver = Start-Process node -ArgumentList "--require tsx/cjs tests/load-v2.cjs" -WorkingDirectory $work -WindowStyle Hidden -RedirectStandardOutput "$o/log/$testScene.jsonl" -RedirectStandardError "$o/log/$testScene.err" -PassThru
    $driver.ProcessorAffinity = [IntPtr]65280
    $child=$null
    for($i=0; $i -lt 80; $i++) {
      Start-Sleep -Milliseconds 100
      $child = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($driver.Id)" | Where-Object { $_.CommandLine -like '*load-v2.cjs server' -and $_.Name -eq 'node.exe' } | Select-Object -First 1
      if ($child) {break}
    }
    if (!$child) {throw 'No QA server'}
    $worker = Get-Process -Id $child.ProcessId
    $worker.ProcessorAffinity = [IntPtr]80
    Write-Output "$testScene $($driver.Id) $($driver.ProcessorAffinity) $($worker.Id) $($worker.ProcessorAffinity) $($mysqlProcess.ProcessorAffinity)"
    $start=Get-Date
    $elapsed=0
    $total=$worker.CPU+$mysqlProcess.CPU
    while (!$driver.HasExited -and !$worker.HasExited) {
      Start-Sleep -Milliseconds 1000
      $worker.Refresh()
      $mysqlProcess.Refresh()
      if($worker.HasExited){break}
      $now=((Get-Date)-$start).TotalSeconds
      $seconds=$worker.CPU+$mysqlProcess.CPU
      $rate=[Math]::Round(($seconds-$total)*50/($now-$elapsed),1)

      $free=[Math]::Round([System.IO.DriveInfo]::new("E").AvailableFreeSpace/1GB,2)
      if($free -lt 16) {Set-Content -LiteralPath $env:QA_STOP -Value 'Disk space low'}
      if ([int]$env:SECONDS_PER_STAGE -gt 1000 -and $now-$elapsed -lt 30) {continue}
      $elapsed=$now
      $total=$seconds
      [pscustomobject]@{freeGiB=$free;t=[Math]::Round($now,2);utc=[DateTime]::UtcNow.ToString('o');pct=$rate;nodeMiB=[Math]::Round($worker.WorkingSet64/1MB);mysqlMiB=[Math]::Round($mysqlProcess.WorkingSet64/1MB)} | ConvertTo-Json -Compress | Add-Content -LiteralPath "$o/log/$testScene-cpu.jsonl" -Encoding utf8
    }
    $driver.WaitForExit()
    if($driver.ExitCode) {throw 'Load fault'}
    Write-Output "$testScene done"
  }
} finally { $mysqlProcess.ProcessorAffinity = $original }
