param([ValidateSet('apply','rollback','check')][string]$Mode='check')
$ErrorActionPreference='Stop'
[Console]::OutputEncoding=New-Object System.Text.UTF8Encoding($false)
$held=New-Object 'System.Collections.Generic.List[System.Threading.Mutex]'
function Enter-FlowMutex([string]$Name,[string]$Warning){
    $guard=New-Object System.Threading.Mutex($false,$Name)
    try{$ok=$guard.WaitOne(0)}catch [System.Threading.AbandonedMutexException]{$ok=$true}
    if(!$ok){$guard.Dispose();throw $Warning}
    $held.Add($guard)
}
$result=1
try {
    Write-Host 'RE:FOUM FLOW 1.8.0 · 서버용 패치'
    $base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
    $profileFile=Join-Path $base 'OneClick\server-profile.json'
    $roleFile=Join-Path $base 'App\role.txt'
    if((Test-Path -LiteralPath $roleFile) -and (Get-Content -LiteralPath $roleFile -Raw -Encoding UTF8).Trim() -eq 'staff'){throw '직원용 PC에는 설치할 필요가 없습니다. 서버용 PC에서 실행하세요.'}
    $folder=$null
    $helper=Join-Path $PSScriptRoot 'install.cjs'
    if((Get-FileHash -LiteralPath $helper -Algorithm SHA256).Hash -ne 'INSTALL_HASH'){throw '패치 파일을 다시 받아 압축을 풀어 주세요.'}
    $runtimeFile=Join-Path $base 'node-runtime.txt'
    $node=$null
    if(Test-Path -LiteralPath $runtimeFile -PathType Leaf){
        $candidate=(Get-Content -LiteralPath $runtimeFile -Raw -Encoding UTF8).Trim()
        if(Test-Path -LiteralPath $candidate -PathType Leaf){$node=$candidate}
    }
    if(!$node){$node=(Get-Command node.exe -ErrorAction SilentlyContinue).Source}
    if(!$node){throw 'FLOW 서버용 PC에서 실행하세요. 설치된 Node.js를 찾을 수 없습니다.'}
    if(Test-Path -LiteralPath $profileFile -PathType Leaf){
        $folder=(Get-Content -LiteralPath $profileFile -Raw -Encoding UTF8 | ConvertFrom-Json).folder
        if(!$folder -or !(Test-Path -LiteralPath $folder -PathType Container)){throw '통합 앱에 등록된 기존 서버 폴더를 확인하세요.'}
    }else{
        Add-Type -AssemblyName System.Windows.Forms
        $picker=New-Object System.Windows.Forms.FolderBrowserDialog
        try{
            $picker.Description='서버 PC에서 기존 FLOW 서버 폴더를 선택하세요 (.env와 package.json이 있는 곳)'
            $picker.ShowNewFolderButton=$false
            if($picker.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK){throw '폴더 선택 취소'}
            $folder=$picker.SelectedPath
        }finally{$picker.Dispose()}
    }
    $arguments=@($helper,$Mode,$folder)
    if((Test-Path -LiteralPath $profileFile) -or (Test-Path -LiteralPath (Join-Path $base 'App\server-start.cjs'))){$arguments+=$base}
    if($Mode -ne 'check'){
        Enter-FlowMutex 'Local\REFOUM_OneClick_StartAll' '기존 시작 또는 업데이트가 끝난 후 다시 실행하세요.'
        Enter-FlowMutex 'Local\REFOUMReceiver_010' '서버 PC 트레이의 RE:FOUM 아이콘을 우클릭하고 완전 종료한 후 다시 실행하세요.'
    }
    & $node @arguments
    $result=$LASTEXITCODE
    if($result -eq 0 -and $Mode -ne 'check'){
        Write-Host '기존 방식으로 서버를 시작한 뒤 모든 PC에서 앱을 완전 종료하고 다시 열어 주세요. 웹은 Ctrl+F5로 새로고침하세요.'
    }
}catch{
    Write-Host $_.Exception.Message -ForegroundColor Red
}finally{
    foreach($guard in $held){$guard.ReleaseMutex();$guard.Dispose()}
}
exit $result
