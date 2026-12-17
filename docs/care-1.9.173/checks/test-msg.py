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

  staff=session('staff2');peer=session('staff3')
  p.add_init_script('window.__REFOUM_UNIFIED_CONTEXT__={station:"therapy",topMost:false,installedBuild:"1.9.173.0"};')
  quick=url+'/fix67/index.html?view=quick&mode=all'
  p.set_viewport_size(dict(width=395,height=734))
  p.goto(quick)
  L('.signalChat').click()
  expect(L('.careMore')).to_be_visible()
  field=L('.inline-form textarea')
  L('.careMore').click()
  target=p.get_by_label('멘션 받을 직원')
  options=target.locator('option').all_text_contents()
  assert len(options)>2,options
  found=next(s for s in options if '민준' in s or 'staff2' in s)
  target.select_option(label=found)
  btn('@ 멘션').click()
  assert field.input_value().startswith('@'+found)
  field.fill(field.input_value()+'인수인계 확인 부탁드립니다.')
  L('.inline-form button').click()
  expect(field).to_have_value('')
  def notes(ctx):
   return [m['message'] for m in ctx.request.get(url+'/api/staff/messages').json()['messages']]
  assert len(notes(staff))==1 and len(notes(peer))==0
  print('PASS 1 recipient, 0 copies to third account',flush=True)
  L('.careMore').click()
  btn('전체 공지 작성').click()
  field.fill(field.input_value()+'오늘 마감 전 장비 점검표를 확인해 주세요.')
  p.once('dialog',lambda d:d.dismiss())
  L('.inline-form button').click()
  assert len(notes(peer))==0
  p.once('dialog',lambda d:d.accept())
  L('.inline-form button').click()
  expect(field).to_have_value('')
  assert len(notes(staff))==2 and len(notes(peer))==1
  expect(L('.bubble[data-notice]')).to_have_count(1)
  snap('13-notes')
  L('.careMore').click()
  btn('업무 공지').click()
  expect(L('.bubble')).to_have_count(1)
  expect(L('.bubble')).to_contain_text('점검표')
  print('PASS canceled then confirmed broadcast and filtered notes',flush=True)
  L('.careFilter').click()
  expect(L('.bubble')).to_have_count(2)
  L('.careMore').click()
  L('.careChatTools [type=search]').fill('인수인계')
  btn('검색').click()
  expect(L('.bubble')).to_have_count(1)
  expect(L('.bubble')).to_contain_text('인수인계 확인')
  assert not errors,errors
  print('PASS local history search and filter reset',flush=True)
  browser.close()
finally:
 proc.terminate();proc.wait()
