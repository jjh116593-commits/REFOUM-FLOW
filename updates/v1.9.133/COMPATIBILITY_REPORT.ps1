param([string]$ServerFolder)
$ErrorActionPreference='Stop'
try {
 $base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
 $saved=$null
 $profile=Join-Path $base 'OneClick\server-profile.json'
 if(Test-Path -LiteralPath $profile){$saved=(Get-Content -LiteralPath $profile -Raw -Encoding UTF8 | ConvertFrom-Json).folder}
 if(!$ServerFolder){
  Add-Type -AssemblyName System.Windows.Forms
  $dialog=New-Object System.Windows.Forms.FolderBrowserDialog
  try{
   $dialog.Description='실제로 사용하는 FLOW 서버 폴더 선택 (진단만 저장합니다)'
   $dialog.ShowNewFolderButton=$false
   if($saved -and (Test-Path -LiteralPath $saved)){$dialog.SelectedPath=$saved}
   if($dialog.ShowDialog() -ne [Windows.Forms.DialogResult]::OK){exit 2}
   $ServerFolder=$dialog.SelectedPath
  }finally{$dialog.Dispose()}
 }
 $runtime=Join-Path $base 'node-runtime.txt';$node=$null
 if(Test-Path -LiteralPath $runtime){$candidate=(Get-Content -LiteralPath $runtime -Raw).Trim();if(Test-Path -LiteralPath $candidate -PathType Leaf){$node=$candidate}}
 if(!$node){$node=(Get-Command node.exe -ErrorAction Stop).Source}
 $arguments=@((Join-Path $PSScriptRoot 'diagnose.cjs'),$ServerFolder)
 if(Test-Path -LiteralPath $profile){$arguments+=$base}
 & $node @arguments
 if($LASTEXITCODE -ne 0){throw '진단 도구 실행 실패'}
 Write-Host 'reports 폴더에 진단을 저장했습니다. 서버·DB·앱은 변경하지 않았습니다.'
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
