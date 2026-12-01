﻿$ErrorActionPreference='Stop'
$repo=Split-Path $PSScriptRoot -Parent
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile((Join-Path $repo 'updates/v1.9.139/INTEGRATED_R10.ps1'),[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'Installer PowerShell parse error'}
$fn=$ast.FindAll({param($n)$n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -eq 'Node-Run'},$true)|Select-Object -First 1
if(!$fn){throw 'Missing Node-Run function'}
. ([ScriptBlock]::Create($fn.Extent.Text))
$root=Join-Path $env:TEMP ('refoum-utf8-'+[Guid]::NewGuid().ToString('N'))
$ServerFolder=Join-Path $root '가상 서버';$base=Join-Path $root '가상 앱'
$script:node9=(Get-Command node.exe -ErrorAction Stop).Source
$oldConsole=[Console]::OutputEncoding;$oldOutput=$OutputEncoding
try{
 New-Item -ItemType Directory -Path $root|Out-Null
 $stub=@'
const op=process.argv[2];
if(op==='fail'){process.stderr.write('한글 오류: 기준본 불일치 · 파일을 변경하지 않았습니다.');process.exitCode=7;}
else process.stdout.write(JSON.stringify({ok:true,text:'한글 성공 · 가상 서버'}));
'@
 [IO.File]::WriteAllText((Join-Path $root 'patch-server.cjs'),$stub,(New-Object Text.UTF8Encoding($false)))
 foreach($cp in @(437,949,65001)){
  [Console]::OutputEncoding=[Text.Encoding]::GetEncoding($cp);$OutputEncoding=[Text.Encoding]::ASCII
  $result=Node-Run 'check'
  if(!$result.ok -or $result.text -ne '한글 성공 · 가상 서버'){throw 'Unicode stdout failed'}
  if([Console]::OutputEncoding.CodePage -ne $cp -or $OutputEncoding.CodePage -ne 20127){throw 'Caller encodings were not restored'}
  $message='';try{Node-Run 'fail'|Out-Null}catch{$message=$_.Exception.Message}
  if($message -notlike '*한글 오류: 기준본 불일치 · 파일을 변경하지 않았습니다.*'){throw ('Unicode stderr failed: '+$message)}
  if([Console]::OutputEncoding.CodePage -ne $cp -or $OutputEncoding.CodePage -ne 20127){throw 'Failure encodings were not restored'}
 }
}finally{
 [Console]::OutputEncoding=$oldConsole;$OutputEncoding=$oldOutput
 if(Test-Path -LiteralPath $root){Remove-Item -LiteralPath $root -Recurse -Force}
}
Write-Host 'PASS: Node-Run Unicode stdout/stderr and exit failure across CP437, CP949, UTF-8; no operating app changed.'

# The nonzero child exit is an asserted failure fixture, not this test's result.
exit 0
