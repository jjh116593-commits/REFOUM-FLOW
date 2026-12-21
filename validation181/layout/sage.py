"""Run with a copy of this folder under the prepared FLOW runtime. No clinic data or external connection."""
from pathlib import Path
import json,os,subprocess
from playwright.sync_api import sync_playwright, expect

here=Path(__file__).resolve().parent
proc=subprocess.Popen(['node','sage-seed.cjs'],cwd=here,stdout=subprocess.PIPE,encoding='utf-8')
try:
 for line in proc.stdout:
  if line.startswith('주소  '):url=line.split()[-1]
  if line.startswith('암호  '):secret=line.split()[-1];break
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME') or None)
  c=browser.new_context(locale='ko-KR',timezone_id='Asia/Seoul',viewport=dict(width=1585,height=993))
  assert c.request.post(url+'/api/auth/login',headers={'Origin':url,'X-Care-Version':'1.9.181'},data={'email':'owner','password':secret}).ok
  c.add_init_script("""localStorage.setItem('pt-board-station-v1910','therapy');localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));""")
  p=c.new_page()
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(15000)
  p.goto(url+'/')
  expect(p.locator('#board .sgRing')).to_have_count(2)
  expect(p.locator('#board article')).to_have_count(10)
  expect(p.locator('#sgStrip button')).to_have_count(10)
  assert p.evaluate('RFSage.settings().title')=='#506B59'
  def revision():return c.request.get(url+'/api/state').json()['state']['revision']
  initial=revision()
  p.locator('.sgEdit').click()
  assert p.locator('.sgSwatches [data-swatch]').evaluate_all("a=>new Set(a.map(x=>getComputedStyle(x).backgroundColor)).size") == 7
  p.locator('[data-swatch="오션 블루"]').click()
  p.locator('[data-apply]').click()
  p.reload()
  expect(p.locator('#board .sgRing')).to_have_count(2)
  assert p.evaluate('RFSage.settings().title')=='#20567A'
  for w,h in [(1585,993),(1280,840),(420,820),(340,680),(1500,980)]:
   p.set_viewport_size(dict(width=w,height=h))
   p.evaluate('document.fonts.ready')
   p.wait_for_function("""()=>document.querySelectorAll('#board .sgRing').length===2&&[...document.querySelectorAll('#board .sgRing')].every(x=>{
     const a=x.getBoundingClientRect(),b=x.querySelector('[data-sg-time]').getBoundingClientRect();
     return a.width>=95&&b.width>0&&b.width/a.width<.67&&Math.abs(a.width-a.height)<1.1
   })""")
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  p.locator('#sgNav .s-quick').click()
  frame=p.frame_locator('#flowQuickFrame')
  btn=frame.locator('[data-panel=beds]')
  if btn.get_attribute('aria-expanded')=='false':btn.click()
  frame.locator('.bed').first.click()
  expect(frame.locator('#quick-bed-menu')).to_be_visible()
  for op in ['add','away','discharge']:
   frame.locator('#quick-bed-menu [data-form='+op+']').click()
   expect(p.locator('#modal')).to_be_visible()
   if op=='add':
    p.locator('#bedTherapies .therapy-choice').first.click()
    expect(p.locator('#bedTherapies input:checked')).to_have_count(1)
   p.keyboard.press('Escape')
   expect(p.locator('#modal')).to_be_hidden()
  assert revision()==initial
  frame.locator('#quick-bed-menu .sgFold').click()
  expect(frame.locator('#quick-bed-menu')).to_be_hidden()
  p.goto(url+'/')
  expect(p.locator('#sgStrip button')).to_have_count(10)
  L=p.locator
  for op in ['memo','caution','add','delete','discharge']:
   expect(L('#board article[data-bed=bed-1] footer [data-command='+op+']')).to_be_visible()
  L('#sgStrip button').first.hover()
  expect(L('#stdBrief')).to_contain_text('00042')
  p.mouse.move(1,1)
  p.set_viewport_size(dict(width=380,height=810))
  p.goto(url+'/fix67/index.html?view=quick&mode=all')
  btn=L('[data-panel=beds]')
  if btn.get_attribute('aria-expanded')=='false':btn.click()
  L('.map .bed').first.click()
  p.on('dialog',lambda d:d.accept('테스트 사유') if d.type=='prompt' else d.accept())
  def perform(op,after):
   before=revision()
   L('.txDetail [data-tx="'+op+'"]').first.click(timeout=3800)
   expect(L('.txDetail [data-tx="'+after+'"]').first).to_be_visible(timeout=4000)
   assert revision()>before,(op,after)
   print('PASS tx',op)
  perform('pause','start')
  perform('start','pause')
  perform('check','undo-check')
  perform('undo-check','check')
  L('.txOps [data-tx=end]').first.click()
  expect(L('.txRow').first).to_contain_text('중도 종료')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  L('.txRow [data-tx=mode]').first.click()
  expect(L('.txRow [data-tx=start]').first).to_be_visible()
  perform('start','pause')
  L('.txOps [data-tx=stop]').first.click()
  expect(L('.txRow').nth(1)).to_contain_text('중도 종료')
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  print('PASS footer, hover, SIGNAL timer, check/correct and early stop operations')
  assert not errors,errors
  browser.close()
  print('PASS Sage palette, two clocks, 340–1585 px, quick forms and cancelled edits')
finally:
 proc.terminate()
 proc.wait(timeout=10)

