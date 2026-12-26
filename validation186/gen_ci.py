"""Extend all prior install paths with the approved v185 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation185/gen_ci.py')
p=Path('validation185');v=Path('validation186')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'185',tag+b'186')
 data=data.replace(b'releases/v1.9.184',b'releases/v1.9.185')
 if file.name=='test.ps1':
  a=data.index(b' $prior184=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'184',b'185').replace(b'prior183 $prior185',b'prior184 $prior185')+data[b:]
  data=data.replace(b"@('184',$build184)))",b"@('184',$build184),@('185',$build185)))")
  data=data.replace(b'$build183,$build184)){',b'$build183,$build184,$build185)){')
  data=data.replace(b'$build183,$build184,$stage)){',b'$build183,$build184,$build185,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180,181,182,183,184]',b'168,173,180,181,182,183,184,185]')
 if file.name=='cycle.cjs':
  data=data.replace(b"184:'b501e",b"185:'7462eb97ff2f9df3e44c81018baeb5cd22e4063a5b31c2cc016f33c665785298',184:'b501e").replace(b'baseline===183 || baseline===184',b'baseline===183 || baseline===184 || baseline===185')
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
anchor="log=out/'server-web-regression.txt'"
assert s.count(anchor)==1
p.write_text(s.replace(anchor,"for spec in sorted((root/'validation186/integration').glob('*.test.cjs')):shutil.copyfile(spec,target/'tests'/spec.name)\n"+anchor))
