param([ValidateSet('Check','Apply','Rollback')][string]$Mode='Check',[string]$ServerFolder)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'RELEASE_GATE.ps1')
Assert-RefoumRelease $PSScriptRoot (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated')


$root=$PSScriptRoot
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$backup=Join-Path $base 'Native.before-1.9.145'
$stage=Join-Path $base ('R10-native-stage-'+[Guid]::NewGuid().ToString('N'))
$exe='REFOUM-Flow-Unified.exe'
function Hash($p){(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
function Acceptance-Checkpoint([string]$Name){
 # Fault injection can pause ONLY a source/token/target-verified acceptance sandbox.
 if($env:REFOUM_ACCEPTANCE_PAUSE -ne $Name -or $check.deployment.status -ne 'isolated-acceptance'){return}
 $marker=Join-Path $env:REFOUM_ACCEPTANCE_ROOT ('checkpoint-'+$env:REFOUM_ACCEPTANCE_TOKEN+'.json')
 @{stage=$Name;pid=$PID;server=$ServerFolder}|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding UTF8
 $waiter=New-Object Threading.ManualResetEvent($false)
 try{if(!$waiter.WaitOne(60000)){throw '격리된 중단 복구 검사 대기시간 초과'}}finally{$waiter.Dispose()}
}
function Node-Run($operation){
 $args9=@((Join-Path $root 'patch-server.cjs'),$operation,$ServerFolder,$base)
 if($operation -eq 'apply' -or ($operation -eq 'check' -and (Test-Path -LiteralPath (Join-Path $stage $exe) -PathType Leaf))){$args9+=@($stage)}
 $priorConsole=[Console]::OutputEncoding
 $priorOutput=$OutputEncoding
 $priorPreference=$ErrorActionPreference
 try{
  [Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
  $OutputEncoding=[Console]::OutputEncoding
  $ErrorActionPreference='Continue'
  $out=& $script:node9 @args9 2>&1
  $code=$LASTEXITCODE
 }finally{
  $ErrorActionPreference=$priorPreference
  [Console]::OutputEncoding=$priorConsole
  $OutputEncoding=$priorOutput
 }
 if($code -ne 0){throw (($out|ForEach-Object{$_.ToString()}) -join "`n")}
 ($out -join "`n")|ConvertFrom-Json
}
function Restore-Native($journal){
 $after=$null
 $allowed=@($exe,'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','START_ALL.ps1');$seen=@{}
 if(@($journal.files).Count -ne 5 -or $journal.receipt -notin @('fix67-staff-r10.json','cumulative-verified-fix66-r5.json') -or ![String]::Equals([IO.Path]::GetFullPath($journal.server),[IO.Path]::GetFullPath($ServerFolder),[StringComparison]::OrdinalIgnoreCase)){throw '네이티브 복구 목록 또는 서버 경로 오류'}
 foreach($entry in $journal.files){if($entry.name -notin $allowed -or $seen.ContainsKey($entry.name) -or $entry.after -notmatch '^[a-f0-9]{64}$'){throw '네이티브 복구 파일 경로 오류'};$seen[$entry.name]=$true}
 foreach($entry in $journal.files){if($entry.existed -and (Hash (Join-Path $backup ('files\'+$entry.name))) -ne $entry.before){throw ('네이티브 백업 무결성 오류: '+$entry.name)}}

 # This exact receipt is the server patch's post-apply value. Restore it before server rollback.
 $serverBackup=Join-Path $ServerFolder 'REFOUM_FLOW_1.9.145_BACKUP'
 if(Test-Path -LiteralPath (Join-Path $serverBackup 'restore.json')){
  $serverJournal=Get-Content -LiteralPath (Join-Path $serverBackup 'restore.json') -Raw -Encoding UTF8|ConvertFrom-Json
  $receiptEntry=@($serverJournal.journal|Where-Object {$_.launcher -and $_.path -eq ('App/'+$journal.receipt)})
  if($receiptEntry.Count -ne 1){throw '서버 복구 기록에 설치 확인 정보가 없습니다.'}
  $after=Join-Path $backup 'receipt.after-server.json'
  if(!(Test-Path -LiteralPath $after)){$after=Join-Path $serverBackup ('oneclick-after/App/'+$journal.receipt)}
  if((Hash $after) -ne $receiptEntry[0].after){throw '중단된 설치의 복구 정보 검사값 불일치'}
 }
 foreach($entry in $journal.files){
  $target=Join-Path $app $entry.name
  if($entry.existed){Copy-Item -LiteralPath (Join-Path $backup ('files\'+$entry.name)) -Destination $target -Force}
  elseif(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
 }
 if($after){Copy-Item -LiteralPath $after -Destination (Join-Path $app $journal.receipt) -Force}
}
$applied=$false;$nativeStarted=$false;$journal=$null;$mutex=$null;$held=$false
try{
 if(![Environment]::Is64BitProcess){throw '64비트 Windows PowerShell에서 실행하세요.'}
 $profile=Get-Content -LiteralPath (Join-Path $base 'OneClick\server-profile.json') -Raw -Encoding UTF8|ConvertFrom-Json
 . (Join-Path $root 'SELECT_SERVER.ps1')
 $ServerFolder=Select-RefoumServerFolder $ServerFolder
 if(!$ServerFolder){exit 2}
 $ServerFolder=(Resolve-Path -LiteralPath $ServerFolder).ProviderPath
 if(![string]::Equals($ServerFolder,(Resolve-Path -LiteralPath $profile.folder).ProviderPath,[StringComparison]::OrdinalIgnoreCase)){throw '등록된 서버 폴더와 일치하지 않습니다.'}
 if(Get-Process -Name 'REFOUM-Flow-Unified','REFOUM-Receiver' -ErrorAction SilentlyContinue){throw '서버 및 트레이 앱을 정상 종료하세요.'}
 $runtime=Join-Path $base 'node-runtime.txt';$script:node9=if(Test-Path -LiteralPath $runtime){(Get-Content -LiteralPath $runtime -Raw).Trim()}else{(Get-Command node.exe -ErrorAction Stop).Source}
 # Verify the entire delivery, including native source and updater, before executing any patch.
 & $script:node9 (Join-Path $root 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE -ne 0){throw '패키지 무결성 검사 실패'}
 $mutex=New-Object System.Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
 try{$held=$mutex.WaitOne(0)}catch [System.Threading.AbandonedMutexException]{$held=$true}
 if(!$held){throw '다른 원클릭 작업이 진행 중입니다.'}
 if($Mode -eq 'Rollback'){
  $journal=Get-Content -LiteralPath (Join-Path $backup 'journal.json') -Raw -Encoding UTF8|ConvertFrom-Json
  if(!$journal.complete){Write-Host '중단된 설치의 파일과 백업을 검사한 뒤 복구합니다.'}
  foreach($entry in $journal.files){if((Hash (Join-Path $app $entry.name)) -notin @($entry.after,$entry.before)){throw ('현재 앱 파일이 원본 또는 이번 적용본과 다릅니다: '+$entry.name)}}
  Restore-Native $journal
  if(Test-Path -LiteralPath (Join-Path $ServerFolder 'REFOUM_FLOW_1.9.145_BACKUP/restore.json')){Node-Run 'rollback' | ConvertTo-Json -Depth 4 | Write-Host}else{$restored=Node-Run 'check';if($restored.alreadyApplied -or $restored.matchedBaseline -notin @('1.9.143-startup-integrity-repair','1.9.144-approved')){throw '서버가 원본 상태인지 확인하지 못했습니다.'}}
  $journal.complete=$false;$journal|Add-Member -NotePropertyName rolledBack -NotePropertyValue $true -Force;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
  Write-Host '서버와 네이티브 앱을 직전 상태로 복원했습니다. 데이터는 되돌리지 않았습니다.'
  exit 0
 }
 Write-Host '단계 1: 서버 원본·실행기·설치 확인 정보 검사'
 $check=Node-Run 'check'
 if($check.running){throw '기존 서버가 아직 실행 중입니다. 앱과 서버를 정상 종료한 뒤 다시 검사하세요.'}
 . (Join-Path $root 'NATIVE_REAPPLY.ps1')
 Write-Host '재적용 검사 기준: 앱·백업 원본 파일 해시 (2026-12-02)' 
 $canReapply=$false
 if(!$check.alreadyApplied){$canReapply=Test-RefoumNativeReapply $backup $app $ServerFolder}
 if($check.alreadyApplied){
  $journalFile=Join-Path $backup 'journal.json'
  if(!(Test-Path -LiteralPath $journalFile)){throw '서버는 이미 적용되었으나 이 통합 설치기의 완료 기록이 없습니다. 앱 상태를 별도로 확인하세요.'}
  $existing=Get-Content -LiteralPath $journalFile -Raw -Encoding UTF8|ConvertFrom-Json
  if(!$existing.complete -or $existing.rolledBack){throw '통합 적용 완료 상태가 아닙니다.'}
  foreach($entry in $existing.files){if((Hash (Join-Path $app $entry.name)) -ne $entry.after){throw ('설치 파일이 완료 기록과 다릅니다: '+$entry.name)}}
  $saved=Get-Content -LiteralPath (Join-Path $app $existing.receipt) -Raw -Encoding UTF8|ConvertFrom-Json
  if($saved.exe -ne (Hash (Join-Path $app $exe)) -or $saved.controller -ne (Hash (Join-Path $app 'server-start.cjs'))){throw '설치 확인 정보가 현재 앱과 다릅니다.'}
  if((Get-Item -LiteralPath (Join-Path $app $exe)).VersionInfo.FileVersion -ne '1.9.145.0'){throw '네이티브 버전이 다릅니다.'}
  Write-Host 'v1.9.145 서버·v1.9.145 앱이 이미 적용되어 있습니다. 현재 파일과 설치 정보를 검증했으며 중복 교체하지 않았습니다.';exit 0
 }
 $selection=$check.launcherState
 if(!$selection -or $selection.status -notin @('verified','metadata-repair','native-rebuild')){throw '통합앱 실행기 검사 결과가 없습니다.'}
 $receipt=$selection.receipt
 if($receipt -notin @('fix67-staff-r10.json','cumulative-verified-fix66-r5.json')){throw '지원하지 않는 설치 확인 파일 이름입니다.'}
 if((Hash (Join-Path $app 'server-start.cjs')) -ne $selection.controllerHash -or (Hash (Join-Path $app $exe)) -ne $selection.exeHash){throw '기존 실행기 또는 앱이 검사 이후 변경되었습니다.'}
 $existingReceiptPath=Join-Path $app $receipt
 $actualReceiptHash=if(Test-Path -LiteralPath $existingReceiptPath -PathType Leaf){Hash $existingReceiptPath}else{$null}
 if($actualReceiptHash -ne $selection.receiptHash){throw '기존 설치 확인 파일이 검사 이후 변경되었습니다.'}
 if($selection.status -eq 'metadata-repair'){Write-Host ('정상 실행기 및 앱 SHA-256 확인 · 이전 설치 확인 정보를 백업하고 새 형식으로 복구: '+$selection.proofName)}
 if($selection.status -eq 'native-rebuild'){Write-Host '정확한 v1.9.141 서버/실행기 및 기존 앱 버전·WebView 런타임 확인. 이전 앱의 설치 확인 파일 SHA-256 증거가 없어 기존 앱은 검증 완료로 표시하지 않습니다. 검증된 새 빌드로만 교체하고 기존 파일은 백업합니다.' -ForegroundColor Yellow}
 Write-Host '단계 2: Windows 컴파일·RuntimeCheck·가상 호출창 검사 (운영 파일 교체 전)'
 # Compilation and runtime loader checks happen BEFORE any server or installed-app change.
 & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'NativeHost\STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage
 if($LASTEXITCODE -ne 0){throw 'Windows 빌드 검사 실패. 운영 파일은 변경하지 않았습니다.'}
 $again=Node-Run 'check'
 if($again.alreadyApplied -or $again.launcherState.controllerHash -ne $selection.controllerHash -or $again.launcherState.exeHash -ne $selection.exeHash -or $again.launcherState.receiptHash -ne $selection.receiptHash -or $again.launcherState.receipt -ne $receipt -or $again.launcherState.status -ne $selection.status){throw '빌드 중 설치 기준 파일이 변경되었습니다. 기존 앱을 보존하고 중단합니다.'}
 # Check exclusive write access before changing the server or archiving any backup.
 foreach($name in @($exe,'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','START_ALL.ps1','server-start.cjs',$receipt)){
  $p=Join-Path $app $name
  if(Test-Path -LiteralPath $p -PathType Leaf){$probe=$null;try{$probe=[IO.File]::Open($p,[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)}catch{throw ('앱 파일이 사용 중이거나 쓰기 권한이 없습니다: '+$name)}finally{if($probe){$probe.Dispose()}}}
 }
 if($Mode -eq 'Check'){Write-Host '서버 호환성, Windows 컴파일, RuntimeCheck 및 가상 호출창 검사 통과. 운영 파일은 변경하지 않았습니다.';exit 0}
 if(Test-Path -LiteralPath $backup){
  if(!$canReapply -or !(Test-RefoumNativeReapply $backup $app $ServerFolder)){throw '기존 백업의 정상 롤백 상태를 확인할 수 없습니다.'}
  $archived=Save-RefoumRolledBackNativeBackup $backup
  Write-Host ('이전 롤백 백업을 보존했습니다: '+$archived)
 }
 New-Item -ItemType Directory -Path (Join-Path $backup 'files') -Force|Out-Null
 $names=@($exe,'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','START_ALL.ps1');$files=@()
 foreach($name in $names){$from=Join-Path $app $name;$exists=Test-Path -LiteralPath $from -PathType Leaf;if($exists){$beforeHash=Hash $from;$savedPath=Join-Path $backup ('files\'+$name);Copy-Item -LiteralPath $from -Destination $savedPath;if((Hash $savedPath) -ne $beforeHash -or (Hash $from) -ne $beforeHash){throw ('원본 앱 백업 체크섬 불일치: '+$name)}}else{$beforeHash=$null};$files+=@{name=$name;existed=$exists;before=$beforeHash;after=(Hash (Join-Path $stage $name))}}
 $journal=@{complete=$false;rolledBack=$false;receipt=$receipt;files=$files;newExe=(Hash (Join-Path $stage $exe));server=$ServerFolder;launcherState=@{status=$selection.status;controllerHash=$selection.controllerHash;exeHash=$selection.exeHash;receipt=$selection.receipt;receiptHash=$selection.receiptHash}}
 $journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
 Write-Host '단계 3: 서버 백업 및 적용'
 Node-Run 'apply'|ConvertTo-Json -Depth 4|Write-Host;$applied=$true
 Acceptance-Checkpoint 'server-applied'
 Copy-Item -LiteralPath (Join-Path $app $receipt) -Destination (Join-Path $backup 'receipt.after-server.json')
 Write-Host '단계 4: Windows 앱 교체 및 검사'
 $nativeStarted=$true
 foreach($name in $names){Copy-Item -LiteralPath (Join-Path $stage $name) -Destination (Join-Path $app $name) -Force;if($name -eq $exe){Acceptance-Checkpoint 'native-first'}}
 $saved=Get-Content -LiteralPath (Join-Path $app $receipt) -Raw -Encoding UTF8|ConvertFrom-Json;$saved.exe=Hash (Join-Path $app $exe);$saved|Add-Member -NotePropertyName nativeRevision -NotePropertyValue 'call-reply-145' -Force;$saved|Add-Member -NotePropertyName nativeFileVersion -NotePropertyValue '1.9.145.0' -Force;$saved|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $app $receipt) -Encoding UTF8
 if($saved.exe -ne $journal.newExe){throw '실행 파일 교체 검사 실패'}
 foreach($entry in $journal.files){if((Hash (Join-Path $app $entry.name)) -ne $entry.after){throw ('네이티브 파일 교체 검사 실패: '+$entry.name)}}
 $journal.complete=$true;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
 Write-Host 'v1.9.145 서버와 v1.9.145 Windows 앱 파일 적용 완료. 실행 후 화면 및 업무 검사를 진행하세요. 운영 검증 완료를 의미하지 않습니다.'
}catch{
 $problem=$_.Exception.Message
 if($applied){try{if($nativeStarted){Restore-Native $journal};Node-Run 'rollback'|Out-Null;if($journal){$journal.complete=$false;$journal|Add-Member -NotePropertyName rolledBack -NotePropertyValue $true -Force;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8};Write-Host '적용 오류로 서버와 앱을 복원했습니다.'}catch{Write-Host ('자동 복원 오류: '+$_.Exception.Message+'. 서버를 재시작하지 말고 백업과 journal.json을 확인하세요.') -ForegroundColor Red}}
 Write-Host $problem -ForegroundColor Red;exit 1
}finally{
 if(Test-Path -LiteralPath $stage){Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue}
 if($held){$mutex.ReleaseMutex()};if($mutex){$mutex.Dispose()}
}
