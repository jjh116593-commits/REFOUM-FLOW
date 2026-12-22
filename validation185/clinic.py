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
  assert c.request.post(url+'/api/auth/login',headers={'Origin':url,'X-Care-Version':'1.9.185'},data={'email':'owner','password':secret}).ok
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

  root=Path(os.environ.get('RF_OUTPUT') or here.parent.parent/'browser');root.mkdir(exist_ok=True)
  def snap(n):
   p.wait_for_timeout(320);p.screenshot(path=str(root/(n+'.png')))
  def width():
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  p.evaluate("document.documentElement.classList.add('flow-header-folded')")
  expect(L('#sgBrand')).to_be_visible()
  expect(L('#stdDock')).to_be_visible()
  expect(L('#kpis .meter183 button')).to_have_count(6)
  print('summary width',L('.meter183').bounding_box()['width'])
  snap('Web')
  L('.meter183 [data-kind=used]').hover()
  expect(L('#stdBrief')).to_contain_text('사용 중')
  snap('Web-status')
  L('#sgStrip button').first.hover()
  expect(L('#stdBrief')).to_contain_text('00042')
  snap('Web-bed')
  p.keyboard.press('Escape')
  print('PASS folded header, counters, bed details')
  for w in (1585,1024,840,390,340):
   p.set_viewport_size(dict(width=w,height=876))
   p.wait_for_timeout(150);width()
   if w==340:snap('Phone')
  p.set_viewport_size(dict(width=1420,height=910))
  L('.s-date').click()
  expect(L('.cal183')).to_have_count(2)
  for w in [1420,940,710]:
   p.set_viewport_size(dict(width=w,height=910));p.wait_for_timeout(320)
   metrics=L('.calendar-scroll').evaluate('s=>[s.scrollWidth,s.clientWidth]')
   print('weekly',w,metrics)
   assert metrics[0]<=metrics[1]+1
  p.set_viewport_size(dict(width=1420,height=910))
  snap('Calendar')
  L('.cal183 summary').nth(1).click()
  expect(L('[data-action=calendar-copy]')).to_be_visible()
  snap('Calendar-data')
  L('.cal183 summary').first.click()
  expect(L('[data-action=calendar-hours]')).to_be_visible()
  L('#modalTitle').click()
  p.keyboard.press('Escape')
  print('PASS calendar week fits seven days, all tool groups')
  owner=c.request.get(url+'/api/me').json()['id']
  ids=[str(i+1000).zfill(24) for i in range(7)]
  def post(index,op,**data):
   a=c.request.post(url+'/api/staff/pc180',headers={'Origin':url,'X-Care-Version':'1.9.185'},data=dict(actor=owner,id=ids[index],op=op,**data));assert a.ok,(a.status,a.text()[:120]);return a.json()
  def agent(i,ver,stage,**kw):
   return post(i,'agent',app='1.9.'+str(ver)+'.0',stage=stage,station=['frontdesk','therapy','radiology','therapy','manual','therapy','frontdesk'][i],**kw)
  post(0,'policy',enabled=True,hour=19,idle=10)
  for i,n in enumerate(['접수 1번','치료실 1번','촬영실 1번','치료실 2번','도수실 메인','치료실 3번','접수 예비 PC']):
   agent(i,182,'waiting')
   post(i,'rename',name=n)
  agent(0,185,'current',ticket=True)
  agent(1,185,'current',manual=True)
  agent(2,185,'current')
  agent(3,182,'error',reason='network')
  agent(4,182,'working')
  agent(5,185,'current',ticket=True)
  agent(6,180,'waiting')
  L('#workStatusSurface .s-pc').click()
  expect(L('.pcRow:not(.pcHead)')).to_have_count(7)
  expect(L('.pcSummary')).to_contain_text('자동 2 · 수동 1')
  snap('Devices')
  L('.pcSummary .pc-err').click()
  expect(L('.pcRow:not(.pcHead)')).to_have_count(1)
  L('.pcName').click()
  L('.pcDetail [aria-label="PC 별칭"]').fill('치료실 2번 A')
  L('.pcDetail button').filter(has_text='이름 저장').click()
  expect(L('.pcName')).to_contain_text('치료실 2번 A')
  L('.pcDetail button').filter(has_text='재시도 요청').click()
  expect(L('.pcDetail')).to_contain_text('재시도 요청 ·')
  snap('Devices-detail')
  L('.pcDetail button').filter(has_text='개별 예약 취소').click()
  expect(L('.pcDetail')).to_contain_text('예약 취소 ·')
  L('.pcDetail button').filter(has_text='설치 예약').click()
  expect(L('.pcDetail')).to_contain_text('설치 예약 ·')
  L('.pcDetail button').filter(has_text='상세 닫기').click()
  L('.pcTabs button').nth(1).click()
  expect(L('.pcTable')).to_contain_text('재시도 요청')
  L('.pcSummary .pc-all').click()
  L('.pcTabs input').fill('접수 1번')
  expect(L('.pcTable')).to_contain_text('자동 설치 후')
  snap('Devices-history')
  print('PASS synthetic authenticated dashboard with 7 devices, alias, status, retry, cancel, schedule, event log and search')
  assert not errors,errors
finally:
 proc.terminate();proc.wait(timeout=10)
