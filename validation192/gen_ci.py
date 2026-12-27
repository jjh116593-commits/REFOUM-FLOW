"""Rebuild the inherited full acceptance suite. Add the eight pinned live baselines."""
from pathlib import Path
import json,runpy,re
runpy.run_path('validation191/gen_ci.py')
p=Path('validation191');v=Path('validation192')
pin=json.loads((p/'delta.json').read_bytes())['flow']['public/index.html']['after'].encode()
generated='functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs arcade.test.cjs'.split()
for file in [p/n for n in generated]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=re.sub(re.escape(tag)+b'191(?![0-9])',lambda _:tag+b'192',data)
 data=data.replace(b'releases/v1.9.190',b'releases/v1.9.191')
 if file.name=='functional.py':
  # Preserve the exact source digest check, pinned to this reviewed delta.
  core=json.loads((v/'delta.json').read_bytes())['flow']['src/core.js']
  assert data.count(core['before'].encode())==1
  data=data.replace(core['before'].encode(),core['after'].encode())
 if file.name=='cycle.cjs':
  data=data.replace(b'189,190].includes(baseline)',b'189,190,191].includes(baseline)')
  data=data.replace(b"190:'",b"191:'"+pin+b"',190:'",1)
  data=data.replace(b'baseline===189 || baseline===190',b'baseline===189 || baseline===190 || baseline===191')
  data=data.replace(b'for(const baseline of [184,185,186,187,188,189,190])',b'for(const baseline of [184,185,186,187,188,189,190,191])')
  for tag in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=re.sub(re.escape(tag)+b'190(?![0-9])',lambda _:tag+b'191',data)
  assert b'baseline=191)' in data and b'190,191].includes(baseline)' in data and data.count(pin)==1
 if file.name=='promote.py':
  assert data.count(b'paths=list(range(190,183,-1))')==1
  data=data.replace(b'paths=list(range(190,183,-1))',b'paths=list(range(191,183,-1))')
 dest.write_bytes(data)
