"""Reuse the published installer matrix and add upgrade/rollback from approved 166."""
from pathlib import Path
import runpy
runpy.run_path('validation166/gen_ci.py')
here=Path('validation167')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation166'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'166',key+'167')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.165','releases/v1.9.166')
 if name=='test.ps1':
  a=s.index(' $prior165=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('165','166').replace('prior164 $prior166','prior165 $prior166')+s[b:]
  s=s.replace("@('165',$build165)))","@('165',$build165),@('166',$build166)))")
  s=s.replace('$build164,$build165,$stage','$build164,$build165,$build166,$stage').replace('$build164,$build165)){','$build164,$build165,$build166)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165]','161,162,163,164,165,166]')
  s=s.replace("165:'435a3675","166:'6759c32ea4feac67c194b745e41e0fc7b17ff67d4b3186df188bd4885c025d76',165:'435a3675")
 if name=='promote.py':s=s.replace('161,162,163,164,165]','161,162,163,164,165,166]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))

