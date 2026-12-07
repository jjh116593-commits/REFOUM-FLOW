$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$report=Join-Path $root 'reports/v154';New-Item -ItemType Directory $report -Force|Out-Null
Start-Transcript (Join-Path $report 'windows-transcript.txt') -Force|Out-Null
try{
 $sandbox=Join-Path $env:RUNNER_TEMP ('refoum144-'+[Guid]::NewGuid().ToString('N'));New-Item -ItemType Directory $sandbox|Out-Null
 $env:REFOUM_ACCEPTANCE_ROOT=$sandbox;$env:REFOUM_ACCEPTANCE_TOKEN=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
 @{sourceCommit=$env:GITHUB_SHA;token=$env:REFOUM_ACCEPTANCE_TOKEN}|ConvertTo-Json|Set-Content (Join-Path $sandbox 'acceptance-sandbox.json') -Encoding UTF8
 $env:LOCALAPPDATA=Join-Path $sandbox 'local';New-Item -ItemType Directory $env:LOCALAPPDATA|Out-Null
 $extract=Join-Path $sandbox 'extracted'
 python validation154/prepare.py releases/v1.9.153 $extract
 Expand-Archive (Resolve-Path 'releases/v1.9.151/REFOUM_FLOW_v1.9.151_Update.zip') $extract -Force
 Expand-Archive (Resolve-Path 'releases/v1.9.151/REFOUM_SIGNAL_v1.9.151_Install_Update.zip') $extract -Force
 Expand-Archive (Resolve-Path 'releases/v1.9.152/REFOUM_FLOW_v1.9.152_Update.zip') $extract -Force
 Expand-Archive (Resolve-Path 'releases/v1.9.152/REFOUM_SIGNAL_v1.9.152_Install_Update.zip') $extract -Force
 $flow=Join-Path $extract 'FLOW_1.9.154';$staff=Join-Path $extract 'SIGNAL_1.9.154'
 if($LASTEXITCODE -ne 0){throw 'Failed to prepare repaired candidate'}
 node --test (Join-Path $flow 'release-v151-candidate.test.cjs')
 if($LASTEXITCODE -ne 0){throw 'Candidate functional checks failed'}
 node (Join-Path $flow 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE -ne 0){throw 'Package verification failed'}
 foreach($script in Get-ChildItem $flow,$staff -Recurse -Filter '*.ps1'){$errors=$null;$tokens=$null;[Management.Automation.Language.Parser]::ParseFile($script.FullName,[ref]$tokens,[ref]$errors)|Out-Null;if($errors.Count){throw ($script.FullName+"`n"+($errors|Out-String))}}
 python scripts/materialize-build-assets.py
 if($LASTEXITCODE -ne 0){throw 'Pinned native dependencies could not be restored'}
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
 $prior148=Join-Path $sandbox 'source148';python tests/materialize-runtime148.py $prior148
 if($LASTEXITCODE -ne 0){throw 'Previous148 reconstruction failed'}
 $build148=Join-Path $sandbox 'native148-previous'
 & (Join-Path $prior148 'windows/signal/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build148
 if($LASTEXITCODE -ne 0){throw 'Previous148 compile failed'}
 $prior149=Join-Path $sandbox 'source149';python validation151/materialize149.py $prior149
 if($LASTEXITCODE -ne 0){throw 'Previous 149 restoration failed'}
 $build149=Join-Path $sandbox 'native149-old'
 & (Join-Path $prior149 'windows/signal/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build149
 if($LASTEXITCODE -ne 0){throw 'Previous 149 build failed'}
 $prior151=Join-Path $sandbox 'source151';Copy-Item $prior149 $prior151 -Recurse
 Copy-Item (Join-Path $extract 'FLOW_1.9.151/files/*') $prior151 -Recurse -Force
 $ctrl151=Join-Path $prior151 'updates/v1.9.151/controllers';New-Item -ItemType Directory -Path $ctrl151 -Force|Out-Null
 Copy-Item (Join-Path $extract 'FLOW_1.9.151/controllers/current.cjs') $ctrl151
 $build151=Join-Path $sandbox 'native151'; & (Join-Path $extract 'SIGNAL_1.9.151/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build151
 $prior152=Join-Path $sandbox 'source152';Copy-Item $prior151 $prior152 -Recurse
 Copy-Item (Join-Path $extract 'FLOW_1.9.152/files/*') $prior152 -Recurse -Force
 $ctrl152=Join-Path $prior152 'updates/v1.9.152/controllers';New-Item -ItemType Directory -Path $ctrl152 -Force|Out-Null
 Copy-Item (Join-Path $extract 'FLOW_1.9.152/controllers/current.cjs') $ctrl152
 $build152=Join-Path $sandbox 'native152'; & (Join-Path $extract 'SIGNAL_1.9.152/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build152
 $prior153=Join-Path $sandbox 'source153';Copy-Item $prior152 $prior153 -Recurse
 Copy-Item (Join-Path $extract 'FLOW_1.9.153/files/*') $prior153 -Recurse -Force
 $ctrl153=Join-Path $prior153 'updates/v1.9.153/controllers';New-Item -ItemType Directory -Path $ctrl153 -Force|Out-Null
 Copy-Item (Join-Path $extract 'FLOW_1.9.153/controllers/current.cjs') $ctrl153
 $build153=Join-Path $sandbox 'native153'; & (Join-Path $extract 'SIGNAL_1.9.153/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build153
 $env:REFOUM_V153_SOURCE=$prior153;$env:REFOUM_V153_BUILD=$build153
 $env:REFOUM_V152_SOURCE=$prior152;$env:REFOUM_V152_BUILD=$build152
 $env:REFOUM_V151_SOURCE=$prior151;$env:REFOUM_V151_BUILD=$build151
 $env:REFOUM_V149_SOURCE=$prior149;$env:REFOUM_V149_BUILD=$build149
 $env:REFOUM_V148_SOURCE=$prior148;$env:REFOUM_V148_BUILD=$build148
 $env:REFOUM_V145_SOURCE=$prior145;$env:REFOUM_V145_BUILD=$build145
 $env:REFOUM_V146_SOURCE=$prior146;$env:REFOUM_V146_BUILD=$build146
 $previousBuild=Join-Path $sandbox 'native143';$stage=Join-Path $sandbox 'native145'
 & (Join-Path $prior 'staff143/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $previousBuild
 if($LASTEXITCODE -ne 0){throw 'v143 baseline compilation failed'}
 & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage
 if($LASTEXITCODE -ne 0){throw 'v149 compilation, RuntimeCheck or Popup144 failed'}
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
 $connected=Join-Path $stage 'Connected149.exe'
 & $compiler /nologo /target:exe /platform:x64 /codepage:65001 ('/out:'+$connected) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll ('/r:'+(Join-Path $stage 'REFOUM-Flow-Unified.exe')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.Core.dll')) ('/r:'+(Join-Path $stage 'Microsoft.Web.WebView2.WinForms.dll')) (Join-Path $root 'validation154/connected.cs')
 if($LASTEXITCODE -ne 0){throw 'Connected WebView harness compile failed'}
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup145-Verification-*') $report -Recurse
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup144-Verification-*') $report -Recurse
 Copy-Item (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/Popup143-Verification-*') $report -Recurse
 foreach($item in @(@('143',$previousBuild),@('144',$build144),@('145',$build145),@('146',$build146),@('148',$build148),@('149',$build149),@('151',$build151),@('152',$build152),@('153',$build153))){
  & validation154/staff.ps1 -CurrentBuild $stage -PreviousBuild $item[1] -PackageRoot $staff
  if($LASTEXITCODE -ne 0){throw ('Employee update/rollback failed: '+$item[0])}
  Copy-Item (Join-Path $stage 'staff-update-result.json') (Join-Path $report ('staff-v'+$item[0]+'-update-result.json'))
 }
 foreach($build in @($previousBuild,$build144,$build145,$build146,$build148,$build149,$build151,$build152,$build153,$stage)){
  & $compiler /nologo /target:exe /platform:x64 ('/out:'+(Join-Path $build 'Mixed149.exe')) /r:System.dll /r:System.Core.dll ('/r:'+(Join-Path $build 'REFOUM-Flow-Unified.exe')) (Join-Path $root 'tests/windows-mixed-v149.cs')
  if($LASTEXITCODE -ne 0){throw ('Mixed-version client compile failed: '+$build)}
 }
 $env:REFOUM_V144_SOURCE=$prior144;$env:REFOUM_V144_BUILD=$build144
 $env:REFOUM_V149_DELIVERY=$flow;$env:REFOUM_V143_SOURCE=$prior;$env:REFOUM_V143_BUILD=$previousBuild;$env:REFOUM_CURRENT_BUILD=$stage
 & validation151/legacy.ps1 $staff $sandbox (Join-Path $report 'standalone-result.json')
 if($LASTEXITCODE -ne 0){throw 'Standalone migration cycle failed'}
 Copy-Item validation154/cycle.cjs tests/install-cycle-v151.test.cjs
 $cycleLog=Join-Path $report 'candidate-cycles.txt'
 # Exercise the first paint and right-click paths before the longer historical cycles.
 $guiLog=Join-Path $report 'candidate-workspace.txt'
 node --test '--test-name-pattern=actual Windows integrated workspace' --test-reporter=spec "--test-reporter-destination=$guiLog" tests/install-cycle-v151.test.cjs
 if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $guiLog -Encoding UTF8 -Tail 50;throw 'Employee workspace acceptance failed'}
 node --test '--test-skip-pattern=actual Windows integrated workspace' --test-reporter=spec "--test-reporter-destination=$cycleLog" tests/install-cycle-v151.test.cjs
 if($LASTEXITCODE -ne 0){Get-Content -LiteralPath $cycleLog -Encoding UTF8 -Tail 120;throw 'Integrated install cycle failed'}
 Get-Content -LiteralPath $guiLog -Encoding UTF8 | Add-Content -LiteralPath $cycleLog -Encoding UTF8
 @{exitCode=0;commit=$env:GITHUB_SHA;sha256=(Get-FileHash $cycleLog).Hash.ToLowerInvariant()}|ConvertTo-Json|Set-Content (Join-Path $report 'candidate-cycles.json') -Encoding UTF8
 $builds=foreach($dir in @($stage,$reception)){
  $exe=Join-Path $dir 'REFOUM-Flow-Unified.exe'
  @{assemblyName=[Reflection.AssemblyName]::GetAssemblyName($exe).Name;fileVersion=(Get-Item $exe).VersionInfo.FileVersion;sha256=(Get-FileHash $exe).Hash.ToLowerInvariant()}
 }
 $builds|ConvertTo-Json|Set-Content (Join-Path $report 'native-builds.json') -Encoding UTF8
 foreach($package in @($flow,$staff)){
  node -e "const g=require(process.argv[1]+'/release-gate.cjs');process.stdout.write(g.inventory(process.argv[1]))" $package | Set-Content (Join-Path $report ((Split-Path $package -Leaf)+'.inventory')) -Encoding ASCII
  if($LASTEXITCODE -ne 0){throw 'Candidate inventory failed'}
 }
 $staging=Join-Path $sandbox 'approved-archives'
 python validation154/promote.py $extract $report $staging
 if($LASTEXITCODE -ne 0){throw 'Could not create evidence-bound release'}
 $final=Join-Path $sandbox 'approved-files'
 foreach($zip in Get-ChildItem $staging -Filter '*.zip'){Expand-Archive $zip.FullName $final -Force}
 Remove-Item Env:REFOUM_ACCEPTANCE_TOKEN
 $env:REFOUM_FINAL_ACCEPTANCE='1'
 $env:REFOUM_V149_DELIVERY=Join-Path $final 'FLOW_1.9.154'
 $finalStaff=Join-Path $final 'SIGNAL_1.9.154'
 node (Join-Path $env:REFOUM_V149_DELIVERY 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE -ne 0){throw 'Final server archive verification failed'}
 node --test tests/install-cycle-v151.test.cjs
 if($LASTEXITCODE -ne 0){throw 'Final ZIP Windows cycle failed'}
 foreach($build in @($previousBuild,$build144,$build145,$build146,$build148,$build149,$build151,$build152,$build153)){
   & validation154/staff.ps1 -CurrentBuild $stage -PreviousBuild $build -PackageRoot $finalStaff
   if($LASTEXITCODE -ne 0){throw 'Final integrated employee ZIP upgrade/rollback failed'}
 }
 & validation151/legacy.ps1 $finalStaff $sandbox (Join-Path $report 'final-standalone-result.json')
 if($LASTEXITCODE -ne 0){throw 'Final standalone migration cycle failed'}
 $out=Join-Path $root 'final154'
 Move-Item $staging $out
 Write-Host 'Final FLOW and SIGNAL archives passed production-gated installation with the sandbox token removed.'

}finally{Stop-Transcript|Out-Null}

