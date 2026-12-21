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
  p.evaluate('document.fonts.ready')
  expect(p.locator('#flowToolsSide.stdChat')).to_be_visible()
  L=p.locator
  head=L('#waitingDock .waiting-dock-heading h3')
  expect(head).to_be_visible()
  expect(L('#waitingDockHelp')).to_be_hidden()
  head.hover(position={'x':11,'y':9})
  expect(L('#stdBrief')).to_contain_text('베드를 차지하지 않습니다')
  p.keyboard.press('Escape')
  expect(L('#stdBrief')).to_have_count(0)
  p.mouse.move(1,1)
  L('#waitingDock .waiting-count').hover()
  expect(L('#stdBrief')).to_contain_text('빈 베드')
  p.mouse.move(1,1)
  expect(L('#stdBrief')).to_have_count(0)
  head.focus()
  expect(L('#stdBrief')).to_contain_text('빈 베드')
  p.keyboard.press('Escape')
  expect(head).to_have_css('font-size','17px')
  expect(L('#waitingDock .waiting-dock-heading [data-action=queue]')).to_have_css('font-size','13px')
  expect(L('#boardArea .board-heading h2')).to_have_css('font-size','17px')
  expect(L('#board .care-area-heading strong').first).to_have_css('font-size','17px')
  expect(L('#flowToolsSide #staffChatWindow [data-chat-form=chat] textarea')).to_be_visible()
  assert p.evaluate("""()=>{
   const el=s=>document.querySelector(s).getBoundingClientRect(),panel=el('#staffChatWindow'),input=el('[data-chat-form=chat] textarea'),submit=el('[data-chat-form=chat] button[type=submit]'),msg=el('[data-chat-lines]');
   return input.left-panel.left>=10&&msg.left-panel.left>=10&&panel.right-submit.right>=10&&panel.bottom-input.bottom>=10&&input.width>140&&Math.abs(input.bottom-submit.bottom)<3&&el('.beds-region').width>el('#flowToolMain').width-6;
  }""")
  assert L('#board footer.rb-card-tools').evaluate_all("""fs=>fs.length===10&&fs.every(f=>{
   const b=Array.from(f.querySelectorAll('button')).filter(el=>el.offsetWidth>0).map(el=>el.getBoundingClientRect()),r=f.getBoundingClientRect();
   return getComputedStyle(f).justifyContent==='center'&&b.length>1&&b.every((v,i)=>!i||v.top!==b[i-1].top||Math.abs(v.left-b[i-1].right-5)<1)&&Math.abs(b[0].left-r.left-(r.right-b[b.length-1].right))<2;
  })""")
  print('PASS waiting tooltip on title, count and focus, heading scale, centred controls and chat insets')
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
  for op in ['memo','caution','add','away','delete','discharge']:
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
   if op=='undo-check':expect(L('.txRow').nth(1).locator('[data-tx=check]')).to_be_visible()
   else:expect(L('.txDetail [data-tx="'+after+'"]').first).to_be_visible(timeout=6000)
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
  p.goto(url+'/')
  expect(L('#board article')).to_have_count(10)
  L=p.locator
  def read_state():
   return c.request.get(url+'/api/state').json()['state']
  before=read_state()
  p.set_viewport_size(dict(width=1024,height=768))
  def visit(s,id):
   return next(b for b in s['beds'] if b['id']==id).get('visitId')
  for op in ['memo','caution','add','delete','discharge']:
   card=L('#board article[data-bed=bed-1]')
   card.locator('.rb-head').hover()
   card.locator('footer [data-command='+op+']').click()
   expect(L('#modal')).to_be_visible()
   expect(L('#modal')).to_contain_text('예시가')
   if op=='discharge':
    assert L('#dischargeConfirmed').evaluate('b=>b.required&&!b.checked&&!b.form.checkValidity()')
    expect(L('#modal')).to_contain_text('00042')
   p.keyboard.press('Escape')
   expect(L('#modal')).to_be_hidden()
   assert before['revision']==read_state()['revision']
   print('PASS cancel',op)
  card=L('#board article[data-bed=bed-3]')
  card.locator('.rb-bed-name').hover()
  card.locator('footer [data-command=discharge]').click()
  expect(L('#modalTitle')).to_contain_text('3번')
  expect(L('#modal')).to_contain_text('예시나')
  assert L('#dischargeConfirmed').evaluate('b=>b.required&&!b.checked')
  if L('#forceDischarge').is_visible(): L('#forceDischarge').check()
  if L('#dischargeReason').is_visible(): L('#dischargeReason').fill('격리된 시험 환경 퇴실 점검')
  L('#dischargeConfirmed').check()
  L('#dischargeSave').click()
  expect(L('#modal')).to_be_hidden()
  after=read_state()
  assert visit(after,'bed-1')==visit(before,'bed-1') and visit(after,'bed-2')==visit(before,'bed-2')
  assert visit(before,'bed-3') and not visit(after,'bed-3')
  assert any(v['id']==visit(before,'bed-3') and v['dischargedAt'] for v in after['visits'])
  print('PASS discharge only bed 3 with record preserved')
  assert not errors,errors
  browser.close()
  print('PASS Sage palette, two clocks, 340–1585 px, quick forms and cancelled edits')
finally:
 proc.terminate()
 proc.wait(timeout=10)

