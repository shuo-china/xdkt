param(
    [Parameter(Mandatory)][string]$LogFile,
    [string]$Database = 'xdkt',
    [string]$MySqlBinlog = 'D:\BtSoft\mysql\MySQL5.7\bin\mysqlbinlog.exe',
    [ValidateRange(1,128)][int]$SampleMiB = 32
)
$ErrorActionPreference = 'Stop'
$file = (Get-Item -LiteralPath $LogFile).FullName
$limit = [int64]$SampleMiB * 1MB
$maps = @{}
$bytesByTable = @{}
$start = 0L
$last = 4L
$roleBytes = 0L
$killRoleBytes = 0L
$paidKills = 0
$receipt = $false
$roleTable = "$Database.game_role"
$receiptTable = "$Database.game_monster_reward_receipt"

# DECODE-ROWS without -v prints row headers without the player values. Ignore
# SQL text and transactions cut by the sample boundary when attributing kills.
& $MySqlBinlog --no-defaults --base64-output=DECODE-ROWS "--stop-position=$limit" $file | ForEach-Object {
    if ($_ -match '^# at (\d+)\s*$') { $start = [int64]$Matches[1] }
    elseif ($_ -match '^#.*\bserver id \d+\s+end_log_pos (\d+)\s+(.*)$') {
        $end = [int64]$Matches[1]
        $header = $Matches[2]
        if ($end -gt $start -and $end -le $limit) {
            $last = $end
            if ($header -match 'Table_map: `([^`]+)`\.`([^`]+)` mapped to number (\d+)') {
                $maps[$Matches[3]] = "$($Matches[1]).$($Matches[2])"
            } elseif ($header -match '(Write|Update|Delete)_rows: table id (\d+)') {
                $op = $Matches[1]
                $table = $maps[$Matches[2]]
                if (!$table) { $table = '(unmapped)' }
                $bytes = $end - $start
                $bytesByTable[$table] += $bytes
                if ($table -ceq $receiptTable -and $op -eq 'Write') { $receipt = $true }
                if ($table -ceq $roleTable -and $op -eq 'Update') { $roleBytes += $bytes }
            } elseif ($header -match '\bXid = \d+') {
                if ($receipt -and $roleBytes -gt 0) {
                    $killRoleBytes += $roleBytes
                    $paidKills++
                }
                $receipt = $false
                $roleBytes = 0L
            } elseif ($header -match '\b(Anonymous_GTID|GTID)\b') {
                $receipt = $false
                $roleBytes = 0L
            }
        }
    } elseif ($_ -eq 'BEGIN') {
        $receipt = $false
        $roleBytes = 0L
    }
}
if ($LASTEXITCODE -ne 0) { throw "mysqlbinlog exited with $LASTEXITCODE" }
[pscustomobject]@{
    File = [IO.Path]::GetFileName($file)
    SampleBytes = $last - 4
    RoleUpdateBytesInConfirmedRewardTransactions = $killRoleBytes
    ConfirmedRewardTransactions = $paidKills
    RowEventBytesByTable = $bytesByTable
} | ConvertTo-Json -Depth 3
