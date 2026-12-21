"""Reuse the published installer matrix and add upgrade/rollback from approved 180."""
from pathlib import Path
import runpy
runpy.run_path('validation180/gen_ci.py')
here=Path('validation181')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation180'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'180',key+'181')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.173','releases/v1.9.180')
 if name=='test.ps1':
  a=s.index(' $prior173=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('173','180').replace('prior168 $prior180','prior173 $prior180')+s[b:]
  s=s.replace("@('173',$build173)))","@('173',$build173),@('180',$build180)))")
  s=s.replace('$build168,$build173,$stage','$build168,$build173,$build180,$stage').replace('$build168,$build173)){','$build168,$build173,$build180)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165,166,167,168,173]','161,162,163,164,165,166,167,168,173,180]')
  s=s.replace("173:'551a8884","180:'96451d7190cf26767943d5e1c35e26a8ca1e3e0ffd4724ef826bc778e77b3331',173:'551a8884")
 if name=='promote.py':s=s.replace('161,162,163,164,165,166,167,168,173]','161,162,163,164,165,166,167,168,173,180]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))



# Follow the visible primary shortcut when the workspace drawer starts closed.
p=here/'cases.py'
s=p.read_text().replace('fresh.locator(\'[data-action="split-tools-quick"]\').click()', "fresh.locator('#sgNav .s-quick').click()")
p.write_text(s)

# Exercise the visible header shortcuts from a known collapsed state. The old drawer actions
# are still present as command targets, but intentionally hidden in the default workspace.
p=here/'connected.cs'
s=p.read_text().replace("window.__workspaceMarker=1;document.querySelector('[data-action=split-tools-quick]').click()", "window.__workspaceMarker=1;if(document.querySelector('#flowToolLayout').dataset.tools)document.querySelector('[data-action=split-tools-close]').click();document.querySelector('#sgNav .s-quick').click()")
s=s.replace("document.querySelector('[data-action=split-tools-chat]').click();return window.__workspaceMarker", "document.querySelector('#sgNav .s-chat').click();return window.__workspaceMarker")
s=s.replace("const root=document.querySelector('#flowToolButtons'),buttons=[...root.querySelectorAll('button:not([hidden])')]", "const root=document.querySelector('#sgNav'),buttons=[...root.querySelectorAll(':is(.s-chat,.s-game,.s-quick):not([hidden])')]")
s=s.replace("buttons.map(x=>x.dataset.action).join(',')==='split-tools-quick,split-tools-chat,split-tools-games'", "buttons.length===3&&buttons[0].matches('.s-chat')&&buttons[1].matches('.s-game')&&buttons[2].matches('.s-quick')")
p.write_text(s)
