param([int]$Port=9400)
$env:PORT=$Port
node "$PSScriptRoot\tools\serve.cjs"
