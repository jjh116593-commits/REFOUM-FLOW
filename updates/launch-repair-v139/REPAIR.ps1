param([ValidateSet('check','apply','verify','rollback')][string]$Mode='check',[string]$ServerFolder)
$ErrorActionPreference='Stop'
$held=$false;$mutex=$null
try {
 $root=$PSScriptRoot
 $lines=Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt') -Encoding UTF8
 $seen=New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
 foreach($line in $lines){
  if($line -notmatch '^([0-9a-f]{64})  ([a-zA-Z0-9_./-]+)$'){throw '패키지 검사 목록 형식 오류'}
  $expected=$Matches[1];$name=$Matches[2]
  if($name.Split('/') -contains '..' -or !$seen.Add($name)){throw '패키지 경로 충돌'}
  $file=Join-Path $root $name
  if(!(Test-Path -LiteralPath $file -PathType Leaf) -or (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $expected){throw ('복구 패키지 손상: '+$name)}
 }
 foreach($file in Get-ChildItem -LiteralPath $root -File -Recurse){
  $name=$file.FullName.Substring($root.Length+1).Replace('\','/')
  if($name -ne 'SHA256SUMS.txt' -and !$seen.Contains($name)){throw ('목록에 없는 패키지 파일: '+$name)}
 }
 $base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
 $profileFile=Join-Path $base 'OneClick\server-profile.json'
 if(!(Test-Path -LiteralPath $profileFile -PathType Leaf)){throw '등록된 원클릭 서버 연결 정보가 없습니다. 새 계정이나 서버를 만들지 않았습니다.'}
 $profile=Get-Content -LiteralPath $profileFile -Raw -Encoding UTF8|ConvertFrom-Json
 . (Join-Path $root 'SELECT_SERVER.ps1')
 $folder=Select-RefoumServerFolder $ServerFolder
 if(!$folder){Write-Host '취소했습니다.';exit 2}
 $folder=(Resolve-Path -LiteralPath $folder).ProviderPath
 if(![String]::Equals($folder,(Resolve-Path -LiteralPath $profile.folder).ProviderPath,[StringComparison]::OrdinalIgnoreCase)){throw '등록된 서버와 선택한 서버가 다릅니다.'}
 if(Get-Process -Name 'REFOUM-Flow-Unified','REFOUM-Receiver' -ErrorAction SilentlyContinue){throw '리포움 앱을 트레이 메뉴에서도 완전히 종료한 뒤 다시 실행하세요.'}
 $mutex=New-Object System.Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
 try{$held=$mutex.WaitOne(0)}catch [System.Threading.AbandonedMutexException]{$held=$true}
 if(!$held){throw '다른 원클릭 작업이 진행 중입니다.'}
 $runtime=Join-Path $base 'node-runtime.txt'
 $node=if(Test-Path -LiteralPath $runtime){(Get-Content -LiteralPath $runtime -Raw).Trim()}else{(Get-Command node.exe -ErrorAction Stop).Source}
 & $node (Join-Path $root 'repair.cjs') $Mode $folder (Join-Path $base 'App')
 if($LASTEXITCODE -ne 0){throw '검사 또는 복구 실패. 위에 표시된 파일을 확인하세요. 검사를 우회하지 않았습니다.'}
 Write-Host ('완료: '+$Mode+' / 기존 환자 자료·계정·설정은 변경하지 않았습니다.') -ForegroundColor Green
 if($Mode -eq 'apply'){Write-Host '이제 기존 REFOUM 원클릭 시작 바로가기로 실행하세요.'}
 exit 0
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
finally{if($held){$mutex.ReleaseMutex()};if($mutex){$mutex.Dispose()}}
