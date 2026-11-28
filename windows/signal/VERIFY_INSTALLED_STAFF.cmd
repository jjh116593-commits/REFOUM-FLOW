@echo off
powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -File "%~dp0STAFF_FIX67_QUICK_WORK.ps1" -Mode VerifyInstalled
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
