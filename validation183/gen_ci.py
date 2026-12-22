"""Extend all prior install paths with the approved v181 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation182/gen_ci.py')
p=Path('validation182');v=Path('validation183')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'182',tag+b'183')
 data=data.replace(b'releases/v1.9.181',b'releases/v1.9.182')
 if file.name=='test.ps1':
  a=data.index(b' $prior181=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'181',b'182').replace(b'prior180 $prior182',b'prior181 $prior182')+data[b:]
  data=data.replace(b"@('181',$build181)))",b"@('181',$build181),@('182',$build182)))")
  data=data.replace(b'$build180,$build181)){',b'$build180,$build181,$build182)){')
  data=data.replace(b'$build180,$build181,$stage)){',b'$build180,$build181,$build182,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180,181]',b'168,173,180,181,182]')
 if file.name=='cycle.cjs':
  data=data.replace(b"181:'36221",b"182:'612b23cce181f55689907df7742734765d6a84ded2a946bdde00884e0aca7503',181:'36221").replace(b'baseline===180 || baseline===181',b'baseline===180 || baseline===181 || baseline===182')
 dest.write_bytes(data)

# On a wide display, the duplicate bottom shortcut row is retired. Validate the
# remaining mode switch against the call form on both axes. Small screens keep
# the original vertical navigation and hit-test contract.
browser=v/'check_browser.py'
s=browser.read_text()
start=s.index("     assert metrics['dock']['bottom']+6")
end=s.index('     if width==340:',start)
s=s[:start]+"""     d,n=metrics['dock'],metrics['nav']
     assert d['left']>=0 and d['right']<=width+1 and d['bottom']<=height-6,metrics
     if width>960:
      assert n['h']==0,metrics
      expect(pg.locator('#stdDock')).to_be_visible()
      m=pg.locator('#stdDock').bounding_box()
      assert d['right']+6<=m['x'] or d['bottom']+6<=m['y'] or m['x']+m['width']+6<=d['left'],(metrics,m)
     else:
      assert d['bottom']+6<=n['top'],metrics
      mobile=metrics['mobile']
      if mobile and mobile['top']>0 and mobile['h']>0:
       assert n['bottom']<=mobile['top']+1,metrics
"""+s[end:]
browser.write_text(s)

