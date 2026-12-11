"""Browser verification against the rebuilt runtime with actual staff-facing controls."""
import json,os,socket,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
runtime=Path(sys.argv[1]).resolve()
output=Path(sys.argv[2]).resolve()
expected=[
 ('work-call','맞춤 음성 안내'),('queue','입실 대기'),('appointments','예약표'),
 ('report','일일 물리치료 기록'),('mgmt-equipment','운영 관리'),('display-settings','화면 설정'),
 ('care-areas','치료실 구역'),('work-call-settings','환자 호출 소리')]
summary={'testedModes':[],'menuChecks':0,'defaultOff':True,'version':None}
for beta in (False, True):
 for width,height in [(1500,920),(390,844)]:
  with tempfile.TemporaryDirectory(prefix='flow163-smoke-') as data:
   with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
   origin=f'http://127.0.0.1:{port}'
   env=dict(os.environ,APP_MODE='local-secure',HOST='127.0.0.1',PORT=str(port),PUBLIC_ORIGIN=origin,DATA_DIR=data,FLOW_LUNCH_ENABLED='0',PREVIEW_BEDS='8')
   seed="""(async()=>{const A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs'),n=Date.now();const v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic-Preview-Only!');let s=C.createState(n,false);
  for(let count=s.beds.length;count<Number(process.env.PREVIEW_BEDS);count++) s=C.reduce(s,{type:'ADD_BED',areaId:'therapy'},n,'owner');
  const a=[[0,'환자 예시 A','00042','우측 어깨','heat'],[2,'환자 예시 B','00085','허리','ifc'],[5,'환자 예시 C','00098','좌측 무릎','deep'],[7,'환자 예시 D','00106','경추','traction']];
  for(const [i,name,chart,body,therapyId] of a) s=C.reduce(s,{type:'ADMIT',bedId:s.beds[i].id,name,chart,body,therapies:[{therapyId}]},n,'owner');
  for (const [name,chart,body] of [['환자 예시 E','00115','좌측 어깨'],['환자 예시 F','00128','경추']])s=C.reduce(s,{type:'QUEUE_ADD',chart,name,body,plannedTherapies:['heat']},n,'owner');
  fs.writeFileSync(process.env.DATA_DIR+'/board.enc',JSON.stringify(A.seal(s,v.key)));process.stdout.write(v.key.toString('base64'));v.key.fill(0);})().catch(e=>{console.error(e);process.exitCode=1})"""
   env['PT_DATA_KEY']=subprocess.check_output(['node','-e',seed],cwd=runtime,env=env,text=True)
   proc=subprocess.Popen(['node','server/server.cjs'],cwd=runtime,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   try:
    for _ in range(100):
     try:
      with urllib.request.urlopen(origin+'/api/config',timeout=.75) as r:summary['version']=json.load(r)['version']
      break
     except OSError: time.sleep(.15)
    assert summary['version']=='1.9.163'
    with sync_playwright() as p:
     b=p.chromium.launch(executable_path=os.environ.get('REFOUM_CHROME'),args=['--no-sandbox'])
     c=b.new_context(viewport={'width':width,'height':height},locale='ko-KR',timezone_id='Asia/Seoul')
     res=c.request.post(origin+'/api/auth/login',headers={'Origin':origin,'X-Care-Version':'1.9.163'},data={'email':'owner','password':'Synthetic-Preview-Only!'})
     assert res.ok,res.status
     c.add_init_script("""localStorage.setItem('refoum-liquid-glass-beta-v1',JSON.stringify({on:true,reduce:false}));localStorage.setItem('pt-board-station-v1910','therapy');localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));""")
     pg=c.new_page();pg.set_default_timeout(7500);errors=[];pg.on('pageerror',lambda error:errors.append(str(error)))
     pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
     pg.goto(origin,wait_until='domcontentloaded');
     try: pg.locator('#flowDockCall').wait_for(state='attached')
     except Exception: print(pg.locator('body').inner_text()[:1100],errors,flush=True);raise
     print("CHECK FRAME",width,beta,pg.title(),flush=True)
     assert not pg.locator('html').evaluate("(e)=>e.classList.contains('liquid-beta')")
     if beta:
      pg.locator('#workNavSurface [data-action=display-settings]').first.evaluate('(el)=>el.click()')
      pg.locator('[data-liquid-pref=on]').check()
      assert pg.locator('html').evaluate("(e)=>e.classList.contains('liquid-beta')")
      pg.locator('#modal [data-action=close-modal]').first.click()
     assert pg.locator('#board>article').count()==8
     for action,label in expected:
      pg.locator('#workNavSurface [data-action="'+action+'"]').first.evaluate('(el)=>el.click()')
      expect(pg.locator('#modalTitle')).to_contain_text(label)
      expect(pg.locator('#modal')).to_be_visible()
      assert pg.locator('#modal').evaluate('(el)=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1}')
      assert pg.locator('#modalTitle').evaluate("(el)=>parseFloat(getComputedStyle(el).fontSize)>=16")
      if action=='appointments':
       target=pg.locator('#modal [data-action=calendar-shift]').first
       assert target.evaluate("(el)=>parseFloat(getComputedStyle(el).fontSize)>=13 && el.getBoundingClientRect().height >= (innerWidth<680?43:35)")
       target.focus()
       expect(target).to_be_focused()
      assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
      pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
      expect(pg.locator('#modal')).not_to_be_visible()
      summary['menuChecks']+=1
     assert not errors,errors
     b.close()
   finally:proc.terminate();proc.wait(timeout=15)
 summary['testedModes'].append(beta)
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(json.dumps(summary),encoding='utf8')
print(summary)
