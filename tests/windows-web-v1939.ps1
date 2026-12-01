param([Parameter(Mandatory=$true)][string]$Stage)
$ErrorActionPreference='Stop'
$compiler=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$exe=Join-Path $Stage 'REFOUM-Flow-Unified.exe'
$core=Join-Path $Stage 'Microsoft.Web.WebView2.Core.dll'
$forms=Join-Path $Stage 'Microsoft.Web.WebView2.WinForms.dll'
$test=Join-Path $Stage 'WebRegression139.exe'
& $compiler /nologo /target:exe /platform:x64 ('/out:'+$test) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+$exe) ('/r:'+$core) ('/r:'+$forms) (Join-Path $PSScriptRoot 'windows-web-v1939.cs')
if($LASTEXITCODE -ne 0){throw 'Web regression compilation failed'}
& $test (Join-Path $Stage 'web-regression')
if($LASTEXITCODE -ne 0){throw 'Web regression failed; inspect web-result.json'}
