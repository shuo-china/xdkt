param(
    [ValidateRange(1,65535)][int]$WebPort = 9400,
    [ValidateRange(1,65535)][int]$ServerPort = 9500
)
$ErrorActionPreference = 'Stop'
$server = Join-Path $PSScriptRoot 'server'
$client = Join-Path $PSScriptRoot 'Project'
if (!(Test-Path -LiteralPath "$server/node_modules/tsx")) { throw 'Run npm --prefix server ci first.' }
if (!(Test-Path -LiteralPath "$client/build/mobile-web/current.json")) { throw 'Run npm --prefix Project run build first.' }
if (!(Test-Path -LiteralPath "$server/.env")) { throw 'Set up server/.env using server/.env.example first.' }

# Run Node directly so the handle belongs to the server, including when the checkout path contains spaces.
$originalPort = $env:PORT
$originalOrigin = $env:GAME_SERVER_ORIGIN
$originalHost = $env:HOST
$backend = $null
try {
    $env:HOST = '127.0.0.1'
    $env:PORT = "$ServerPort"
    $env:GAME_SERVER_ORIGIN = "http://127.0.0.1:$ServerPort"
    $backend = Start-Process -FilePath 'node' -ArgumentList '--import','tsx','src/index.ts' -WorkingDirectory $server -PassThru -WindowStyle Hidden
    $ready = $false
    for ($i = 0; $i -lt 60 -and !$ready; $i++) {
        if ($backend.HasExited) { throw 'Backend exited. Run npm --prefix server start to inspect the error.' }
        try {
            $response = Invoke-WebRequest -UseBasicParsing -Uri "$env:GAME_SERVER_ORIGIN/api/v1/health" -TimeoutSec 2
            $ready = $response.StatusCode -eq 200
        } catch { Start-Sleep -Milliseconds 500 }
    }
    if (!$ready -or $backend.HasExited) { throw 'Backend health check failed. Check server/.env and MySQL.' }
    $env:PORT = "$WebPort"
    Write-Host "Open http://127.0.0.1:$WebPort/?devAccount=local1"
    & node (Join-Path $client 'tools/serve.cjs')
    if ($LASTEXITCODE) { throw "H5 gateway stopped ($LASTEXITCODE)" }
} finally {
    if ($backend -and !$backend.HasExited) { Stop-Process -InputObject $backend -ErrorAction SilentlyContinue }
    $env:PORT = $originalPort
    $env:GAME_SERVER_ORIGIN = $originalOrigin
    $env:HOST = $originalHost
}
