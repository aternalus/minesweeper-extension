# Updates this Minesweeper extension folder to the latest version on GitHub.
# Run it by double-clicking update.bat (Windows).
$ErrorActionPreference = 'Stop'
$repo = 'aternalus/minesweeper-extension'
$dir  = $PSScriptRoot

function Get-Version { (Get-Content (Join-Path $dir 'manifest.json') -Raw | ConvertFrom-Json).version }
$old = Get-Version

if ((Test-Path (Join-Path $dir '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host 'Updating with git...'
    git -C $dir pull --ff-only
    if ($LASTEXITCODE -ne 0) { throw 'git pull failed' }
} else {
    Write-Host 'Downloading the latest version...'
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('minesweeper-' + [guid]::NewGuid())
    New-Item -ItemType Directory -Path $tmp | Out-Null
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        $zip = Join-Path $tmp 'latest.zip'
        Invoke-WebRequest -Uri "https://codeload.github.com/$repo/zip/refs/heads/main" -OutFile $zip -UseBasicParsing
        Expand-Archive -Path $zip -DestinationPath $tmp
        $src = Get-ChildItem -Path $tmp -Directory | Select-Object -First 1
        if (-not (Test-Path (Join-Path $src.FullName 'manifest.json'))) { throw 'Download looked wrong; nothing changed.' }
        # update.bat is running right now, so leave it alone while copying.
        Get-ChildItem -Path $src.FullName -Force | Where-Object { $_.Name -ne 'update.bat' } |
            Copy-Item -Destination $dir -Recurse -Force
    } finally {
        Remove-Item -Path $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }
}

$new = Get-Version
if ($old -eq $new) { Write-Host "Already up to date (version $new)." }
else { Write-Host "Updated $old -> $new." }
Write-Host 'Last step: open the Minesweeper popup and click Reload,'
Write-Host 'or click the reload icon on its card in chrome://extensions.'
