param([string]$PackageRoot,[string]$Sandbox,[string]$Report)
$ErrorActionPreference='Stop'
$source=Join-Path $Sandbox ('legacy-source-'+[Guid]::NewGuid().ToString('N'))
$archive=Join-Path $PSScriptRoot 'signal-0.11.7-build.zip'
if((Get-FileHash $archive).Hash.ToLowerInvariant() -ne 'fd1f8af2d735cbd83985eb877619d6cdf11d3a9ea6a3dc6eb2be5c23b73058f9'){throw 'Old SIGNAL fixture digest mismatch'}
Expand-Archive $archive $source
$previous=$env:LOCALAPPDATA
try {
 $env:LOCALAPPDATA=Join-Path $source 'local'
 $legacy=Join-Path $env:LOCALAPPDATA 'REFOUM-Receiver'
 New-Item -ItemType Directory -Path $legacy -Force|Out-Null
 # Run both original compiler commands and the historical self-test. Do not open the GUI installer.
 $installer=Get-Content -LiteralPath (Join-Path $source 'INSTALL_AND_RUN.cmd')
 $compile=@($installer|Where-Object {$_ -like '"%REFOUM_CSC%" *'})
 if($compile.Count -ne 2){throw 'Historical build recipe changed'}
 $recipe=@('@echo off','setlocal','set "REFOUM_TARGET=%LOCALAPPDATA%\REFOUM-Receiver"','set "REFOUM_CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe"',$compile[0],'if errorlevel 1 exit /b 1',$compile[1],'if errorlevel 1 exit /b 1','"%REFOUM_TARGET%\Receiver-selftest.exe"','if errorlevel 1 exit /b 1','move /y "%REFOUM_TARGET%\Receiver-new.exe" "%REFOUM_TARGET%\REFOUM-Receiver.exe"','exit /b %errorlevel%')
 $build=Join-Path $source 'build.cmd';$recipe|Set-Content $build -Encoding Ascii
 & $build
 if($LASTEXITCODE -ne 0){Get-Content (Join-Path $legacy 'build.log');throw 'Original standalone SIGNAL compilation or self-test failed'}
 $exe=Join-Path $legacy 'REFOUM-Receiver.exe'
 $hash=(Get-FileHash $exe).Hash
 $prefs=Join-Path $legacy 'settings.json';[IO.File]::WriteAllText($prefs,'{"synthetic":true}')
 $app=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated/App'
 $script=Join-Path $PackageRoot 'STAFF_FIX67_QUICK_WORK.ps1'
 function RunLegacyMode($mode,$extra){
  $quoted='-NoProfile -STA -ExecutionPolicy Bypass -File "'+$script+'" -Mode '+$mode+' '+$extra
  $proc=New-Object Diagnostics.Process
  try{
   $proc.StartInfo.FileName=Join-Path $PSHOME 'powershell.exe'
   $proc.StartInfo.Arguments=$quoted
   $proc.StartInfo.UseShellExecute=$false
   $proc.StartInfo.RedirectStandardOutput=$true
   $proc.StartInfo.RedirectStandardError=$true
   if(!$proc.Start()){throw ('Could not start '+$mode)}
   $stdout=$proc.StandardOutput.ReadToEndAsync()
   $stderr=$proc.StandardError.ReadToEndAsync()
   if(!$proc.WaitForExit(90000)){
    $proc.Kill();$proc.WaitForExit()
    throw ('Legacy installer timeout: '+$mode+' '+$stdout.Result+' '+$stderr.Result)
   }
   $proc.WaitForExit()
   if($proc.ExitCode -ne 0){throw ('Legacy installer failed: '+$mode+' exit='+$proc.ExitCode+' '+$stdout.Result+' '+$stderr.Result)}
  }finally{$proc.Dispose()}
 }
 RunLegacyMode 'StaffUpgrade' '-LegacyStandalone'
 RunLegacyMode 'VerifyInstalled' ''
 if(!(Test-Path (Join-Path $app 'standalone-signal-origin.json'))){throw 'Missing original receiver receipt'}
 RunLegacyMode 'Rollback' ''
 if((Test-Path $app) -or (Get-FileHash $exe).Hash -cne $hash -or [IO.File]::ReadAllText($prefs) -cne '{"synthetic":true}'){throw 'Standalone rollback did not preserve installed executable and settings'}
 @{passed=$true;oldVersion='0.11.7';oldExe=$hash}|ConvertTo-Json|Set-Content $Report -Encoding UTF8
} finally {$env:LOCALAPPDATA=$previous}
