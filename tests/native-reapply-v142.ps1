$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot '../updates/v1.9.142/NATIVE_REAPPLY.ps1')
$root=Join-Path $env:RUNNER_TEMP ('reapply141-'+[Guid]::NewGuid().ToString('N'));$app=Join-Path $root 'App';$server=Join-Path $root 'Server';$backup=Join-Path $root 'Native.before-1.9.141'
New-Item -ItemType Directory $app,$server,(Join-Path $backup 'files') -Force|Out-Null
$files=@();foreach($name in @('REFOUM-Flow-Unified.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')){[IO.File]::WriteAllText((Join-Path $app $name),'SYNTHETIC OLD '+$name);Copy-Item (Join-Path $app $name) (Join-Path $backup ('files/'+$name));$h=(Get-FileHash (Join-Path $app $name)).Hash.ToLower();$files+=@{name=$name;existed=$true;before=$h;after=('a'*64)}}
$journal=@{complete=$false;rolledBack=$true;files=$files;server=$server};$jp=Join-Path $backup 'journal.json';$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8
function Reject([scriptblock]$action){$rejected=$false;try{& $action|Out-Null}catch{$rejected=$true};if(!$rejected){throw 'Expected rejection'}}
if(!(Test-RefoumNativeReapply $backup $app $server)){throw 'Rolled-back app not accepted'}
foreach($flags in @(@{complete=$true;rolledBack=$false},@{complete=$false;rolledBack=$false},@{complete=$true},@{complete=$false},@{})){
 $legacy=@{files=$files;server=$server};foreach($key in $flags.Keys){$legacy[$key]=$flags[$key]};$legacy|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8
 if(!(Test-RefoumNativeReapply $backup $app $server)){throw 'Restored bytes rejected for legacy flags'}
}
$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8
Reject {Test-RefoumNativeReapply $backup $app (Join-Path $root 'OtherServer')}
$exe=Join-Path $app 'REFOUM-Flow-Unified.exe';$old=[IO.File]::ReadAllBytes($exe);[IO.File]::AppendAllText($exe,'tamper');Reject {Test-RefoumNativeReapply $backup $app $server};[IO.File]::WriteAllBytes($exe,$old)
[IO.File]::WriteAllText($exe,'SYNTHETIC APPLIED EXE');$files[0].after=(Get-FileHash $exe).Hash.ToLower();$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8;Reject {Test-RefoumNativeReapply $backup $app $server};[IO.File]::WriteAllBytes($exe,$old)
$be=Join-Path $backup 'files/REFOUM-Flow-Unified.exe';[IO.File]::AppendAllText($be,'tamper');Reject {Test-RefoumNativeReapply $backup $app $server};[IO.File]::WriteAllBytes($be,$old)
$files[0].name='../escape';$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8;Reject {Test-RefoumNativeReapply $backup $app $server};$files[0].name='REFOUM-Flow-Unified.exe';$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8
$prior=Get-FileHash $jp;$archive=Save-RefoumRolledBackNativeBackup $backup
if(Test-Path $backup){throw 'Old backup name occupied'};if((Get-FileHash (Join-Path $archive 'journal.json')).Hash -ne $prior.Hash){throw 'Archived journal changed'};if((Get-FileHash (Join-Path $archive 'files/REFOUM-Flow-Unified.exe')).Hash -ne (Get-FileHash $exe).Hash){throw 'Archived EXE changed'}
New-Item -ItemType Directory (Join-Path $backup 'files') -Force|Out-Null;foreach($f in $files){Copy-Item (Join-Path $app $f.name) (Join-Path $backup ('files/'+$f.name))};$journal|ConvertTo-Json -Depth 8|Set-Content $jp -Encoding UTF8
if(!(Test-RefoumNativeReapply $backup $app $server)){throw 'Second rollback cycle failed'}
$result='PASS: restored bytes accepted with complete true/false and rolledBack false/missing; invalid server, tampered app/backup and traversal rejected; archive unchanged; repeated cycle accepted.'
Write-Host $result;New-Item -ItemType Directory (Join-Path $PSScriptRoot '../native-results') -Force|Out-Null;$result|Set-Content (Join-Path $PSScriptRoot '../native-results/reapply-result.txt')
