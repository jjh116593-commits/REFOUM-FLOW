$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {throw 'Disposable hosted Windows runner only'}
$here=$PSScriptRoot
$repo=(Resolve-Path "$here\..\..").Path
$stage=Join-Path $env:RUNNER_TEMP 'flow180-check'
$base=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'REFOUM-Flow-Integrated'
if(Test-Path $base){throw 'Unexpected existing installation'}
$app="$base\App"
$exe="$app\REFOUM-Flow-Unified.exe"
$tool="$stage\signal\REFOUM-SIGNAL-Update.exe"
$runtime="$stage\runtime"
$data="$runtime\data-secure"
$dist="$stage\release"
$payload="$dist\FLOW_1.8.0"
$uri='https://127.0.0.1:18787'
function Digest($p){ (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant() }
function CheckExit($message){if($LASTEXITCODE){throw "$message exit $LASTEXITCODE"}}
function Apply-Server($mode){
    & powershell.exe -NoLogo -NoProfile -File "$payload\update.ps1" -Mode $mode
    CheckExit "server $mode"
}
function Run-Client($mode){
    $role=if($mode.EndsWith('staff')){'staff'}else{'server'}
    [IO.File]::WriteAllText("$app\role.txt",$role)
    & "$app\ConnectionTest.exe" $mode $uri "$stage\profile-$mode"
    CheckExit "native $mode"
}
$archive="$env:RUNNER_TEMP\native-original\REFOUM_SIGNAL_v1.9.173.1_Windows_Update.zip"
if((Digest $archive) -ne '6dc5d79bb4654f26b2db5a7c7399092d93f92c4ad9a83205328f42d6b4577236'){throw 'Native updater digest mismatch'}
Write-Host "Windows $([Environment]::OSVersion.VersionString) / native 1.9.173.1 archive verified"
python "$repo\signal-hotfix\prepare.py" $stage
CheckExit 'baseline'
Expand-Archive -LiteralPath $archive -DestinationPath "$stage\signal"
python "$repo\flow180\build.py" $dist
CheckExit '1.8.0 build'
Expand-Archive -LiteralPath "$dist\REFOUM_FLOW_v1.8.0_Server_Update.zip" -DestinationPath $dist
if((Digest "$payload\SHA256SUMS.txt") -ne 'f88a452637aad1bc285f4cc647fe3a868ba23f27bf3c2a3b2b9c1bc5b4730163'){throw 'Server release differs from download'}
foreach($line in Get-Content "$here\expected.txt"){
    $pair=$line -split '  ',2
    if((Digest (Join-Path $payload $pair[1])) -ne $pair[0]){throw ("distribution mismatch "+$pair[1])}
}
Write-Host 'PASS all 24 server payload hashes match delivered 1.8.0'
New-Item -ItemType Directory -Path $data,"$base\OneClick"|Out-Null
[IO.File]::WriteAllText("$runtime\.env","APP_MODE=local-secure`r`nDATA_DIR=data-secure`r`n")
@{origin=$uri;folder=$runtime;dataDir=$data} | ConvertTo-Json | Set-Content -Encoding UTF8 "$base\OneClick\server-profile.json"
& powershell.exe -NoProfile -File "$stage\SIGNAL_1.9.173\STAFF_FIX67_QUICK_WORK.ps1" -Mode BuildIntegrated -BuildOutput "$stage\original"
CheckExit 'original receiver'
Copy-Item -LiteralPath "$stage\original" -Destination $app -Recurse
$receipt="$app\cumulative-verified-fix66-r5.json"
Rename-Item "$app\fix67-staff-r10.json" -NewName 'cumulative-verified-fix66-r5.json'
Copy-Item "$stage\FLOW_1.9.173\controllers\current.cjs" "$app\server-start.cjs" -Force
$r=Get-Content $receipt -Raw|ConvertFrom-Json
$r.controller=Digest "$app\server-start.cjs"
$r | ConvertTo-Json | Set-Content -Encoding UTF8 $receipt
[IO.File]::WriteAllText("$app\role.txt",'server')
$csc="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
function Compile-Tests(){
    & $csc /nologo /target:exe /platform:x64 /langversion:5 /codepage:65001 "/out:$app\ConnectionTest.exe" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll "/reference:$exe" "$here\ConnectionTest.cs"
    CheckExit 'test harness'
}
Apply-Server apply
Apply-Server check
. "$here\package.ps1"
Compile-Tests
$cert="$stage\fixture-cert.pem"
$key="$stage\fixture-key.pem"
$der="$stage\fixture.cer"
& openssl req -x509 -newkey rsa:2048 -nodes -keyout $key -out $cert -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -addext 'basicConstraints=critical,CA:FALSE' -addext 'extendedKeyUsage=serverAuth'
CheckExit 'test cert'
& openssl x509 -in $cert -outform DER -out $der
CheckExit 'test cert DER'
$trusted=Import-Certificate -FilePath $der -CertStoreLocation Cert:\LocalMachine\Root -Confirm:$false
$proc=$null
function Start-Fixture(){
    $quoted=(@("$repo\signal-hotfix\server-fixture.cjs",$runtime,$data,18787,$cert,$key)|ForEach-Object{'"'+$_+'"'}) -join ' '
    $script:proc=Start-Process node -ArgumentList $quoted -PassThru -RedirectStandardOutput "$stage\server.out" -RedirectStandardError "$stage\server.err"
    for($i=0;$i -lt 90;$i++){
        if($proc.HasExited){Get-Content "$stage\server.err" -Tail 10;throw 'Server ended'}
        try{$cfg=Invoke-RestMethod "$uri/api/config" -TimeoutSec 3 -UseBasicParsing}catch{Start-Sleep -Milliseconds 350;continue}
        if($cfg.version -ne '1.9.173' -or $cfg.productRelease -ne '1.8.0'){throw 'Wrong server'}
        Write-Host 'PASS HTTPS server 1.8.0 ready on loopback'
        Get-Content "$stage\server.out" -TotalCount 1
        return
    }
    throw 'TLS server unavailable'
}
try{
    $env:SIGNAL_FIXTURE_PASSWORD=[Guid]::NewGuid().ToString('N')
    Start-Fixture
    $loginClock=[Diagnostics.Stopwatch]::StartNew()
    foreach($mode in 'original-server','original-staff'){Run-Client $mode}
    [IO.File]::WriteAllText("$app\role.txt",'server')
    Cmd '05_SIGNAL_ONLY'
    Assert-App
    Compile-Tests
    Write-Host ("Native file version "+(Get-Item $exe).VersionInfo.FileVersion+" SHA256 "+(Digest $exe))
    $errors=@()
    try{Run-Client 'patched-server'}catch{Write-Host "FAILED patched-server $_";$errors+='patched-server'}
    # Keep the real eight logins/minute restriction. Both clients share the same loopback address.
    Write-Host 'Waiting for the ordinary one-minute sign-in window to close'
    while($loginClock.Elapsed.TotalSeconds -lt 64){Start-Sleep -Seconds 1}
    try{Run-Client 'process-server'}catch{Write-Host "FAILED process-server $_";$errors+='process-server'}
    Start-Sleep -Seconds 2
    Move-Item -LiteralPath $app -Destination "$stage\server-installed"
    Move-Item -LiteralPath "$base\Signal-before-FLOW-1.8.0" -Destination "$stage\server-backup"
    Move-Item -LiteralPath "$base\OneClick" -Destination "$stage\server-profile"
    Copy-Item -LiteralPath "$stage\original" -Destination $app -Recurse
    [IO.File]::WriteAllText("$app\role.txt",'staff')
    $receipt="$app\fix67-staff-r10.json"
    $oldReceipt=Digest $receipt
    if((Digest "$app\server-start.cjs") -ne $digests.staffController){throw 'Unexpected staff controller'}
    Cmd '01_APPLY'
    Assert-App
    Cmd '03_CHECK'
    Cmd '02_RESTORE_SIGNAL'
    if((Digest $exe) -ne $oldExe -or (Digest $receipt) -ne $oldReceipt){throw 'Staff rollback mismatch'}
    Cmd '05_SIGNAL_ONLY'
    Assert-App
    Cmd '05_SIGNAL_ONLY'
    Assert-App
    Write-Host 'PASS independent staff installation, check, byte-exact restore and reapply'
    Compile-Tests
    foreach($mode in 'patched-staff','process-staff'){
        try{Run-Client $mode}catch{Write-Host "FAILED $mode $_";$errors+=$mode}
    }
    if($errors.Count){throw ("Failures "+($errors -join ', '))}
}finally{
    if($proc -and !$proc.HasExited){$proc.Kill();$proc.WaitForExit()}
    Remove-Item -LiteralPath ("Cert:\LocalMachine\Root\"+$trusted.Thumbprint)
}
