param(
    [string]$StreamDockRoot = "$env:APPDATA\HotSpot\StreamDock",
    [string]$N3DeviceUUID = 'MBox-N3E ',
    [string]$N1DeviceUUID = 'MBox-N1E',
    [string]$Device293UUID = 'StreamDock[293S]'
)
$ErrorActionPreference = 'Stop'
$taskSource = $PSScriptRoot
if (!(Test-Path (Join-Path $taskSource 'com.community.orbitdock.sdPlugin/manifest.json'))) {
    $taskSource = Join-Path $taskSource 'dist'
}
$taskPluginSource = Join-Path $taskSource 'com.community.orbitdock.sdPlugin'
if (!(Test-Path (Join-Path $taskPluginSource 'orbitdock.exe'))) { throw 'Build first, or use Install.ps1 in the complete dist folder.' }
if (Get-Process -Name orbitdock -ErrorAction SilentlyContinue) { throw 'Exit Stream Dock from its tray icon before updating OrbitDock.' }
$taskPluginTarget = Join-Path $StreamDockRoot 'plugins/com.community.orbitdock.sdPlugin'
New-Item -ItemType Directory -Path $taskPluginTarget -Force | Out-Null
Get-ChildItem -LiteralPath $taskPluginSource | Where-Object Name -NE manifest.json | Copy-Item -Destination $taskPluginTarget -Recurse -Force
Copy-Item -LiteralPath (Join-Path $taskPluginSource 'manifest.json') -Destination $taskPluginTarget -Force
$taskModels = Get-Content -LiteralPath (Join-Path $taskSource 'profiles/index.json') -Raw | ConvertFrom-Json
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
Write-Host 'OrbitDock installed with 293S, N3 E and N1 E profiles. Fully exit and reopen Stream Dock, then select an OrbitDock profile for each device.'
