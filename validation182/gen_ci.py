"""Extend all prior install paths with the approved v181 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation181/gen_ci.py')
p=Path('validation181');v=Path('validation182')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'181',tag+b'182')
 data=data.replace(b'releases/v1.9.180',b'releases/v1.9.181')
 if file.name=='test.ps1':
  a=data.index(b' $prior180=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'180',b'181').replace(b'prior173 $prior181',b'prior180 $prior181')+data[b:]
  data=data.replace(b"@('180',$build180)))",b"@('180',$build180),@('181',$build181)))")
  data=data.replace(b'$build173,$build180)){',b'$build173,$build180,$build181)){')
  data=data.replace(b'$build173,$build180,$stage)){',b'$build173,$build180,$build181,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180]',b'168,173,180,181]')
 if file.name=='cycle.cjs':
  data=data.replace(b"180:'96451",b"181:'36221c2edd989ff261d756779dfec3cbd372b131bee29126b7c6bbd1e0eda878',180:'96451")
 dest.write_bytes(data)


# Explicit always-visible default replaces the collision-triggered disappearing dock.
p=v/'layout/care.py'
s=p.read_text()
a=s.index("  expect(L('.sgReturnTools'))");b=s.index("  p.keyboard.press('Escape')",a)
s=s[:a]+'''  expect(L('#flowDockCall')).to_be_visible()
  assert L('#flowDockCall').evaluate("d=>getComputedStyle(d).opacity==='1' && !d.inert")
  assert not L('.sgReturnTools').is_visible()
  for el in card.locator('button:visible').all():
   el.focus()
   p.wait_for_timeout(55)
   assert el.evaluate("""e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
'''+s[b:]
p.write_text(s)

