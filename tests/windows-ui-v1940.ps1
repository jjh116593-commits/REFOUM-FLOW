param([Parameter(Mandatory=$true)][string]$Stage,[switch]$Before)
$ErrorActionPreference='Stop'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$test=Join-Path $Stage 'Ui140.exe'
& $compiler /nologo /target:exe /platform:x64 ('/out:'+$test) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $Stage 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $Stage 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $Stage 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $PSScriptRoot 'windows-ui-v1940.cs')
if($LASTEXITCODE -ne 0){throw 'UI capture regression compilation failed'}
$mode=if($Before){'before'}else{'after'}
& $test (Join-Path $Stage 'ui-regression') $mode
if($LASTEXITCODE -ne 0){throw 'Actual Windows UI regression failed'}
