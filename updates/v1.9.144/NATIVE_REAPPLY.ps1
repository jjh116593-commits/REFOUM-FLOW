# Read-only validation until the caller commits a new apply cycle.
function Test-RefoumNativeReapply([string]$Backup,[string]$App,[string]$ServerFolder){
 if(!(Test-Path -LiteralPath $Backup)){return $false}
 $folder=Get-Item -LiteralPath $Backup -Force
 if(!($folder -is [IO.DirectoryInfo]) -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw '기존 네이티브 백업 폴더를 확인할 수 없습니다.'}
 $journalPath=Join-Path $Backup 'journal.json'
 if(!(Test-Path -LiteralPath $journalPath -PathType Leaf)){throw '기존 백업의 롤백 기록이 없습니다. 백업을 보존하고 중단합니다.'}
 $old=Get-Content -LiteralPath $journalPath -Raw -Encoding UTF8|ConvertFrom-Json
 # Historical automatic rollback paths did not consistently update these flags.
 # Current native bytes, validated backup bytes and the caller's server/receipt
 # checks establish restoration; flags alone neither accept nor reject it.
 if(![string]::Equals([IO.Path]::GetFullPath($old.server),[IO.Path]::GetFullPath($ServerFolder),[StringComparison]::OrdinalIgnoreCase)){throw '기존 네이티브 백업의 서버 경로가 다릅니다.'}
 $filesFolder=Get-Item -LiteralPath (Join-Path $Backup 'files') -Force
 if(!($filesFolder -is [IO.DirectoryInfo]) -or ($filesFolder.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw '기존 백업 파일 폴더를 확인할 수 없습니다.'}
 $allowed=@('REFOUM-Flow-Unified.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','START_ALL.ps1');$seen=@{}
 if(@($old.files).Count -ne $allowed.Count){throw '기존 네이티브 백업 목록이 올바르지 않습니다.'}
 foreach($entry in $old.files){
  if($entry.name -notin $allowed -or $seen.ContainsKey($entry.name)){throw '기존 네이티브 백업 경로가 올바르지 않습니다.'};$seen[$entry.name]=$true
  $current=Join-Path $App $entry.name;$saved=Join-Path $Backup ('files\'+$entry.name)
  if($entry.existed -eq $true){
   if($entry.before -notmatch '^[0-9a-f]{64}$'){throw '기존 네이티브 백업 검사값 형식 오류'}
   foreach($p in @($current,$saved)){
    if(!(Test-Path -LiteralPath $p -PathType Leaf) -or ((Get-Item -LiteralPath $p -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)){throw ('복원 파일을 확인할 수 없습니다: '+$entry.name)}
    if((Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.before){throw ('기존 백업 또는 롤백된 앱이 변경되었습니다: '+$entry.name)}
   }
  }elseif($entry.existed -eq $false){if(Test-Path -LiteralPath $current){throw ('롤백 후 없어야 할 앱 파일이 있습니다: '+$entry.name)}}else{throw '기존 백업의 파일 존재 기록 오류'}
 }
 if($old.complete -ne $false -or $old.rolledBack -ne $true){Write-Host '이전 롤백 표시와 무관하게 앱·백업의 원본 검사값 일치를 확인했습니다.'}
 return $true
}
function Save-RefoumRolledBackNativeBackup([string]$Backup){
 $archive=$Backup+'-restored-'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfff')+'-'+[Guid]::NewGuid().ToString('N')
 Move-Item -LiteralPath $Backup -Destination $archive -ErrorAction Stop
 return $archive
}
