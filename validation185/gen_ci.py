"""Extend all prior install paths with the approved v184 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation184/gen_ci.py')
p=Path('validation184');v=Path('validation185')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'184',tag+b'185')
 data=data.replace(b'releases/v1.9.183',b'releases/v1.9.184')
 if file.name=='test.ps1':
  a=data.index(b' $prior183=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'183',b'184').replace(b'prior182 $prior184',b'prior183 $prior184')+data[b:]
  data=data.replace(b"@('183',$build183)))",b"@('183',$build183),@('184',$build184)))")
  data=data.replace(b'$build182,$build183)){',b'$build182,$build183,$build184)){')
  data=data.replace(b'$build182,$build183,$stage)){',b'$build182,$build183,$build184,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180,181,182,183]',b'168,173,180,181,182,183,184]')
 if file.name=='cycle.cjs':
  data=data.replace(b"183:'0cd38",b"184:'b501ea1ebf9ac0b22331f3fd32548727f3bf9dd9bd32a5f36ebda703ebfca006',183:'0cd38").replace(b'baseline===182 || baseline===183',b'baseline===182 || baseline===183 || baseline===184')
 dest.write_bytes(data)
# 185 still exercises deletion and its cancelled confirmation via the overflow menu.
p=v/'layout/sage.py'
s=p.read_text()
anchor="   expect(L('#board article[data-bed=bed-1] footer [data-command='+op+']')).to_be_visible()"
assert s.count(anchor)==1
s=s.replace(anchor,"""   if op=='delete':
    card=L('#board article[data-bed=bed-1]')
    expect(card.locator('footer [data-command=delete]')).to_have_count(0)
    card.locator('footer [data-action=board-bed-menu]').click()
    expect(L('#modal [data-command=delete]')).to_be_visible()
    p.keyboard.press('Escape')
    expect(L('#modal')).to_be_hidden()
   else:
 """+anchor)
anchor="   card.locator('footer [data-command='+op+']').click()"
assert s.count(anchor)==1
s=s.replace(anchor,"""   if op=='delete':
    card.locator('footer [data-action=board-bed-menu]').click()
    L('#modal [data-command=delete]').click()
   else:
 """+anchor)
p.write_text(s)

