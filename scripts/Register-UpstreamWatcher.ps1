param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$taskName = 'OrbitDock Upstream Watcher'
if ($Remove) {
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
    Write-Output 'Removed the OrbitDock scheduled watcher. Reports and state were retained.'
    exit 0
}
$taskScript = Join-Path $PSScriptRoot 'Watch-Upstream.ps1'
if (!(Test-Path -LiteralPath $taskScript)) { throw 'Watcher script is missing.' }
$taskIdentity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$taskPowerShell = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
$taskAction = New-ScheduledTaskAction -Execute $taskPowerShell -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$taskScript`"" -WorkingDirectory (Split-Path $PSScriptRoot -Parent)
$taskTrigger = New-ScheduledTaskTrigger -Daily -At '09:00'
$taskSettings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
$taskPrincipal = New-ScheduledTaskPrincipal -UserId $taskIdentity -LogonType Interactive -RunLevel Limited
$taskExisting = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($taskExisting -and $taskExisting.Description -notlike 'OrbitDock:*') { throw 'A different task already uses this name.' }
Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $taskTrigger -Settings $taskSettings -Principal $taskPrincipal -Description 'OrbitDock: check cig-oss/sc-stardeck-plugin for new default-branch commits, releases and tags; save reports and notify only on changes or failures.' -Force | Out-Null
Get-ScheduledTaskInfo -TaskName $taskName | Select-Object TaskName, NextRunTime, LastTaskResult
