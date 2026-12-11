"""Extend the published 162 Windows matrix, not just its final label."""
from pathlib import Path
import json,runpy
runpy.run_path('validation162/gen_ci.py')
old=Path('validation162');out=Path('validation163')
def one(s,a,b):
 assert s.count(a)==1,(a[:100],s.count(a))
 return s.replace(a,b)
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs']:
 s=(old/name).read_text(encoding='utf-8-sig').replace('1.9.162','1.9.163').replace('v162','v163').replace('validation162','validation163').replace('candidate162','candidate163').replace('final162','final163')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.160','releases/v1.9.162',1) if name=='functional.py' else s.replace('python validation163/prepare.py releases/v1.9.160','python validation163/prepare.py releases/v1.9.162')
 if name=='functional.py':
  s=s.replace("root/'validation163/fixtures.py'","root/'validation162/fixtures.py'")
  # Some historical fixtures rebuild the worktree index in place.
  # Browser checks must use the exact distributed HTML, not a later development rebuild.
  s=one(s,"done.check_returncode()", "done.check_returncode()\nshutil.copytree(payload/'public',target/'public',dirs_exist_ok=True)")
  s=one(s,"str(root/'validation158/build.patch'),","")
  # Scope source hash assertions to unchanged engine modules; the actual
  # beta renderer is tested in Chromium and native UI below.
  s=s.replace("str(extract/'FLOW_1.9.160/files')","str(extract/'FLOW_1.9.160/files')")
  s=s.replace("for command in (['npm'","for command in (['npm'")
  s=s.replace("for fixture in (target/'tests').glob('*.test.cjs'):","""for fixture in (target/'tests').glob('*.test.cjs'):
    data=fixture.read_bytes()
    if b'1.9.162' in data: fixture.write_bytes(data.replace(b'1.9.162',b'1.9.163'))
""")
 if name=='test.ps1':
  a=s.index(' $prior161=');b=s.index(' $prior=Join-Path',a)
  block=s[a:b].replace('161','162').replace('prior160 $prior162','prior161 $prior162')
  s=s[:b]+block+s[b:]
  assert '$build162=' in s
  s=s.replace("@('161',$build161)))","@('161',$build161),@('162',$build162)))").replace('$build160,$build161,$stage','$build160,$build161,$build162,$stage').replace('$build160,$build161)){','$build160,$build161,$build162)){')
  needle=" $audioStage=Join-Path"
  before=s.index(needle)
  s=s[:before]+""" $glass=Join-Path $stage 'WindowsNativeGlassSmoke.exe'
 $glassOut=Join-Path $report 'glass';New-Item -ItemType Directory $glassOut -Force|Out-Null
 & $compiler /nologo /target:exe /platform:x64 /langversion:5 /codepage:65001 ('/out:'+$glass) /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll ('/r:'+(Join-Path $stage 'REFOUM-Flow-Unified.exe')) (Join-Path $root 'validation163/WindowsNativeGlassSmoke.cs')
 if($LASTEXITCODE -ne 0){throw 'WinForms appearance smoke harness compilation failed'}
 & $glass $glassOut
 if($LASTEXITCODE -ne 0){Get-Content (Join-Path $glassOut 'glass-smoke.error.txt') -ErrorAction Continue;throw 'WinForms appearance, popup and reply smoke failed'}
 python validation163/ui_smoke.py $browserRuntime (Join-Path $report 'ui-windows.json')
 if($LASTEXITCODE -ne 0){throw 'Windows UI acceptance failed'}
"""+s[before:]
 if name=='cycle.cjs':
  s=one(s,'if([156,157,158,159,160,161].includes(baseline)){','if([156,157,158,159,160,161,162].includes(baseline)){')
  s=one(s,"161:'1104","162:'59ba04e4ad97c01a25ae761e1c3923247ad1e2a605b26a2035e2a09e6988b4c0',161:'1104")
  s=one(s,'155,156,157,158,159,160,161])','155,156,157,158,159,160,161,162])')
  # v162 ZIP is a delta: older verified standalone pages remain in the fixture reconstruction.
 if name=='promote.py':
  s=one(s,'155,156,157,158,159,160,161]','155,156,157,158,159,160,161,162]')
  s=one(s,"checks='functional","""ui=proof('ui-windows.json')
assert ui['defaultOff'] and ui['testedModes']==[False,True] and ui['version']=='1.9.163' and ui['menuChecks']>=16
glass=report/'glass/glass-smoke.txt'
assert glass.read_text(encoding='utf-8-sig').startswith('PASS actual WinForms')
proofs['glass/glass-smoke.txt']=sha(glass)
checks='functional""")
  s=s.replace("reply-reconnect'.split()","reply-reconnect ui-layout glass-opt-in'.split()")
 (out/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))
