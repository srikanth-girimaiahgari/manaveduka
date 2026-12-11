param([switch]$CheckOnly)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$log = Join-Path $env:LOCALAPPDATA 'ManaVeduka'
New-Item -Path $log -ItemType Directory -Force | Out-Null
$state = Join-Path $log 'deployed-sha.txt'

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command exited with code $LASTEXITCODE" }
}

Push-Location -LiteralPath $repo
try {
    if (!$CheckOnly -and ((Invoke-Checked git @('branch', '--show-current')) -ne 'main' -or
        (Invoke-Checked git @('status', '--porcelain')))) { return }
    $api = 'https://api.github.com/repos/srikanth-girimaiahgari/manaveduka/actions'
    $runs = Invoke-RestMethod "$api/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=1" -TimeoutSec 15
    $run = $runs.workflow_runs | Select-Object -First 1
    if (!$run -or $run.head_sha -notmatch '^[0-9a-f]{40}$') { return }
    $sha = $run.head_sha
    if (!$CheckOnly -and (Test-Path -LiteralPath $state) -and (Get-Content -LiteralPath $state -Raw).Trim() -eq $sha) { return }
    $jobs = Invoke-RestMethod "$api/runs/$($run.id)/jobs" -TimeoutSec 15
    if (!($jobs.jobs | Where-Object { $_.name -eq 'Publish tested image to GHCR' -and $_.conclusion -eq 'success' })) { return }
    if ($CheckOnly) { Write-Output "Verified published commit $sha."; return }

    $docker = Join-Path $env:LOCALAPPDATA 'Programs/DockerDesktop/resources/bin/docker.exe'
    if (!(Test-Path -LiteralPath $docker)) { $docker = (Get-Command docker.exe).Source }
    Invoke-Checked $docker @('info', '--format', '{{.ServerVersion}}') | Out-Null
    Invoke-Checked git @('fetch', 'https://github.com/srikanth-girimaiahgari/manaveduka.git', 'main')
    Invoke-Checked git @('merge-base', '--is-ancestor', $sha, 'FETCH_HEAD')
    git merge-base --is-ancestor HEAD $sha
    if ($LASTEXITCODE -eq 1) { return }
    if ($LASTEXITCODE -ne 0) { throw "Could not compare the local checkout to $sha" }
    Invoke-Checked git @('merge', '--ff-only', $sha)
    Invoke-Checked $docker @('compose', 'up', '-d', '--build', '--no-deps', 'app')
    $port = Invoke-Checked $docker @('compose', 'port', 'app', '3000')
    if ($port -notmatch ':(\d+)$') { throw 'Could not determine the app port.' }
    $health = 'http://127.0.0.1:' + $Matches[1] + '/health'
    for ($i = 0; $i -lt 12; $i++) {
        try {
            if ((Invoke-RestMethod $health -TimeoutSec 3).ok) {
                Set-Content -LiteralPath $state -Value $sha
                return
            }
        } catch { }
        Start-Sleep -Seconds 2
    }
    throw 'Updated app did not pass its health check.'
} catch {
    Set-Content -LiteralPath (Join-Path $log 'last-error.txt') -Value "$(Get-Date -Format o) $_"
    throw
} finally {
    Pop-Location
}
