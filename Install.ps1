param(
    [string]$StreamDockRoot,
    [string]$N3DeviceUUID = 'MBox-N3E ',
    [string]$N1DeviceUUID = 'MBox-N1E',
    [string]$Device293UUID,
    [switch]$Diagnose,
    [switch]$ReplaceProfiles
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
$taskExistingProfiles = @(Get-ChildItem -LiteralPath (Join-Path $StreamDockRoot 'profiles') -Directory -ErrorAction SilentlyContinue | ForEach-Object {
    $taskFile = Join-Path $_.FullName 'manifest.json'
    if (Test-Path -LiteralPath $taskFile) {
        try { [pscustomobject]@{ Folder=$_.FullName; Manifest=(Get-Content -LiteralPath $taskFile -Raw | ConvertFrom-Json) } } catch { }
    }
})
if (!$Device293UUID) {
    $taskPreserved293 = $taskExistingProfiles | Where-Object { $_.Manifest.Name -eq 'OrbitDock 293S' -and $_.Manifest.DeviceUUID -like 'StreamDock[[]293*' } | Select-Object -First 1
    if (!$ReplaceProfiles -and $taskPreserved293) {
        $Device293UUID = $taskPreserved293.Manifest.DeviceUUID
    }
}
if (!$Device293UUID) {
    $taskFamilies = @($taskExistingProfiles | Where-Object { $_.Manifest.Name -notlike 'OrbitDock *' } | ForEach-Object { $_.Manifest.DeviceUUID } |
        Where-Object { $_ -like 'StreamDock[[]293*' } | Sort-Object -Unique)
    if (!$taskFamilies.Count) {
        $taskFamilies = @($taskExistingProfiles | ForEach-Object { $_.Manifest.DeviceUUID } |
            Where-Object { $_ -like 'StreamDock[[]293*' } | Sort-Object -Unique)
    }
    if ($taskFamilies.Count -gt 1) { throw 'Several 293 device families exist. Choose the target family with -Device293UUID. No files have been copied.' }
    $Device293UUID = if ($taskFamilies.Count -eq 1) { $taskFamilies[0] } else { 'StreamDock[293S]' }
}
Write-Host "293 profile device family: $Device293UUID"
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
    if (!$ReplaceProfiles -and ($taskExistingProfiles | Where-Object { $_.Manifest.Name -eq $taskModel.name })) {
        Write-Host "Kept existing $($taskModel.name) pages and button settings. Use -ReplaceProfiles only to reset to bundled layouts."
        continue
    }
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

# Register native exports using the installed layout, including user-added/reordered pages.
# Stream Dock can then import/register the same layout instead of restoring bundled defaults.
if (Test-Path -LiteralPath (Join-Path $taskPluginTarget 'OrbitDock N1.streamDockProfile')) {
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    foreach ($taskModel in $taskModels) {
        $taskFirst = Get-ChildItem -LiteralPath (Join-Path $StreamDockRoot 'profiles') -Directory | ForEach-Object {
            $taskFile = Join-Path $_.FullName 'manifest.json'
            if (Test-Path -LiteralPath $taskFile) {
                try { $taskData = Get-Content -LiteralPath $taskFile -Raw | ConvertFrom-Json; if ($taskData.Name -eq $taskModel.name) { [pscustomobject]@{ Folder=$_.FullName; Manifest=$taskData } } } catch { }
            }
        } | Select-Object -First 1
        if (!$taskFirst) { continue }
        $taskPageIds = @($taskFirst.Manifest.Pages.Pages)
        if (!$taskPageIds.Count) { continue }
        $taskPageLocations = @{}
        foreach ($taskId in $taskPageIds) {
            if ($taskId -notmatch '^[A-Za-z0-9_-]+\.sdProfile$') { throw "Invalid page identifier in $($taskModel.name)." }
            $taskPageFolder = Join-Path $taskFirst.Folder "profiles/$taskId"
            if (!(Test-Path -LiteralPath (Join-Path $taskPageFolder 'manifest.json'))) { $taskPageFolder = Join-Path $StreamDockRoot "profiles/$taskId" }
            if (!(Test-Path -LiteralPath (Join-Path $taskPageFolder 'manifest.json'))) {
                throw "Invalid or missing page in $($taskModel.name). Existing pages were preserved, but native export registration failed."
            }
            $taskPageLocations[$taskId] = $taskPageFolder
        }
        $taskTempBase = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
        $taskStage = Join-Path $taskTempBase ('OrbitDock-profile-' + [Guid]::NewGuid().ToString('N'))
        New-Item -ItemType Directory -Path $taskStage -Force | Out-Null
        try {
            $taskIndex = 0
            foreach ($taskId in $taskPageIds) {
                $taskDestination = if ($taskIndex -eq 0) { $taskStage } else { Join-Path $taskStage "profiles/$taskId" }
                New-Item -ItemType Directory -Path $taskDestination -Force | Out-Null
                Get-ChildItem -LiteralPath $taskPageLocations[$taskId] | Where-Object Name -NE 'profiles' | Copy-Item -Destination $taskDestination -Recurse -Force
                $taskIndex++
            }
            $taskNative = Join-Path $taskPluginTarget ($taskModel.name + '.streamDockProfile')
            if (Test-Path -LiteralPath $taskNative) { Remove-Item -LiteralPath $taskNative }
            # Windows PowerShell/.NET Framework otherwise writes backslash entry names.
            $taskZip = [IO.Compression.ZipFile]::Open($taskNative, [IO.Compression.ZipArchiveMode]::Create)
            try {
                foreach ($taskExportFile in (Get-ChildItem -LiteralPath $taskStage -Recurse -File)) {
                    $taskEntry = $taskExportFile.FullName.Substring($taskStage.Length + 1).Replace('\', '/')
                    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($taskZip, $taskExportFile.FullName, $taskEntry) | Out-Null
                }
            } finally { $taskZip.Dispose() }
        } finally {
            $taskResolvedStage = [IO.Path]::GetFullPath($taskStage)
            if ($taskResolvedStage.StartsWith((Join-Path $taskTempBase 'OrbitDock-profile-'), [StringComparison]::OrdinalIgnoreCase)) {
                Remove-Item -LiteralPath $taskResolvedStage -Recurse -Force
            }
        }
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
Write-Host "Installed plugin; $taskPageCount bundled profile pages supplied (existing layouts preserved unless -ReplaceProfiles). Reopen Stream Dock and look for the OrbitDock action category and the OrbitDock 293S/N3/N1 profiles."
