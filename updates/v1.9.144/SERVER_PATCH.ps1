param(
 [Parameter(Mandatory=$true)][ValidateSet('check','apply','verify','rollback')][string]$Mode,
 [string]$ServerFolder
)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'RELEASE_GATE.ps1')
Assert-RefoumRelease $PSScriptRoot (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated')


try {
 $base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
 $savedFolder=$null
 $profile=Join-Path $base 'OneClick\server-profile.json'
 if(Test-Path -LiteralPath $profile -PathType Leaf) {
  $savedFolder=(Get-Content -LiteralPath $profile -Raw -Encoding UTF8 | ConvertFrom-Json).folder
 }
 if(!$ServerFolder) {
  Add-Type -AssemblyName System.Windows.Forms
  $picker=New-Object System.Windows.Forms.FolderBrowserDialog
  try {
   $picker.Description='운영 중인 FLOW 서버 설치 폴더를 선택하세요 (.env 및 package.json이 있는 폴더)'
   $picker.ShowNewFolderButton=$false
   if($savedFolder -and (Test-Path -LiteralPath $savedFolder -PathType Container)) {$picker.SelectedPath=$savedFolder}
   if($picker.ShowDialog() -ne [Windows.Forms.DialogResult]::OK) { exit 2 }
   $ServerFolder=$picker.SelectedPath
  } finally { $picker.Dispose() }
 }
 $folder=(Resolve-Path -LiteralPath $ServerFolder).ProviderPath
 $installedNode=$null
 $runtime=Join-Path $base 'node-runtime.txt'
 if(Test-Path -LiteralPath $runtime -PathType Leaf) {
  $candidate=(Get-Content -LiteralPath $runtime -Raw).Trim()
  if(Test-Path -LiteralPath $candidate -PathType Leaf) { $installedNode=$candidate }
 }
 if(!$installedNode) { $installedNode=(Get-Command node.exe -ErrorAction Stop).Source }
 $arguments=@((Join-Path $PSScriptRoot 'patch-server.cjs'),$Mode,$folder)
 if($savedFolder -and (Test-Path -LiteralPath $savedFolder -PathType Container)) {
  $registered=(Resolve-Path -LiteralPath $savedFolder).ProviderPath
  if([string]::Equals($folder,$registered,[StringComparison]::OrdinalIgnoreCase)) { $arguments+=$base }
 }
 $mutex=$null
 $held=$false
 try {
  if($Mode -in @('apply','rollback')) {
   $mutex=New-Object System.Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
   try { $held=$mutex.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $held=$true }
   if(!$held) { throw '기존 원클릭 작업이 진행 중입니다.' }
   if($arguments.Count -eq 4 -and (Get-Process -Name 'REFOUM-Flow-Unified','REFOUM-Receiver' -ErrorAction SilentlyContinue)) {
    throw '서버 PC 트레이에서 RE:FOUM을 종료한 후 실행하세요.'
   }
  }
  $encoding=[Console]::OutputEncoding
  try {
   [Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
   $ErrorActionPreference='Continue'
   $response=& $installedNode @arguments 2>&1
   $code=$LASTEXITCODE
  } finally {
   $ErrorActionPreference='Stop'
   [Console]::OutputEncoding=$encoding
  }
  if($code -ne 0) { throw (($response | ForEach-Object { $_.ToString() }) -join [Environment]::NewLine) }
  $result=($response -join [Environment]::NewLine) | ConvertFrom-Json
  if($result.installerRevision) { Write-Host ('설치 검사기: '+$result.installerRevision) }
  if($result.omittedDevelopmentFiles -and $result.omittedDevelopmentFiles.Count -gt 0) { Write-Host ('미포함 개발 검사 파일: '+$result.omittedDevelopmentFiles.Count+'개 · 실행 필수 파일 검사는 유지합니다.') }
  if($result.matchedBaseline) { Write-Host ('확인된 기준: '+$result.matchedBaseline+' -> '+$result.targetUiRevision) }
  if($result.archivedLock) { Write-Host '종료된 서버의 잠금 기록을 보관했습니다.' }
  if($result.alreadyApplied) { Write-Host '이미 적용된 상태입니다.' }
  elseif($Mode -eq 'check') {
   Write-Host ('기준 파일 검사 통과 · '+$result.folder)
   if($result.running) { Write-Host '적용 전 기존 서버를 정상 종료하세요.' }
   if($result.oneClick) { Write-Host '연결된 원클릭 실행기 검사 통과.' }
  }
  elseif($Mode -eq 'verify') { Write-Host ('서버 응답 검사 통과 · '+$result.origin+' · Fix67 화면 파일 '+$result.assets+'개') }
  elseif($Mode -eq 'rollback') { Write-Host '이전 서버 코드 복원 완료. 기존 방식으로 서버를 실행하세요.' }
  else {
   Write-Host ('서버 적용 완료 · 변경 파일 '+$result.files+'개 · 백업 '+$result.backup)
   Write-Host '기존 방식으로 서버를 시작한 후 VERIFY_SERVER.cmd를 실행하세요.'
  }
 } finally {
  if($held) { $mutex.ReleaseMutex() }
  if($mutex) { $mutex.Dispose() }
 }
} catch {
 Write-Host $_.Exception.Message -ForegroundColor Red
 if($folder -and $installedNode -and ($Mode -in @('check','apply'))) {
  try {
   Write-Host '파일 호환성 진단을 reports 폴더에 함께 저장합니다.'
   $reportArgs=@((Join-Path $PSScriptRoot 'diagnose.cjs'),$folder)
   if($base -and (Test-Path -LiteralPath (Join-Path $base 'OneClick\server-profile.json'))) { $reportArgs+=$base }
   & $installedNode @reportArgs
  } catch { Write-Host '진단 자동 저장 실패. CHECK_COMPATIBILITY_REPORT.cmd로 다시 확인하세요.' }
 }
 exit 1
}
