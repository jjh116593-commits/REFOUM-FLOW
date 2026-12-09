param([switch]$Tray,[switch]$ResetConnection)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$state=Join-Path $base 'OneClick'
$profileFile=Join-Path $state 'server-profile.json'
$secretFile=Join-Path $state 'unlock.dpapi'
$mutex=New-Object System.Threading.Mutex($false,'Local\REFOUM_OneClick_StartAll')
$held=$false
function Invoke-Controller([string]$Mode,[string]$Folder,$Packet){
 $node=$null;$runtimeFile=Join-Path $base 'node-runtime.txt'
 if(Test-Path -LiteralPath $runtimeFile){$candidate=(Get-Content -LiteralPath $runtimeFile -Raw -Encoding UTF8).Trim();if(Test-Path -LiteralPath $candidate){$node=$candidate}}
 if(!$node){$node=(Get-Command node.exe -ErrorAction SilentlyContinue).Source}
 if(!$node){throw 'Node.js 실행 환경을 찾지 못했습니다. 전체 설치를 다시 실행하세요.'}
 $helper=Join-Path $app 'server-start.cjs'
 if(!(Test-Path -LiteralPath $helper)){throw '원클릭 실행 파일이 설치되지 않았습니다. 새 통합본 설치를 실행하세요.'}
 $info=New-Object System.Diagnostics.ProcessStartInfo
 $info.FileName=$node
 if($Mode -eq 'inspect'){$info.Arguments='"'+$helper+'" inspect "'+$Folder+'"'}else{$info.Arguments='"'+$helper+'" start'}
 $info.UseShellExecute=$false;$info.CreateNoWindow=$true;$info.RedirectStandardInput=$true;$info.RedirectStandardOutput=$true;$info.RedirectStandardError=$true
 $info.StandardOutputEncoding=[Text.Encoding]::UTF8;$info.StandardErrorEncoding=[Text.Encoding]::UTF8
 $process=New-Object System.Diagnostics.Process;$process.StartInfo=$info
 try{
  [void]$process.Start()
  if($Packet){$bytes=[Text.Encoding]::UTF8.GetBytes(($Packet|ConvertTo-Json -Depth 8 -Compress));$process.StandardInput.WriteLine([Convert]::ToBase64String($bytes));[Array]::Clear($bytes,0,$bytes.Length)}
  $process.StandardInput.Close()
  $output=$process.StandardOutput.ReadToEnd();$errorText=$process.StandardError.ReadToEnd();$process.WaitForExit()
  try{$result=$output|ConvertFrom-Json}catch{throw '서버 확인 도구의 응답을 읽지 못했습니다. Node.js 버전과 설치 폴더를 확인하세요.'}
  if(!$result.ok){throw $result.error}
  if($process.ExitCode -ne 0){throw '서버 실행 확인에 실패했습니다.'}
  return $result
 }finally{$process.Dispose()}
}
function Ask-Unlock {
 $dialog=New-Object System.Windows.Forms.Form;$dialog.Text='REFOUM · 최초 원클릭 시작 설정';$dialog.Width=500;$dialog.Height=240;$dialog.StartPosition='CenterScreen';$dialog.FormBorderStyle='FixedDialog';$dialog.MaximizeBox=$false;$dialog.MinimizeBox=$false;$dialog.TopMost=$true
 $label=New-Object System.Windows.Forms.Label;$label.Text="기존 Flow 서버의 관리자 비밀번호를 입력하세요.`r`n이 Windows 계정으로 암호화해 보관하고 다음부터 자동으로 시작합니다.";$label.SetBounds(18,20,450,55)
 $password=New-Object System.Windows.Forms.TextBox;$password.UseSystemPasswordChar=$true;$password.SetBounds(20,82,440,30)
 $ok=New-Object System.Windows.Forms.Button;$ok.Text='기존 서버 시작';$ok.SetBounds(225,135,125,36);$ok.DialogResult=[Windows.Forms.DialogResult]::OK
 $cancel=New-Object System.Windows.Forms.Button;$cancel.Text='취소';$cancel.SetBounds(360,135,100,36);$cancel.DialogResult=[Windows.Forms.DialogResult]::Cancel
 $dialog.Controls.AddRange(@($label,$password,$ok,$cancel));$dialog.AcceptButton=$ok;$dialog.CancelButton=$cancel
 try{if($dialog.ShowDialog() -ne 'OK'){throw '서버 시작을 취소했습니다.'};if(!$password.Text){throw '관리자 비밀번호를 입력하세요.'};return ConvertTo-SecureString -String $password.Text -AsPlainText -Force}finally{$password.Clear();$dialog.Dispose()}
}
try{
 $held=$mutex.WaitOne(0);if(!$held){exit 0}
 if(!(Test-Path -LiteralPath (Join-Path $app 'REFOUM-Flow-Unified.exe'))){throw '통합 앱 설치를 먼저 실행하세요.'}
 New-Item -ItemType Directory -Path $state -Force|Out-Null
 if($ResetConnection){foreach($file in @($profileFile,$secretFile)){if(Test-Path -LiteralPath $file){Move-Item -LiteralPath $file -Destination ($file+'.previous-'+[DateTime]::UtcNow.ToString('yyyyMMddHHmmssfff'))}}}
 $role=Join-Path $app 'role.txt'
 if((Test-Path -LiteralPath $role) -and (Get-Content -LiteralPath $role -Raw -Encoding UTF8).Trim() -eq 'staff'){Start-Process -FilePath (Join-Path $app 'REFOUM-Flow-Unified.exe') -WorkingDirectory $app;exit 0}
 $saved=$null
 if(Test-Path -LiteralPath $profileFile){$saved=Get-Content -LiteralPath $profileFile -Raw -Encoding UTF8|ConvertFrom-Json;$folder=$saved.folder}else{
  $newFolder=Join-Path $base 'new-server-folder.txt'
  if(Test-Path -LiteralPath $newFolder){$folder=(Get-Content -LiteralPath $newFolder -Raw -Encoding UTF8).Trim()}else{
   $picker=New-Object System.Windows.Forms.FolderBrowserDialog;$picker.Description='기존 자료가 있는 Flow 1.9.132 서버 폴더를 선택하세요. 압축을 푼 패키지 폴더는 선택하지 마세요.'
   try{if($picker.ShowDialog() -ne 'OK'){exit 0};$folder=$picker.SelectedPath}finally{$picker.Dispose()}
  }
 }
 $inspection=Invoke-Controller 'inspect' $folder $null;$profile=$inspection.profile
 if($saved){foreach($key in @('folder','dataDir','accountsFile','vaultId')){if($saved.$key -ne $profile.$key){throw '이전에 연결한 자료 위치 또는 계정 저장소가 달라 중단했습니다. 기존 자료를 변경하지 않았습니다.'}}}
 $secure=$null;$plain=$null;$pointer=[IntPtr]::Zero
 try{
  if(!$profile.running){
   if(Test-Path -LiteralPath $secretFile){try{$encoded=(Get-Content -LiteralPath $secretFile -Raw -Encoding UTF8).Trim();$secure=ConvertTo-SecureString -String $encoded}catch{$secure=$null}}
   if(!$secure){$secure=Ask-Unlock}
   $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure);$plain=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  }
  $packet=@{folder=$profile.folder;expected=$profile;stateDir=$state;password=$plain}
  $started=Invoke-Controller 'start' $profile.folder $packet
  if($started.restartRequired){throw '디자인 파일은 적용됐지만 현재 Flow 서버가 이전 화면을 메모리에 보관하고 있습니다. 저장 중인 작업을 마친 뒤 기존 서버를 정상 종료하고 이 버튼을 다시 실행하세요. 서버를 강제로 종료하지 않았습니다.'}
  if($secure){($secure|ConvertFrom-SecureString)|Set-Content -LiteralPath $secretFile -Encoding UTF8}
  $started.profile|ConvertTo-Json -Depth 6|Set-Content -LiteralPath $profileFile -Encoding UTF8
 }finally{if($pointer -ne [IntPtr]::Zero){[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)};$plain=$null;if($packet){$packet.password=$null};if($secure){$secure.Dispose()}}
 if($Tray){Start-Process -FilePath (Join-Path $app 'REFOUM-Flow-Unified.exe') -WorkingDirectory $app -ArgumentList '--tray'}else{Start-Process -FilePath (Join-Path $app 'REFOUM-Flow-Unified.exe') -WorkingDirectory $app}
}catch{
 if($_.Exception.Message -like '*관리자 비밀번호*' -and (Test-Path -LiteralPath $secretFile)){Remove-Item -LiteralPath $secretFile -ErrorAction SilentlyContinue}
 [Windows.Forms.MessageBox]::Show($_.Exception.Message+"`r`n`r`n기존 환자 자료·계정은 새로 만들거나 초기화하지 않았습니다.",'REFOUM 원클릭 시작',[Windows.Forms.MessageBoxButtons]::OK,[Windows.Forms.MessageBoxIcon]::Error)|Out-Null
}finally{if($held){$mutex.ReleaseMutex()};$mutex.Dispose()}
