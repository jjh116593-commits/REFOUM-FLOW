@echo off
powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -File "%~dp0INTEGRATED_R10.ps1" -Mode Rollback
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
