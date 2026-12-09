param([ValidateSet('Repair','Verify','Rollback')][string]$Mode='Repair')
$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$exe=Join-Path $app 'REFOUM-Flow-Unified.exe'
$backup=Join-Path $base 'NativeStartup.before-1.9.141-20261202'
$marker=Join-Path $backup 'repair.json'
$mutex=New-Object Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
$held=$false;$stage=$null
function Hash([string]$p){(Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant()}
function Replace([string]$from,[string]$to){$tmp=$to+'.repair-'+[Guid]::NewGuid().ToString('N');$swap=$tmp+'.old';try{Copy-Item -LiteralPath $from -Destination $tmp;[IO.File]::Replace($tmp,$to,$swap)}finally{foreach($p in @($tmp,$swap)){if(Test-Path -LiteralPath $p){Remove-Item -LiteralPath $p -Force}}}}
try{
 if(![Environment]::Is64BitProcess){throw '64비트 Windows PowerShell이 필요합니다.'}
 $held=$mutex.WaitOne(0);if(!$held){throw '다른 설치 또는 실행 작업이 진행 중입니다.'}
 if(Get-Process -Name 'REFOUM-Flow-Unified','REFOUM-Receiver' -ErrorAction SilentlyContinue){throw '리포움을 트레이에서도 종료한 뒤 실행하세요.'}
 if(!(Test-Path -LiteralPath $exe -PathType Leaf)){throw '기존 리포움 앱을 찾지 못했습니다.'}
 if((Get-Item -LiteralPath $exe).VersionInfo.FileVersion -ne '1.9.141.0'){throw '이 복구는 v1.9.141 설치본 전용입니다.'}
 if((Get-Item -LiteralPath $app -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw '연결된 앱 폴더는 변경하지 않습니다.'}
 foreach($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt')){if($line -match '^([0-9a-f]{64})  (.+)$'){if((Hash (Join-Path $root $Matches[2])) -ne $Matches[1]){throw ('복구 패키지 손상: '+$Matches[2])}}else{throw '체크섬 목록 형식 오류'}}
 if(Test-Path -LiteralPath $marker){
  $saved=Get-Content -LiteralPath $marker -Raw -Encoding UTF8|ConvertFrom-Json
  $receiptPath=Join-Path $app $saved.receipt
  if($saved.complete -and (Hash $exe) -eq $saved.afterExe -and (Hash $receiptPath) -eq $saved.afterReceipt){
   if($Mode -eq 'Rollback'){if((Hash (Join-Path $backup 'before.exe')) -ne $saved.beforeExe -or (Hash (Join-Path $backup 'receipt.before.json')) -ne $saved.beforeReceipt){throw '복원할 백업의 검사값이 다릅니다.'};try{Replace (Join-Path $backup 'before.exe') $exe;Replace (Join-Path $backup 'receipt.before.json') $receiptPath}catch{Replace (Join-Path $backup 'after.exe') $exe;Replace (Join-Path $backup 'receipt.after.json') $receiptPath;throw};$saved.complete=$false;$saved|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding UTF8;Write-Host '복구 직전 앱으로 되돌렸습니다. 기존 v1.9.140 백업은 유지됩니다.';exit 0}
   Write-Host 'v1.9.141 시작 오류 복구 파일과 설치 확인 정보가 일치합니다.';exit 0
  }
  throw '기존 복구 기록과 현재 파일이 다릅니다. 백업을 덮어쓰지 않았습니다.'
 }
 if($Mode -ne 'Repair'){throw '이 복구 패키지의 적용 완료 기록이 없습니다.'}
 if(Test-Path -LiteralPath $backup){throw '복구 백업 폴더가 이미 있습니다. 덮어쓰지 않았습니다.'}
 $controllerPath=Join-Path $app 'server-start.cjs';$controller=Hash $controllerPath
 $known=@(Get-Content -LiteralPath (Join-Path $root 'KNOWN_141_CONTROLLERS.txt'))
 if($controller -notin $known){throw '확인된 v1.9.141 실행기가 아닙니다.'}
 $receiptName=$null;$prior=$null
 foreach($name in @('fix67-staff-r10.json','cumulative-verified-fix66-r5.json')){
  $p=Join-Path $app $name;if(!(Test-Path -LiteralPath $p -PathType Leaf)){continue}
  $candidate=Get-Content -LiteralPath $p -Raw -Encoding UTF8|ConvertFrom-Json
  if($candidate.controller -eq $controller -and $candidate.exe -eq (Hash $exe) -and $candidate.release -in @('1.9.141','Fix66-R5-Workflow','1.9.140')){$receiptName=$name;$prior=$candidate;break}
 }
 if(!$receiptName){throw '실행 파일과 설치 확인 정보가 일치하지 않습니다.'}
 $receiptPath=Join-Path $app $receiptName
 $stage=Join-Path $base ('Startup141-stage-'+[Guid]::NewGuid().ToString('N'))
 $buildArgs=@('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $root 'STAFF_FIX67_QUICK_WORK.ps1'),'-Mode','BuildIntegrated','-BuildOutput',$stage)
 if(Test-Path -LiteralPath (Join-Path $app 'reception-profile.txt') -PathType Leaf){$buildArgs+='-ReceptionBuild'}
 & powershell.exe @buildArgs
 if($LASTEXITCODE -ne 0){throw '빌드 검사 실패. 설치 파일을 변경하지 않았습니다.'}
 $next=Join-Path $stage 'REFOUM-Flow-Unified.exe'
 if((Get-Item -LiteralPath $next).VersionInfo.FileVersion -ne '1.9.141.0'){throw '빌드 버전 오류'}
 $newReceipt=Join-Path $stage 'repair-receipt.json';$prior.exe=Hash $next;$prior|Add-Member -NotePropertyName nativeRevision -NotePropertyValue 'font-owned-141-20261202' -Force;$prior|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $newReceipt -Encoding UTF8
 New-Item -ItemType Directory -Path $backup|Out-Null
 Copy-Item -LiteralPath $exe -Destination (Join-Path $backup 'before.exe');Copy-Item -LiteralPath $receiptPath -Destination (Join-Path $backup 'receipt.before.json')
 Copy-Item -LiteralPath $next -Destination (Join-Path $backup 'after.exe');Copy-Item -LiteralPath $newReceipt -Destination (Join-Path $backup 'receipt.after.json')
 $journal=@{complete=$false;receipt=$receiptName;beforeExe=(Hash $exe);beforeReceipt=(Hash $receiptPath);afterExe=(Hash $next);afterReceipt=(Hash $newReceipt)}
 $journal|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding UTF8
 try{Replace $next $exe;Replace $newReceipt $receiptPath;if((Hash $exe) -ne $journal.afterExe -or (Hash $receiptPath) -ne $journal.afterReceipt){throw '교체 후 검사 실패'};$journal.complete=$true;$journal|ConvertTo-Json|Set-Content -LiteralPath $marker -Encoding UTF8}
 catch{Replace (Join-Path $backup 'before.exe') $exe;Replace (Join-Path $backup 'receipt.before.json') $receiptPath;throw}
 Write-Host 'v1.9.141 시작 오류 복구 완료. 기존 바로가기로 실행하세요. 서버 코드와 사용자 설정은 변경하지 않았습니다.'
}catch{Write-Error $_;exit 1}
finally{if($stage -and (Test-Path -LiteralPath $stage)){Remove-Item -LiteralPath $stage -Recurse -Force};if($held){$mutex.ReleaseMutex()};$mutex.Dispose()}
