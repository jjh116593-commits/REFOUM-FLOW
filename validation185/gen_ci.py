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

# The desktop left rail is now an auto-closing modal. Exercise both launches via the visible menu.
p=v/'check_browser.py'
s=p.read_text()
for page,line in [('pg','     action(kind).click()'),('zp','      zp.locator(\'#flowToolButtons [data-action="split-tools-\'+kind+\'"]\').click()')]:
 assert s.count(line)==1
 pad=line[:len(line)-len(line.lstrip())]
 s=s.replace(line,pad+f"""if not {page}.locator('#workNavSurface').is_visible():{page}.locator('#workSidebarToggle').click()
"""+line+'\n'+pad+f"""expect({page}.locator('#workNavSurface')).to_be_hidden()""")
p.write_text(s)

# Baseline 1932 opened the rail unconditionally on desktop. The current menu
# starts inert even at desktop width and must be keyboard reachable on demand.
p=v/'functional.py'
s=p.read_text()
step='''fixture=target/'tests/sidebar-v1932.test.cjs'
sidebar=fixture.read_text()
before="b.innerWidth=1200;b.syncSidebarAccess();assert(!nodes.get('#workNavSurface').inert);"
after="""b.innerWidth=1200;b.syncSidebarAccess();assert(nodes.get('#workNavSurface').inert);
 b.setWorkSidebarOpen(true);assert(!nodes.get('#workNavSurface').inert);assert.equal(nodes.get('#workSidebarToggle').attrs['aria-expanded'],'true');
 b.innerWidth=1920;b.syncSidebarAccess();assert(!nodes.get('#workNavSurface').inert);b.setWorkSidebarOpen(false,true);
 assert(nodes.get('#workNavSurface').inert);assert.equal(nodes.get('#workSidebarToggle').attrs['aria-expanded'],'false');"""
assert sidebar.count(before)==1
fixture.write_text(sidebar.replace(before,after).replace('desktop is always accessible','desktop popup preserves accessibility on open, resize and close'))
'''
assert s.count('for command in (')==1
p.write_text(s.replace('for command in (',step+'for command in ('))

# The post-call scenario leaves several admissions in the chat sidebar.
p=v/'check_browser.py'
s=p.read_text()
anchor="    side.screenshot(path=out/'sidebar-chat-only-158.png')"
assert s.count(anchor)==1
s=s.replace(anchor,anchor+"""
    if scenario=='all':
     admissions=side.locator('#queueList185')
     entries=admissions.locator('.waiting-ticket')
     assert entries.count()>1
     assert admissions.evaluate('e=>e.scrollWidth<=e.clientWidth+1 && e.scrollHeight>e.clientHeight')
     admissions.evaluate("e=>e.scrollTo({top:e.scrollHeight,behavior:'instant'})")
     expect(entries.last).to_be_in_viewport()
     admissions.evaluate("e=>e.scrollTo({top:0,behavior:'instant'})")
     expect(entries.first).to_be_in_viewport()
     expect(compose).to_have_value('합성 입력 초안')
     print('PASS accessible vertical admission queue in chat, last and first ticket reachable, draft kept')""")
p.write_text(s)
