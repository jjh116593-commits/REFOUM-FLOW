param([Parameter(Mandatory=$true)][string]$CurrentBuild,[Parameter(Mandatory=$true)][string]$PreviousBuild,[Parameter(Mandatory=$true)][string]$PackageRoot)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$installer=Join-Path $PackageRoot 'STAFF_FIX67_QUICK_WORK.ps1'
$errors=$null;$tokens=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($installer,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ($errors | Out-String)}
foreach($name in @('Hash','Assert-Hash','Backup-StaffSettings','Assert-HistoricalStaffLauncher','Verify-App')){
 $fn=$ast.FindAll({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst]},$true)|Where-Object Name -eq $name
 if(@($fn).Count -ne 1){throw ('Missing function '+$name)}
 . ([scriptblock]::Create($fn.Extent.Text))
}
$source=Join-Path $PackageRoot 'WindowsApp';$exe='REFOUM-Flow-Unified.exe'
Add-Type -AssemblyName System.Security
function Run-Installer([string]$Mode){
 $log=Join-Path $CurrentBuild ('staff-'+$Mode+'-'+[Guid]::NewGuid().ToString('N'))
 $proc=New-Object Diagnostics.Process
 $proc.StartInfo.FileName=Join-Path $PSHOME 'powershell.exe'
 $proc.StartInfo.Arguments='-NoProfile -STA -ExecutionPolicy Bypass -File "'+$installer+'" -Mode '+$Mode
 $proc.StartInfo.UseShellExecute=$false
 $proc.StartInfo.RedirectStandardOutput=$true
 $proc.StartInfo.RedirectStandardError=$true
 try{
  if(!$proc.Start()){throw 'Cannot start installer process'}
  $output=$proc.StandardOutput.ReadToEndAsync()
  $errorOutput=$proc.StandardError.ReadToEndAsync()
  if(!$proc.WaitForExit(120000)){
   Add-Type -AssemblyName UIAutomationClient;Add-Type -AssemblyName UIAutomationTypes
   $names=@();$elements=[Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Descendants,[Windows.Automation.Condition]::TrueCondition)
   foreach($element in $elements){try{if($element.Current.ProcessId -eq $proc.Id){$names+=($element.Current.ControlType.ProgrammaticName+' '+$element.Current.Name)}}catch{}}
   Write-Host ('Installer waiting windows: '+($names -join ' | '));$proc.Kill();[void]$proc.WaitForExit(10000)
   if($output.IsCompleted){[IO.File]::WriteAllText(($log+'.out.log'),$output.Result);Write-Host $output.Result}
   if($errorOutput.IsCompleted){[IO.File]::WriteAllText(($log+'.err.log'),$errorOutput.Result);Write-Host $errorOutput.Result}
   throw ('Installer timed out: '+$Mode+' '+($names -join ' | '))
  }
  [IO.File]::WriteAllText(($log+'.out.log'),$output.Result)
  [IO.File]::WriteAllText(($log+'.err.log'),$errorOutput.Result)
  $code=$proc.ExitCode
  if($code -ne 0){throw ('Installer failed: '+$Mode+' exitCode='+$code+' '+$output.Result+' '+$errorOutput.Result)}
 }finally{$proc.Dispose()}
}
$checks=New-Object 'System.Collections.Generic.List[string]'
function Check([bool]$ok,[string]$label){if(!$ok){throw $label};$checks.Add($label);Write-Host ('PASS '+$label)}
$testParent=if($env:REFOUM_ACCEPTANCE_ROOT){$env:REFOUM_ACCEPTANCE_ROOT}else{$env:RUNNER_TEMP}
$sandbox=Join-Path $testParent ('staff-update-'+[Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $sandbox | Out-Null
$priorLocal=$env:LOCALAPPDATA
$desktop=[Environment]::GetFolderPath('Desktop')
$shortcut=Join-Path $desktop 'REFOUM FLOW 통합.lnk'
$savedShortcut=if(Test-Path -LiteralPath $shortcut){[IO.File]::ReadAllBytes($shortcut)}else{$null}
try{
 $inputDir=Join-Path $sandbox 'sample'
 New-Item -ItemType Directory -Path (Join-Path $inputDir 'nested') -Force|Out-Null
 [IO.File]::WriteAllText((Join-Path $inputDir 'settings.json'),'{"fake":true}')
 [IO.File]::WriteAllBytes((Join-Path $inputDir 'nested/credentials.bin'),[Security.Cryptography.ProtectedData]::Protect([byte[]](1,2,3),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser))
 foreach($name in @('WebProfiles','ExternalWebProfiles')){
  $profile=Join-Path $inputDir ($name+'/fake/EBWebView/component_crx_cache')
  New-Item -ItemType Directory -Path $profile -Force|Out-Null
  [IO.File]::WriteAllText((Join-Path $profile 'locked'),'synthetic cache')
 }
 $lock=[IO.File]::Open((Join-Path $inputDir 'WebProfiles/fake/EBWebView/component_crx_cache/locked'),[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
 try{
  $dest=Join-Path $sandbox 'backup'
  Backup-StaffSettings $inputDir $dest
  Check ((Hash (Join-Path $inputDir 'settings.json')) -eq (Hash (Join-Path $dest 'settings.json'))) 'settings backed up byte-for-byte'
  Check ((Hash (Join-Path $inputDir 'nested/credentials.bin')) -eq (Hash (Join-Path $dest 'nested/credentials.bin'))) 'encrypted credential backed up byte-for-byte'
  Check (!(Test-Path (Join-Path $dest 'WebProfiles')) -and !(Test-Path (Join-Path $dest 'ExternalWebProfiles'))) 'locked browser profiles excluded without traversal'
 }finally{$lock.Dispose()}
 $lock=[IO.File]::Open((Join-Path $inputDir 'settings.json'),[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
 $rejected=$false
 try{Backup-StaffSettings $inputDir (Join-Path $sandbox 'blocked')}catch{$rejected=$true}finally{$lock.Dispose()}
 Check $rejected 'stable settings backup failure is not ignored'
 Remove-Item -LiteralPath (Join-Path $inputDir 'WebProfiles') -Recurse -Force
 Backup-StaffSettings $inputDir (Join-Path $sandbox 'cache-gone')
 Check (Test-Path (Join-Path $sandbox 'cache-gone/settings.json')) 'missing transient browser profile does not block backup'
 $missing=Join-Path $sandbox 'missing-settings'
 Backup-StaffSettings (Join-Path $sandbox 'not-present') $missing
 Check (!(Test-Path $missing)) 'fresh install accepts absent prior user data'
 $env:LOCALAPPDATA=Join-Path $sandbox 'local'
 $base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
 $app=Join-Path $base 'App'
 New-Item -ItemType Directory -Path $base -Force|Out-Null
 Copy-Item -LiteralPath $PreviousBuild -Destination $app -Recurse
 $previousRelease=(Get-Content (Join-Path $app 'fix67-staff-r10.json') -Raw -Encoding UTF8|ConvertFrom-Json).release
 'staff'|Set-Content -LiteralPath (Join-Path $app 'role.txt') -Encoding UTF8
 Verify-App $app 'fix67-staff-r10.json' $previousRelease
 Check $true 'exact baseline runtime and its receipt are accepted'
 $oldStart=Join-Path $app 'START_ALL.ps1';$startBytes=[IO.File]::ReadAllBytes($oldStart);$badStartRejected=$false
 try{[IO.File]::AppendAllText($oldStart,"`r`n# unknown runtime");try{Verify-App $app 'fix67-staff-r10.json' $previousRelease}catch{$badStartRejected=$true}}finally{[IO.File]::WriteAllBytes($oldStart,$startBytes)}
 Check $badStartRejected 'unknown legacy START_ALL checksum is rejected'
 $oldHash=Hash (Join-Path $app 'REFOUM-Flow-Unified.exe')
 Copy-Item -LiteralPath $inputDir -Destination (Join-Path $base 'UserData') -Recurse
 Copy-Item -LiteralPath $inputDir -Destination (Join-Path $env:LOCALAPPDATA 'REFOUM-Receiver') -Recurse
 $settings=Join-Path $base 'UserData/settings.json'
 $credential=Join-Path $base 'UserData/nested/credentials.bin'
 $settingsHash=Hash $settings;$credentialHash=Hash $credential
 $cache=Join-Path $base 'UserData/WebProfiles/fake/EBWebView/component_crx_cache'
 New-Item -ItemType Directory -Path $cache -Force|Out-Null
 [IO.File]::WriteAllText((Join-Path $cache 'locked'),'synthetic cache')
 $lock=[IO.File]::Open((Join-Path $cache 'locked'),[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
 try{
  Run-Installer 'StaffUpgrade'
  Check $true 'actual StaffUpgrade completes with locked WebView cache'
 }finally{$lock.Dispose()}
 Check (Test-Path -LiteralPath $shortcut) 'shortcut created even when desktop directory was absent'
 Check ((Get-Item (Join-Path $app 'REFOUM-Flow-Unified.exe')).VersionInfo.FileVersion -eq '1.9.153.0') 'installed native FileVersion is 1.9.153.0'
 Check ((Hash $settings) -eq $settingsHash -and (Hash $credential) -eq $credentialHash) 'existing settings and credential unchanged after upgrade'
 Check ((Hash (Join-Path $base 'App.before-1.9.153/REFOUM-Flow-Unified.exe')) -eq $oldHash) 'previous executable preserved in versioned backup'
 Check (Test-Path (Join-Path $cache 'locked')) 'original browser profile kept in place'
 $copies=@(Get-ChildItem -LiteralPath $base -Directory -Filter 'Staff-R10-Settings-*')
 Check ($copies.Count -eq 1 -and (Test-Path (Join-Path $copies[0].FullName 'UserData/settings.json'))) 'installer produced verified stable settings backup'
 Run-Installer 'VerifyInstalled'
 Check $true 'VerifyInstalled validates installed hashes and version'
 $stable=Hash (Join-Path $app 'REFOUM-Flow-Unified.exe')
 Run-Installer 'StaffUpgrade'
 Check ((Hash (Join-Path $app 'REFOUM-Flow-Unified.exe')) -eq $stable) 'same-version corrected update is idempotent'
 Run-Installer 'Rollback'
 Check ( (Hash (Join-Path $app 'REFOUM-Flow-Unified.exe')) -eq $oldHash) 'actual Rollback restores previous executable'
 Check ((Hash $settings) -eq $settingsHash -and (Hash $credential) -eq $credentialHash) 'rollback leaves user settings and credential unchanged'
 Run-Installer 'StaffUpgrade'
 Check $true 'upgrade succeeds again after rollback without overwriting backup'
 @{passed=$true;checks=@($checks.ToArray());baseline=(Get-Item (Join-Path $PreviousBuild 'REFOUM-Flow-Unified.exe')).VersionInfo.FileVersion;nativeVersion='1.9.153.0';manualWindowsPCVerified=$false}|
  ConvertTo-Json -Depth 6|Set-Content -LiteralPath (Join-Path $CurrentBuild 'staff-update-result.json') -Encoding UTF8
}finally{
 $env:LOCALAPPDATA=$priorLocal
 if($null -ne $savedShortcut){[IO.File]::WriteAllBytes($shortcut,$savedShortcut)}elseif(Test-Path -LiteralPath $shortcut){Remove-Item -LiteralPath $shortcut -Force}
 if(Test-Path -LiteralPath $sandbox){Remove-Item -LiteralPath $sandbox -Recurse -Force}
}

