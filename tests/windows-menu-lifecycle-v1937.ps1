param([Parameter(Mandatory=$true)][string]$Stage)
$ErrorActionPreference='Stop'
$repo=Split-Path $PSScriptRoot -Parent
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe=Join-Path $Stage 'REFOUM-Flow-Unified.exe'
$test=Join-Path $Stage 'NativeMenuRegression.exe'
$report=Join-Path $Stage 'native-menu-results'
& $compiler /nologo /target:exe /platform:x64 ('/out:'+$test) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+$exe) (Join-Path $PSScriptRoot 'windows-menu-lifecycle-v1937.cs')
if($LASTEXITCODE -ne 0){throw 'Native menu regression compilation failed'}
& $test $report --legacy
$legacyExit=$LASTEXITCODE
if($legacyExit -ne 21){throw 'The legacy immediate-disposal pattern was not detected; inspect the reproduction result'}
& $test $report
if($LASTEXITCODE -ne 0){throw 'Fixed native menu lifecycle regression failed'}
$result=Get-Content -LiteralPath (Join-Path $report 'fixed-result.json') -Raw|ConvertFrom-Json
if(!$result.passed -or $result.cases -lt 140 -or $result.nativeErrors.Count -ne 0 -or $result.disposedInsideClosed -ne 0){throw 'Native menu acceptance criteria failed'}
Write-Host ('PASS native menu regression: '+$result.cases+' cases; legacy unsafe disposal detected; production tab menu exercised; no operating installation modified.')
exit 0
