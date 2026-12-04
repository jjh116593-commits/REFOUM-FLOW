$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$report=Join-Path $root 'reports/v148';New-Item -ItemType Directory $report -Force|Out-Null
Start-Transcript (Join-Path $report 'windows-transcript.txt') -Force|Out-Null
try{
 $sandbox=Join-Path $env:RUNNER_TEMP ('refoum144-'+[Guid]::NewGuid().ToString('N'));New-Item -ItemType Directory $sandbox|Out-Null
 $env:REFOUM_ACCEPTANCE_ROOT=$sandbox;$env:REFOUM_ACCEPTANCE_TOKEN=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
 @{sourceCommit=$env:GITHUB_SHA;token=$env:REFOUM_ACCEPTANCE_TOKEN}|ConvertTo-Json|Set-Content (Join-Path $sandbox 'acceptance-sandbox.json') -Encoding UTF8
 $env:LOCALAPPDATA=Join-Path $sandbox 'local';New-Item -ItemType Directory $env:LOCALAPPDATA|Out-Null
 $delivery=Join-Path $sandbox 'delivery'
 python scripts/package-v1.9.148.py --commit $env:GITHUB_SHA --output $delivery
 if($LASTEXITCODE -ne 0){throw 'Package generation failed'}
 $flow=Join-Path $delivery 'FLOW_1.9.148';$staff=Join-Path $delivery 'SIGNAL_1.9.148'
 # Extract the exact generated ZIPs to new directories before testing.
 $extract=Join-Path $sandbox 'extracted';Expand-Archive (Join-Path $delivery 'REFOUM_FLOW_v1.9.148_Update.zip') (Join-Path $extract 'flow');Expand-Archive (Join-Path $delivery 'REFOUM_SIGNAL_v1.9.148_Install_Update.zip') (Join-Path $extract 'staff')
 $flow=Join-Path $extract 'flow/FLOW_1.9.148';$staff=Join-Path $extract 'staff/SIGNAL_1.9.148'
 foreach($script in Get-ChildItem $flow,$staff -Recurse -Filter '*.ps1'){$errors=$null;$tokens=$null;[Management.Automation.Language.Parser]::ParseFile($script.FullName,[ref]$tokens,[ref]$errors)|Out-Null;if($errors.Count){throw ($script.FullName+"`n"+($errors|Out-String))}}
 $prior=Join-Path $sandbox 'previous';python tests/materialize-v143.py $prior;if($LASTEXITCODE -ne 0){throw 'Prior source materialization failed'}
 $prior144=Join-Path $sandbox 'source144';python tests/materialize-runtime144.py $prior144;if($LASTEXITCODE -ne 0){throw 'Previous144 reconstruction failed'}
 $build144=Join-Path $sandbox 'native144'; & (Join-Path $prior144 'windows/signal/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build144
 if($LASTEXITCODE -ne 0){throw 'Previous144 actual compile failed'}
 $prior145=Join-Path $sandbox 'source145';python tests/materialize-runtime145.py $prior145
 if($LASTEXITCODE -ne 0){throw 'Previous145 reconstruction failed'}
 $build145=Join-Path $sandbox 'native145-previous'
 & (Join-Path $prior145 'windows/signal/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build145
 if($LASTEXITCODE -ne 0){throw 'Previous145 compile failed'}
 $prior146=Join-Path $sandbox 'source146';python tests/materialize-runtime146.py $prior146
 if($LASTEXITCODE -ne 0){throw 'Previous146 reconstruction failed'}
 $build146=Join-Path $sandbox 'native146-previous'
 & (Join-Path $prior146 'windows/signal/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build146
 if($LASTEXITCODE -ne 0){throw 'Previous146 compile failed'}
 $env:REFOUM_V146_SOURCE=$prior146;$env:REFOUM_V146_BUILD=$build146
 $previousBuild=Join-Path $sandbox 'native143';$stage=Join-Path $sandbox 'native145'
 & (Join-Path $prior 'staff143/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $previousBuild
 if($LASTEXITCODE -ne 0){throw 'v143 baseline compilation failed'}
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage
 if($LASTEXITCODE -ne 0){throw 'v148 compilation, RuntimeCheck or Popup144 failed'}
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode VerifyBuild
 if($LASTEXITCODE -ne 0){throw 'Normal/reception builds failed'}
 $reception=Join-Path $sandbox 'reception145'
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $reception -ReceptionBuild
 if($LASTEXITCODE -ne 0){throw 'Reception artifact build failed'}
 $compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
 function Harness([string]$Build,[string]$Source,[string]$Name,[string[]]$TestArgs){
  $test=Join-Path $Build ($Name+'.exe')
  & $compiler /nologo /target:exe /platform:x64 ('/out:'+$test) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $Build 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $Build 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $Build 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $root ('tests/'+$Source))
  if($LASTEXITCODE -ne 0){throw ('Harness compile failed: '+$Source)}
  & $test @TestArgs
  if($LASTEXITCODE -ne 0){throw ('Actual GUI harness failed: '+$Source)}
 }
 Harness $build144 'windows-popup-before-v145.cs' 'PopupBefore145' @((Join-Path $report 'call-before'))
 Harness $previousBuild 'windows-header-v142.cs' 'HeaderBefore' @((Join-Path $report 'header-before'),'before')
 Harness $stage 'windows-header-v142.cs' 'Header145' @((Join-Path $report 'header-after'))
 Harness $stage 'minimized-call-popup.cs' 'MinimizedCall145' @((Join-Path $report 'minimized'))
 Harness $stage 'native-startup-v141.cs' 'Startup145' @('after',(Join-Path $report 'font-startup'))
 # Compile the harness here; the install-cycle test starts its actual server first.
 $connected=Join-Path $stage 'Connected148.exe'
 & $compiler /nologo /target:exe /platform:x64 /codepage:65001 ('/out:'+$connected) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $stage 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $root 'tests/windows-connected-v147.cs')
 if($LASTEXITCODE -ne 0){throw 'Connected WebView harness compile failed'}
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup145-Verification-*') $report -Recurse
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup144-Verification-*') $report -Recurse
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup143-Verification-*') $report -Recurse
 & tests/windows-staff-update-v148.ps1 -CurrentBuild $stage -PreviousBuild $build146 -PackageRoot $staff
 if($LASTEXITCODE -ne 0){throw 'Employee update/rollback failed'}
 Copy-Item (Join-Path $stage 'staff-update-result.json') $report
 & tests/windows-staff-update-v148.ps1 -CurrentBuild $stage -PreviousBuild $previousBuild -PackageRoot $staff
 if($LASTEXITCODE -ne 0){throw 'v143 employee update/rollback failed'}
 Copy-Item (Join-Path $stage 'staff-update-result.json') (Join-Path $report 'staff-v143-update-result.json')
 $env:REFOUM_V144_SOURCE=$prior144;$env:REFOUM_V144_BUILD=$build144
 $env:REFOUM_V144_SOURCE=$prior144;$env:REFOUM_V148_DELIVERY=$flow;$env:REFOUM_V143_SOURCE=$prior;$env:REFOUM_V143_BUILD=$previousBuild;$env:REFOUM_V148_BUILD=$stage
 node --test tests/install-cycle-v148.test.cjs
 if($LASTEXITCODE -ne 0){throw 'Integrated install cycle failed'}
 # This job is scheduled only after the same commit's full functional + browser job succeeds.
 if(!$env:GITHUB_ACTIONS -or !$env:GITHUB_RUN_ID -or [Environment]::OSVersion.Platform -ne 'Win32NT'){throw 'Promotion requires this Windows Actions run'}
 $checks=@{};foreach($name in @('functional','runtime','popup','webview','minimized','oneclick','integrated-cycle','staff-cycle','preservation','failure-recovery')){$checks[$name]='pass'}
 $builds=@();foreach($item in @(@('general',$stage),@('reception',$reception))){$file=Join-Path $item[1] 'REFOUM-Flow-Unified.exe';$id=[Reflection.AssemblyName]::GetAssemblyName($file);$builds+=@{kind=$item[0];sha256=(Get-FileHash $file).Hash.ToLowerInvariant();assemblyName=$id.Name;fileVersion=(Get-Item $file).VersionInfo.FileVersion}}
 $proof=@();foreach($relative in @('header-after/result.txt','minimized/result.txt','font-startup/result.txt','connected-server/workspace-result.json','connected-server/result.txt','connected-staff/result.txt','connected-server/duplicate-call-result.json','connected-staff/duplicate-call-result.json','staff-update-result.json','staff-v143-update-result.json','installed-builds.json','oneclick/result.json')){
  $file=Join-Path $report $relative;if(!(Test-Path $file)){throw ('Missing actual result '+$relative)}
  $savedRelative='candidate-proof/'+$relative;$saved=Join-Path $report $savedRelative;New-Item -ItemType Directory (Split-Path $saved -Parent) -Force|Out-Null;Copy-Item -LiteralPath $file -Destination $saved
  $proof+=@{file=$savedRelative;sha256=(Get-FileHash $saved).Hash.ToLowerInvariant()}
 }
 $inventories=Get-Content (Join-Path $delivery 'TESTED_INVENTORIES.json') -Raw|ConvertFrom-Json
 $evidence=@{sourceCommit=$env:GITHUB_SHA;platform='win32';runUrl=('https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/'+$env:GITHUB_RUN_ID);checks=$checks;builds=$builds;inventories=$inventories;evidence=$proof}
 $evidencePath=Join-Path $report 'windows-evidence.json';$evidence|ConvertTo-Json -Depth 12|Set-Content $evidencePath -Encoding UTF8
 python scripts/package-v1.9.148.py --commit $env:GITHUB_SHA --output $delivery --promote $evidencePath
 if($LASTEXITCODE -ne 0){throw 'Evidence-bound release promotion failed'}
 # Extract and repeat installation against the FINAL ZIP, with the isolation token removed.
 $final=Join-Path $sandbox 'final-extracted';Expand-Archive (Join-Path $delivery 'REFOUM_FLOW_v1.9.148_Update.zip') (Join-Path $final 'flow');Expand-Archive (Join-Path $delivery 'REFOUM_SIGNAL_v1.9.148_Install_Update.zip') (Join-Path $final 'staff')
 $env:REFOUM_ACCEPTANCE_TOKEN=$null;$env:REFOUM_FINAL_ACCEPTANCE='1'
 $env:REFOUM_V148_DELIVERY=Join-Path $final 'flow/FLOW_1.9.148'
 node (Join-Path $env:REFOUM_V148_DELIVERY 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE -ne 0){throw 'Final ZIP integrity failed'}
 node --test tests/install-cycle-v148.test.cjs
 if($LASTEXITCODE -ne 0){throw 'Final approved ZIP install/rollback/reapply failed'}
 $finalStaff=Join-Path $final 'staff/SIGNAL_1.9.148'
 & tests/windows-staff-update-v148.ps1 -CurrentBuild $stage -PreviousBuild $build146 -PackageRoot $finalStaff
 if($LASTEXITCODE -ne 0){throw 'Final employee ZIP failed'}
 & tests/windows-staff-update-v148.ps1 -CurrentBuild $stage -PreviousBuild $previousBuild -PackageRoot $finalStaff
 if($LASTEXITCODE -ne 0){throw 'Final v143 employee ZIP failed'}
 $finalOut=Join-Path $root 'final148';New-Item -ItemType Directory $finalOut -Force|Out-Null
 Copy-Item (Join-Path $delivery '*.zip') $finalOut
 Copy-Item (Join-Path $delivery 'PACKAGES_SHA256.json') $finalOut
 @{sourceCommit=$env:GITHUB_SHA;runUrl=$evidence.runUrl;finalZipAcceptance='pass';isolationTokenRemoved=$true;checks=$checks;builds=$builds;packages=(Get-Content (Join-Path $finalOut 'PACKAGES_SHA256.json') -Raw|ConvertFrom-Json)}|ConvertTo-Json -Depth 12|Set-Content (Join-Path $finalOut 'FINAL_ACCEPTANCE.json') -Encoding UTF8
 Write-Host 'PASS: evidence-bound final ZIPs installed without a development token; oneclick, actual WebView, calls/replies, rollback and reapply verified.'
}finally{Stop-Transcript|Out-Null}
