@echo off
setlocal
powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0COMPATIBILITY_REPORT.ps1" %*
set "REFOUM_RC=%errorlevel%"
pause
exit /b %REFOUM_RC%
