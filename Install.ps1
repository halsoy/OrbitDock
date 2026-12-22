param(
    [string]$StreamDockRoot,
    [string]$N3DeviceUUID = 'MBox-N3E ',
    [string]$N1DeviceUUID = 'MBox-N1E',
    [string]$Device293UUID = 'StreamDock[293S]',
    [switch]$Diagnose
)
$ErrorActionPreference = 'Stop'

function Test-StreamDockRoot([string]$Candidate) {
    (Test-Path -LiteralPath (Join-Path $Candidate 'config') -PathType Container) -and
    ((Test-Path -LiteralPath (Join-Path $Candidate 'plugins') -PathType Container) -or
     (Test-Path -LiteralPath (Join-Path $Candidate 'profiles') -PathType Container))
}

Write-Host 'OrbitDock installer - Windows x64 / Stream Dock 3.10 or newer'
Write-Host "Windows user data: $env:APPDATA"
Write-Host "PowerShell: $($PSVersionTable.PSVersion)"
Write-Host "Architecture: $env:PROCESSOR_ARCHITECTURE"
if ($StreamDockRoot) {
    $StreamDockRoot = [IO.Path]::GetFullPath($StreamDockRoot)
    if (!(Test-StreamDockRoot $StreamDockRoot)) {
        throw "No existing Stream Dock data folder found at '$StreamDockRoot'. Open Stream Dock once, or supply its actual data folder with -StreamDockRoot."
    }
} else {
    # Inspect existing app data only. Do not silently create a destination the host may never read.
    $taskCandidates = @()
    $taskStandard = Join-Path $env:APPDATA 'HotSpot/StreamDock'
    $taskCandidates += $taskStandard
    $taskVendors = @(Get-ChildItem -LiteralPath $env:APPDATA -Directory -ErrorAction SilentlyContinue |
        Where-Object Name -Match 'HotSpot|Stream.?Dock|MiraBox|AJAZZ|SOOMFON|FIFINE|VSD')
    foreach ($taskVendor in $taskVendors) {
        $taskCandidates += $taskVendor.FullName
        $taskCandidates += @(Get-ChildItem -LiteralPath $taskVendor.FullName -Directory -ErrorAction SilentlyContinue |
            Select-Object -ExpandProperty FullName)
    }
    $taskRoots = @($taskCandidates | Sort-Object -Unique | Where-Object { Test-StreamDockRoot $_ })
    if ($taskRoots.Count -eq 0) {
        throw 'No existing Stream Dock data folder found. Install/open Stream Dock once using your normal Windows account, then fully exit it and retry. For a custom location run Install.ps1 -StreamDockRoot followed by the data-folder path.'
    }
    if ($taskRoots.Count -gt 1) {
        Write-Host 'Multiple Stream Dock data folders found:'
        $taskRoots | ForEach-Object { Write-Host "  $_" }
        throw 'Select the folder used by your Stream Dock app with -StreamDockRoot. No files have been copied.'
    }
    $StreamDockRoot = $taskRoots[0]
}
Write-Host "Stream Dock data folder: $StreamDockRoot"
$taskPluginTarget = Join-Path $StreamDockRoot 'plugins/com.community.orbitdock.sdPlugin'
if ($Diagnose) {
    Write-Host "Plugin manifest present: $(Test-Path -LiteralPath (Join-Path $taskPluginTarget 'manifest.json'))"
    Write-Host "Plugin executable present: $(Test-Path -LiteralPath (Join-Path $taskPluginTarget 'orbitdock.exe'))"
    $taskInstalledPages = @(Get-ChildItem -LiteralPath (Join-Path $StreamDockRoot 'profiles') -Filter manifest.json -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { (Get-Content -LiteralPath $_.FullName -Raw) -match '"Name"\s*:\s*"OrbitDock ' })
    Write-Host "OrbitDock profile pages present: $($taskInstalledPages.Count)"
    Write-Host 'Diagnosis complete. No files were changed.'
    return
}
if (![Environment]::Is64BitOperatingSystem) { throw 'OrbitDock requires 64-bit Windows.' }
$taskSource = $PSScriptRoot
if (!(Test-Path (Join-Path $taskSource 'com.community.orbitdock.sdPlugin/manifest.json'))) {
    $taskSource = Join-Path $taskSource 'dist'
}
$taskPluginSource = Join-Path $taskSource 'com.community.orbitdock.sdPlugin'
if (!(Test-Path (Join-Path $taskPluginSource 'orbitdock.exe'))) { throw 'Download OrbitDock-StreamDock.zip from Releases, extract all files, and run Install.cmd inside the extracted folder. The GitHub source-code ZIP is not a built installer.' }
if (Get-Process -Name StreamDock,orbitdock -ErrorAction SilentlyContinue) { throw 'Fully exit Stream Dock from its system-tray icon before installing/updating OrbitDock, then run Install.cmd again.' }
# Validate every source page and destination collision before modifying an installation.
$taskModels = Get-Content -LiteralPath (Join-Path $taskSource 'profiles/index.json') -Raw | ConvertFrom-Json
foreach ($taskModel in $taskModels) {
    foreach ($taskPage in $taskModel.pages) {
        $null = Get-Content -LiteralPath (Join-Path $taskSource "profiles/$($taskModel.name)/$taskPage/manifest.json") -Raw | ConvertFrom-Json
        $taskExisting = Join-Path $StreamDockRoot "profiles/$taskPage/manifest.json"
        if ((Test-Path -LiteralPath $taskExisting) -and
            ((Get-Content -LiteralPath $taskExisting -Raw | ConvertFrom-Json).Name -ne $taskModel.name)) {
            throw "Profile ID collision: $taskExisting. No files have been copied."
        }
    }
}
New-Item -ItemType Directory -Path $taskPluginTarget -Force | Out-Null
Get-ChildItem -LiteralPath $taskPluginSource | Where-Object Name -NE manifest.json | Copy-Item -Destination $taskPluginTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $taskPluginSource 'manifest.json') -Destination $taskPluginTarget -Force
foreach ($taskModel in $taskModels) {
    $taskUUID = switch ($taskModel.name) { 'OrbitDock N3' { $N3DeviceUUID } 'OrbitDock N1' { $N1DeviceUUID } default { $Device293UUID } }
    foreach ($taskPage in $taskModel.pages) {
        $taskPageSource = Join-Path $taskSource "profiles/$($taskModel.name)/$taskPage"
        $taskPageTarget = Join-Path $StreamDockRoot "profiles/$taskPage"
        # These deterministic IDs belong only to OrbitDock; reject collisions with existing content.
        $taskExisting = Join-Path $taskPageTarget 'manifest.json'
        if (Test-Path $taskExisting) {
            $taskOld = Get-Content -LiteralPath $taskExisting -Raw | ConvertFrom-Json
            if ($taskOld.Name -ne $taskModel.name) { throw "Profile ID collision: $taskPageTarget" }
        }
        New-Item -ItemType Directory -Path $taskPageTarget -Force | Out-Null
        Get-ChildItem -LiteralPath $taskPageSource | Copy-Item -Destination $taskPageTarget -Recurse -Force
        $taskManifest = Get-Content -LiteralPath $taskExisting -Raw | ConvertFrom-Json
        $taskManifest.DeviceUUID = $taskUUID
        [IO.File]::WriteAllText($taskExisting, ($taskManifest | ConvertTo-Json -Depth 100), [Text.UTF8Encoding]::new($false))
    }
}
function Get-ExecutableDigest([string]$File) {
    $taskHash = [Security.Cryptography.SHA256]::Create()
    $taskStream = [IO.File]::OpenRead($File)
    try { [Convert]::ToBase64String($taskHash.ComputeHash($taskStream)) }
    finally { $taskStream.Dispose(); $taskHash.Dispose() }
}
$taskSourceHash = Get-ExecutableDigest (Join-Path $taskPluginSource 'orbitdock.exe')
if ((Get-ExecutableDigest (Join-Path $taskPluginTarget 'orbitdock.exe')) -ne $taskSourceHash) {
    throw 'Installed executable verification failed. Retry the installation.'
}
Write-Host "OrbitDock installed successfully: $taskPluginTarget"
$taskPageCount = @($taskModels | ForEach-Object { $_.pages }).Count
Write-Host "Installed plugin and $taskPageCount profile pages. Reopen Stream Dock and look for the OrbitDock action category and the OrbitDock 293S/N3/N1 profiles."
