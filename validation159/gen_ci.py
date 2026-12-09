"""Build upon the last passing Windows matrix without weakening the release gate."""
from pathlib import Path
import re, runpy

root=Path.cwd()
out=root/'validation159'
mixed=root/'tests/windows-mixed-v149.cs'
exact=mixed.read_bytes()
try:
 runpy.run_path(str(root/'validation158/gen_ci.py'))
 generated=mixed.read_bytes()
 if generated.count(b'catch(System.IO.IOException ex)') != 1:
  raise ValueError('Mixed Windows fixture rewrite is not exact')
finally:
 mixed.write_bytes(exact)
mixed.write_bytes(generated)
def replace(s,old,new,n=1):
 assert s.count(old)==n,(old[:120],s.count(old),n)
 return s.replace(old,new)
for name in ('functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py'):
 s=(root/'validation158'/name).read_text(encoding='utf-8-sig')
 s=s.replace('validation158','validation159').replace('reports/v158','reports/v159').replace('candidate158','candidate159').replace('final158','final159').replace('1.9.158','1.9.159')
 if name in ('functional.py','test.ps1'):
  s=s.replace('releases/v1.9.157','releases/v1.9.158')
  s=s.replace(root.as_posix()+'/','')
 if name=='functional.py':
  s=replace(s,"str(root/'validation159/build.patch'),str(root/'validation159/form-fixture.patch')","str(root/'validation158/build.patch'),str(root/'validation158/form-fixture.patch'),str(root/'validation159/fixture.patch')")
  s=replace(s,"shutil.copyfile(root/'validation159/dock-call-receipt-v158.test.cjs'","shutil.copyfile(root/'validation158/dock-call-receipt-v158.test.cjs'")
  s=replace(s,"str(extract/'FLOW_1.9.157/files')","str(extract/'FLOW_1.9.158/files')")
  s=replace(s,"['npm','ci','--ignore-scripts','--no-audit','--no-fund']","['npm','ci','--prefer-offline','--ignore-scripts','--no-audit','--no-fund']")
  s=replace(s,"patch=root/'validation151/functional-fixtures.patch'","patch=root/'validation151/functional-fixtures.patch'")
 if name=='test.ps1':
  # Preserve v157 binaries as their own baseline, then add the exact v158 ZIPs.
  token=" $flow=Join-Path"
  sources=""" $flow157Archive=Resolve-Path 'releases/v1.9.157/REFOUM_FLOW_v1.9.157_Update.zip'
 $staff157Archive=Resolve-Path 'releases/v1.9.157/REFOUM_SIGNAL_v1.9.157_Install_Update.zip'
 if((Get-FileHash -LiteralPath $flow157Archive).Hash.ToLowerInvariant() -ne '4b9617afed0939fce441f5eaf5c1c207bc45b52ee34c052ce1a4415ef0c3861e'){throw 'Published v157 FLOW archive SHA-256 mismatch'}
 if((Get-FileHash -LiteralPath $staff157Archive).Hash.ToLowerInvariant() -ne '00d1f3eedcad0f7ac3b5910ae45be7e1c83e9a6ed9c1accb0b5378176cabb2a8'){throw 'Published v157 SIGNAL archive SHA-256 mismatch'}
 Expand-Archive -LiteralPath $flow157Archive -DestinationPath $extract -Force
 Expand-Archive -LiteralPath $staff157Archive -DestinationPath $extract -Force
"""
  s=replace(s,token,sources+token)
  before=s.index(' $prior157=')
  stop=s.index(' $prior=Join-Path',before)
  old_direct=s[before:stop]
  new_direct=re.sub('157','158',old_direct).replace('$prior156 $prior158','$prior157 $prior158')
  new_direct=replace(new_direct," $env:REFOUM_V158_SOURCE=", " if($LASTEXITCODE -ne 0){throw 'Previous 158 installed build failed'}\n $env:REFOUM_V158_SOURCE=")
  s=s[:stop]+new_direct+s[stop:]
  s=replace(s,"@('157',$build157)))","@('157',$build157),@('158',$build158)))")
  s=replace(s,'$build156,$build157,$stage)','$build156,$build157,$build158,$stage)')
  s=replace(s,'$build156,$build157)){','$build156,$build157,$build158)){')
  s=replace(s,"Windows direct update, launch and rollback from v1.9.157' --test-reporter=spec \"--test-reporter-destination=$cycleLog","Windows direct update, launch and rollback from v1.9.157|Windows direct update, launch and rollback from v1.9.158' --test-reporter=spec \"--test-reporter-destination=$cycleLog")
  anchor=" Get-Content -LiteralPath $guiLog -Encoding UTF8 | Add-Content"
  s=replace(s,anchor," Get-Content -LiteralPath $direct158Log -Encoding UTF8 | Add-Content -LiteralPath $cycleLog -Encoding UTF8\n"+anchor)
  s=s.replace('validation159/native-audio.py','validation158/native-audio.py').replace('validation159/WindowsAudioDispatchProbe.cs','validation158/WindowsAudioDispatchProbe.cs')
  # GitHub Windows and Linux independently run the six real browser paths.
  token=" $compiler=Join-Path $env:WINDIR"
  pos=s.index(token)
  s=s[:pos]+""" $browserEvidence=Join-Path $report 'web-call-audio-windows.txt'
 $browserRuntime=Join-Path $sandbox 'browser-runtime159'
 git worktree add --detach $browserRuntime ee15a12602182643555338d4923c9cb9f2025073
 if($LASTEXITCODE -ne 0){throw 'Browser test source snapshot could not be restored'}
 Copy-Item (Join-Path $flow 'files/*') $browserRuntime -Recurse -Force
 $env:REFOUM_RUNTIME=$browserRuntime
 $env:NODE_PATH=Join-Path $root 'node_modules'
 foreach($case in @('gesture','lease','signal','muted','same-station','dismissed')){
  $browserOutput=@(python validation159/browser.py $env:REFOUM_RUNTIME $case)
  $browserExit=$LASTEXITCODE
  $browserOutput | Write-Output
  if($browserExit -ne 0){throw ('Windows Chromium web call audio failed: '+$case)}
  $browserOutput | Add-Content -LiteralPath $browserEvidence -Encoding UTF8
 }
 python validation159/promote.py --check-web-evidence $browserEvidence
 if($LASTEXITCODE -ne 0){throw 'Windows browser evidence is not readable or complete'}
 Remove-Item Env:REFOUM_RUNTIME
 """+s[pos:]
 if name=='cycle.cjs':
  s=replace(s,'if(baseline===156||baseline===157){','if([156,157,158].includes(baseline)){')
  exact="(baseline===156?'d85fa0bfbd46f5f35d0a0cb411015ccd079a619afbc3742bc5c48c4df951b265':'3d3880190ba055eeede029b53f5a541b284e1b8e06c39ad7cf34b0221dddb8fa')"
  s=replace(s,exact,"({156:'d85fa0bfbd46f5f35d0a0cb411015ccd079a619afbc3742bc5c48c4df951b265',157:'3d3880190ba055eeede029b53f5a541b284e1b8e06c39ad7cf34b0221dddb8fa',158:'2fafb6578d786b82f7c10608c18cf4a060b55edd88c137a0b29af960b296e622'}[baseline])")
 if name in ('cycle.cjs','promote.py'):
  s=replace(s,'155,156,157]','155,156,157,158]')
 if name=='promote.py':
  token="extracted,report,out="
  early="""def check_web_evidence(path):
    # Windows PowerShell 5.1 defaults to UTF-16LE for redirection and Tee-Object.
    # The writer uses explicit UTF-8. Fail early unless the release reader sees all six cases.
    raw=path.read_bytes()
    text=raw.decode('utf-8-sig')
    labels=['pending call bell once','other-station web SIGNAL','web SIGNAL restores',
            'explicit browser mute','same-station tabs dispatch','dismissed call does not play']
    for label in labels:
        assert any(line.startswith('PASS '+label) for line in text.splitlines()),label
    return hashlib.sha256(raw).hexdigest()

if sys.argv[1:2]==['--check-web-evidence']:
    print('PASS Windows browser evidence is UTF-8 and has all six checks: '+check_web_evidence(Path(sys.argv[2])))
    raise SystemExit(0)

"""
  s=replace(s,token,early+token)
  token="checks='functional"
  s=replace(s,token,"proofs['web-call-audio-windows.txt']=check_web_evidence(report/'web-call-audio-windows.txt')\n"+token)
  s=replace(s,"dock-bidirectional dock-audio-dispatch'.split()","dock-bidirectional dock-audio-dispatch web-call-audio'.split()")
 (out/name).write_text(s,encoding='utf-8-sig' if name.endswith('.ps1') else 'utf-8')
q=(root/'validation158/check-preflight.cjs').read_text()
q=q.replace('flow158-v157','flow159-v158').replace("'1.9.157'","'1.9.158'").replace('exact v1.9.157','exact v1.9.158')
(out/'check-preflight.cjs').write_text(q)
