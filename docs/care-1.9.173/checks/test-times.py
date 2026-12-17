"""Exercise Korean treatment-room controls on a fresh, disposable server only."""
import os, subprocess, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
here=Path(__file__).resolve().parent
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
ver=json.loads((here.parent/'package.json').read_bytes())['version']
proc=subprocess.Popen(['node','test-times.cjs'],cwd=here,stdout=subprocess.PIPE,text=True,encoding='utf-8')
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

  p.set_viewport_size(dict(width=1585,height=946))
  expect(L('#careSoon strong')).to_have_text('1')
  expect(L('#board .sgRing[data-phase=urgent]')).to_have_count(1)
  expect(L('#board .sgRing[data-phase=paused]')).to_have_count(1)
  snap('14-timer')
  L('#careSoon').click()
  expect(L('#board article.careHighlight')).to_have_count(1)
  L('#careShift').click()
  expect(L('#modalBody')).to_contain_text('5분 내 종료')
  expect(L('#modalBody')).to_contain_text('10분 이상 정지')
  snap('15-overview')
  p.keyboard.press('Escape')
  print('PASS urgent vs paused ring, KPI selection and handover escalation',flush=True)
  p.set_viewport_size(dict(width=1366,height=768))
  p.evaluate('window.scrollTo(0,0)')
  L('#board article').nth(2).locator('.rb-bed-name').hover()
  expect(L('.sgReturnTools')).to_be_visible()
  snap('16-clear')
  p.keyboard.press('Escape')
  expect(L('.sgReturnTools')).to_be_hidden()
  print('PASS clear and restore dock',flush=True)
  L('#privacyButton').evaluate('e=>e.click()')
  expect(L('#privacyButton')).to_have_attribute('aria-pressed','true')
  L('#careShift').click()
  for hidden in ['연습가','예시가','처방 확인 중','예시다','00115']:
   expect(L('#modalBody')).not_to_contain_text(hidden)
  L('#modalBody [data-action=care-log]').first.click()
  for hidden in ['연습가','예시가','처방 확인 중','예시다','00115']:
   expect(L('#modalBody')).not_to_contain_text(hidden)
  print('PASS masked handover and change log',flush=True)
  p.keyboard.press('Escape')
  assert not errors,errors
  browser.close()
finally:
 proc.terminate();proc.wait()
