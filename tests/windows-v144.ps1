$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$report=Join-Path $root 'reports/v144';New-Item -ItemType Directory $report -Force|Out-Null
Start-Transcript (Join-Path $report 'windows-transcript.txt') -Force|Out-Null
try{
 $sandbox=Join-Path $env:RUNNER_TEMP ('refoum144-'+[Guid]::NewGuid().ToString('N'));New-Item -ItemType Directory $sandbox|Out-Null
 $env:REFOUM_ACCEPTANCE_ROOT=$sandbox;$env:REFOUM_ACCEPTANCE_TOKEN=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
 @{sourceCommit=$env:GITHUB_SHA;token=$env:REFOUM_ACCEPTANCE_TOKEN}|ConvertTo-Json|Set-Content (Join-Path $sandbox 'acceptance-sandbox.json') -Encoding UTF8
 $env:LOCALAPPDATA=Join-Path $sandbox 'local';New-Item -ItemType Directory $env:LOCALAPPDATA|Out-Null
 $delivery=Join-Path $sandbox 'delivery'
 python scripts/package-v1.9.144.py --commit $env:GITHUB_SHA --output $delivery
 if($LASTEXITCODE -ne 0){throw 'Package generation failed'}
 $flow=Join-Path $delivery 'FLOW_1.9.144';$staff=Join-Path $delivery 'SIGNAL_1.9.144'
 # Extract the exact generated ZIPs to new directories before testing.
 $extract=Join-Path $sandbox 'extracted';Expand-Archive (Join-Path $delivery 'REFOUM_FLOW_v1.9.144_Update.zip') (Join-Path $extract 'flow');Expand-Archive (Join-Path $delivery 'REFOUM_SIGNAL_v1.9.144_Install_Update.zip') (Join-Path $extract 'staff')
 $flow=Join-Path $extract 'flow/FLOW_1.9.144';$staff=Join-Path $extract 'staff/SIGNAL_1.9.144'
 foreach($script in Get-ChildItem $flow,$staff -Recurse -Filter '*.ps1'){$errors=$null;$tokens=$null;[Management.Automation.Language.Parser]::ParseFile($script.FullName,[ref]$tokens,[ref]$errors)|Out-Null;if($errors.Count){throw ($script.FullName+"`n"+($errors|Out-String))}}
 $prior=Join-Path $sandbox 'previous';python tests/materialize-v143.py $prior;if($LASTEXITCODE -ne 0){throw 'Prior source materialization failed'}
 $previousBuild=Join-Path $sandbox 'native143';$stage=Join-Path $sandbox 'native144'
 & (Join-Path $prior 'staff143/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $previousBuild
 if($LASTEXITCODE -ne 0){throw 'v143 baseline compilation failed'}
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage
 if($LASTEXITCODE -ne 0){throw 'v144 compilation, RuntimeCheck or Popup144 failed'}
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode VerifyBuild
 if($LASTEXITCODE -ne 0){throw 'Normal/reception builds failed'}
 $compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
 function Harness([string]$Build,[string]$Source,[string]$Name,[string[]]$TestArgs){
  $test=Join-Path $Build ($Name+'.exe')
  & $compiler /nologo /target:exe /platform:x64 ('/out:'+$test) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $Build 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $Build 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $Build 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $root ('tests/'+$Source))
  if($LASTEXITCODE -ne 0){throw ('Harness compile failed: '+$Source)}
  & $test @TestArgs
  if($LASTEXITCODE -ne 0){throw ('Actual GUI harness failed: '+$Source)}
 }
 Harness $previousBuild 'windows-header-v142.cs' 'HeaderBefore' @((Join-Path $report 'header-before'),'before')
 Harness $stage 'windows-header-v142.cs' 'Header144' @((Join-Path $report 'header-after'))
 Harness $stage 'minimized-call-popup.cs' 'MinimizedCall144' @((Join-Path $report 'minimized'))
 Harness $stage 'native-startup-v141.cs' 'Startup144' @('after',(Join-Path $report 'font-startup'))
 # Compile the harness here; the install-cycle test starts its actual server first.
 $connected=Join-Path $stage 'Connected144.exe'
 & $compiler /nologo /target:exe /platform:x64 /codepage:65001 ('/out:'+$connected) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $stage 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $root 'tests/windows-connected-v144.cs')
 if($LASTEXITCODE -ne 0){throw 'Connected WebView harness compile failed'}
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup144-Verification-*') $report -Recurse
 & tests/windows-staff-update-v144.ps1 -CurrentBuild $stage -PreviousBuild $previousBuild -PackageRoot $staff
 if($LASTEXITCODE -ne 0){throw 'Employee update/rollback failed'}
 Copy-Item (Join-Path $stage 'staff-update-result.json') $report
 $env:REFOUM_V144_DELIVERY=$flow;$env:REFOUM_V143_SOURCE=$prior;$env:REFOUM_V143_BUILD=$previousBuild;$env:REFOUM_V144_BUILD=$stage
 node --test tests/install-cycle-v144.test.cjs
 if($LASTEXITCODE -ne 0){throw 'Integrated install cycle failed'}
 Write-Host 'PASS: isolated candidate Windows build, GUI and installer checks. Final release promotion still requires functional and final ZIP acceptance.'
}finally{Stop-Transcript|Out-Null}
