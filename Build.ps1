param([switch]$SkipCompile)
$ErrorActionPreference = 'Stop'
Push-Location $PSScriptRoot
try {
    if (!(Test-Path node_modules/adm-zip)) { & npm.cmd ci --ignore-scripts --no-audit --no-fund; if ($LASTEXITCODE) { throw 'npm ci failed' } }
    & node scripts/prepare-profiles.cjs
    if ($LASTEXITCODE) { throw 'Profile preparation failed' }
    Push-Location upstream
    try {
        if (!$SkipCompile) {
            & cargo fetch --locked
            if ($LASTEXITCODE) { throw 'Dependency download failed' }
        }
        # freetype-sys 0.23 has a relative zlib include that fails on MSVC.
        $taskZlib = Get-ChildItem "$env:USERPROFILE\.cargo\registry\src\*\libz-sys-*\src\zlib\zlib.h" -ErrorAction SilentlyContinue | Select-Object -First 1
        $taskOldCflags = $env:CFLAGS
        if ($taskZlib) { $env:CFLAGS = "$taskOldCflags -I$($taskZlib.Directory.FullName)" }
        if (!$SkipCompile) {
            & cargo build --locked -p xtask
            if ($LASTEXITCODE) { throw 'Generator build failed' }
        }
        & .\target\debug\xtask.exe generate *> $null
        # First generation writes the manifest before reporting missing generated artwork.
        foreach ($taskArt in @('placeholder-art','brand-art','ann-art','asset-art','generate')) {
            & .\target\debug\xtask.exe $taskArt >> ..\art-build.log 2>&1
            if ($LASTEXITCODE) { throw "$taskArt failed; see art-build.log" }
        }
        if (!$SkipCompile) {
            & cargo build --locked --release -p sc-streamdeck --bin sc-streamdeck
            if ($LASTEXITCODE) { throw 'Plugin build failed' }
        }
    } finally { $env:CFLAGS = $taskOldCflags; Pop-Location }
    & node scripts/package.cjs
    if ($LASTEXITCODE) { throw 'Packaging failed' }
    & npm.cmd test
    if ($LASTEXITCODE) { throw 'Smoke tests failed' }
} finally { Pop-Location }
