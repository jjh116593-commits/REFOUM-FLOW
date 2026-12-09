param([string]$BeforeBuild,[string]$AfterBuild,[string]$PreviousBuild,[string]$PackageRoot)
$ErrorActionPreference='Stop';$priorLocal=$env:LOCALAPPDATA
foreach($flavor in @('general','reception')){
$env:LOCALAPPDATA=Join-Path $env:RUNNER_TEMP ('staff-broken141-'+[Guid]::NewGuid().ToString('N'));$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated';$app=Join-Path $base 'App';New-Item -ItemType Directory $base -Force|Out-Null
function Hash([string]$p){(Get-FileHash $p -Algorithm SHA256).Hash.ToLower()}
function Run([string]$mode){& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $PackageRoot 'STAFF_FIX67_QUICK_WORK.ps1') -Mode $mode;if($LASTEXITCODE -ne 0){throw ('staff broken141 failed '+$mode)}}
try{
 Copy-Item -LiteralPath $BeforeBuild -Destination $app -Recurse
 if($flavor -eq 'reception'){'reception'|Set-Content (Join-Path $app 'reception-profile.txt') -Encoding UTF8}
 'staff'|Set-Content (Join-Path $app 'role.txt') -Encoding UTF8
 $rp=Join-Path $app 'fix67-staff-r10.json';$receipt=Get-Content $rp -Raw -Encoding UTF8|ConvertFrom-Json;$receipt.PSObject.Properties.Remove('nativeRevision');$receipt|ConvertTo-Json -Depth 8|Set-Content $rp -Encoding UTF8
 $oldBackup=Join-Path $base 'App.before-1.9.141';Copy-Item -LiteralPath $PreviousBuild -Destination $oldBackup -Recurse;$oldHash=Hash (Join-Path $oldBackup 'REFOUM-Flow-Unified.exe')
 $settings=Join-Path $base 'UserData';New-Item -ItemType Directory $settings|Out-Null;'SYNTHETIC SETTINGS'|Set-Content (Join-Path $settings 'settings.json');$keep=Hash (Join-Path $settings 'settings.json')
 Run 'StaffUpgrade';Run 'VerifyInstalled';$fixed=Hash (Join-Path $app 'REFOUM-Flow-Unified.exe');Run 'StaffUpgrade'
 if((Hash (Join-Path $app 'REFOUM-Flow-Unified.exe')) -ne $fixed){throw 'repeated update changed corrected executable'}
 if((Hash (Join-Path $oldBackup 'REFOUM-Flow-Unified.exe')) -ne $oldHash -or (Hash (Join-Path $settings 'settings.json')) -ne $keep){throw 'old backup or settings changed'}
 Copy-Item (Join-Path $AfterBuild 'Startup141.exe') (Join-Path $app 'Startup141.exe') -Force
 & (Join-Path $app 'Startup141.exe') 'after' (Join-Path $PackageRoot ('../staff-broken-ui-'+$flavor)) $flavor
 if($LASTEXITCODE -ne 0){throw 'corrected employee app UI failed'}
 'PASS: existing broken v141 repaired through UPDATE path; repeat update idempotent; existing v140 backup and settings preserved; installed UI passes.'|Set-Content (Join-Path $PackageRoot ('../staff-broken141-'+$flavor+'-result.txt'))
}finally{$env:LOCALAPPDATA=$priorLocal}

}
