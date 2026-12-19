"""Reuse the published installer matrix and add upgrade/rollback from approved 173."""
from pathlib import Path
import runpy
runpy.run_path('validation173/gen_ci.py')
here=Path('validation180')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation173'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'173',key+'180')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.168','releases/v1.9.173')
 if name=='test.ps1':
  a=s.index(' $prior168=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('168','173').replace('prior167 $prior173','prior168 $prior173')+s[b:]
  s=s.replace("@('168',$build168)))","@('168',$build168),@('173',$build173)))")
  s=s.replace('$build167,$build168,$stage','$build167,$build168,$build173,$stage').replace('$build167,$build168)){','$build167,$build168,$build173)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165,166,167,168]','161,162,163,164,165,166,167,168,173]')
  s=s.replace("168:'1182cd03","173:'551a88845e79ea0a1ac6578371822b22f42214b7ec9bcf391f7834aec4d9c521',168:'1182cd03")
 if name=='promote.py':s=s.replace('161,162,163,164,165,166,167,168]','161,162,163,164,165,166,167,168,173]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))


cs=here/'connected.cs'
cs.write_text(cs.read_text().replace(".querySelectorAll('.gamecard').length===5",".querySelectorAll('.gamecard').length===8").replace('Five game launchers','Eight game launchers'))

# Exercise covered calls in addition to the original WinMM and session lock contract.
ps=here/'test.ps1'
content=ps.read_text(encoding='utf-8-sig')
assert content.count('validation158/native-audio.py')==1
ps.write_text(content.replace('validation158/native-audio.py','validation180/audio-coverage.py'),encoding='utf-8-sig')
