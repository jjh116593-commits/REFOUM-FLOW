"""Rebuild the inherited full acceptance suite. Add the seven pinned live baselines."""
from pathlib import Path
import json,runpy
runpy.run_path('validation190/gen_ci.py')
p=Path('validation190');v=Path('validation191')
pin=json.loads((p/'delta.json').read_bytes())['flow']['public/index.html']['after'].encode()
generated='functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs arcade.test.cjs'.split()
for file in [p/n for n in generated]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'190',tag+b'191')
 data=data.replace(b'releases/v1.9.189',b'releases/v1.9.190')
 if file.name=='functional.py':
  # Preserve the exact source digest check, pinned to this reviewed delta.
  core=json.loads((v/'delta.json').read_bytes())['flow']['src/core.js']
  assert data.count(core['before'].encode())==1
  data=data.replace(core['before'].encode(),core['after'].encode())
 if file.name=='cycle.cjs':
  data=data.replace(b'188,189].includes(baseline)',b'188,189,190].includes(baseline)')
  data=data.replace(b"189:'",b"190:'"+pin+b"',189:'",1)
  data=data.replace(b'baseline===188 || baseline===189',b'baseline===188 || baseline===189 || baseline===190')
  data=data.replace(b'for(const baseline of [189])',b'for(const baseline of [184,185,186,187,188,189,190])')
  for tag in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=data.replace(tag+b'189',tag+b'190')
  assert b'baseline=190)' in data and b'189,190].includes(baseline)' in data and data.count(pin)==1
 if file.name=='promote.py':
  assert data.count(b'paths=[189]')==1 and data.count(b'1.9.189-approved')==3
  data=data.replace(b'paths=[189]',b'paths=list(range(190,183,-1))').replace(b"['1.9.189-approved']",b"[f'1.9.{n}-approved' for n in paths]")
 dest.write_bytes(data)
