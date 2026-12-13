"""Carry the full Windows matrix through v163, keeping approved digests immutable."""
from pathlib import Path
import runpy
runpy.run_path('validation163/gen_ci.py')
here=Path('validation164')
def one(s,a,b):
 assert s.count(a)==1,(a,s.count(a))
 return s.replace(a,b)
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py']:
 s=(Path('validation163')/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'163',key+'164')
 if name=='functional.py':
  s=s.replace('releases/v1.9.162','releases/v1.9.163')
  s=one(s,"log=out/'server-web-regression.txt'","subprocess.run(['node',str(root/'validation164/routes.cjs'),str(target)],check=True)\nsubprocess.run(['node',str(root/'validation164/roundtrip.cjs'),str(target)],check=True)\nlog=out/'server-web-regression.txt'")
 if name=='test.ps1':
  s=one(s,'validation164/prepare.py releases/v1.9.162','validation164/prepare.py releases/v1.9.163')
  a=s.index(' $prior162=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('162','163').replace('prior161 $prior163','prior162 $prior163')+s[b:]
  s=one(s,"@('162',$build162)))","@('162',$build162),@('163',$build163)))")
  s=s.replace('$build161,$build162,$stage','$build161,$build162,$build163,$stage').replace('$build161,$build162)){','$build161,$build162,$build163)){')
  s=one(s,' python validation164/ui_smoke.py',""" node validation164/routes.cjs $browserRuntime
 if($LASTEXITCODE -ne 0){throw 'Department and exact sender routes failed'}
 node validation164/roundtrip.cjs $browserRuntime
 if($LASTEXITCODE -ne 0){throw 'Mixed user roundtrip failed'}
 python validation164/ui_smoke.py""")
 if name=='cycle.cjs':
  s=s.replace('160,161,162]','160,161,162,163]')
  s=one(s,"162:'59ba","163:'398509dc55b4d4942388af29696bbc4ddc2ab55158649cba8afdddfd8704a919',162:'59ba")
 if name=='promote.py':s=one(s,'160,161,162]','160,161,162,163]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))
