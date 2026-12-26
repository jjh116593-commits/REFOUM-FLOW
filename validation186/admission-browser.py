import json,os,socket,subprocess,sys,tempfile,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
runtime=Path(sys.argv[1] if len(sys.argv)>1 else 'runtime').resolve()
out=Path('proof');out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as data, socket.socket() as sock:
 sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
 origin=f'http://127.0.0.1:{port}'
 creator="""(async()=>{const A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs');
 const v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic186-Local!');
 let s=C.createState(Date.now(),false);
 for(const [i,name] of ['김하늘','한수민','강윤서','박시윤'].entries())s=C.reduce(s,{type:'QUEUE_ADD',chart:String(1234+i),name},Date.now()+i,'test');
 fs.writeFileSync(process.env.DATA_DIR+'/board.enc',JSON.stringify(A.seal(s,v.key)));process.stdout.write(v.key.toString('base64'))})()"""
 env=dict(os.environ,DATA_DIR=data,APP_MODE='local-secure',PORT=str(port),HOST='127.0.0.1',PUBLIC_ORIGIN=origin,FLOW_LUNCH_ENABLED='0')
 env['PT_DATA_KEY']=subprocess.check_output(['node','-e',creator],cwd=runtime,env=env,text=True)
 proc=subprocess.Popen(['node','server/server.cjs'],cwd=runtime,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 try:
  for _ in range(100):
   try:
    with urllib.request.urlopen(origin+'/api/config',timeout=2) as f: version=json.load(f)['version'];break
   except OSError:time.sleep(.1)
  else:raise RuntimeError('start failed')
  with sync_playwright() as pw:
   b=pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME'),args=['--disable-dev-shm-usage'])
   errors=[]
   def screen(place,url='/',w=1520):
    c=b.new_context(viewport={'width':w,'height':880},locale='ko-KR',timezone_id='Asia/Seoul')
    assert c.request.post(origin+'/api/auth/login',headers={'Origin':origin,'X-Care-Version':version},data={'email':'owner','password':'Synthetic186-Local!'}).ok
    c.add_init_script("localStorage.setItem('pt-board-station-v1910','"+place+"');localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));localStorage.setItem('refoum-signal-privacy','off');localStorage.setItem('refoum-reception-privacy','off');")
    p=c.new_page();p.set_default_timeout(9500)
    p.on('pageerror',lambda ex:(print('pageerror',str(ex)[:210]),errors.append(str(ex))))
    p.on('response',lambda v:print('HTTP FAIL',v.status,v.url) if v.status>=400 and ('admit186' in v.url or 'admission186' in v.url) else None)
    p.on('dialog',lambda d:d.accept())
    p.goto(origin+url,wait_until='domcontentloaded');return p
   def ready(p,js):
    for _ in range(130):
     if p.evaluate(js):return
     p.wait_for_timeout(80)
    raise AssertionError(js)
   a=screen('therapy'); d=screen('frontdesk','/fix67/index.html?view=quick&source=frontdesk&mode=all',400)
   def info(p,key):
    print(key,p.evaluate("()=>[window.RF186?.station(),window.RF186?.rows()?.length,window.RF186?.online(),document.body.innerText.slice(0,270)]"))
    p.screenshot(path=str(out/(key+'.png')))
   ready(a,'window.RF186?.online() && window.RF186?.rows().length === 4')
   ready(d,"window.RF186?.online() && !document.querySelector('.rf186box')")
   a.wait_for_timeout(400)
   info(a,'sender');info(d,'desk')
   call=a.locator('#waitingDock [data-action=call-waiting]').first
   print('calls',a.locator('[data-action=call-waiting]').count())
   call.click()
   answer=d.locator('.r186main').first;expect(answer).to_be_visible()
   info(d,'desk-rec');info(a,'flow')
   a.locator("[data-action=work19-away]").first.evaluate("(el)=>el.click()")
   a.locator("[data-action=work19-away-start]").first.click()
   expect(a.locator('#work19Away')).to_be_visible()
   d.get_by_role('button',name='화장실',exact=True).first.click()
   expect(d.locator('.r186main').first).to_have_text('환자 복귀')
   ready(a,"RF186.rows().some(r=>r.reason==='화장실')")
   assert a.locator('#work19Away .rf186msg').count()==0
   a.locator('#work19Away button').click()
   d.locator('.r186main').first.click()
   expect(a.locator('#waitingDock [data-stage=back]').first).to_be_visible()
   call.click();expect(answer).to_be_visible();answer.click()
   expect(a.locator('#waitingDock [data-stage=moving]').first).to_be_visible()
   info(a,'moving')
   s=screen('therapy','/fix67/index.html?view=quick&source=therapy&mode=all',365)
   ready(s,'window.RF186?.online() && window.RF186?.rows().length === 4')
   s.wait_for_timeout(380);info(s,'quick')
   s.locator('.queue').get_by_role('button',name='호출',exact=True).first.click()
   expect(answer).to_be_visible();answer.click();s.wait_for_timeout(440)
   ready(s,"RF186.rows().filter(r=>r.status==='moving').length === 2")
   info(s,'quick-rec')
   d.close()
   ready(a,'!RF186.online()')
   assert a.evaluate("RF186.rows().filter(r=>r.status==='moving').length") == 2
   print("PASS FLOW and Quick requests, privacy lock, away, return, manual re-call, desk reply, disconnection")
   assert not errors,errors
   b.close()
 finally:
  proc.terminate();proc.wait(timeout=6)
