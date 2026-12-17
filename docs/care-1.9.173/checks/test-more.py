"""Exercise Korean treatment-room controls on a fresh, disposable server only."""
import os, subprocess, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
here=Path(__file__).resolve().parent
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
ver=json.loads((here.parent/'package.json').read_bytes())['version']
proc=subprocess.Popen(['node','test-alarm.cjs'],cwd=here,stdout=subprocess.PIPE,text=True,encoding='utf-8')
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

  p.set_default_timeout(6000)
  st=lambda:c.request.get(url+'/api/state').json()['state']
  def sessions():return [(r['therapyId'],r['status']) for r in st()['sessions'][:2]]
  print('Initial',sessions(),flush=True)
  expect(L('#alarmModal')).to_be_visible()
  expect(L('#alarmBody .careNext')).to_contain_text('간섭파치료')
  assert sessions()==[('heat','completed'),('ifc','ready')]
  snap('11-alert')
  confirmations=[]
  def cancel(d):
   confirmations.append(d.message)
   d.dismiss()
  p.once('dialog',cancel)
  L('[data-action=care-next]').click()
  assert '예시가' in confirmations[-1] and '간섭파치료' in confirmations[-1]
  assert sessions()==[('heat','completed'),('ifc','ready')]
  p.once('dialog',lambda d:d.accept())
  L('[data-action=care-next]').click()
  expect(L('.careNext')).to_have_count(0)
  assert sessions()==[('heat','completed'),('ifc','running')]
  assert not st()['alerts'][0]['ackAt']
  L('#alarmBody [data-action=ack]').click()
  expect(L('#alarmModal')).to_be_hidden()
  assert st()['alerts'][0]['ackAt']
  print('PASS alert, cancel, explicit next START, separate ACK',flush=True)
  staff=session('staff2')
  m=staff.new_page();m.goto(url+'/')
  expect(m.locator('#waitingDock .waiting-ticket')).to_have_count(2)
  L('[data-action=care-batch]').click()
  L('#careBatch select').select_option(index=1)
  L('#careBatch input').check()
  m.locator('.rf-wait-note').first.click()
  m.locator('.rf-editor [data-clear]').click()
  expect(m.locator('.rf-editor')).to_have_count(0)
  p.wait_for_timeout(500)
  L('#careBatch button.primary').click()
  expect(L('#careBatch output')).to_contain_text('0명 저장 확인 후 중지')
  assert sum(1 for q in st()['queue'] if q['status']=='waiting')==2
  print('PASS changed record aborted batch and both patients stayed in waiting list',flush=True)
  p.keyboard.press('Escape')
  p.reload()
  expect(L('#board article')).to_have_count(10)
  L('[data-action=care-batch]').click()
  expect(L('#careBatch select')).to_have_count(2)
  L('#careBatch select').first.select_option(index=1)
  L('#careBatch input').check()
  L('#careBatch button.primary').click()
  expect(L('#careBatch')).to_be_hidden()
  expect(L('#waitingDock .waiting-ticket')).to_have_count(1)
  m.locator('#careShift').click()
  m.locator('[data-action=care-log]').first.click()
  expect(m.locator('[data-action=care-undo]')).to_have_count(0)
  L('#careShift').click()
  L('[data-action=care-log]').first.click()
  expect(L('[data-action=care-undo]')).to_be_visible()
  L('[data-action=care-undo]').click()
  snap('12-undo')
  L('[data-action=next-undo-confirm]').click()
  expect(L('#waitingDock .waiting-ticket')).to_have_count(2)
  assert sum(1 for q in st()['queue'] if q['status']=='waiting')==2
  assert sessions()==[('heat','completed'),('ifc','running')]
  print('PASS actual admission undo available only to actor, timer unaffected',flush=True)
  assert not errors,errors
  browser.close()
finally:
 proc.terminate();proc.wait()
