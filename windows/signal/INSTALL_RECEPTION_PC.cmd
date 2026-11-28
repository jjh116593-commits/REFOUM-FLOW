@echo off
setlocal
powershell.exe -STA -NoProfile -ExecutionPolicy Bypass -File "%~dp0STAFF_FIX67_QUICK_WORK.ps1" -Mode InstallReception
if errorlevel 1 pause
exit /b %errorlevel%
