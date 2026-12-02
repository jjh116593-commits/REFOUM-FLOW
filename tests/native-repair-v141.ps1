param([string]$BeforeBuild,[string]$AfterBuild)
$ErrorActionPreference='Stop'
$repo=Split-Path $PSScriptRoot -Parent
$package=Join-Path $repo 'windows/signal'
$local=Join-Path $env:RUNNER_TEMP 'native-repair-fixture'
$oldLocal=$env:LOCALAPPDATA
function Hash([string]$p){(Get-FileHash $p -Algorithm SHA256).Hash.ToLower()}
function Run([string]$mode){& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $package 'REPAIR_STARTUP_141.ps1') -Mode $mode;if($LASTEXITCODE -ne 0){throw ('repair mode failed: '+$mode)}}
try{
 $env:LOCALAPPDATA=$local
 $app=Join-Path $local 'REFOUM-Flow-Integrated/App';New-Item -ItemType Directory -Path $app -Force|Out-Null
 Copy-Item (Join-Path $BeforeBuild '*') $app -Recurse
 Copy-Item (Join-Path $PSScriptRoot 'fixtures/native-server-start-141.cjs') (Join-Path $app 'server-start.cjs') -Force
 $receipt=Join-Path $app 'fix67-staff-r10.json';$exe=Join-Path $app 'REFOUM-Flow-Unified.exe'
 @{release='1.9.141';controller=(Hash (Join-Path $app 'server-start.cjs'));exe=(Hash $exe)}|ConvertTo-Json|Set-Content $receipt -Encoding UTF8
 $before=Hash $exe;$beforeReceipt=Hash $receipt;$controller=Hash (Join-Path $app 'server-start.cjs')
 $data=Join-Path $local 'REFOUM-Flow-Integrated/UserData';New-Item -ItemType Directory $data|Out-Null;'SYNTHETIC SETTINGS KEEP'|Set-Content (Join-Path $data 'settings.json');$settings=Hash (Join-Path $data 'settings.json')
 $oldBackup=Join-Path $local 'REFOUM-Flow-Integrated/App.before-1.9.141';New-Item -ItemType Directory $oldBackup|Out-Null;'PRESERVE OLD BACKUP'|Set-Content (Join-Path $oldBackup 'sentinel.txt');$backupHash=Hash (Join-Path $oldBackup 'sentinel.txt')
 Run 'Repair';Run 'Verify';$after=Hash $exe;if($after -eq $before){throw 'executable unchanged'};Run 'Repair'
 if((Hash (Join-Path $data 'settings.json')) -ne $settings -or (Hash (Join-Path $oldBackup 'sentinel.txt')) -ne $backupHash -or (Hash (Join-Path $app 'server-start.cjs')) -ne $controller){throw 'protected content changed'}
 # Run the same UI regression harness against the installed repaired EXE.
 Copy-Item (Join-Path $AfterBuild 'Startup141.exe') (Join-Path $app 'Startup141.exe') -Force
 & (Join-Path $app 'Startup141.exe') 'after' (Join-Path $repo 'native-results/repaired-install')
 if($LASTEXITCODE -ne 0){throw 'repaired installed UI failed'}
 Run 'Rollback';if((Hash $exe) -ne $before -or (Hash $receipt) -ne $beforeReceipt){throw 'rollback mismatch'}
 'PASS: repair/verify/reapply/installed UI/rollback; settings, controller and earlier update backup preserved.'|Set-Content (Join-Path $repo 'native-results/repair-result.txt')
}finally{$env:LOCALAPPDATA=$oldLocal}
