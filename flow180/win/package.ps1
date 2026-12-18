# Invoked from the hosted fixture. Extract the exact pair of shipped executables.
$asm=[Reflection.Assembly]::LoadFile($tool)
$meta=New-Object IO.StreamReader($asm.GetManifestResourceStream('hashes.json'))
$digests=$meta.ReadToEnd()|ConvertFrom-Json
$meta.Dispose()
foreach($flavor in 'standard','reception'){
    $stream=$asm.GetManifestResourceStream($flavor)
    $output=[IO.File]::Create("$stage\$flavor.exe")
    try{$stream.CopyTo($output)}finally{$stream.Dispose();$output.Dispose()}
    if((Digest "$stage\$flavor.exe") -ne $digests.$flavor){throw "Bad embedded receiver $flavor"}
}
$allow=@()
foreach($previous in '2','3'){
    $prior=Get-Content "$repo\flow180\prior-173-$previous.json" -Raw|ConvertFrom-Json
    $allow+=@($prior.controllers.psobject.Properties.Value)
}
$allow+=@(Get-ChildItem "$payload\pins\*.cjs"|ForEach-Object {Digest $_.FullName})
if($allow.Count -ne 6){throw 'Unexpected controller count'}
for($k=0;$k -lt $allow.Count;$k++){
    if($allow[$k] -notmatch '^[0-9a-f]{64}$'){throw 'Invalid controller hash'}
    $digests|Add-Member -NotePropertyName "pin-$k" -NotePropertyValue $allow[$k]
}
$digests|ConvertTo-Json|Set-Content "$stage\hashes.json" -Encoding UTF8
& $csc /nologo /target:exe /platform:x64 /optimize+ /langversion:5 /codepage:65001 "/out:$stage\SIGNAL-180.exe" /reference:System.dll /reference:System.Core.dll /reference:System.Web.Extensions.dll "/win32icon:$stage\SIGNAL_1.9.173\WindowsApp\receiver.ico" "/resource:$stage\standard.exe,standard" "/resource:$stage\reception.exe,reception" "/resource:$stage\hashes.json,hashes.json" "$here\Signal180.cs"
CheckExit 'Build Windows update'
python "$here\bundle.py" $stage
CheckExit 'Pack Windows distribution'
$zip="$stage\REFOUM_FLOW_v1.8.0_Windows_Update.zip"
Expand-Archive -LiteralPath $zip -DestinationPath "$stage\한글 폴더"
$bundle="$stage\한글 폴더\FLOW_1.8.0"
foreach($line in Get-Content "$bundle\SHA256SUMS.txt"){
    $pair=$line -split '  ',2
    if((Digest (Join-Path $bundle $pair[1])) -ne $pair[0]){throw ("ZIP mismatch "+$pair[1])}
}
function Cmd([string]$name,[int]$expected=0){
    Write-Host "Testing $name"
    & "$env:WINDIR\System32\cmd.exe" /D /C "call `"$bundle\$name.cmd`" <NUL"
    if($LASTEXITCODE -ne $expected){throw "$name returned $LASTEXITCODE instead of $expected"}
}
function Assert-App(){
    $r=Get-Content $receipt -Raw|ConvertFrom-Json
    if($r.exe -ne $digests.standard -or (Digest $exe) -ne $r.exe -or $r.controller -ne (Digest "$app\server-start.cjs") -or $r.nativeFileVersion -ne '1.9.173.1'){
        throw 'Installed native binary or receipt did not match'
    }
}
$oldExe=Digest $exe
$before=Digest $receipt
$preference="$base\OneClick\server-profile.json"
$profileDigest=Digest $preference
& $tool --no-pause
if($LASTEXITCODE -ne 1){throw 'Expected original native installer to reject the new controller'}
Write-Host 'REPRO original native installer rejects server already at 1.8.0'
Cmd '05_SIGNAL_ONLY'
Assert-App
Cmd '03_CHECK'
Cmd '04_RESTORE_SERVER' 1
Assert-App
Cmd '01_APPLY'
Assert-App
Cmd '02_RESTORE_SIGNAL'
if((Digest $exe) -ne $oldExe -or (Digest $receipt) -ne $before){throw 'Server receiver rollback mismatch'}
Cmd '04_RESTORE_SERVER'
if((Digest "$app\server-start.cjs") -ne $digests.flowController){throw 'Server launcher not restored'}
Cmd '01_APPLY'
Assert-App
Cmd '03_CHECK'
Cmd '02_RESTORE_SIGNAL'
if((Digest $exe) -ne $oldExe -or (Digest $receipt) -ne $before -or (Digest $preference) -ne $profileDigest){throw 'Reapplying the package was not reversible'}
Write-Host 'PASS 1.8.0 preinstalled and fresh install, busy rollback guard, app-only update, repeated update, both rollbacks and profile preservation'
