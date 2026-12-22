"""Extend all prior install paths with the approved v183 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation183/gen_ci.py')
p=Path('validation183');v=Path('validation184')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'183',tag+b'184')
 data=data.replace(b'releases/v1.9.182',b'releases/v1.9.183')
 if file.name=='test.ps1':
  a=data.index(b' $prior182=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'182',b'183').replace(b'prior181 $prior183',b'prior182 $prior183')+data[b:]
  data=data.replace(b"@('182',$build182)))",b"@('182',$build182),@('183',$build183)))")
  data=data.replace(b'$build181,$build182)){',b'$build181,$build182,$build183)){')
  data=data.replace(b'$build181,$build182,$stage)){',b'$build181,$build182,$build183,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180,181,182]',b'168,173,180,181,182,183]')
 if file.name=='cycle.cjs':
  data=data.replace(b"182:'612b2",b"183:'0cd389a912bb5e5e7781e7fd7141cf934e56a228796e1e34785dd7ba493870da',182:'612b2").replace(b'baseline===181 || baseline===182',b'baseline===181 || baseline===182 || baseline===183')
 dest.write_bytes(data)
