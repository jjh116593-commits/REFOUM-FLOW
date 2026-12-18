$ErrorActionPreference='Stop'
$here=$PSScriptRoot
$stage=Join-Path $env:RUNNER_TEMP 'signal-hotfix-173'
$exe='REFOUM-Flow-Unified.exe'
$out=Join-Path $stage 'delivery'
New-Item -ItemType Directory $out | Out-Null
function Digest($file){(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()}
$hashes=@{}
$flowController=Join-Path $stage 'FLOW_1.9.173\controllers\current.cjs'
$hashes.flowController=Digest $flowController
$hashes.staffController=Digest "$stage\SIGNAL_1.9.173\WindowsApp\server-start.cjs"
foreach($edition in 'standard','reception') {$hashes[$edition]=Digest "$stage\$edition\$exe"}
foreach($dll in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'){
    $hashes[$dll]=Digest "$stage\SIGNAL_1.9.173\WindowsApp\StaffRuntime\$dll"
}
$hashFile=Join-Path $stage 'hashes.json'
$hashes | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath $hashFile
$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$tool=Join-Path $out 'REFOUM-SIGNAL-Update.exe'
& $csc /nologo /target:exe /platform:x64 /optimize+ /langversion:5 /codepage:65001 "/out:$tool" /reference:System.dll /reference:System.Core.dll /reference:System.Web.Extensions.dll "/win32icon:$stage\SIGNAL_1.9.173\WindowsApp\receiver.ico" "/resource:$stage\standard\$exe,standard" "/resource:$stage\reception\$exe,reception" "/resource:$hashFile,hashes.json" "$here\Installer.cs"
if($LASTEXITCODE){throw 'Installer compilation failed'}
$root=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'REFOUM-Flow-Integrated'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted'){throw 'Run the installer acceptance test on the disposable Windows runner.'}
if(Test-Path "$root\App"){throw 'An existing installation occupies the isolated test location'}
if(Test-Path $root){Move-Item -LiteralPath $root -Destination "$stage\profile-from-connection-test"}

function Invoke-Update([string[]]$Options,[int]$Expected=0){
    & $tool --no-pause @Options
    if($LASTEXITCODE -ne $Expected){throw "Installer returned $LASTEXITCODE. Expected $Expected"}
}
foreach($role in 'server','staff','reception'){
    New-Item -ItemType Directory $root | Out-Null
    $app=Join-Path $root 'App'
    $original=if($role -eq 'reception'){'original-reception'}else{'original'}
    Copy-Item -LiteralPath "$stage\$original" -Destination $app -Recurse
    $receipt='fix67-staff-r10.json'
    $fixtureRole=if($role -eq 'server'){'server'}else{'staff'}
    Set-Content -LiteralPath "$app\role.txt" -Value $fixtureRole -Encoding UTF8
    if($role -eq 'server'){
        Rename-Item -LiteralPath "$app\$receipt" -NewName 'cumulative-verified-fix66-r5.json'
        $receipt='cumulative-verified-fix66-r5.json'
        Copy-Item -LiteralPath $flowController -Destination "$app\server-start.cjs" -Force
        $integrated=Get-Content -LiteralPath "$app\$receipt" -Raw | ConvertFrom-Json
        $integrated.controller=$hashes.flowController
        $integrated | ConvertTo-Json | Set-Content -LiteralPath "$app\$receipt" -Encoding UTF8
    }
    $protected=@{}
    foreach($file in 'UserData\settings.json','OneClick\server-profile.json'){
        $full=Join-Path $root $file
        New-Item -ItemType Directory (Split-Path -Parent $full) -Force | Out-Null
        [IO.File]::WriteAllText($full,'{}')
        $protected[$full]=Digest $full
    }
    foreach($file in 'server-start.cjs','role.txt','START_ALL.ps1','WebView2Loader.dll'){
        $protected["$app\$file"]=Digest "$app\$file"
    }
    $oldExe=Digest "$app\$exe";$oldReceipt=Digest "$app\$receipt"
    $newExe=if($role -eq 'reception'){$hashes.reception}else{$hashes.standard}
    $lock=New-Object Threading.Mutex($true,'Local\REFOUMReceiver_010')
    try{Invoke-Update @() 1}finally{$lock.ReleaseMutex();$lock.Dispose()}
    Invoke-Update @()
    Invoke-Update @()
    if((Digest "$app\$exe") -ne $newExe){throw 'Wrong installed receiver'}
    $saved=Get-Content "$app\$receipt" -Raw | ConvertFrom-Json
    if($saved.exe -ne $newExe -or $saved.nativeFileVersion -ne '1.9.173.1'){throw 'New receipt mismatch'}
    # Resume a transaction after interruption between the receipt and PE file.
    Copy-Item "$root\Signal-before-1.9.173.1\original\$exe" "$app\$exe" -Force
    Invoke-Update @()
    if((Digest "$app\$exe") -ne $newExe){throw 'Interrupted update failed to resume'}
    # An intervening installation must never be replaced by this rollback.
    $modified=[IO.File]::ReadAllBytes("$app\$receipt")
    Add-Content "$app\$receipt" ' '
    Invoke-Update @('--rollback') 1
    if((Digest "$app\$exe") -ne $newExe){throw 'Unknown installation was modified'}
    [IO.File]::WriteAllBytes("$app\$receipt",$modified)
    Invoke-Update @('--rollback')
    Invoke-Update @('--rollback')
    if((Digest "$app\$exe") -ne $oldExe -or (Digest "$app\$receipt") -ne $oldReceipt){throw 'Rollback mismatch'}
    foreach($file in $protected.Keys){if((Digest $file) -ne $protected[$file]){throw 'Preservation failure'}}
    Write-Host "PASS $role update, busy receiver guard, repeat, interruption, unknown-file guard, rollback and preservation"
    Move-Item -LiteralPath $root -Destination "$stage\verified-$role"
}
[IO.File]::WriteAllText("$out\ROLLBACK.cmd","@echo off`r`n`"%~dp0REFOUM-SIGNAL-Update.exe`" --rollback`r`nexit /b %errorlevel%`r`n",[Text.Encoding]::ASCII)
$readme=[IO.File]::ReadAllText("$here\README-KO.txt").Replace("`r`n","`n").Replace("`n","`r`n")
[IO.File]::WriteAllText("$out\README-KO.txt",$readme,(New-Object Text.UTF8Encoding($true)))
$zip=Join-Path $stage 'REFOUM_SIGNAL_v1.9.173.1_Windows_Update.zip'
Compress-Archive -Path "$out\*" -DestinationPath $zip
Write-Host ("ZIP SHA-256 "+(Digest $zip))
