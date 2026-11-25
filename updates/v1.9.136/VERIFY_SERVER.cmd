@echo off
setlocal
if "%~1"=="" (
  powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0SERVER_PATCH.ps1" -Mode verify
) else (
  powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0SERVER_PATCH.ps1" -Mode verify -ServerFolder "%~1"
)
set "REFOUM_PATCH_RC=%errorlevel%"
if "%~1"=="" pause
exit /b %REFOUM_PATCH_RC%
