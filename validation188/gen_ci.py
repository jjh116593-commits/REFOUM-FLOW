"""Generate current acceptance harnesses from the verified release's templates."""
from pathlib import Path
import json,re,runpy
runpy.run_path('validation187/gen_ci.py')
p=Path('validation187');v=Path('validation188')
delta=json.loads((v/'delta.json').read_bytes())
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'187',tag+b'188')
 data=data.replace(b'releases/v1.9.186',b'releases/v1.9.187')
 if file.name=='functional.py' and 'src/core.js' in delta['flow']:
  core=delta['flow']['src/core.js']
  assert data.count(core['before'].encode())==1
  data=data.replace(core['before'].encode(),core['after'].encode())
 if file.name=='sage.py':
  # Next timed therapy is now a single explicit start above its marked row.
  # Guard against accidental autostart, duplicate controls and wrong therapy.
  anchor=b"  expect(L('.txRow [data-tx=start]').first).to_be_visible()"
  assert data.count(anchor)==1
  data=data.replace(anchor,"""  planned=L('.txDetail .wardPlan')
  expect(planned.locator('[data-tx=start].wardStart')).to_be_visible()
  expect(planned.locator('[data-tx=start]')).to_contain_text('다음 치료 시작')
  expect(planned.locator('.sgTreatment')).to_have_text('시작 전')
  marked=L('.txRow[data-ward-next]')
  expect(marked).to_have_count(1)
  expect(marked.locator('.sgLabel')).to_have_text(planned.locator('.txInfo strong').inner_text())
  expect(marked.locator('[data-tx=start]')).to_have_count(0)
  expect(L('.txOps [data-tx=pause]')).to_have_count(0)""".encode())
 if file.name=='cycle.cjs':
  data=data.replace(b'185,186].includes(baseline)',b'185,186,187].includes(baseline)')
  pin=json.loads((p/'delta.json').read_text())['flow']['public/index.html']['after'].encode()
  data=data.replace(b"186:'abe609",b"187:'"+pin+b"',186:'abe609")
  data=data.replace(b'baseline===185 || baseline===186',b'baseline===185 || baseline===186 || baseline===187')
  data=re.sub(rb'for\(const baseline of \[[\d,]+\]\)',b'for(const baseline of [187])',data)
  for token in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=data.replace(token+b'146',token+b'187')
  assert b'baseline=187)' in data and b'186,187].includes(baseline)' in data and b"187:'0412f" in data and b'for(const baseline of [187])' in data
 if file.name=='promote.py':
  data=re.sub(rb'paths=\[[\d,]+\]',b'paths=[187]',data)
  assert data.count(b'paths=[187]')==1
  data=data.replace(b"paths=[187]",b"""paths=[187]
assert [x['id'] for x in read(flow/'manifest.json')['baselines']]==['1.9.187-approved']
assert read(flow/'SOURCE_INFO.json')['compatibilityTargets']==['1.9.187-approved']
assert read(staff/'SOURCE_INFO.json')['compatibilityTargets']==['1.9.187-approved']""")
 dest.write_bytes(data)
