@echo off
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0REPAIR_STARTUP_141.ps1" -Mode Rollback
pause
