param([ValidateSet('Check','Apply','Verify','Rollback','Diagnose')][string]$Mode='Check')
$ErrorActionPreference='Stop'
try {
 . (Join-Path $PSScriptRoot 'SELECT_SERVER.ps1')
 $folder=Select-RefoumServerFolder
 if(!$folder){Write-Host '취소했습니다. 운영 파일을 변경하지 않았습니다.';exit 2}
 Write-Host ('선택한 서버: '+$folder)
 Write-Host 'RE:FOUM FLOW v1.9.149 · 호환성 및 배포 승인 검사'
 $profilePath=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated\OneClick\server-profile.json'
 $integrated=$false
 if(Test-Path -LiteralPath $profilePath){
  $profile=Get-Content -LiteralPath $profilePath -Raw -Encoding UTF8|ConvertFrom-Json
  $registered=(Resolve-Path -LiteralPath $profile.folder).ProviderPath
  if(![String]::Equals($registered,$folder,[StringComparison]::OrdinalIgnoreCase)){throw '선택한 폴더가 등록된 원클릭 서버와 다릅니다. 자동으로 다른 폴더를 패치하지 않았습니다.'}
  $integrated=$true
 }
 if($Mode -eq 'Diagnose'){& (Join-Path $PSScriptRoot 'COMPATIBILITY_REPORT.ps1') -ServerFolder $folder;exit $LASTEXITCODE}
 if($Mode -eq 'Verify'){& (Join-Path $PSScriptRoot 'SERVER_PATCH.ps1') -Mode verify -ServerFolder $folder;exit $LASTEXITCODE}
 if($integrated){
  $logDir=Join-Path $PSScriptRoot 'reports';New-Item -ItemType Directory -Path $logDir -Force|Out-Null
  $log=Join-Path $logDir ('installer-'+$Mode+'-'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfff')+'.txt')
  Start-Transcript -LiteralPath $log -Force|Out-Null
  try{& powershell.exe -NoProfile -STA -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'INTEGRATED_R10.ps1') -Mode $Mode -ServerFolder $folder;$code=$LASTEXITCODE}finally{Stop-Transcript|Out-Null}
  if($code -ne 0){Write-Host ('설치 단계별 오류 기록: '+$log) -ForegroundColor Yellow;& (Join-Path $PSScriptRoot 'COMPATIBILITY_REPORT.ps1') -ServerFolder $folder};exit $code
 }
 Write-Host '등록된 통합앱이 없는 서버입니다. 웹 서버만 검사/적용하며 Windows 앱을 교체하지 않습니다.'
 & (Join-Path $PSScriptRoot 'SERVER_PATCH.ps1') -Mode ($Mode.ToLowerInvariant()) -ServerFolder $folder
 exit $LASTEXITCODE
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
