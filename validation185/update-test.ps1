$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Isolated runner only'}
$stage=Join-Path $env:RUNNER_TEMP 'part185'
$root=Join-Path $stage 'update-test'
$old=$env:LOCALAPPDATA
$env:LOCALAPPDATA=$root
$base=Join-Path $root 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$exe=Join-Path $app 'REFOUM-Flow-Unified.exe'
$staff=Join-Path $stage 'standard'
$prior=Join-Path $stage 'SIGNAL_1.9.183'
$version='1.9.184'
$archive="REFOUM_SIGNAL_v$($version)_Install_Update.zip"
$source=Join-Path "releases/v$version" $archive
$digest=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
$expected=@(Get-Content "releases/v$version/SHA256SUMS.txt" | Where-Object { $_.EndsWith("  $archive") })
if ($expected.Count -ne 1 -or $expected[0] -cne "$digest  $archive") {throw 'Published baseline archive checksum mismatch'}
try{
 New-Item -ItemType Directory -Path $base -Force|Out-Null
 & powershell.exe -NoProfile -File "$prior\STAFF_FIX67_QUICK_WORK.ps1" -Mode BuildIntegrated -BuildOutput "$root\testbuild"
 if($LASTEXITCODE){throw 'Baseline build failed'}
 Move-Item -LiteralPath "$root\testbuild" -Destination $app
 Set-Content -LiteralPath "$app\role.txt" -Value staff -Encoding utf8
 $before=(Get-FileHash $exe).Hash
 New-Item -ItemType Directory -Path "$base\UserData"|Out-Null
 Set-Content "$base\UserData\settings.json" '{"test":true}' -Encoding utf8
 $settings=(Get-FileHash "$base\UserData\settings.json").Hash
 # Use the actual helper compiled into the new staff binary. Only replace process restart and the
 # receiver heartbeat with a test boundary. This leaves verification, upgrade and rollback intact.
 $assembly=[Reflection.Assembly]::LoadFrom("$staff\REFOUM-Flow-Unified.exe")
 $t=$assembly.GetType('RefoumReceiver.MainWindow')
 $script=$t.GetField('Script181',[System.Reflection.BindingFlags]'NonPublic,Static').GetRawConstantValue()
 $test=$t.GetMethod('Release181',[System.Reflection.BindingFlags]'NonPublic,Static')
 if(!$test.Invoke($null,@('1.9.185','1.9.184.0')) -or $test.Invoke($null,@('1.9.185','1.9.185.0')) -or $test.Invoke($null,@('1.9.184','1.9.185.0')) -or $test.Invoke($null,@('https://invalid','1.9.185.0'))){throw 'Release selector failed'}
 $key=" Start-Process -FilePath "+'$exe'+" -ArgumentList '--tray' -WorkingDirectory "+'$app'+" -PassThru"
 if(!$script.Contains($key)){throw 'Unexpected restart code'}
 foreach($case in 'tampered','disconnect','connected'){
  $dir=New-Item -ItemType Directory "$root\$case"
  Copy-Item -LiteralPath $source -Destination "$dir\staff.zip"
  if($case -eq 'tampered'){[IO.File]::AppendAllText("$dir\staff.zip",'tamper')}
  $restart=' [pscustomobject]@{HasExited=$true}'
  if($case -eq 'connected'){$restart=' [IO.File]::WriteAllText($ack,"1.9.184.0");'+$restart}
  [IO.File]::WriteAllText("$dir\StaffUpdate.ps1",$script.Replace($key,$restart),[Text.Encoding]::UTF8)
  $proc=Start-Process powershell -NoNewWindow -PassThru -ArgumentList ('-NoProfile -File "'+$dir+'\StaffUpdate.ps1" -Version '+$version+' -Digest '+$digest+' -Receiver 2000000000')
  $handle=$proc.Handle
  if(!$proc.WaitForExit(135000)){$proc.Kill();throw 'Installer timed out'}
  if($case -eq 'connected'){
   if($proc.ExitCode -ne 0 -or (Get-Item $exe).VersionInfo.FileVersion -ne '1.9.184.0'){throw 'Expected approved update'}
  }else{
   if($proc.ExitCode -ne 1 -or (Get-FileHash $exe).Hash -ne $before){throw 'Original executable not retained'}
   if($case -eq 'disconnect' -and !(Select-String -Path "$base\staff-update.log" -Pattern 'rolled-back' -Quiet)){throw 'Rollback not exercised'}
   if($case -eq 'tampered' -and (Test-Path "$dir\stage")){throw 'Tampered package was extracted'}
  }
  if((Get-FileHash "$base\UserData\settings.json").Hash -ne $settings){throw 'Settings changed'}
  Write-Host "PASS automatic staff updater $case - actual approved packages, simulated receiver restart"
 }
}finally{
 if(Test-Path "$base\staff-update.log"){Get-Content "$base\staff-update.log"}
 Get-ChildItem "$root\*\StaffUpgrade.log" -ErrorAction SilentlyContinue | ForEach-Object {Get-Content $_.FullName -Tail 8}
 $env:LOCALAPPDATA=$old
}
