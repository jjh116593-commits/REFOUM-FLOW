# Run in a separate process so that the previous app is not locked during replacement.
param([Parameter(Mandatory=$true)][string]$Origin)
$ErrorActionPreference='Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $Origin -cne 'https://127.0.0.1:18787') {throw 'Disposable loopback fixture required'}
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
if(Test-Path (Join-Path $base 'UserData')){throw 'Refusing to use existing settings'}
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $base 'App\REFOUM-Flow-Unified.exe'))
$options=New-Object RefoumReceiver.Options
$options.User='fixture-staff'
# v180 SaveOptions stores the canonical origin including the trailing slash.
$options.Server=([Uri]$Origin).AbsoluteUri
$options.Remember=$true
$options.Station='therapy'
$options.Volume=43
$options.Voice=$false
$options.Sound=$false
$options.Privacy=$true
if ([RefoumReceiver.Storage]::Dir -ne (Join-Path $base 'UserData')){throw 'Unexpected user data path'}
[RefoumReceiver.Storage]::Save($options)
[RefoumReceiver.Storage]::SaveCredential(([Uri]$Origin).AbsoluteUri,$options.User,$env:SIGNAL_FIXTURE_PASSWORD)
if(![RefoumReceiver.Storage]::HasCredential()){throw 'Fixture settings not created'}
