function Select-RefoumServerFolder([string]$ServerFolder) {
 if($ServerFolder){return (Resolve-Path -LiteralPath $ServerFolder -ErrorAction Stop).ProviderPath}
 Add-Type -AssemblyName System.Windows.Forms
 $saved=$null;$profile=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated\OneClick\server-profile.json'
 if(Test-Path -LiteralPath $profile -PathType Leaf){$saved=(Get-Content -LiteralPath $profile -Raw -Encoding UTF8|ConvertFrom-Json).folder}
 $picker=New-Object System.Windows.Forms.FolderBrowserDialog
 try {
  $picker.Description='RE:FOUM FLOW - 기존 서버 폴더 선택 (package.json 및 .env가 있는 폴더)'
  $picker.ShowNewFolderButton=$false
  if($saved -and (Test-Path -LiteralPath $saved -PathType Container)){$picker.SelectedPath=$saved}
  if($picker.ShowDialog() -ne [Windows.Forms.DialogResult]::OK){return $null}
  return (Resolve-Path -LiteralPath $picker.SelectedPath -ErrorAction Stop).ProviderPath
 }finally{$picker.Dispose()}
}
