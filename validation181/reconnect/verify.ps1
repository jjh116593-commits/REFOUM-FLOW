# Post-release evidence only. Use the exact published ZIPs and helper in an empty Windows profile.
# v180 cannot self-schedule. Invoke v181's helper at the installation boundary and let the
# production program handle all subsequent startup, sign-in and reconnection steps.
$ErrorActionPreference = 'Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'GitHub-hosted Windows only'}
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
if((Test-Path $base) -or (Test-Path (Join-Path $env:LOCALAPPDATA 'REFOUM-Receiver'))){throw 'Expected clean disposable runner'}
$stage=Join-Path $env:RUNNER_TEMP ('receiver-check-'+[Guid]::NewGuid().ToString('N'))
$app=Join-Path $base 'App'
$exe=Join-Path $app 'REFOUM-Flow-Unified.exe'
$ticket=Join-Path $base ('StaffUpdates\'+[Guid]::NewGuid().ToString('N'))
$uri='https://127.0.0.1:18787'
$work=Join-Path $stage 'runtime'
$staffName='REFOUM_SIGNAL_v1.9.181_Install_Update.zip'
$serverName='REFOUM_FLOW_v1.9.181_Update.zip'
$oldName='REFOUM_SIGNAL_v1.9.180_Install_Update.zip'
$expected='989a774d6e112e2e08bb406f297e4b31ffe9a3901bc6e5b3824bc5ed7e9b87fd'
function Require-Digest($file,$digest){
 if((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLowerInvariant() -cne $digest){throw "Unexpected digest for $file"}
}
New-Item -ItemType Directory -Path $stage,$work,$base,$ticket -Force | Out-Null
Require-Digest "releases/v1.9.181/$staffName" $expected
Require-Digest "releases/v1.9.181/$serverName" '73830198848d38bb13a594f84c048497b8d526a679c225184dc41807f87ae6d2'
Require-Digest "releases/v1.9.180/$oldName" '401f72f155bca7b750bcbffc9850033bbc06c524e519f29e7668f0ee8e89ac5b'
Write-Host 'PASS all 3 published ZIPs pinned to their checksums'
Expand-Archive "releases/v1.9.180/$oldName" $stage
Expand-Archive "releases/v1.9.181/$staffName" $stage
Expand-Archive "releases/v1.9.181/$serverName" $stage
foreach($folder in 'server','src','scripts','public'){Copy-Item $folder $work -Recurse}
Copy-Item "$stage\FLOW_1.9.181\files\*" $work -Recurse -Force
foreach($ver in '1.9.180','1.9.181'){
 & powershell.exe -NoProfile -NonInteractive -File "$stage\SIGNAL_$ver\STAFF_FIX67_QUICK_WORK.ps1" -Mode BuildIntegrated -BuildOutput "$stage\build-$ver"
 if($LASTEXITCODE){throw "Build failed for $ver"}
}
Move-Item "$stage\build-1.9.180" $app
Set-Content "$app\role.txt" 'staff' -Encoding UTF8
if ((Get-Item $exe).VersionInfo.FileVersion -ne '1.9.180.0'){throw 'Wrong baseline'}
$oldHash=(Get-FileHash $exe).Hash
$assembly=[Reflection.Assembly]::LoadFrom("$stage\build-1.9.181\REFOUM-Flow-Unified.exe")
$main=$assembly.GetType('RefoumReceiver.MainWindow',$true)
$flags=[Reflection.BindingFlags]'NonPublic,Static'
$script=$main.GetField('Script181',$flags).GetRawConstantValue()
$receive=$main.GetMethod('Receive181',$flags)
[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12
$prefix='https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/verify/v1.9.181-standard/releases/v1.9.181/'
$null=$receive.Invoke($null,[object[]]@(($prefix+'SHA256SUMS.txt'),"$ticket\SHA256SUMS.txt",[long]8192))
if((@(Get-Content "$ticket\SHA256SUMS.txt") -cnotcontains "$expected  $staffName")){throw 'Missing or changed staff channel checksum'}
$null=$receive.Invoke($null,[object[]]@(($prefix+$staffName),"$ticket\staff.zip",[long]64000000))
Require-Digest "$ticket\staff.zip" $expected
[IO.File]::WriteAllText("$ticket\StaffUpdate.ps1",$script,[Text.Encoding]::UTF8)
Write-Host 'PASS production HTTPS download of the versioned staff ZIP and manifest'
$env:SIGNAL_FIXTURE_PASSWORD=[Guid]::NewGuid().ToString('N')
& powershell.exe -NoProfile -NonInteractive -File "$PSScriptRoot\seed.ps1" -Origin $uri
if($LASTEXITCODE){throw 'Unable to seed isolated staff account'}
$settings=Get-Content "$base\UserData\settings.json" -Raw -Encoding UTF8|ConvertFrom-Json
$credential=(Get-FileHash "$base\UserData\credentials.bin").Hash
$cert="$stage\fixture-cert.pem"
$key="$stage\fixture-key.pem"
$der="$stage\fixture.cer"
& openssl req -x509 -newkey rsa:2048 -nodes -keyout $key -out $cert -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -addext 'basicConstraints=critical,CA:FALSE' -addext 'extendedKeyUsage=serverAuth'
if($LASTEXITCODE){throw 'Fixture certificate creation failed'}
& openssl x509 -in $cert -outform DER -out $der
if($LASTEXITCODE){throw 'Fixture certificate conversion failed'}
$trusted=Import-Certificate -FilePath $der -CertStoreLocation Cert:\LocalMachine\Root -Confirm:$false
$proc=$null
try{
 $arguments=@("$PSScriptRoot\..\connection\server-fixture.cjs",$work,"$stage\data",'18787',$cert,$key)
 $quoted=($arguments|ForEach-Object{'"'+$_+'"'}) -join ' '
 $proc=Start-Process node -ArgumentList $quoted -PassThru -RedirectStandardOutput "$stage\server.out" -RedirectStandardError "$stage\server.err"
 $ready=$false
 for($i=0;$i -lt 65;$i++){
  if($proc.HasExited){throw 'Loopback fixture exited'}
  try{
   $cfg=Invoke-RestMethod "$uri/api/config" -UseBasicParsing -TimeoutSec 3
   if($cfg.version -eq '1.9.181'){$ready=$true;break}
  }catch{}
  Start-Sleep -Milliseconds 400
 }
 if(!$ready){throw 'Windows fixture not ready'}
 $headers=@{Origin=$uri;'X-Care-Version'='1.9.181'}
 $login=@{email='fixture-owner';password=$env:SIGNAL_FIXTURE_PASSWORD}|ConvertTo-Json -Compress
 $null=Invoke-RestMethod "$uri/api/auth/login" -Method Post -ContentType 'application/json' -Headers $headers -Body $login -SessionVariable admin -UseBasicParsing
 Remove-Item Env:\SIGNAL_FIXTURE_PASSWORD
 $login=$null
 function Read-Clients {
  $result=Invoke-RestMethod "$uri/api/staff/pc180" -Headers $headers -WebSession $admin -UseBasicParsing -TimeoutSec 8
  return $result.agents
 }
 if(@(Read-Clients | Where-Object {$_}).Count){throw 'Unexpected prior staff connection'}
 Write-Host 'PASS isolated HTTPS server and empty staff receiver list'
 $ack=Join-Path $ticket 'connected'
 if(Test-Path $ack){throw 'Unexpected previous connection receipt'}
 # The previous version has already exited. Do not modify the helper or emulate any acknowledgement.
 & powershell.exe -STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$ticket\StaffUpdate.ps1" -Version '1.9.181' -Digest $expected -Receiver 2000000000
 if($LASTEXITCODE -ne 0){throw "Update helper exited with code $LASTEXITCODE"}
 if(!(Test-Path $ack) -or (Get-Content $ack -Raw) -cne '1.9.181.0'){throw 'Missing native receiver acknowledgement'}
 if ((Get-Item $exe).VersionInfo.FileVersion -ne '1.9.181.0'){throw 'Wrong updated version'}
 if ((Get-FileHash "$base\App.before-1.9.181\REFOUM-Flow-Unified.exe").Hash -ne $oldHash){throw 'Missing previous version backup'}
 if ((Get-FileHash "$base\UserData\credentials.bin").Hash -ne $credential){throw 'Changed test credentials'}
 $now=Get-Content "$base\UserData\settings.json" -Raw -Encoding UTF8|ConvertFrom-Json
 foreach($name in 'Device','User','Station','Server','Privacy','Volume','Remember'){
  if($now.$name -ne $settings.$name){throw "Unexpected setting change: $name"}
 }
 if(!(Select-String "$base\UserData\startup.log" -Pattern 'CALL_CONNECTED' -Quiet)){throw 'No real receiver-connected event'}
 if(!(Select-String "$base\staff-update.log" -Pattern '1\.9\.181 connected' -Quiet)){throw 'No install confirmation'}
 Write-Host 'PASS published 180 to 181 installer, previous executable backup and persisted test profile'
 Write-Host 'PASS real --tray startup, stored sign-in, native CALL_CONNECTED and unmodified helper acknowledgement'
 $id=([Guid]$settings.Device).ToString('N').Substring(0,24)
 $matched=$false
 for($i=0;$i -lt 40;$i++){
  $rows=@(Read-Clients|Where-Object {$_.online -and $_.id -eq $id -and $_.station -eq 'therapy' -and $_.app -eq '1.9.181.0' -and $_.stage -eq 'current'})
  if($rows.Count -eq 1){$matched=$true;break}
  Start-Sleep -Seconds 3
 }
 if(!$matched){throw 'No current-version heartbeat in owner API'}
 $running=@(Get-Process -Name 'REFOUM-Flow-Unified' -ErrorAction SilentlyContinue|Where-Object {$_.Path -eq $exe})
 if ($running.Count -ne 1){throw 'Expected exactly one updated receiver'}
 Write-Host 'PASS exactly one live receiver, matching device ID and current status on owner API'
}finally{
 if(Test-Path "$base\staff-update.log"){Get-Content "$base\staff-update.log" -Tail 6}
 if(Test-Path "$base\UserData\startup.log"){Get-Content "$base\UserData\startup.log" -Tail 12 |Where-Object {$_ -match 'CALL_CONNECTED|ERROR|LOGIN|OFFLINE|UPDATE_181|BUILD WINDOW'}}
 if($proc -and !$proc.HasExited){$proc.Kill();$proc.WaitForExit()}
 Remove-Item -LiteralPath ("Cert:\LocalMachine\Root\"+$trusted.Thumbprint)
}
