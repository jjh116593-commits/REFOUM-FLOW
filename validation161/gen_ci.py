"""Carry the v160 acceptance matrix forward and require native reconnect evidence."""
from pathlib import Path
import runpy
root=Path.cwd();out=root/'validation161'
runpy.run_path(str(root/'validation160/gen_ci.py'))

def one(s,k,v):
 assert s.count(k)==1,(k[:120],s.count(k))
 return s.replace(k,v)

for name in ('functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py'):
 s=(root/'validation160'/name).read_text(encoding='utf-8-sig')
 s=s.replace('validation160','validation161').replace('reports/v160','reports/v161').replace('candidate160','candidate161').replace('final160','final161').replace('1.9.160','1.9.161')
 if name=='functional.py':
  s=one(s,"str(root/'releases/v1.9.159')","str(root/'releases/v1.9.160')")
  s=one(s,"str(extract/'FLOW_1.9.159/files')","str(extract/'FLOW_1.9.160/files')")
  s=one(s,"str(root/'validation161/check-preflight.cjs')","str(root/'validation161/check-preflight.cjs')")
  s=one(s,"root/'validation161/call-integrity-v160.test.cjs'","root/'validation160/call-integrity-v160.test.cjs'")
  # The exact previous ZIP contains three archived test files. Restore the
  # verified suite versions before the already-pinned fixture patches run.
  s=one(s,"shutil.copytree(payload,target,dirs_exist_ok=True)","""shutil.copytree(payload,target,dirs_exist_ok=True)
for name in ('launcher-integrity-v139.test.cjs','menu-v132.test.cjs','popup-r7.test.cjs'):
    committed=subprocess.check_output(['git','show','ee15a12602182643555338d4923c9cb9f2025073:tests/'+name],cwd=root)
    (target/'tests'/name).write_bytes(committed)
""")
  s=one(s,"for command in","""fixture=target/'tests/launcher-integrity-v139.test.cjs'
a=fixture.read_text(encoding='utf8')
anchor="'1.9.149'].includes"
if anchor in a:
    a=a.replace(anchor,"'1.9.149','1.9.161'].includes",1)
assert "1.9.161" in a
fixture.write_text(a,encoding='utf8')
for command in""")
  s=one(s,"(out/'functional-evidence.json')","subprocess.run(['node',str(root/'validation161/rotating-reply.cjs'),str(target),'1.9.161'],cwd=target,check=True)\n(out/'functional-evidence.json')")
 if name=='test.ps1':
  s=one(s,"python validation161/prepare.py releases/v1.9.159 $extract","python validation161/prepare.py releases/v1.9.160 $extract")
  s=s.replace('validation161/cases.py','validation160/cases.py')
  lines=""" $flow159=Join-Path $extract 'FLOW_1.9.159'
 $staff159=Join-Path $extract 'SIGNAL_1.9.159'
 Expand-Archive -LiteralPath (Resolve-Path 'releases/v1.9.159/REFOUM_FLOW_v1.9.159_Update.zip') -DestinationPath $extract -Force
 Expand-Archive -LiteralPath (Resolve-Path 'releases/v1.9.159/REFOUM_SIGNAL_v1.9.159_Install_Update.zip') -DestinationPath $extract -Force
"""
  s=one(s,' $flow=Join-Path',lines+' $flow=Join-Path')
  a=s.index(' $prior159=');b=s.index(' $prior=Join-Path',a)
  block=s[a:b].replace('159','160').replace('$prior158 $prior160','$prior159 $prior160')
  # Do not rerun direct 160 here; the main matrix below covers it and the final ZIP.
  block=block[:block.index(' $direct160Log')]
  s=s[:b]+block+s[b:]
  s=one(s,"@('158',$build158),@('159',$build159)))","@('158',$build158),@('159',$build159),@('160',$build160)))")
  marker='$build158,$build159,$stage)'
  s=one(s,marker,'$build158,$build159,$build160,$stage)')
  s=one(s,'$build158,$build159)){','$build158,$build159,$build160)){')
  f=s.index(' $connected=Join-Path $stage')
  s=s[:f]+""" $reconnectLog=Join-Path $report 'reply-reconnect-windows.txt'
 foreach($test in @('TransportEofTest','RecoveryPulseTest')){
  $harness=Join-Path $sandbox ($test+'.exe')
  $source=Join-Path $root ('validation161/'+$test+'.cs')
  $inputSource=if($test -eq 'TransportEofTest'){Join-Path $nativeSrc 'ReceiverCore.cs'}else{Join-Path $nativeSrc 'CallRecoveryPulse.cs'}
  & $compiler /nologo /target:exe /platform:x64 /langversion:5 /codepage:65001 ('/out:'+$harness) /r:System.dll /r:System.Core.dll /r:System.Web.Extensions.dll $inputSource $source
  if($LASTEXITCODE -ne 0){throw ('Reconnect harness compile failed: '+$test)}
  $result=@(& $harness)
  $code=$LASTEXITCODE
  $result | Write-Output
  if($code -ne 0){throw ('Reconnect harness failed: '+$test)}
  $result | Add-Content -LiteralPath $reconnectLog -Encoding UTF8
 }
 node (Join-Path $root 'validation161/rotating-reply.cjs') $browserRuntime '1.9.161'
 if($LASTEXITCODE -ne 0){throw 'Candidate reply recovery on three receivers failed'}
"""+s[f:]
 if name=='cycle.cjs':
  s=one(s,'if([156,157,158,159].includes(baseline)){','if([156,157,158,159,160].includes(baseline)){')
  s=one(s,"159:'4c3d800947850de0166e42e0f82f1f8e2907746a355de7f538cd72f2f96cd3c2'","159:'4c3d800947850de0166e42e0f82f1f8e2907746a355de7f538cd72f2f96cd3c2',160:'74b5dbf748a915888481c4be8e48177684595e142229b35c8718ad41637d4f55'")
  s=one(s,'155,156,157,158,159])','155,156,157,158,159,160])')
 if name=='promote.py':
  s=one(s,'155,156,157,158,159]','155,156,157,158,159,160]')
  s=one(s,"checks='functional","reconnect=report/'reply-reconnect-windows.txt'\ntext=reconnect.read_text(encoding='utf-8-sig')\nassert all(('PASS '+v) in text for v in ['native ReceiverApi','recovery monitor'])\nproofs[reconnect.name]=sha(reconnect)\nchecks='functional")
  s=one(s,"call-integrity'.split()","call-integrity reply-reconnect'.split()")
 (out/name).write_text(s,encoding='utf-8-sig' if name.endswith('.ps1') else 'utf-8')
