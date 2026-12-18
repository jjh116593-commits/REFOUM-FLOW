$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted') {
    throw 'Run this integration fixture on a disposable GitHub-hosted Windows runner.'
}
$here = $PSScriptRoot
$stage = Join-Path $env:RUNNER_TEMP 'signal-hotfix-173'
python "$here\prepare.py" $stage
if ($LASTEXITCODE) { throw 'Could not materialize exact release' }
$stock = Join-Path $stage 'SIGNAL_1.9.173'
$new = Join-Path $stage 'candidate'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$env:LOCALAPPDATA = Join-Path $stage 'test-user'
New-Item -ItemType Directory $env:LOCALAPPDATA | Out-Null
foreach ($build in 'original','original-reception','standard','reception') {
    $source = if ($build.StartsWith('original')) { $stock } else { $new }
    $out = Join-Path $stage $build
    $argsBuild = @('-Mode','BuildIntegrated','-BuildOutput',$out)
    if ($build.EndsWith('reception')) { $argsBuild += '-ReceptionBuild' }
    & powershell.exe -NoProfile -File "$source\STAFF_FIX67_QUICK_WORK.ps1" @argsBuild
    if ($LASTEXITCODE) { throw "Build failed for $build" }
    if (!$build.EndsWith('reception')) {
        Write-Host ('Compiling '+(Resolve-Path "$here\ConnectionTest.cs"))
        & $csc /nologo /target:exe /platform:x64 /langversion:5 /codepage:65001 "/out:$out\ConnectionTest.exe" /reference:System.dll /reference:System.Core.dll /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.Web.Extensions.dll "/reference:$out\REFOUM-Flow-Unified.exe" "$here\ConnectionTest.cs"
        if ($LASTEXITCODE) { throw 'Test harness compilation failed' }
    }
}
$cert = "$stage\fixture-cert.pem"
$key = "$stage\fixture-key.pem"
& openssl req -x509 -newkey rsa:2048 -nodes -keyout $key -out $cert -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1' -addext 'basicConstraints=critical,CA:FALSE' -addext 'extendedKeyUsage=serverAuth'
if ($LASTEXITCODE) { throw 'Fixture certificate generation failed' }
$der = "$stage\fixture.cer"
& openssl x509 -in $cert -outform DER -out $der
if ($LASTEXITCODE) { throw 'Fixture certificate conversion failed' }
# The current-user root store displays a consent dialog on unattended Windows.
# Only the disposable runner trusts this short-lived self-signed localhost leaf.
Write-Host 'Trusting the isolated fixture certificate on the hosted runner'
$trusted = Import-Certificate -FilePath $der -CertStoreLocation Cert:\LocalMachine\Root -Confirm:$false
$proc = $null
try {
    $port = 18787
    $uri = "https://127.0.0.1:$port"
    $env:SIGNAL_FIXTURE_PASSWORD = [Guid]::NewGuid().ToString('N')
    $arguments = @((Join-Path $here 'server-fixture.cjs'),"$stage\runtime","$stage\data",$port,$cert,$key)
    $quoted = ($arguments | ForEach-Object { '"'+$_+'"' }) -join ' '
    Write-Host 'Starting the isolated synthetic HTTPS server'
    $proc = Start-Process node -ArgumentList $quoted -PassThru -RedirectStandardOutput "$stage\server.out" -RedirectStandardError "$stage\server.err"
    $ready = $false
    $lastError = ''
    for ($i=0; $i -lt 50; $i++) {
        if ($proc.HasExited) { throw (Get-Content "$stage\server.err" -Raw) }
        try {
            $config=Invoke-RestMethod "$uri/api/config" -TimeoutSec 2 -UseBasicParsing
            if ($config.version -eq '1.9.173') { $ready=$true; break }
            $lastError="Unexpected version $($config.version)"
        } catch { $lastError=$_.Exception.Message }
        Start-Sleep -Milliseconds 300
    }
    if (!$ready) {
        Get-Content "$stage\server.out","$stage\server.err"
        throw "Synthetic HTTPS server did not start: $lastError"
    }
    $failedModes=@()
    foreach ($mode in 'original','patched-server','patched-staff') {
        $out = if ($mode -eq 'original') { "$stage\original" } else { "$stage\standard" }
        $role = if ($mode -eq 'patched-staff') { 'staff' } else { 'server' }
        [IO.File]::WriteAllText("$out\role.txt",$role)
        & "$out\ConnectionTest.exe" $mode $uri "$stage\userdata-$mode"
        if ($LASTEXITCODE) {
            Get-Content "$stage\userdata-$mode\startup.log","$stage\server.err" -Tail 25 -ErrorAction SilentlyContinue
            $failedModes+=$mode
        }
    }
    Get-Content "$stage\server.out"
    if ($failedModes.Count) {throw ("Connection regression failed for "+($failedModes -join ', '))}
} finally {
    if ($proc -and !$proc.HasExited) { $proc.Kill(); $proc.WaitForExit() }
    Remove-Item -LiteralPath ("Cert:\LocalMachine\Root\"+$trusted.Thumbprint)
}
