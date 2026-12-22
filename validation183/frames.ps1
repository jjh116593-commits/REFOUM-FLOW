$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {throw 'Disposable runner only'}
$out = "$stage\standard"
$dir = "$stage\frames"
& $csc /nologo /target:exe /platform:x64 /langversion:5 /codepage:65001 "/out:$out\FrameTest.exe" /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll "/r:$out\REFOUM-Flow-Unified.exe" "/r:$out\Microsoft.Web.WebView2.Core.dll" "/r:$out\Microsoft.Web.WebView2.WinForms.dll" "$PSScriptRoot\FrameTest.cs"
if ($LASTEXITCODE) {throw 'Window harness compilation failed'}
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS='--disable-gpu'
$port=18818
[IO.File]::WriteAllText("$out\role.txt","staff")
$src=[IO.File]::ReadAllText("$PSScriptRoot\layout\sage-seed.cjs")
$src=$src.Replace('await freePort()',"$port").Replace("'http://'", "'https://'").Replace("'Ui!' + crypto.randomBytes(12).toString('hex')","process.argv[4]").Replace("APP_MODE:'local-secure'","TLS_CERT:process.argv[2],TLS_KEY:process.argv[3],APP_MODE:'local-secure'")
$layout=New-Item -ItemType Directory "$stage\runtime\layout" -Force
[IO.File]::WriteAllText("$layout\frame.cjs",$src)
$fixture=Start-Process node -ArgumentList ('"'+$layout+'\frame.cjs" "'+$cert+'" "'+$key+'" '+$env:SIGNAL_FIXTURE_PASSWORD) -PassThru -RedirectStandardOutput "$stage\frame.log" -RedirectStandardError "$stage\frame.err"
try{
 $uri="https://127.0.0.1:$port";$ready=$false
 for($i=0;$i -lt 40;$i++){
  if($fixture.HasExited){throw (Get-Content "$stage\frame.err" -Raw)}
  try{if((Invoke-RestMethod "$uri/api/config" -TimeoutSec 2 -UseBasicParsing).version -eq '1.9.183'){$ready=$true;break}}catch{}
  Start-Sleep -Milliseconds 350
 }
 if(!$ready){throw 'Window fixture did not start'}
 $test=Start-Process "$out\FrameTest.exe" -ArgumentList ($uri+' "'+$dir+'"') -NoNewWindow -PassThru
 $handle=$test.Handle
 if(!$test.WaitForExit(165000)){$test.Kill();throw 'Frame test timed out'}
 if($test.ExitCode -ne 0 -or @(Get-ChildItem "$dir\*.png").Count -ne 10){throw 'Win32 frame verification failed'}
}finally{if(!$fixture.HasExited){$fixture.Kill();$fixture.WaitForExit()}}
