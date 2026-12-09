function Assert-RefoumRelease([string]$PackageRoot,[string]$TargetRoot){
 $rows=Get-Content -LiteralPath (Join-Path $PackageRoot 'SHA256SUMS.txt') -Encoding UTF8
 $bound=New-Object 'System.Collections.Generic.List[string]';$seen=@{}
 foreach($row in $rows){
  if($row -notmatch '^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$'){throw '패키지 검사 목록 오류'}
  $digest=$Matches[1];$relative=$Matches[2]
  if($relative.Split('/') -contains '..' -or $relative.Split('/') -contains '.' -or $seen.ContainsKey($relative)){throw '패키지 검사 경로 오류'};$seen[$relative]=$true
  $file=$PackageRoot;foreach($part in $relative.Split('/')){if(!$part){throw '패키지 검사 경로 오류'};$file=Join-Path $file $part;if((Get-Item -LiteralPath $file -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw '연결 파일 거부'}}
  if((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant() -ne $digest){throw ('패키지 무결성 오류: '+$relative)}
  if([IO.Path]::GetFileName($relative) -notin @('SHA256SUMS.txt','RELEASE_APPROVAL.json')){$bound.Add($row)}
 }
 $queue=New-Object 'System.Collections.Generic.Queue[object]';$queue.Enqueue(@{Path=$PackageRoot;Relative=''})
 while($queue.Count -gt 0){$item=$queue.Dequeue();foreach($child in Get-ChildItem -LiteralPath $item.Path -Force){
  $rel=if($item.Relative){$item.Relative+'/'+$child.Name}else{$child.Name}
  if($child.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('연결 파일 거부: '+$rel)}
  if($child.PSIsContainer){if($rel -ne 'reports'){$queue.Enqueue(@{Path=$child.FullName;Relative=$rel})}}elseif($rel -ne 'SHA256SUMS.txt' -and !$seen.ContainsKey($rel)){throw ('검사 목록에 없는 파일: '+$rel)}
 }}
 $ordered=$bound.ToArray();[Array]::Sort($ordered,[StringComparer]::Ordinal)
 $hasher=[Security.Cryptography.SHA256]::Create()
 try{$inventory=([BitConverter]::ToString($hasher.ComputeHash([Text.Encoding]::UTF8.GetBytes(($ordered -join "`n")+"`n")))).Replace('-','').ToLowerInvariant()}finally{$hasher.Dispose()}
 $source=Get-Content -LiteralPath (Join-Path $PackageRoot 'SOURCE_INFO.json') -Raw -Encoding UTF8|ConvertFrom-Json
 $approved=$false;$approval=Join-Path $PackageRoot 'RELEASE_APPROVAL.json'
 if(Test-Path -LiteralPath $approval){
  $a=Get-Content -LiteralPath $approval -Raw -Encoding UTF8|ConvertFrom-Json
  $approved=$a.schema -eq 1 -and $a.version -eq '1.9.149' -and $a.sourceCommit -ceq $source.sourceCommit -and $a.sourceCommit -cmatch '^[a-f0-9]{40}$' -and $a.inventorySha256 -ceq $inventory -and $a.platform -ceq 'win32' -and $a.runUrl.StartsWith('https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/')
  foreach($key in @('functional','runtime','popup','webview','minimized','oneclick','integrated-cycle','staff-cycle','preservation','failure-recovery','lunch','lunch-map-link','mixed-versions','all-baselines')){if($a.checks.$key -cne 'pass'){$approved=$false}}
  if(@($a.builds).Count -lt 2){$approved=$false};foreach($b in $a.builds){if($b.sha256 -cnotmatch '^[a-f0-9]{64}$' -or $b.assemblyName -cne 'REFOUM-Flow-Unified' -or $b.fileVersion -cne '1.9.149.0'){$approved=$false}}
 }
 if($approved){Write-Host ('배포 승인 확인 · 소스 '+$source.sourceCommit);return}
 if($env:REFOUM_ACCEPTANCE_ROOT -and $env:REFOUM_ACCEPTANCE_TOKEN){
  $isolation=[IO.Path]::GetFullPath($env:REFOUM_ACCEPTANCE_ROOT).TrimEnd('\')+'\';$target=[IO.Path]::GetFullPath($TargetRoot)
  $marker=Join-Path $isolation 'acceptance-sandbox.json'
  if($target.StartsWith($isolation,[StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $marker)){
   $m=Get-Content -LiteralPath $marker -Raw -Encoding UTF8|ConvertFrom-Json
   if($m.sourceCommit -ceq $source.sourceCommit -and $m.token -cmatch '^[a-f0-9]{64}$' -and $m.token -ceq $env:REFOUM_ACCEPTANCE_TOKEN){Write-Host '격리 검증 환경 · 운영 배포 승인 전';return}
  }
 }
 throw '배포 승인 미완료: Windows 필수 검증과 이 패키지의 검사값이 일치하지 않습니다. 운영 파일을 변경하지 않았습니다.'
}
