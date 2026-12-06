param(
 [ValidateSet('Rollback','InstallReception','VerifyBuild','VerifyInstalled','BuildIntegrated','StaffUpgrade','InstallStaff')]
 [string]$Mode='VerifyBuild',
 [string]$BuildOutput,
 [switch]$ReceptionBuild,
 [switch]$LegacyStandalone
)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'RELEASE_GATE.ps1')
if($Mode -notin @('VerifyBuild','BuildIntegrated')){Assert-RefoumRelease $PSScriptRoot (Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated')}


Add-Type -AssemblyName System.Windows.Forms
$root=$PSScriptRoot
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$backup=Join-Path $base 'App.before-1.9.151'
$source=Join-Path $root 'WindowsApp'
$exe='REFOUM-Flow-Unified.exe'
$receipt='fix67-staff-r10.json'
$mutex=New-Object System.Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
$held=$false
$stage=$null
$backupInventory=$backup+'.inventory.json'
$legacyExe=Join-Path $env:LOCALAPPDATA 'REFOUM-Receiver\REFOUM-Receiver.exe'
$legacyMarker='standalone-signal-origin.json'
$startupKey='HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$legacyShortcut='REFOUM FLOW 직원용 v1.9.151.lnk'
function Get-StaffStartup {
 (Get-ItemProperty -LiteralPath $startupKey -Name 'REFOUMReceiver' -ErrorAction SilentlyContinue).REFOUMReceiver
}
function Test-StaffStartup([string]$Command,[string]$Executable){
 if(!$Command){return $false}
 $match=[regex]::Match($Command.Trim(),'^(?:"([^"]+)"|([^"]+?))(?:\s+--tray)?$')
 if(!$match.Success){return $false}
 $program=if($match.Groups[1].Success){$match.Groups[1].Value}else{$match.Groups[2].Value}
 return [string]::Equals($program,$Executable,[StringComparison]::OrdinalIgnoreCase)
}
function Hash([string]$File) {
 if(!(Test-Path -LiteralPath $File -PathType Leaf)){throw ('필수 파일이 없습니다. '+$File)}
 (Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Assert-Hash([string]$File,[string]$Expected) {
 if((Hash $File) -ne $Expected){throw ('파일의 검사값이 다릅니다. '+$File)}
}
function Backup-StaffSettings([string]$SourcePath,[string]$Destination) {
 # Browser profiles remain in place. Do not enumerate live WebView cache trees.
 if(!(Test-Path -LiteralPath $SourcePath -PathType Container)){return}
 $sourceItem=Get-Item -LiteralPath $SourcePath -Force
 if($sourceItem.Attributes -band [IO.FileAttributes]::ReparsePoint){throw '설정 폴더 연결을 확인할 수 없어 업데이트를 중단합니다.'}
 New-Item -ItemType Directory -Path $Destination | Out-Null
 $queue=New-Object 'System.Collections.Generic.Queue[object]'
 $queue.Enqueue(@{Source=$SourcePath;Target=$Destination;Relative=''})
 $manifest=New-Object 'System.Collections.Generic.List[object]'
 while($queue.Count -gt 0){
  $entry=$queue.Dequeue()
  foreach($child in Get-ChildItem -LiteralPath $entry.Source -Force -ErrorAction Stop){
   if(!$entry.Relative -and $child.Name -in @('WebProfiles','ExternalWebProfiles')){continue}
   if($child.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('설정 파일 연결은 자동 백업하지 않습니다: '+$child.Name)}
   $relative=if($entry.Relative){$entry.Relative+'/'+$child.Name}else{$child.Name}
   $target=Join-Path $entry.Target $child.Name
   if($child.PSIsContainer){
    New-Item -ItemType Directory -Path $target | Out-Null
    $queue.Enqueue(@{Source=$child.FullName;Target=$target;Relative=$relative})
   }else{
    $before=Hash $child.FullName
    Copy-Item -LiteralPath $child.FullName -Destination $target -ErrorAction Stop
    Assert-Hash $target $before
    Assert-Hash $child.FullName $before
    $manifest.Add(@{path=$relative;sha256=$before})
   }
  }
 }
 # Sibling manifest avoids colliding with an existing user settings filename.
 @{schema=1;files=@($manifest.ToArray());excluded=@('WebProfiles','ExternalWebProfiles');profilesPreservedInPlace=$true} |
  ConvertTo-Json -Depth 6 | Set-Content -LiteralPath ($Destination+'.backup-manifest.json') -Encoding UTF8
}
function Verify-Payload {
 foreach($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt') -Encoding UTF8) {
  if($line -notmatch '^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$'){throw '패치 검사 목록 형식 오류'}
  $expected=$Matches[1]
  $relative=$Matches[2]
  if([IO.Path]::IsPathRooted($relative) -or $relative.Split('/') -contains '..'){throw '패치 검사 경로 오류'}
  Assert-Hash (Join-Path $root $relative) $expected
 }
}
function Verify-App([string]$Folder,[string]$Receipt,[string]$Release) {
 $receiptPath=Join-Path $Folder $Receipt
 if(!(Test-Path -LiteralPath $receiptPath -PathType Leaf)){
  throw "설치된 $Release 확인 파일이 없습니다. 기존 앱의 버전을 먼저 확인하세요."
 }
 $saved=Get-Content -LiteralPath $receiptPath -Raw -Encoding UTF8 | ConvertFrom-Json
 $hashFile=switch($Release){
  'Fix31-CumulativeVerified' {'FIX31_CONTROLLER_SHA256.txt'}
  'Fix32-RequestedAudit' {'FIX32_CONTROLLER_SHA256.txt'}
  'Fix33-Workflow' {'FIX33_CONTROLLER_SHA256.txt'}
  'Fix34-Workflow' {'FIX34_CONTROLLER_SHA256.txt'}
  'Fix35-Workflow' {'FIX35_CONTROLLER_SHA256.txt'}
  'Fix36-Workflow' {'FIX36_CONTROLLER_SHA256.txt'}
  'Fix37-Workflow' {'FIX37_CONTROLLER_SHA256.txt'}
  'Fix38-Workflow' {'FIX38_CONTROLLER_SHA256.txt'}
  'Fix39-Workflow' {'FIX39_CONTROLLER_SHA256.txt'}
  'Fix40-Workflow' {'FIX40_CONTROLLER_SHA256.txt'}
  'Fix41-Workflow' {'FIX41_CONTROLLER_SHA256.txt'}
  'Fix42-Workflow' {'FIX42_CONTROLLER_SHA256.txt'}
  'Fix43-Workflow' {'FIX43_CONTROLLER_SHA256.txt'}
  'Fix44-Workflow' {'FIX44_CONTROLLER_SHA256.txt'}
  'Fix45-Workflow' {'FIX45_CONTROLLER_SHA256.txt'}
  'Fix46-Workflow' {'FIX46_CONTROLLER_SHA256.txt'}
  'Fix47-Workflow' {'FIX47_CONTROLLER_SHA256.txt'}
  'Fix48-Workflow' {'FIX48_CONTROLLER_SHA256.txt'}
  'Fix49-Workflow' {'FIX49_CONTROLLER_SHA256.txt'}
  'Fix50-Workflow' {'FIX50_CONTROLLER_SHA256.txt'}
  'Fix51-Workflow' {'FIX51_CONTROLLER_SHA256.txt'}
  'Fix52-Workflow' {'FIX52_CONTROLLER_SHA256.txt'}
  'Fix53-Workflow' {'FIX53_CONTROLLER_SHA256.txt'}
  'Fix54-Workflow' {'FIX54_CONTROLLER_SHA256.txt'}
  'Fix55-Workflow' {'FIX55_CONTROLLER_SHA256.txt'}
  'Fix56-Workflow' {'FIX56_CONTROLLER_SHA256.txt'}
  'Fix57-Workflow' {'FIX57_CONTROLLER_SHA256.txt'}
  'Fix58-Workflow' {'FIX58_CONTROLLER_SHA256.txt'}
  'Fix60-Workflow' {'FIX60_CONTROLLER_SHA256.txt'}
  'Fix61-Workflow' {'FIX61_CONTROLLER_SHA256.txt'}
  'Fix62-Workflow' {'FIX62_CONTROLLER_SHA256.txt'}
  'Fix63-Workflow' {'FIX63_CONTROLLER_SHA256.txt'}
  'Fix64-Workflow' {'FIX64_CONTROLLER_SHA256.txt'}
  'Fix66-Workflow' {'FIX66_CONTROLLER_SHA256.txt'}
  'Fix66-R2-Workflow' {'FIX66_CONTROLLER_SHA256.txt'}
  'Fix66-R3-Workflow' {'FIX66_CONTROLLER_SHA256.txt'}
  'Fix66-R4-Workflow' {'FIX66_CONTROLLER_SHA256.txt'}
  'Fix66-R5-Workflow' {'FIX66_CONTROLLER_SHA256.txt'}
  'Fix67-QuickWork' {'FIX67_QUICK_CONTROLLER_SHA256.txt'}
  'Fix67-Staff-R6' {'FIX67_QUICK_CONTROLLER_SHA256.txt'}
  'Fix67-Staff-R10' {'FIX67_QUICK_CONTROLLER_SHA256.txt'}
  'Fix67-Staff-R10-UIFix1' {'FIX67_QUICK_CONTROLLER_SHA256.txt'}
  '1.9.133' {'V1_9_133_CONTROLLER_SHA256.txt'}
  '1.9.134' {'V1_9_134_CONTROLLER_SHA256.txt'}
  '1.9.135' {'V1_9_135_CONTROLLER_SHA256.txt'}
  '1.9.136' {'V1_9_136_CONTROLLER_SHA256.txt'}
  '1.9.137' {'V1_9_137_CONTROLLER_SHA256.txt'}
  '1.9.138' {'V1_9_138_CONTROLLER_SHA256.txt'}
  '1.9.139' {'V1_9_139_CONTROLLER_SHA256.txt'}
  '1.9.140' {'V1_9_140_CONTROLLER_SHA256.txt'}
  '1.9.141' {'V1_9_141_CONTROLLER_SHA256.txt'}
  '1.9.142' {'RELEASE_CONTROLLER_SHA256.txt'}
  '1.9.144' {'V1_9_144_CONTROLLER_SHA256.txt'}
  '1.9.145' {'V1_9_145_CONTROLLER_SHA256.txt'}
  '1.9.146' {'V1_9_146_CONTROLLER_SHA256.txt'}
  '1.9.147' {'V1_9_147_CONTROLLER_SHA256.txt'}
  '1.9.148' {'V1_9_148_CONTROLLER_SHA256.txt'}
  '1.9.149' {'V1_9_149_CONTROLLER_SHA256.txt'}
  '1.9.150' {'V1_9_150_CONTROLLER_SHA256.txt'}
  '1.9.151' {'V1_9_151_CONTROLLER_SHA256.txt'}
  'Fix67-Staff-R9' {'FIX67_QUICK_CONTROLLER_SHA256.txt'}
  'Fix65-Workflow' {'FIX65_CONTROLLER_SHA256.txt'}
  'Fix30-CallAndGames' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix29-StaffChat' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix27-BedFinish' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix26-WorkflowAndReceiver' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix24-CumulativeAudit' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix23-HistoryCallsFinish' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix20-TreatmentRemoval' {'FIX20_CONTROLLER_SHA256.txt'}
  'Fix19-Workflow' {'FIX19_CONTROLLER_SHA256.txt'}
  'Fix18-FlowRefinement' {'FIX18_CONTROLLER_SHA256.txt'}
  'Fix17-FlowWorkflow' {'FIX17_CONTROLLER_SHA256.txt'}
  'Fix13b-EquipmentSave' {'FIX13B_CONTROLLER_SHA256.txt'}
  'Fix13-BedJournal' {'FIX13_CONTROLLER_SHA256.txt'}
  'Fix12-Navigation' {'FIX12_CONTROLLER_SHA256.txt'}
  'Fix11-CallRecovery' {'FIX11_CONTROLLER_SHA256.txt'}
  'Fix10-SharedUse' {'FIX10_CONTROLLER_SHA256.txt'}
  'Fix9-SharedWorkspace' {'FIX9_CONTROLLER_SHA256.txt'}
  'Fix8-QuickWork' {'FIX8_CONTROLLER_SHA256.txt'}
  default {'FIX14_CONTROLLER_SHA256.txt'}
 }
 $allowedControllers=@((Get-Content -LiteralPath (Join-Path $source $hashFile) -Raw -Encoding UTF8).Trim() -split '\s+')
 $controller=$saved.controller
 if($controller -notin $allowedControllers){throw '설치 실행기 해시가 확인된 기준과 다릅니다.'}
 if($saved.release -ne $Release -or $saved.controller -ne $controller -or $saved.exe -notmatch '^[0-9a-fA-F]{64}$'){
  throw '설치 확인 정보가 일치하지 않습니다.'
 }
 Assert-Hash (Join-Path $Folder $exe) $saved.exe
 Assert-Hash (Join-Path $Folder 'server-start.cjs') $controller
 if($Release -in @('Fix67-QuickWork','Fix67-Staff-R6','Fix67-Staff-R9','Fix67-Staff-R10','Fix67-Staff-R10-UIFix1','1.9.133','1.9.134','1.9.135','1.9.136','1.9.137','1.9.138','1.9.139','1.9.140','1.9.141','1.9.142','1.9.144','1.9.145','1.9.146','1.9.148','1.9.149','1.9.150','1.9.151')){
  foreach($file in Get-ChildItem -LiteralPath (Join-Path $source 'StaffRuntime') -File){
   $expected=Hash $file.FullName
   if($file.Name -eq 'START_ALL.ps1' -and $Release -ne '1.9.151'){
    Assert-HistoricalStaffLauncher $Folder $Release
   }else{Assert-Hash (Join-Path $Folder $file.Name) $expected}
  }
  return
 }
 $rows=Get-Content -LiteralPath (Join-Path $source 'FIX7_BASELINE.json') -Raw -Encoding UTF8 | ConvertFrom-Json
 foreach($entry in $rows.PSObject.Properties){
  if($entry.Name -in @($exe,'server-start.cjs')){continue}
  Assert-Hash (Join-Path $Folder $entry.Name) $entry.Value
 }
}
function Assert-HistoricalStaffLauncher([string]$Folder,[string]$Release){
 $original='f0ed14230f93ab167bd90ba4c1e8d259d98912c397ca6318ec5701d6886a46d8'
 $approved149='085728e494ba1b367ce481196b89ed7b06fb2a4bb4deff651d06d0608aabcf36'
 $actual=Hash (Join-Path $Folder 'START_ALL.ps1')
 $allowed=if($Release -eq '1.9.141'){@($original,$approved149)}
  elseif($Release -in @('1.9.144','1.9.145','1.9.146','1.9.148','1.9.149')){@($approved149)}
  else{@($original)}
 if($actual -notin $allowed){throw '확인된 구버전 원클릭 실행기와 검사값이 다릅니다.'}
}
function Verify-PreviousApp([string]$Folder) {
 foreach($previous in @(
  @{file='fix67-staff-r10.json';release='1.9.146'},
  @{file='fix67-staff-r10.json';release='1.9.144'},
  @{file='fix67-staff-r10.json';release='1.9.142'},
  @{file='fix67-staff-r10.json';release='1.9.141'},
  @{file='fix67-staff-r10.json';release='1.9.140'},
  @{file='fix67-staff-r10.json';release='1.9.139'},
  @{file='fix67-staff-r10.json';release='1.9.138'},
  @{file='fix67-staff-r9.json';release='Fix67-Staff-R9'},
  @{file='fix67-staff-r6.json';release='Fix67-Staff-R6'},
  @{file='fix67-staff-quick-work.json';release='Fix67-QuickWork'},
  @{file='cumulative-verified-fix66-r5.json';release='Fix66-R5-Workflow'},
  @{file='cumulative-verified-fix66-r4.json';release='Fix66-R4-Workflow'},
  @{file='cumulative-verified-fix66-r3.json';release='Fix66-R3-Workflow'},
  @{file='cumulative-verified-fix66-r2.json';release='Fix66-R2-Workflow'},
  @{file='cumulative-verified-fix66.json';release='Fix66-Workflow'},
  @{file='cumulative-verified-fix65.json';release='Fix65-Workflow'},
  @{file='cumulative-verified-fix64.json';release='Fix64-Workflow'},
  @{file='cumulative-verified-fix63.json';release='Fix63-Workflow'},
  @{file='cumulative-verified-fix62.json';release='Fix62-Workflow'},
  @{file='cumulative-verified-fix61.json';release='Fix61-Workflow'},
  @{file='cumulative-verified-fix60.json';release='Fix60-Workflow'},
  @{file='cumulative-verified-fix58.json';release='Fix58-Workflow'},
  @{file='cumulative-verified-fix57.json';release='Fix57-Workflow'},
  @{file='cumulative-verified-fix56.json';release='Fix56-Workflow'},
  @{file='cumulative-verified-fix55.json';release='Fix55-Workflow'},
  @{file='cumulative-verified-fix54.json';release='Fix54-Workflow'},
  @{file='cumulative-verified-fix53.json';release='Fix53-Workflow'},
  @{file='cumulative-verified-fix52.json';release='Fix52-Workflow'},
  @{file='cumulative-verified-fix51.json';release='Fix51-Workflow'},
  @{file='cumulative-verified-fix50.json';release='Fix50-Workflow'},
  @{file='cumulative-verified-fix49.json';release='Fix49-Workflow'},
  @{file='cumulative-verified-fix48.json';release='Fix48-Workflow'},
  @{file='cumulative-verified-fix47.json';release='Fix47-Workflow'},
  @{file='cumulative-verified-fix46.json';release='Fix46-Workflow'},
  @{file='cumulative-verified-fix45.json';release='Fix45-Workflow'},
  @{file='cumulative-verified-fix44.json';release='Fix44-Workflow'},
  @{file='cumulative-verified-fix43.json';release='Fix43-Workflow'},
  @{file='cumulative-verified-fix42.json';release='Fix42-Workflow'},
  @{file='cumulative-verified-fix41.json';release='Fix41-Workflow'},
  @{file='cumulative-verified-fix40.json';release='Fix40-Workflow'},
  @{file='cumulative-verified-fix39.json';release='Fix39-Workflow'},
  @{file='cumulative-verified-fix38.json';release='Fix38-Workflow'},
  @{file='cumulative-verified-fix37.json';release='Fix37-Workflow'},
  @{file='cumulative-verified-fix36.json';release='Fix36-Workflow'},
  @{file='cumulative-verified-fix35.json';release='Fix35-Workflow'},
  @{file='cumulative-verified-fix34.json';release='Fix34-Workflow'},
  @{file='cumulative-verified-fix33.json';release='Fix33-Workflow'},
  @{file='cumulative-verified-fix32.json';release='Fix32-RequestedAudit'},
  @{file='cumulative-verified-fix31.json';release='Fix31-CumulativeVerified'},
  @{file='call-games-fix30.json';release='Fix30-CallAndGames'},
  @{file='staff-chat-fix29.json';release='Fix29-StaffChat'},
  @{file='bed-finish-fix27.json';release='Fix27-BedFinish'},
  @{file='workflow-receiver-fix26.json';release='Fix26-WorkflowAndReceiver'},
  @{file='cumulative-audit-fix24.json';release='Fix24-CumulativeAudit'},
  @{file='history-calls-finish-fix23.json';release='Fix23-HistoryCallsFinish'},
  @{file='treatment-removal-fix20.json';release='Fix20-TreatmentRemoval'},
  @{file='workflow-fix19.json';release='Fix19-Workflow'},
  @{file='flow-refinement-fix18.json';release='Fix18-FlowRefinement'},
  @{file='flow-workflow-fix17.json';release='Fix17-FlowWorkflow'},
  @{file='work-views-fix16.json';release='Fix16-WorkViews'},
  @{file='compact-call-fix15.json';release='Fix15-CompactCall'},
  @{file='workspace-fix14.json';release='Fix14-Workspace'},
  @{file='equipment-save-fix13b.json';release='Fix13b-EquipmentSave'},
  @{file='bed-journal-fix13.json';release='Fix13-BedJournal'},
  @{file='navigation-fix12.json';release='Fix12-Navigation'},
  @{file='call-recovery-fix11.json';release='Fix11-CallRecovery'},
  @{file='shared-use-fix10.json';release='Fix10-SharedUse'},
  @{file='shared-work-fix9.json';release='Fix9-SharedWorkspace'},
  @{file='quick-work-fix8.json';release='Fix8-QuickWork'}
 )){
  if(Test-Path -LiteralPath (Join-Path $Folder $previous.file)){
   $release=$previous.release
   if($previous.file -eq 'fix67-staff-r10.json'){
    $existing=Get-Content -LiteralPath (Join-Path $Folder $previous.file) -Raw -Encoding UTF8|ConvertFrom-Json
    if($existing.release -notin @('Fix67-Staff-R10','Fix67-Staff-R10-UIFix1','1.9.133','1.9.134','1.9.135','1.9.136','1.9.137','1.9.138','1.9.139','1.9.140','1.9.141','1.9.142','1.9.144','1.9.145','1.9.146','1.9.148','1.9.149','1.9.150','1.9.151')){throw '확인되지 않은 직원용 설치 식별자입니다.'}
    $release=$existing.release
   }
   Verify-App $Folder $previous.file $release
   return
  }
 }
 $original=Get-Content -LiteralPath (Join-Path $source 'FIX7_BASELINE.json') -Raw -Encoding UTF8 | ConvertFrom-Json
 foreach($entry in $original.PSObject.Properties){Assert-Hash (Join-Path $Folder $entry.Name) $entry.Value}
}
# Repair of historical v1.9.141 receipt metadata is not a general bypass.
# Staff role and absence of a server profile are checked by the caller first.
function Verify-StaffUpgradeSource([string]$Folder){
 try{Verify-PreviousApp $Folder;return}catch{$previousProblem=$_.Exception.Message}
 $controllerFile=Join-Path $Folder 'server-start.cjs'
 $exeFile=Join-Path $Folder $exe
 $controller=Hash $controllerFile;$exeHash=Hash $exeFile
 $known141=@((Get-Content -LiteralPath (Join-Path $source 'V1_9_141_CONTROLLER_SHA256.txt') -Raw -Encoding UTF8).Trim() -split '\s+')
 if($controller -notin $known141){throw $previousProblem}
 foreach($file in Get-ChildItem -LiteralPath (Join-Path $source 'StaffRuntime') -File){
  if($file.Name -eq 'START_ALL.ps1'){Assert-HistoricalStaffLauncher $Folder '1.9.141'}
  else{Assert-Hash (Join-Path $Folder $file.Name) (Hash $file.FullName)}
 }
 $known=@();foreach($list in Get-ChildItem -LiteralPath $source -Filter '*CONTROLLER_SHA256.txt' -File){$known+=@((Get-Content -LiteralPath $list.FullName -Raw -Encoding UTF8).Trim() -split '\s+')}
 foreach($name in @('fix67-staff-r10.json','cumulative-verified-fix66-r5.json','fix67-staff-r9.json','fix67-staff-r6.json','fix67-staff-quick-work.json')){
  $p=Join-Path $Folder $name;if(!(Test-Path -LiteralPath $p -PathType Leaf)){continue}
  try{$r=Get-Content -LiteralPath $p -Raw|ConvertFrom-Json}catch{continue}
  if($r.exe -eq $exeHash -and $r.controller -in $known){Write-Host ('v1.9.141 직원용 실행기와 기존 앱 SHA-256 확인. 이전 설치 확인 정보는 새 앱으로 교체할 때 복구합니다: '+$name);return}
 }
 # When the old receipt cannot authenticate the old binary, only the known v141
 # native identity and exact runtime may enter replacement. The old program is
 # never executed by the updater. Build-App validates a new exe before any move.
 $item=Get-Item -LiteralPath $exeFile
 $assembly=[Reflection.AssemblyName]::GetAssemblyName($exeFile)
 if($item.VersionInfo.FileVersion -ne '1.9.141.0' -or $assembly.Name -notmatch '^REFOUM-Flow-Unified(?:\.new)?$' -or $assembly.Version.ToString() -ne '0.1.2.0'){throw '기존 직원용 설치 확인 정보와 Windows 앱 식별 정보가 모두 일치하지 않습니다. 변경하지 않았습니다.'}
 Write-Host '확인된 v1.9.141 직원용 실행기·앱 버전·런타임입니다. 이전 앱의 설치 확인 파일 SHA-256 증거가 없어 검증된 새 빌드로 교체합니다.' -ForegroundColor Yellow
}
function Get-RefoumAppInventory([string]$Folder){
 $baseFolder=Get-Item -LiteralPath $Folder -Force
 if(!$baseFolder.PSIsContainer -or ($baseFolder.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw '앱 폴더 연결은 백업할 수 없습니다.'}
 $queue=New-Object 'System.Collections.Generic.Queue[object]';$queue.Enqueue(@{Path=$baseFolder.FullName;Relative=''})
 $items=@()
 while($queue.Count -gt 0){$entry=$queue.Dequeue();foreach($child in Get-ChildItem -LiteralPath $entry.Path -Force -ErrorAction Stop){
  if($child.Attributes -band [IO.FileAttributes]::ReparsePoint){throw ('앱 폴더 내 연결 파일은 백업하지 않습니다: '+$child.Name)}
  $rel=if($entry.Relative){$entry.Relative+'/'+$child.Name}else{$child.Name}
  if($child.PSIsContainer){$queue.Enqueue(@{Path=$child.FullName;Relative=$rel})}else{$items+=@{path=$rel;sha256=(Hash $child.FullName)}}
 }}
 @($items|Sort-Object {$_.path})
}
function Assert-RefoumAppInventory([string]$Folder,$Expected){
 $actual=@(Get-RefoumAppInventory $Folder);$expectedItems=@($Expected)
 if($actual.Count -ne $expectedItems.Count){throw '앱 백업 파일 목록이 다릅니다.'}
 for($i=0;$i -lt $actual.Count;$i++){if($actual[$i].path -cne $expectedItems[$i].path -or $actual[$i].sha256 -ne $expectedItems[$i].sha256){throw ('앱 원본/백업 SHA-256이 다릅니다: '+$actual[$i].path)}}
}
function Ensure-WebViewRuntime([string]$Runtime) {
 $prior=$env:PATH;$env:PATH=$Runtime+';'+$prior
 try{
  Add-Type -Path (Join-Path $Runtime 'Microsoft.Web.WebView2.Core.dll')
  try{$version=[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString($null);if($version){return}}catch{}
  Write-Host 'Microsoft WebView2 Runtime을 설치합니다. 병원 자료는 전송하지 않습니다.'
  $file=Join-Path $env:TEMP ('MicrosoftWebView2-'+[Guid]::NewGuid().ToString('N')+'.exe')
  try{
   [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
   Invoke-WebRequest -UseBasicParsing -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $file
   $signature=Get-AuthenticodeSignature -LiteralPath $file
   if($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation'){throw 'Microsoft 설치 파일의 서명을 확인하지 못했습니다.'}
   $process=Start-Process -FilePath $file -ArgumentList '/silent','/install' -Wait -PassThru
   if($process.ExitCode -ne 0){throw ('WebView2 설치 실패: '+$process.ExitCode)}
   $version=[Microsoft.Web.WebView2.Core.CoreWebView2Environment]::GetAvailableBrowserVersionString($null)
   if(!$version){throw 'WebView2 Runtime 설치를 확인하지 못했습니다.'}
  }finally{if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}}
 }finally{$env:PATH=$prior}
}
function Build-App([string]$Target,[switch]$Fixture) {
 $csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
 if(!(Test-Path -LiteralPath $csc -PathType Leaf)){throw 'Windows의 .NET Framework 4.8 x64 C# 컴파일러를 찾지 못했습니다.'}
 # Build-App only receives a staging/output directory, never the installed App.
 if([IO.Path]::GetFullPath($Target).TrimEnd('\') -ieq [IO.Path]::GetFullPath($app).TrimEnd('\')){throw '운영 앱 폴더에 직접 빌드하지 않습니다.'}
 $build=Join-Path $Target $exe
 $arguments=@('/nologo','/target:winexe','/platform:x64','/optimize+','/langversion:5','/codepage:65001',('/out:'+$build),
  ('/win32icon:'+(Join-Path $source 'receiver.ico')),('/win32manifest:'+(Join-Path $source 'src\app.manifest')),
  '/reference:System.dll','/reference:System.Core.dll','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll','/reference:System.Security.dll')
 if(Test-Path -LiteralPath (Join-Path $Target 'reception-profile.txt') -PathType Leaf){$arguments+='/define:RECEPTION'}
 foreach($dll in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll')){
  $arguments+=('/reference:'+(Join-Path $Target $dll))
 }
 $arguments+=('/resource:'+(Join-Path $source 'src\unified-bridge.js')+',unified-bridge.js')
 foreach($name in @('brand-icon.png','brand-wordmark.png')){ $arguments+=('/resource:'+(Join-Path $source $name)+','+$name) }
 foreach($name in @('call-soft.wav','call-ding.wav','call.wav','general.wav','manual.wav')){
  $arguments+=('/resource:'+(Join-Path $source ('sounds\'+$name))+',sound-'+$name)
 }
 $arguments+=@(Get-ChildItem -LiteralPath (Join-Path $source 'src') -Filter '*.cs' -File | ForEach-Object { $_.FullName })
 if($Fixture){
  $arguments+='/main:RefoumReceiver.WindowsLayoutFixture'
  $arguments+=(Join-Path $root 'Build_Verification\scripts\WindowsLayoutFixture.cs')
 }

 & $csc @arguments
 if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $build)){throw '새 실행 파일을 빌드하지 못했습니다. 기존 앱을 유지합니다.'}
 & (Join-Path $source 'REFOUM-RuntimeCheck.exe') $build
 if($LASTEXITCODE -ne 0){throw 'Windows 호환성 검사가 실패했습니다. 기존 앱을 유지합니다.'}
 if($Fixture){return}
 # The compiler derives the CLR assembly name from /out. Keep the name
 # identical to the deployed filename so the separate harness can resolve it.
 $identity=[Reflection.AssemblyName]::GetAssemblyName($build)
 if($identity.Name -cne [IO.Path]::GetFileNameWithoutExtension($exe)){throw ('새 앱 어셈블리 이름 불일치: '+$identity.Name)}
 if((Get-Item -LiteralPath (Join-Path $Target $exe)).VersionInfo.FileVersion -ne '1.9.151.0'){throw '빌드 파일 버전 불일치'}
 $test=Join-Path $Target 'Popup145Test.exe'
 $testArgs=@('/nologo','/target:exe','/platform:x64','/langversion:5','/codepage:65001',('/out:'+$test),'/reference:System.dll','/reference:System.Core.dll','/reference:System.Drawing.dll','/reference:System.Windows.Forms.dll','/reference:System.Web.Extensions.dll','/reference:System.Security.dll',('/reference:'+(Join-Path $Target 'Microsoft.Web.WebView2.Core.dll')),('/reference:'+(Join-Path $Target 'Microsoft.Web.WebView2.WinForms.dll')),('/reference:'+(Join-Path $Target $exe)),(Join-Path $root 'Popup145Test.cs'))
 & $csc @testArgs
 if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $test)){throw '호출창 검사 도구 컴파일 실패. 기존 설치를 변경하지 않았습니다.'}
 $testReport=Join-Path $base ('Popup145-Verification-'+[Guid]::NewGuid().ToString('N'))
 New-Item -ItemType Directory -Path $testReport -Force|Out-Null
 try{
  & $test $testReport
  if($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath (Join-Path $testReport 'result.txt'))){throw ('호출창 검사 실패: '+$testReport)}
  Write-Host (Get-Content -LiteralPath (Join-Path $testReport 'result.txt') -Raw -Encoding UTF8)
 }finally{if(Test-Path -LiteralPath $test){Remove-Item -LiteralPath $test -Force}}
 Copy-Item -LiteralPath (Join-Path $source 'server-start.cjs') -Destination $Target -Force
 @{release='1.9.151';nativeRevision='workflow-151';nativeFileVersion='1.9.151.0';exe=(Hash (Join-Path $Target $exe));controller=(Hash (Join-Path $Target 'server-start.cjs'))} |
  ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Target $receipt) -Encoding UTF8
}
try{
 if(![Environment]::Is64BitProcess){throw '64비트 Windows PowerShell에서 실행하세요.'}
 if($Mode -ne 'BuildIntegrated'){
  $held=$mutex.WaitOne(0)
  if(!$held){throw '다른 원클릭 작업이 진행 중입니다.'}
 }
 Verify-Payload
 if($Mode -eq 'VerifyInstalled'){
  Verify-App $app $receipt '1.9.151'
  if((Get-Item -LiteralPath (Join-Path $app $exe)).VersionInfo.FileVersion -ne '1.9.151.0'){throw '설치 버전 식별자가 다릅니다.'}
  Write-Host '설치 실행파일/컨트롤러/의존성 SHA 및 FileVersion 1.9.151.0 확인. 실제 UI 검사는 별도입니다.'
  exit 0
 }
 if($Mode -eq 'BuildIntegrated'){
  if(!$BuildOutput -or (Test-Path -LiteralPath $BuildOutput)){throw '새 빌드 출력 폴더가 필요합니다.'}
  Copy-Item -LiteralPath (Join-Path $source 'StaffRuntime') -Destination $BuildOutput -Recurse
  if($ReceptionBuild){'reception'|Set-Content -LiteralPath (Join-Path $BuildOutput 'reception-profile.txt') -Encoding UTF8}
  Build-App $BuildOutput
  Verify-App $BuildOutput $receipt '1.9.151'
  exit 0
 }
 if($Mode -in @('VerifyBuild')){
  $stage=Join-Path ([IO.Path]::GetTempPath()) ('REFOUM-Fix67-QuickWork-build-'+[Guid]::NewGuid().ToString('N'))
  Copy-Item -LiteralPath (Join-Path $source 'StaffRuntime') -Destination $stage -Recurse
  Build-App $stage
  'reception' | Set-Content -LiteralPath (Join-Path $stage 'reception-profile.txt') -Encoding UTF8
  Build-App $stage
  Write-Host 'Windows 컴파일 및 RuntimeCheck 통과 · 일반용과 안내데스크용 · 설치 파일을 변경하지 않았습니다.'
  exit 0
 }
 if(Get-Process -Name 'REFOUM-Flow-Unified','REFOUM-Receiver' -ErrorAction SilentlyContinue){
  throw '트레이에서 리포움 통합 앱 또는 시그널을 종료한 뒤 다시 실행하세요.'
 }
 if($Mode -notin @('VerifyBuild','InstallReception','InstallStaff','StaffUpgrade','Rollback')){throw '직원 PC 전용 설치 패키지입니다. 서버 앱 업데이트는 지원하지 않습니다.'}
 if($Mode -ne 'VerifyBuild' -and ((Test-Path -LiteralPath (Join-Path $base 'OneClick\server-profile.json')) -or ((Test-Path -LiteralPath (Join-Path $app 'role.txt')) -and (Get-Content -LiteralPath (Join-Path $app 'role.txt') -Raw).Trim() -eq 'server'))){throw '서버 PC에서는 직원용 설치 도구를 실행하지 마세요.'}
 if($Mode -in @('InstallReception','InstallStaff','StaffUpgrade')){
  $existing=Test-Path -LiteralPath $app
  $oldInventory=$null;$archiveExistingBackup=$false;$standalone=$null
  $hasLegacy=Test-Path -LiteralPath $legacyExe -PathType Leaf
  if($LegacyStandalone -and ($Mode -ne 'StaffUpgrade' -or $existing -or !$hasLegacy)){throw '독립 시그널만 설치된 직원 PC에서 이 메뉴를 사용하세요.'}
  if(!$existing -and $hasLegacy -and !$LegacyStandalone){throw '독립 시그널이 있습니다. UPDATE_STAFF_LEGACY_SIGNAL.cmd를 실행하세요.'}
  if($LegacyStandalone){
   foreach($path in @($legacyExe,(Split-Path -Parent $legacyExe))){
    if((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint){throw '기존 시그널의 실제 설치 경로를 확인할 수 없습니다.'}
   }
   $assembly=[Reflection.AssemblyName]::GetAssemblyName($legacyExe)
   $version=(Get-Item -LiteralPath $legacyExe).VersionInfo
   # v0.11.7 compiles Receiver-new.exe, then renames the file after its self-test.
   $known0117=$assembly.Name -ceq 'Receiver-new' -and $assembly.Version.ToString() -ceq '0.11.7.0' -and $version.FileDescription -ceq 'REFOUM SIGNAL' -and $version.FileVersion -ceq '0.11.7.0'
   if($assembly.Name -ne 'REFOUM-Receiver' -and !$known0117){throw '독립 시그널 앱 식별 정보가 일치하지 않습니다.'}
   if((Test-Path -LiteralPath $backup) -or (Test-Path -LiteralPath $backupInventory)){throw '이전 통합앱 백업이 있어 보존합니다. 기존 복구 경로를 확인하세요.'}
   $originalStartup=Get-StaffStartup
   if($originalStartup -and !(Test-StaffStartup $originalStartup $legacyExe)){throw '자동 시작 대상이 기존 시그널과 달라 변경하지 않았습니다.'}
   $standalone=@{schema=1;exeSha256=(Hash $legacyExe);startup=$originalStartup}
  }
  if($existing -and $Mode -ne 'StaffUpgrade'){throw '기존 앱이 있습니다. 직원용 업데이트를 실행하세요.'}
  if($existing){
   $rolePath=Join-Path $app 'role.txt'
   if(!(Test-Path -LiteralPath (Join-Path $app $exe))){throw '기존 직원용 실행 파일이 없습니다.'}
   if(Test-Path -LiteralPath $rolePath){
    if((Get-Content -LiteralPath $rolePath -Raw).Trim() -ne 'staff'){throw '직원 전용 설치가 아닌 PC는 변경할 수 없습니다.'}
    Verify-StaffUpgradeSource $app
   }else{
    if(!(Test-Path -LiteralPath (Join-Path $app 'reception-profile.txt'))){throw '기존 설치의 역할을 확인할 수 없습니다. 기존 앱을 유지합니다.'}
    Verify-StaffUpgradeSource $app
   }
   if($Mode -eq 'StaffUpgrade' -and (Get-Item -LiteralPath (Join-Path $app $exe)).VersionInfo.FileVersion -eq '1.9.151.0'){
    $installed=Get-Content -LiteralPath (Join-Path $app $receipt) -Raw -Encoding UTF8|ConvertFrom-Json
    if($installed.nativeRevision -eq 'workflow-151'){Verify-App $app $receipt '1.9.151';Write-Host '직원용 v1.9.151 점심 추천 패치이 이미 적용되어 있습니다.';exit 0}
    throw 'v1.9.151 실행 파일과 설치 확인 정보가 일치하지 않습니다. 기존 백업을 보존하고 중단합니다.'
   }
   $oldInventory=@(Get-RefoumAppInventory $app)
   if(Test-Path -LiteralPath $backup){
    Assert-RefoumAppInventory $backup $oldInventory
    if(Test-Path -LiteralPath $backupInventory){$oldProof=Get-Content -LiteralPath $backupInventory -Raw -Encoding UTF8|ConvertFrom-Json;Assert-RefoumAppInventory $backup @($oldProof.files)}
    $archiveExistingBackup=$true
   }
  }
  $runtime=Join-Path $source 'StaffRuntime'
  Ensure-WebViewRuntime $runtime
  New-Item -ItemType Directory -Path $base -Force | Out-Null
  $stage=Join-Path $base ('Reception-stage-'+[Guid]::NewGuid().ToString('N'))
  Copy-Item -LiteralPath $runtime -Destination $stage -Recurse
  'staff' | Set-Content -LiteralPath (Join-Path $stage 'role.txt') -Encoding UTF8
  if($Mode -eq 'InstallReception' -or ($existing -and (Test-Path -LiteralPath (Join-Path $app 'reception-profile.txt')))){'reception' | Set-Content -LiteralPath (Join-Path $stage 'reception-profile.txt') -Encoding UTF8}
  Build-App $stage
  Verify-App $stage $receipt '1.9.151'
  if($standalone){$standalone|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $stage $legacyMarker) -Encoding UTF8}
  $settingsBackup=Join-Path $base ('Staff-R10-Settings-'+[Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $settingsBackup | Out-Null
  foreach($item in @(@{Path=(Join-Path $base 'UserData');Name='UserData'},@{Path=(Join-Path $env:LOCALAPPDATA 'REFOUM-Receiver');Name='LegacySignal'})){
   Backup-StaffSettings $item.Path (Join-Path $settingsBackup $item.Name)
  }
  Write-Host '계정·설정 백업 확인 완료. WebView 프로필은 원래 위치에 보존합니다.'
  if($existing){
   # UserData and legacy settings stay at their original paths.
   Assert-RefoumAppInventory $app $oldInventory
   if($archiveExistingBackup){
    Assert-RefoumAppInventory $backup $oldInventory
    $archived=$backup+'-restored-'+[Guid]::NewGuid().ToString('N')
    Move-Item -LiteralPath $backup -Destination $archived
    if(Test-Path -LiteralPath $backupInventory){Move-Item -LiteralPath $backupInventory -Destination ($archived+'.inventory.json')}
   }elseif(Test-Path -LiteralPath $backupInventory){Move-Item -LiteralPath $backupInventory -Destination ($backupInventory+'-retained-'+[Guid]::NewGuid().ToString('N'))}
   Move-Item -LiteralPath $app -Destination $backup
   try{
    Assert-RefoumAppInventory $backup $oldInventory
    @{schema=1;files=@($oldInventory)}|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $backupInventory -Encoding UTF8
   }catch{[IO.Directory]::Move($backup,$app);throw}
  }
  $stageInstalled=$false
  try{
   if($standalone -and (Hash $legacyExe) -ne $standalone.exeSha256){throw '기존 시그널이 변경됐습니다. 다시 검사하세요.'}
   if(Test-Path -LiteralPath $app){throw '설치 경로에 다른 앱이 생겨 적용을 중단합니다.'}
   [IO.Directory]::Move($stage,$app)
   $stageInstalled=$true
   Verify-App $app $receipt '1.9.151'
  }catch{
   if($stageInstalled){Move-Item -LiteralPath $app -Destination ($stage+'-failed')}
   if($existing){[IO.Directory]::Move($backup,$app)}
   throw
  }
  # App and receipt have already been verified. A shortcut failure is not an app failure.
  $shortcutTemp=$null
  try{
   $desktop=[Environment]::GetFolderPath('Desktop')
   if(!$desktop){throw '바탕화면 위치를 확인할 수 없습니다.'}
   if(!(Test-Path -LiteralPath $desktop -PathType Container)){New-Item -ItemType Directory -Path $desktop -Force | Out-Null}
   $shortcutTemp=Join-Path $desktop ('REFOUM-'+[Guid]::NewGuid().ToString('N')+'.lnk')
   $shell=New-Object -ComObject WScript.Shell
   $link=$shell.CreateShortcut($shortcutTemp)
   $link.TargetPath=Join-Path $app $exe
   $link.WorkingDirectory=$app
   $link.Description='리포움 안내데스크 직원 앱'
   $link.Save()
   if($standalone){Move-Item -LiteralPath $shortcutTemp -Destination (Join-Path $desktop $legacyShortcut)}
   else{Move-Item -LiteralPath $shortcutTemp -Destination (Join-Path $desktop 'REFOUM FLOW 통합.lnk') -Force}
  }catch{
   Write-Host ('앱 설치와 무결성 검사는 완료됐지만 바로가기를 만들지 못했습니다. 실행 경로: '+(Join-Path $app $exe)) -ForegroundColor Yellow
  }finally{
   if($shortcutTemp -and (Test-Path -LiteralPath $shortcutTemp)){Remove-Item -LiteralPath $shortcutTemp -Force -ErrorAction SilentlyContinue}
  }
  Write-Host '설치 완료. 기존 계정 설정은 사용자 데이터 폴더에서 연결합니다.'
  Write-Host '서버 v1.9.151 업데이트를 먼저 적용하세요. 직원용 네이티브 제품 버전은 v1.9.151입니다.'
 }elseif($Mode -eq 'Rollback'){
  Verify-App $app $receipt '1.9.151'
  $legacyOrigin=Join-Path $app $legacyMarker
  if(!(Test-Path -LiteralPath $backup) -and (Test-Path -LiteralPath $legacyOrigin -PathType Leaf)){
   $origin=Get-Content -LiteralPath $legacyOrigin -Raw -Encoding UTF8|ConvertFrom-Json
   if($origin.schema -ne 1 -or (Hash $legacyExe) -ne $origin.exeSha256 -or ($origin.startup -and !(Test-StaffStartup $origin.startup $legacyExe))){throw '기존 시그널의 실행 파일 또는 복구 정보가 다릅니다.'}
   $current=Get-StaffStartup
   $installedExe=Join-Path $app $exe
   $removed=Join-Path $base ('App.Standalone-rollback-'+[Guid]::NewGuid().ToString('N'))
   Move-Item -LiteralPath $app -Destination $removed
   try{
    if(!$current -or (Test-StaffStartup $current $installedExe)){
     if($origin.startup){New-ItemProperty -LiteralPath $startupKey -Name 'REFOUMReceiver' -PropertyType String -Value $origin.startup -Force|Out-Null}
     elseif($current){Remove-ItemProperty -LiteralPath $startupKey -Name 'REFOUMReceiver'}
    }
   }catch{[IO.Directory]::Move($removed,$app);throw}
   $desktop=[Environment]::GetFolderPath('Desktop')
   if($desktop){
    try{
     $linkPath=Join-Path $desktop $legacyShortcut
     if(Test-Path -LiteralPath $linkPath -PathType Leaf){
      $shell=New-Object -ComObject WScript.Shell
      if($shell.CreateShortcut($linkPath).TargetPath -eq $installedExe){Remove-Item -LiteralPath $linkPath}
     }
    }catch{Write-Host '이전 시그널은 복구됐습니다. 새 직원용 바로가기의 제거만 실패했습니다.' -ForegroundColor Yellow}
   }
   Write-Host '독립 시그널을 복구했습니다. 기존 바로가기로 실행하세요.'
   exit 0
  }
  if(!(Test-Path -LiteralPath (Join-Path $backup $exe))){throw '복원할 실행 파일이 없습니다.'}
  if(Test-Path -LiteralPath $backupInventory){$backupProof=Get-Content -LiteralPath $backupInventory -Raw -Encoding UTF8|ConvertFrom-Json;Assert-RefoumAppInventory $backup @($backupProof.files)}
  if((Test-Path -LiteralPath (Join-Path $backup 'role.txt')) -and (Get-Content -LiteralPath (Join-Path $backup 'role.txt') -Raw).Trim() -eq 'staff'){if(!(Test-Path -LiteralPath (Join-Path $app 'role.txt')) -or (Get-Content -LiteralPath (Join-Path $app 'role.txt') -Raw).Trim() -ne 'staff'){throw '직원용 백업과 현재 앱 역할이 다릅니다.'}}else{Verify-PreviousApp $backup}
  $previous=Join-Path $base ('App.Fix67-QuickWork-removed-'+[Guid]::NewGuid().ToString('N'))
  Move-Item -LiteralPath $app -Destination $previous
  try{[IO.Directory]::Move($backup,$app)}
  catch{[IO.Directory]::Move($previous,$app);throw}
  if(Test-Path -LiteralPath $backupInventory){Move-Item -LiteralPath $backupInventory -Destination ($previous+'.restored-inventory.json')}
  Write-Host '직전 앱을 복원했습니다. 기존 바로가기로 시작하세요.'
 }
}catch{
 $problem=$_.Exception.Message
 Write-Host $problem -ForegroundColor Red
 if($Mode -notin @('VerifyBuild','BuildIntegrated')){[Windows.Forms.MessageBox]::Show($problem,'REFOUM SIGNAL v1.9.151 직원용','OK','Warning') | Out-Null}
 exit 1
}finally{
 if($stage -and (Test-Path -LiteralPath $stage)){Remove-Item -LiteralPath $stage -Recurse -Force -ErrorAction SilentlyContinue}
 if($held){$mutex.ReleaseMutex()}
 $mutex.Dispose()
}

# All failures exit through catch; successful install and rollback return an explicit status.
exit 0
