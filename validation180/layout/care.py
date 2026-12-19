"""Exercise Korean treatment-room controls on a fresh, disposable server only."""
import os, subprocess, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
here=Path(__file__).resolve().parent
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
ver=json.loads((here.parent/'package.json').read_bytes())['version']
proc=subprocess.Popen(['node','sage-seed.cjs'],cwd=here,stdout=subprocess.PIPE,text=True,encoding='utf-8')
try:
 for line in proc.stdout:
  if line.startswith('주소  '):url=line.split()[-1]
  if line.startswith('암호  '):secret=line.split()[-1];break
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME') or None)
  errors=[]
  headers={'Origin':url,'X-Care-Version':ver}
  def session(user):
   c=browser.new_context(locale='ko-KR',timezone_id='Asia/Seoul',viewport={'width':1366,'height':768})
   assert c.request.post(url+'/api/auth/login',headers=headers,data={'email':user,'password':secret}).ok
   c.add_init_script("""localStorage.setItem('pt-board-station-v1910','therapy');localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));""")
   return c
  c=session('owner')
  p=c.new_page()
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(12500)
  def snap(name):
   p.wait_for_timeout(240)
   p.screenshot(path=out/(name+'.png'),animations='disabled')
  L=p.locator
  def btn(name):return p.get_by_role('button',name=name,exact=True)
  def safeWidth():assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  p.goto(url+'/')
  expect(L('#board article')).to_have_count(10)
  for w,h in [(1920,1080),(1536,864),(1280,720),(1366,768)]:
   p.set_viewport_size({'width':w,'height':h})
   safeWidth()
   L('.waiting-ticket [data-action=assign-queue]').first.click()
   expect(L('#flowAdmitForm .carePatient')).to_contain_text('처방 확인 중')
   expect(L('#flowAdmitForm .careCommit button.primary')).to_be_in_viewport(ratio=1)
   expect(L('#flowAdmitForm .careCommit .checkbox-line')).to_be_in_viewport(ratio=1)
   if w==1366:snap('02-admit')
   p.keyboard.press('Escape')
  expect(L('#careSoon')).to_be_visible()
  snap('01-board')
  card=L('#board article').nth(2)
  card.locator('.rb-bed-name').hover()
  expect(L('.sgReturnTools')).to_be_visible()
  assert card.evaluate("""a=>[...a.querySelectorAll('button')].every(e=>{let r=e.getBoundingClientRect();return !r.width||r.bottom>innerHeight||e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})""")
  p.keyboard.press('Escape')
  L('#careShift').click()
  expect(L('#modalBody')).to_contain_text('입실 후 미시작')
  expect(L('#modalBody')).to_contain_text('처방 확인 중')
  snap('03-shift')
  btn('변경 이력').click()
  expect(L('#careLog')).to_contain_text('일시정지')
  L('.careLogSearch').fill('치료 시작')
  expect(L('#careLog article:visible')).to_have_count(2)
  snap('04-history')
  L('.careLogSearch').fill('')
  p.keyboard.press('Escape')
  L('#sgNav .sgEdit').click()
  expect(L('.careBuild')).to_contain_text('서버와 일치')
  L('[data-range=soon]').fill('5')
  L('[data-bool=flat]').check()
  L('.careBuild').scroll_into_view_if_needed()
  snap('05-settings')
  L('[data-apply]').click()
  assert p.evaluate('RFSage.settings().flat && RFSage.settings().soon===5')
  L('#waitingDock [data-action=care-batch]').click()
  expect(L('#careBatch select')).to_have_count(1)
  expect(L('#careBatch')).to_contain_text('개별 확인 필요')
  p.keyboard.press('Escape')
  L('.rf-wait-note').first.click()
  L('.rf-editor [data-clear]').click()
  expect(L('.rf-editor')).to_have_count(0)
  L('[data-action=care-batch]').click()
  expect(L('#careBatch select')).to_have_count(2)
  L('#careBatch select').nth(0).select_option(index=1)
  expect(L('#careBatch select').nth(1).locator('option').nth(1)).to_be_disabled()
  L('#careBatch select').nth(1).select_option(index=2)
  L('#careBatch input').check()
  snap('06-batch')
  L('#careBatch button.primary').click()
  expect(L('#careBatch')).to_be_hidden()
  expect(L('#waitingDock .waiting-ticket')).to_have_count(0)
  expect(L('#board .sgRing')).to_have_count(2)
  print('PASS assignment, geometry, handover, history, settings and sequential admissions',flush=True)
  p.add_init_script('window.__REFOUM_UNIFIED_CONTEXT__={station:"therapy",topMost:false,installedBuild:"1.9."+"168.0"};')
  quick=url+'/fix67/index.html?view=quick&mode=all'
  p.goto(quick)
  expect(L('.careRoute span')).to_contain_text('물리치료실 → 안내데스크')
  expect(L('.legend')).to_contain_text('일시정지 1')
  expect(L('.legend')).to_contain_text('치료 중 1')
  expect(L('.legend')).to_contain_text('입실 중 3')
  for w in (420,340,351):
   p.set_viewport_size(dict(width=w,height=725));safeWidth()
   expect(L('.map .bed[data-paused=true] time')).to_contain_text('Ⅱ')
  snap('07-signal')
  for val in ('tiny','full','normal'):
   L('.title-tools [aria-label=환경설정]').click()
   expect(L('.settings-form')).to_be_visible()
   L('.settings-form label').filter(has_text='간편업무 표시').locator('select').select_option(val)
   L('.settings-form button[type=submit]').click()
   expect(L('.quick-green')).to_have_attribute('data-view',val)
   if val=='tiny':expect(L('.workspace')).to_be_hidden()
   else:expect(L('.bed').first).to_have_attribute('data-compact','false' if val=='full' else 'true')
   safeWidth();snap('mode-'+val)
  # Vary only the clock, keeping the treatment revision fixed. The one-second
  # ticker must update the legend even when no bed is written.
  expect(L('.legend')).not_to_contain_text('종료 예정')
  def near_end(route):
   res=route.fetch()
   data=res.json()
   data['serverAt']+=18*60*1000
   route.fulfill(response=res,json=data)
  p.route('**/api/fix67/quick-board',near_end)
  expect(L('.legend')).to_contain_text('종료 예정 1',timeout=13000)
  snap('09-due')
  p.unroute('**/api/fix67/quick-board',near_end)
  p.reload()
  expect(L('.quick-green')).to_have_attribute('data-view','normal')
  expect(L('.signalChat')).to_be_visible()
  L('.title-tools [aria-label=환경설정]').click()
  btn('설치 버전 확인').click()
  expect(L('.careBuild')).to_contain_text('직원용 패치 권장')
  snap('10-version')
  p.keyboard.press('Escape')
  p.keyboard.press('Escape')
  L('.signalChat').click()
  expect(L('.careMore')).to_be_visible()
  field=L('.inline-form textarea')
  field.fill('임시 저장 예시')
  L('.careMore').click()
  btn('임시 저장').click()
  expect(L('.careChatTools')).to_contain_text('초안을 저장했습니다.')
  snap('08-chat')
  staff=session('staff2')
  assert staff.request.get(url+'/api/staff/draft').json()['drafts']==[]
  previous=c.request.get(url+'/api/staff/draft').json()
  assert previous['drafts'][0]['text']=='임시 저장 예시'
  stale={'actor':previous['actor'],'key':'','text':'잘못된 덮어쓰기','tab':'chat','target':''}
  assert c.request.post(url+'/api/staff/draft',headers=headers,data=stale).status==409
  assert not staff.request.post(url+'/api/staff/draft',headers=headers,data=stale).ok
  p.keyboard.press('Escape')
  field.fill('')
  L('.careMore').click()
  btn('초안 불러오기').click()
  expect(field).to_have_value('임시 저장 예시')
  field.fill('')
  L('.careMore').click()
  btn('초안 삭제').click()
  expect(L('.careChatTools')).to_contain_text('초안을 삭제했습니다.')
  p.keyboard.press('Escape')
  field.fill('교대 확인')
  L('.inline-form button').click()
  expect(L('.bubble')).to_contain_text('교대 확인')
  L('.careMessage').first.click()
  btn('내 고정에 추가').click()
  L('.careMessage').first.click()
  btn('인용 답장').click()
  expect(field).to_have_value(__import__('re').compile('교대 확인'))
  safeWidth()
  print('PASS SIGNAL modes, staff-only encrypted drafts, chat pin and quote',flush=True)
  assert not errors,errors
  browser.close()
finally:
 proc.terminate();proc.wait()

