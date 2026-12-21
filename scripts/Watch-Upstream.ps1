param(
    [switch]$Initialize,
    [switch]$NoNotify,
    [string]$StateDirectory,
    [string]$FixturePath
)
$ErrorActionPreference = 'Stop'
$taskProject = Split-Path $PSScriptRoot -Parent
if (!$StateDirectory) { $StateDirectory = Join-Path $taskProject 'monitoring' }
New-Item -ItemType Directory -Path $StateDirectory -Force | Out-Null
$taskStateFile = Join-Path $StateDirectory 'upstream-state.json'
$taskRepo = 'cig-oss/sc-stardeck-plugin'
$taskBase = "https://api.github.com/repos/$taskRepo"
$taskUtf8 = [Text.UTF8Encoding]::new($false)
$taskHeaders = @{ 'User-Agent' = 'OrbitDock-Upstream-Watcher'; Accept = 'application/vnd.github+json' }
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

function Save-TaskFile([string]$File, [string]$Content) {
    $taskTempFile = "$File.tmp"
    [IO.File]::WriteAllText($taskTempFile, $Content, $taskUtf8)
    Move-Item -LiteralPath $taskTempFile -Destination $File -Force
}
function Get-TaskApi([string]$Suffix) {
    Invoke-RestMethod -Uri "$taskBase$Suffix" -Headers $taskHeaders -TimeoutSec 40
}
function Show-TaskNotification([string]$Title, [string]$Message) {
    if ($NoNotify) { return }
    try {
        [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        [Windows.UI.Notifications.ToastNotification, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
        [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
        $taskXml = [Windows.Data.Xml.Dom.XmlDocument]::new()
        $taskTitleXml = [Security.SecurityElement]::Escape($Title)
        $taskMessageXml = [Security.SecurityElement]::Escape($Message)
        $taskXml.LoadXml("<toast><visual><binding template='ToastGeneric'><text>$taskTitleXml</text><text>$taskMessageXml</text></binding></visual></toast>")
        $taskToast = [Windows.UI.Notifications.ToastNotification]::new($taskXml)
        $taskAppId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
        [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($taskAppId).Show($taskToast)
    } catch {
        # The saved report remains available if Windows notifications are disabled.
        Save-TaskFile (Join-Path $StateDirectory 'notification-error.txt') $_.Exception.Message
    }
}

$taskState = @{
    repository = $taskRepo; branch = 'main'; lastSeenCommit = $null
    lastSeenRelease = $null; lastSeenTags = @(); lastCheckedUtc = $null
    lastError = $null; appliedCommit = $null; lastChangeReport = $null
}
if (Test-Path -LiteralPath $taskStateFile) {
    $taskSaved = Get-Content -LiteralPath $taskStateFile -Raw | ConvertFrom-Json
    foreach ($taskProperty in $taskSaved.PSObject.Properties) { $taskState[$taskProperty.Name] = $taskProperty.Value }
}
try {
    $taskFixture = $null
    if ($FixturePath) {
        $taskFixture = Get-Content -LiteralPath $FixturePath -Raw | ConvertFrom-Json
        $taskBranch = $taskFixture.branch
        $taskHead = $taskFixture.head
        $taskReleases = @($taskFixture.releases)
        $taskTags = @($taskFixture.tags)
    } else {
        $taskMetadata = Get-TaskApi ''
        $taskBranch = $taskMetadata.default_branch
        $taskHead = Get-TaskApi "/commits/$([Uri]::EscapeDataString($taskBranch))"
        $taskReleases = Get-TaskApi '/releases?per_page=1'
        $taskTags = Get-TaskApi '/tags?per_page=30'
    }
    if ($taskHead.sha -notmatch '^[0-9a-f]{40}$') { throw 'GitHub returned no valid commit identifier.' }
    $taskRelease = $taskReleases | Where-Object { $_ -and !$_.draft } | Select-Object -First 1
    $taskReleaseId = if ($taskRelease) { [string]$taskRelease.id } else { $null }
    $taskTagNames = @($taskTags | Where-Object { $_ } | ForEach-Object { [string]$_.name })
    $taskHadBaseline = [bool]$taskState.lastSeenCommit
    if ($Initialize -or !$taskHadBaseline) {
        $taskBaselineFile = Join-Path $taskProject 'upstream.json'
        if (Test-Path -LiteralPath $taskBaselineFile) {
            $taskApplied = (Get-Content -LiteralPath $taskBaselineFile -Raw | ConvertFrom-Json).baselineCommit
        } else {
            $taskApplied = & git -C (Join-Path $taskProject 'upstream') rev-parse HEAD 2>$null
            if ($LASTEXITCODE -ne 0) { throw 'Could not read the local port source baseline.' }
        }
        if ([string]$taskApplied -notmatch '^[0-9a-f]{40}$') { throw 'The local upstream baseline is invalid.' }
        $taskState.appliedCommit = ([string]$taskApplied).Trim()
        $taskState.lastSeenCommit = $taskHead.sha
        $taskState.lastSeenRelease = $taskReleaseId
        $taskState.lastSeenTags = $taskTagNames
        $taskState.branch = $taskBranch
        $taskState.lastCheckedUtc = [DateTime]::UtcNow.ToString('o')
        $taskState.lastError = $null
        Save-TaskFile $taskStateFile ($taskState | ConvertTo-Json -Depth 12)
        Write-Output "Initialized upstream watcher at $($taskHead.sha.Substring(0, 12)); local port baseline $($taskState.appliedCommit.Substring(0, 12))."
        exit 0
    }
    $taskNewCommit = $taskHead.sha -ne $taskState.lastSeenCommit
    $taskNewRelease = $taskReleaseId -and $taskReleaseId -ne $taskState.lastSeenRelease
    $taskNewTags = @($taskTagNames | Where-Object { $_ -notin @($taskState.lastSeenTags) })
    $taskBranchChanged = $taskBranch -ne $taskState.branch
    $taskHasChange = $taskNewCommit -or $taskNewRelease -or $taskNewTags.Count -gt 0 -or $taskBranchChanged
    if ($taskHasChange) {
        $taskCompare = $null
        if ($taskNewCommit) {
            if ($taskFixture) { $taskCompare = $taskFixture.compare }
            else { $taskCompare = Get-TaskApi "/compare/$($taskState.lastSeenCommit)...$($taskHead.sha)" }
        }
        $taskNow = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'W. Europe Standard Time')
        $taskLines = [Collections.Generic.List[string]]::new()
        $taskLines.Add('# OrbitDock upstream update')
        $taskLines.Add('')
        $taskLines.Add("Detected: $($taskNow.ToString('yyyy-MM-dd HH:mm')) Europe/Oslo")
        $taskLines.Add("Repository: https://github.com/$taskRepo")
        $taskLines.Add('')
        if ($taskNewCommit) {
            $taskLines.Add("Changes: https://github.com/$taskRepo/compare/$($taskState.lastSeenCommit)...$($taskHead.sha)")
            $taskLines.Add('')
            foreach ($taskCommit in @($taskCompare.commits)) {
                if (!$taskCommit) { continue }
                $taskTitle = (($taskCommit.commit.message -split "`n")[0] -replace '[\r\n]', ' ')
                $taskLines.Add("- $taskTitle ($($taskCommit.html_url))")
            }
        }
        if ($taskNewRelease) { $taskLines.Add("New release: $($taskRelease.name) - $($taskRelease.html_url)") }
        foreach ($taskTag in $taskNewTags) { $taskLines.Add("New tag: $taskTag - https://github.com/$taskRepo/releases/tag/$([Uri]::EscapeDataString($taskTag))") }
        if ($taskBranchChanged) { $taskLines.Add("Default branch changed to: $taskBranch") }
        $taskFiles = @($taskCompare.files | Where-Object { $_ } | ForEach-Object { $_.filename })
        $taskLines.Add('')
        $taskLines.Add('## Review for OrbitDock')
        $taskLines.Add('')
        $taskLines.Add('These are suggested checks based on changed paths; compatibility has not been tested by the watcher.')
        if ($taskFiles -match 'telemetry|proto|field-catalog') { $taskLines.Add('- Review telemetry schemas, fields, game connection and action compatibility. Run protocol, field and telemetry tests.') }
        if ($taskFiles -match 'sd-protocol|deck\.rs|outbound|encoder') { $taskLines.Add('- Compare host event changes with the Stream Dock adapter, UUID mapping, knob handling and page numbering.') }
        if ($taskFiles -match 'profiles|xtask|manifest|propertyinspector|presets') { $taskLines.Add('- Review native profile conversion, the 293S/N3/N1 layouts, settings inspector and generated files.') }
        if ($taskFiles -match 'assets|tools/|render|imgs|font') { $taskLines.Add('- Review artwork and rendering changes; regenerate bundled icons and inspect key/knob previews.') }
        if ($taskFiles -match 'LICENSE|NOTICE|TRADEMARK') { $taskLines.Add('- Review changed licence and asset notices before packaging.') }
        $taskLines.Add('- Preserve the local port changes; compare against the applied baseline before merging. Build and run the simulated-host checks after adapting changes.')
        $taskLines.Add('- Bring this report back to the OrbitDock chat to review and apply the update. The watcher does not modify or install the plugin.')
        if ($taskFiles.Count) {
            $taskLines.Add(''); $taskLines.Add('## Changed files'); $taskLines.Add('')
            foreach ($taskFile in $taskFiles) { $taskLines.Add("- $taskFile") }
            if ($taskFiles.Count -ge 300) { $taskLines.Add('GitHub may truncate this file list; inspect the full comparison.') }
        }
        $taskReport = Join-Path $StateDirectory "update-$($taskNow.ToString('yyyyMMdd-HHmmss')).md"
        Save-TaskFile $taskReport ($taskLines -join "`r`n")
        Save-TaskFile (Join-Path $StateDirectory 'LATEST-UPDATE.md') ($taskLines -join "`r`n")
        $taskState.lastChangeReport = $taskReport
        Show-TaskNotification 'OrbitDock: upstream update available' 'New StarDeck changes were found. Open monitoring\LATEST-UPDATE.md in the OrbitDock project to review and apply them.'
        Write-Output "Update detected; saved $taskReport"
    } elseif ($taskState.lastError) {
        Show-TaskNotification 'OrbitDock watcher recovered' 'GitHub checks are working again. No new upstream changes were found.'
        Write-Output 'Recovered; no new upstream changes.'
    } else { Write-Output 'No new upstream changes.' }
    $taskState.lastSeenCommit = $taskHead.sha
    $taskState.lastSeenRelease = $taskReleaseId
    $taskState.lastSeenTags = $taskTagNames
    $taskState.branch = $taskBranch
    $taskState.lastCheckedUtc = [DateTime]::UtcNow.ToString('o')
    $taskState.lastError = $null
    Save-TaskFile $taskStateFile ($taskState | ConvertTo-Json -Depth 12)
} catch {
    $taskErrorText = $_.Exception.Message
    if (!$taskState.lastError) { Show-TaskNotification 'OrbitDock watcher needs attention' 'The upstream check failed. See monitoring\watcher-error.txt; the last successful baseline is preserved.' }
    $taskState.lastError = $taskErrorText
    $taskState.lastCheckedUtc = [DateTime]::UtcNow.ToString('o')
    Save-TaskFile (Join-Path $StateDirectory 'watcher-error.txt') $taskErrorText
    Save-TaskFile $taskStateFile ($taskState | ConvertTo-Json -Depth 12)
    Write-Error $taskErrorText
    exit 1
}
