@echo off
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0PATCH_CENTER.ps1" -Mode Diagnose
set "RC=%ERRORLEVEL%"
pause
exit /b %RC%
