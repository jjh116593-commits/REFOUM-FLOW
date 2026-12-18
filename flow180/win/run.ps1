param([ValidateSet('apply','check','app-rollback','server-rollback','app-only')][string]$Mode='check')
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$base=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'REFOUM-Flow-Integrated'
$native=Join-Path $PSScriptRoot 'SIGNAL-180.exe'
$server=Join-Path $PSScriptRoot 'server\update.ps1'
function Check-File($path,$sha){
    if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $sha){throw '업데이트 파일이 손상되었습니다. ZIP을 다시 풀어 주세요.'}
}
try{
    $hasApp=Test-Path -LiteralPath "$base\App\REFOUM-Flow-Unified.exe" -PathType Leaf
    $roleFile="$base\App\role.txt"
    $profile=Test-Path -LiteralPath "$base\OneClick\server-profile.json" -PathType Leaf
    $role=if(Test-Path -LiteralPath $roleFile){(Get-Content -LiteralPath $roleFile -Raw -Encoding UTF8).Trim()}else{''}
    $staff=$role -eq 'staff' -or (Test-Path -LiteralPath "$base\App\reception-profile.txt")
    $onlyApp=$Mode -eq 'app-only' -or $Mode -eq 'app-rollback'
    if(!$hasApp -and ($staff -or $onlyApp)){throw '앱을 설치한 Windows 계정에서 실행하세요.'}
    if($hasApp -and !$staff -and !$onlyApp -and !$profile -and $role -ne 'server'){throw '설치 역할을 확인할 수 없습니다. 앱만 수정하려면 05_SIGNAL_ONLY.cmd를 사용하세요.'}
    if($staff -and $Mode -eq 'server-rollback'){throw '직원용 PC에는 복원할 서버가 없습니다.'}
    if($hasApp){ Check-File $native 'EXE_SHA' }
    if(!$staff -and !$onlyApp){
        Check-File $server 'PS_SHA'
        Write-Host '서버 PC · FLOW 1.8.0'
        $op=if($Mode -eq 'server-rollback'){'rollback'}else{$Mode}
        & "$PSHOME\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File $server -Mode $op
        if($LASTEXITCODE -ne 0){throw '서버 작업 중단 · 위 안내를 확인하세요. Windows 앱은 변경되지 않았습니다.'}
        if($Mode -eq 'server-rollback'){exit 0}
    }
    if($hasApp){
        Write-Host 'Windows 앱 · SIGNAL'
        $opts=@('--no-pause')
        if($Mode -eq 'app-rollback'){$opts+='--rollback'}
        if($Mode -eq 'check'){$opts+='--check'}
        & $native @opts
        if($LASTEXITCODE -ne 0){throw 'Windows 앱 작업 중단 · 서버 작업이 완료됐다면 서버 파일은 유지됩니다. 앱 수정만 다시 할 때는 05_SIGNAL_ONLY.cmd를 사용하세요.'}
    }
    Write-Host '작업 완료'
    exit 0
}catch{Write-Host $_.Exception.Message -ForegroundColor Red;exit 1}
