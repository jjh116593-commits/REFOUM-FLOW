"""Regenerate 190 acceptance scripts without moving the 189 clinical fixture pins."""
from pathlib import Path
import json,runpy

runpy.run_path('validation189/gen_ci.py')
p=Path('validation189');v=Path('validation190')
pin=json.loads((p/'delta.json').read_bytes())['flow']['public/index.html']['after'].encode()
assert pin==b'69fe0de38e394115dd256a8007454561b07cfaa8974508552a4e8fc1b9aa804e'
generated='functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()
for file in [p/n for n in generated]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'189',tag+b'190')
 data=data.replace(b'releases/v1.9.188',b'releases/v1.9.189')
 if file.name=='cycle.cjs':
  data=data.replace(b'187,188].includes(baseline)',b'187,188,189].includes(baseline)')
  data=data.replace(b"188:'5f771",b"189:'"+pin+b"',188:'5f771")
  data=data.replace(b'baseline===187 || baseline===188',b'baseline===187 || baseline===188 || baseline===189')
  data=data.replace(b'for(const baseline of [188])',b'for(const baseline of [189])')
  for tag in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=data.replace(tag+b'188',tag+b'189')
  assert b'baseline=189)' in data and b'188,189].includes(baseline)' in data and data.count(pin)==1 and b'for(const baseline of [189])' in data
 if file.name=='promote.py':
  assert data.count(b'paths=[188]')==1 and data.count(b'1.9.188-approved')==3
  data=data.replace(b'paths=[188]',b'paths=[189]').replace(b'1.9.188-approved',b'1.9.189-approved')
 if file.name=='mini.test.cjs':
  data=data.replace(b"require('../validation165/changed/",b"require((process.env.REFOUM_RUNTIME||__dirname+'/../validation165/changed')+'/")
 dest.write_bytes(data)
# Run the arcade regression suite against the assembled runtime as well
# as the original release fixture in validation168.
arcade=Path('validation168/arcade.test.cjs').read_bytes()
(v/'arcade.test.cjs').write_bytes(arcade.replace(b"require('./changed/",b"require(process.env.REFOUM_RUNTIME+'/"))
