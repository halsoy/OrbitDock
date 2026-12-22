@echo off
setlocal
echo OrbitDock installer
echo Run this from the fully extracted OrbitDock-StreamDock folder.
echo Fully exit Stream Dock from its tray icon before installing.
echo.
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1" %* > "%~dp0OrbitDock-install.log" 2>&1
set "taskInstallResult=%ERRORLEVEL%"
type "%~dp0OrbitDock-install.log"
echo.
if "%taskInstallResult%"=="0" (
    echo Completed. Reopen Stream Dock.
) else (
    echo INSTALLATION FAILED. Send the log below when asking for help.
)
echo Log file: "%~dp0OrbitDock-install.log"
echo.
pause
exit /b %taskInstallResult%
