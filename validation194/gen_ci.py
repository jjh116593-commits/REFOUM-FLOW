"""Rebuild the inherited full acceptance suite. Add the ten pinned live baselines."""
from pathlib import Path
import json,runpy,re
runpy.run_path('validation193/gen_ci.py')
p=Path('validation193');v=Path('validation194')
pin=json.loads((p/'delta.json').read_bytes())['flow']['public/index.html']['after'].encode()
generated='functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs arcade.test.cjs'.split()
for file in [p/n for n in generated+['admission-browser.py','FrameTest.cs']]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=re.sub(re.escape(tag)+b'193(?![0-9])',lambda _:tag+b'194',data)
 data=data.replace(b'releases/v1.9.192',b'releases/v1.9.193')
 if file.name=='functional.py':
  # The 193 suite and exact core source pin remain in force.
  old=b"for spec in sorted((root/'validation194/integration').glob('*.test.cjs')):shutil.copyfile(spec,target/'tests'/spec.name)"
  assert data.count(old)==1
  data=data.replace(old,old.replace(b'validation194',b'validation193')+b'\n'+old)
  # Demo visits start before the supplied instant. At 00:00 KST they
  # belong to yesterday, leaving the export parity check without rows.
  # Pin the fixture at noon and test both dates with both privacy modes.
  data=data.replace(old,old+br"""
fixture=target/'tests/stability193.test.cjs'
code=fixture.read_text(encoding='utf8')
before='const at=Date.now(),state=C.createState(at,true);let b;'
assert code.count(before)==1
code=code.replace(before,"const at=Date.parse('2026-12-29T12:00:00+09:00'),state=C.createState(at,true);let b;")
before='for(const privacy of [true,false]){'
assert code.count(before)==1
code=code.replace(before,'for(const date of [C.day(at),C.day(at-86400000)])'+before)
before='const report=J.build(state,C.day(at),C.day(at),at,{privacy});'
assert code.count(before)==1
fixture.write_text(code.replace(before,"const report=J.build(state,date,date,at,{privacy});"),encoding='utf8')
""")
  core=json.loads((p/'delta.json').read_bytes())['flow']['src/core.js']['after'].encode()
  assert data.count(core)==1
  # fix26 extracts the batch handler into an isolated VM. Bring the real
  # projection helper into its scope and keep every original assertion.
  anchor=b"fixture=target/'tests/quick-retry-v141.test.cjs'"
  assert data.count(anchor)==1
  data=data.replace(anchor,br"""fixture=target/'tests/fix26.test.cjs'
source=(target/'server/server.cjs').read_text(encoding='utf8')
projection=next(line for line in source.splitlines() if line.startswith('function projection187()'))
code=fixture.read_text(encoding='utf8')
before="vm.runInNewContext('(async()=>{'+source.slice(a,b)"
assert code.count(before)==1
prefix='(async()=>{const cloud=false;'+projection+'\n'
fixture.write_text(code.replace(before,'vm.runInNewContext('+json.dumps(prefix)+'+source.slice(a,b)'),encoding='utf8')
"""+anchor)
 if file.name=='cycle.cjs':
  for end in (b'].includes(baseline)',b'])test('):
   before=b'189,190,191,192'+end
   assert before in data,before
   data=data.replace(before,b'189,190,191,192,193'+end)
  data=data.replace(b"192:'",b"193:'"+pin+b"',192:'",1)
  data=data.replace(b'baseline===191 || baseline===192',b'baseline===191 || baseline===192 || baseline===193')
  for tag in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=re.sub(re.escape(tag)+b'192(?![0-9])',lambda _:tag+b'193',data)
  assert b'baseline=193)' in data and b'192,193].includes(baseline)' in data and data.count(pin)==1
 if file.name=='promote.py':
  assert data.count(b'paths=list(range(192,183,-1))')==1
  data=data.replace(b'paths=list(range(192,183,-1))',b'paths=list(range(193,183,-1))')
 dest.write_bytes(data)
