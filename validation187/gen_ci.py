"""Extend all prior install paths with the approved v186 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation186/gen_ci.py')
p=Path('validation186');v=Path('validation187')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'186',tag+b'187')
 data=data.replace(b'releases/v1.9.185',b'releases/v1.9.186')
 if file.name=='test.ps1':
  a=data.index(b' $prior185=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'185',b'186').replace(b'prior184 $prior186',b'prior185 $prior186')+data[b:]
  data=data.replace(b"@('185',$build185)))",b"@('185',$build185),@('186',$build186)))")
  data=data.replace(b'$build183,$build184,$build185)){',b'$build183,$build184,$build185,$build186)){')
  data=data.replace(b'$build183,$build184,$build185,$stage)){',b'$build183,$build184,$build185,$build186,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180,181,182,183,184,185]',b'168,173,180,181,182,183,184,185,186]')
 if file.name=='cycle.cjs':
  data=data.replace(b"185:'7462e",b"186:'abe609b0e291ef89c95f292b50524579cca7c7d2b10a4893fe2ef9289a1fa47b',185:'7462e").replace(b'baseline===184 || baseline===185',b'baseline===184 || baseline===185 || baseline===186')
 dest.write_bytes(data)
# Pin the independently checked core.js bytes and run admission tests from this
# exact validation commit, without installing the integration fixtures.
p=v/'functional.py'
s=p.read_text()
import json
delta=json.loads((v/'delta.json').read_bytes())
if 'src/core.js' in delta['flow']:
 core=delta['flow']['src/core.js']
 assert s.count(core['before'])==1
 s=s.replace(core['before'],core['after'])
assert s.count('validation187/integration')==1
p.write_text(s)
