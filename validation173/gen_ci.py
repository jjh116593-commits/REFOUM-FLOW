"""Reuse the published installer matrix and add upgrade/rollback from approved 168."""
from pathlib import Path
import runpy
runpy.run_path('validation168/gen_ci.py')
here=Path('validation173')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation168'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'168',key+'173')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.167','releases/v1.9.168')
 if name=='test.ps1':
  a=s.index(' $prior167=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('167','168').replace('prior166 $prior168','prior167 $prior168')+s[b:]
  s=s.replace("@('167',$build167)))","@('167',$build167),@('168',$build168)))")
  s=s.replace('$build166,$build167,$stage','$build166,$build167,$build168,$stage').replace('$build166,$build167)){','$build166,$build167,$build168)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165,166,167]','161,162,163,164,165,166,167,168]')
  s=s.replace("167:'125ac9cc","168:'1182cd0301284a5be7b84effe397f7b5431261cf0ef49ff281112dd41777cc2e',167:'125ac9cc")
 if name=='promote.py':s=s.replace('161,162,163,164,165,166,167]','161,162,163,164,165,166,167,168]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))

