param([ValidateSet('Check','Apply','Rollback')][string]$Mode='Check',[string]$ServerFolder)
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$backup=Join-Path $base 'Native.before-1.9.142'
$stage=Join-Path $base ('R10-native-stage-'+[Guid]::NewGuid().ToString('N'))
$exe='REFOUM-Flow-Unified.exe'
function Hash($p){(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
function Node-Run($operation){
 $args9=@((Join-Path $root 'patch-server.cjs'),$operation,$ServerFolder,$base)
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
 foreach($entry in $journal.files){if($entry.existed -and (Hash (Join-Path $backup ('files\'+$entry.name))) -ne $entry.before){throw ('네이티브 백업 무결성 오류: '+$entry.name)}}
 foreach($entry in $journal.files){
  $target=Join-Path $app $entry.name
  if($entry.existed){Copy-Item -LiteralPath (Join-Path $backup ('files\'+$entry.name)) -Destination $target -Force}
  elseif(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
 }
 # This exact receipt is the server patch's post-apply value. Restore it before server rollback.
 Copy-Item -LiteralPath (Join-Path $backup 'receipt.after-server.json') -Destination (Join-Path $app $journal.receipt) -Force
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
  if(!$journal.complete){throw '네이티브 적용 완료 기록이 없습니다. 이전 오류 보고서를 확인하세요.'}
  foreach($entry in $journal.files){if((Hash (Join-Path $app $entry.name)) -ne $entry.after){throw ('현재 앱 파일이 v1.9.142 적용본과 다릅니다: '+$entry.name)}}
  Restore-Native $journal
  Node-Run 'rollback' | ConvertTo-Json -Depth 4 | Write-Host
  $journal.complete=$false;$journal|Add-Member -NotePropertyName rolledBack -NotePropertyValue $true -Force;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
  Write-Host '서버와 네이티브 앱을 직전 상태로 복원했습니다. 데이터는 되돌리지 않았습니다.'
  exit 0
 }
 $check=Node-Run 'check'
 . (Join-Path $root 'NATIVE_REAPPLY.ps1')
 Write-Host '재적용 검사 기준: 앱·백업 원본 파일 해시 (2026-12-02)' 
 $canReapply=$false
 if(!$check.alreadyApplied){$canReapply=Test-RefoumNativeReapply $backup $app $ServerFolder}
 if($check.alreadyApplied -and $Mode -eq 'Apply'){
  $journalFile=Join-Path $backup 'journal.json'
  if(!(Test-Path -LiteralPath $journalFile)){throw '서버는 이미 적용되었으나 이 통합 설치기의 완료 기록이 없습니다. 앱 상태를 별도로 확인하세요.'}
  $existing=Get-Content -LiteralPath $journalFile -Raw -Encoding UTF8|ConvertFrom-Json
  if(!$existing.complete -or $existing.rolledBack){throw '통합 적용 완료 상태가 아닙니다.'}
  foreach($entry in $existing.files){if((Hash (Join-Path $app $entry.name)) -ne $entry.after){throw ('설치 파일이 완료 기록과 다릅니다: '+$entry.name)}}
  $saved=Get-Content -LiteralPath (Join-Path $app $existing.receipt) -Raw -Encoding UTF8|ConvertFrom-Json
  if($saved.exe -ne (Hash (Join-Path $app $exe)) -or $saved.controller -ne (Hash (Join-Path $app 'server-start.cjs'))){throw '설치 확인 정보가 현재 앱과 다릅니다.'}
  if((Get-Item -LiteralPath (Join-Path $app $exe)).VersionInfo.FileVersion -ne '1.9.142.0'){throw '네이티브 버전이 다릅니다.'}
  Write-Host 'v1.9.142 서버·앱이 이미 적용되어 있습니다. 현재 파일과 설치 정보를 검증했으며 중복 교체하지 않았습니다.';exit 0
 }
 $manifest=Get-Content -LiteralPath (Join-Path $root 'manifest.json') -Raw -Encoding UTF8|ConvertFrom-Json
 $controllerHash=Hash (Join-Path $app 'server-start.cjs')
 $candidates=@();$property=$manifest.controllers.PSObject.Properties|Where-Object{$_.Name -eq $controllerHash}|Select-Object -First 1
 if($property){$candidates+=@($property.Value)}
 $candidates+=@($manifest.controllerVariants|Where-Object{$_.before -eq $controllerHash})
 $selected=$null;$prior=$null
 foreach($candidate in $candidates){
  $receiptPath=Join-Path $app $candidate.receipt
  if(!(Test-Path -LiteralPath $receiptPath -PathType Leaf)){continue}
  try{$saved=Get-Content -LiteralPath $receiptPath -Raw -Encoding UTF8|ConvertFrom-Json}catch{continue}
  if($saved.controller -eq $controllerHash -and $saved.release -eq $candidate.release -and $saved.exe -eq (Hash (Join-Path $app $exe))){$selected=$candidate;$prior=$saved;break}
 }
 if(!$selected){throw '확인된 원클릭 컨트롤러 및 설치 확인 정보가 아닙니다.'}
 $receipt=$selected.receipt
 if($prior.controller -ne $controllerHash -or $prior.exe -ne (Hash (Join-Path $app $exe))){throw '기존 앱 및 확인 파일 무결성이 일치하지 않습니다.'}
 # Compilation and runtime loader checks happen BEFORE any server or installed-app change.
 & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $root 'NativeHost\STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage
 if($LASTEXITCODE -ne 0){throw 'Windows 빌드 검사 실패. 운영 파일은 변경하지 않았습니다.'}
 if($Mode -eq 'Check'){Write-Host '서버 호환성, Windows 컴파일, RuntimeCheck 통과. 실제 앱 UI 실행 검사는 별도입니다.';exit 0}
 if(Test-Path -LiteralPath $backup){
  if(!$canReapply -or !(Test-RefoumNativeReapply $backup $app $ServerFolder)){throw '기존 백업의 정상 롤백 상태를 확인할 수 없습니다.'}
  $archived=Save-RefoumRolledBackNativeBackup $backup
  Write-Host ('이전 롤백 백업을 보존했습니다: '+$archived)
 }
 New-Item -ItemType Directory -Path (Join-Path $backup 'files') -Force|Out-Null
 $names=@($exe,'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll');$files=@()
 foreach($name in $names){$from=Join-Path $app $name;$exists=Test-Path -LiteralPath $from -PathType Leaf;if($exists){Copy-Item -LiteralPath $from -Destination (Join-Path $backup ('files\'+$name))};$files+=@{name=$name;existed=$exists;before=$(if($exists){Hash $from}else{$null});after=(Hash (Join-Path $stage $name))}}
 $journal=@{complete=$false;rolledBack=$false;receipt=$receipt;files=$files;newExe=(Hash (Join-Path $stage $exe));server=$ServerFolder}
 $journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
 Node-Run 'apply'|ConvertTo-Json -Depth 4|Write-Host;$applied=$true
 Copy-Item -LiteralPath (Join-Path $app $receipt) -Destination (Join-Path $backup 'receipt.after-server.json')
 $nativeStarted=$true
 foreach($name in $names){Copy-Item -LiteralPath (Join-Path $stage $name) -Destination (Join-Path $app $name) -Force}
 $saved=Get-Content -LiteralPath (Join-Path $app $receipt) -Raw -Encoding UTF8|ConvertFrom-Json;$saved.exe=Hash (Join-Path $app $exe);$saved|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $app $receipt) -Encoding UTF8
 if($saved.exe -ne $journal.newExe){throw '실행 파일 교체 검사 실패'}
 $journal.complete=$true;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8
 Write-Host 'v1.9.142 서버와 Windows 앱 파일 적용 완료. 실행 후 화면 및 업무 검사를 진행하세요. 운영 검증 완료를 의미하지 않습니다.'
}catch{
 $problem=$_.Exception.Message
 if($applied){try{if($nativeStarted){Restore-Native $journal};Node-Run 'rollback'|Out-Null;if($journal){$journal.complete=$false;$journal|Add-Member -NotePropertyName rolledBack -NotePropertyValue $true -Force;$journal|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $backup 'journal.json') -Encoding UTF8};Write-Host '적용 오류로 서버와 앱을 복원했습니다.'}catch{Write-Host ('자동 복원 오류: '+$_.Exception.Message+'. 서버를 재시작하지 말고 백업과 journal.json을 확인하세요.') -ForegroundColor Red}}
 Write-Host $problem -ForegroundColor Red;exit 1
}finally{
 if(Test-Path -LiteralPath $stage){Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue}
 if($held){$mutex.ReleaseMutex()};if($mutex){$mutex.Dispose()}
}
