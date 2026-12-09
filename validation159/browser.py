import os, socket, subprocess, tempfile, time, urllib.request, json, sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
runtime=Path(os.environ.get('REFOUM_RUNTIME',sys.argv[1])).resolve()
opt=sys.argv[2] if len(sys.argv)>2 else 'all'
creator="""(async()=>{
   const A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs');
   const v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic158-Local!');
   const S=C.createState(Date.now(),false),now=Date.now();
   S.patients=[{id:'synthetic-a',name:'가상알림',chart:'00042',createdAt:now}];
   fs.writeFileSync(process.env.DATA_DIR+'/board.enc',JSON.stringify(A.seal(S,v.key)));process.stdout.write(v.key.toString('base64'));v.key.fill(0);
 })()"""
def main():
 with tempfile.TemporaryDirectory(prefix='refoum-audio-isolated-') as data:
  with socket.socket() as sock:
   sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
  origin=f'http://127.0.0.1:{port}'
  env=dict(os.environ,DATA_DIR=data,APP_MODE='local-secure',PORT=str(port),HOST='127.0.0.1',PUBLIC_ORIGIN=origin,FLOW_LUNCH_ENABLED='0')
  env['PT_DATA_KEY']=subprocess.check_output(['node','-e',creator],cwd=runtime,env=env,text=True)
  proc=subprocess.Popen(['node','server/server.cjs'],cwd=runtime,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
  try:
   for _ in range(80):
    try:
     with urllib.request.urlopen(origin+'/api/config',timeout=.5) as f: version=json.load(f)['version'];break
    except OSError: time.sleep(.1)
   else: raise RuntimeError(proc.stdout.read(3400).decode(errors='replace') if proc.poll() is not None else 'Local server stalled')
   with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('REFOUM_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=document-user-activation-required'])
    headers={'Origin':origin,'X-Care-Version':version}
    owner=b.new_context()
    def auth(c,role):
     u,pw=(role,'Synthetic-'+role+'-Only158!') if role!='owner' else ('owner','Synthetic158-Local!')
     res=c.request.post(origin+'/api/auth/login',headers=headers,data={'email':u,'password':pw});assert res.ok,res.text()
    auth(owner,'owner')
    for role in ('desk','therapy'):
     res=owner.request.post(origin+'/api/accounts',headers=headers,data={'action':'create','username':role,'password':'Synthetic-'+role+'-Only158!','role':'staff','permissions':['view','call','message']});assert res.ok,res.text();auth(owner,'owner')
    def context(role, station, marker='none'):
     c=b.new_context(viewport={'width':1420,'height':950},locale='ko-KR')
     auth(c,role)
     c.add_init_script("""(() => {
       const expectedStation=STATION; const marker=MARKER;
       if(!localStorage.getItem('pt-board-station-v1910')) localStorage.setItem('pt-board-station-v1910',expectedStation);
       if(!localStorage.getItem('pt-board-work-v3')) localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));
       window.audioTrace={tones:0, utterances:0, state:'none', activated:false};
       const Base=window.AudioContext; window.AudioContext=class extends Base{
         async resume(){if((marker==='gesture'||marker==='dismissed')&&!window.audioTrace.activated)await new Promise(resolve=>window.addEventListener('pointerdown', resolve, {once:true}));const result=await super.resume();window.audioTrace.state=this.state;return result;}
         constructor(...args){super(...args);window.audioTrace.state=this.state;this.addEventListener('statechange',()=>{window.audioTrace.state=this.state;});}
         createGain(){const n=super.createGain();const connect=n.connect.bind(n);n.connect=(...args)=>{if(args[0]!==this.destination)return connect(...args);return n;};return n;}
         createBufferSource(){const n=super.createBufferSource();const start=n.start.bind(n);n.start=(...args)=>{if(this.state==='running'&&((marker!=='gesture'&&marker!=='dismissed')||window.audioTrace.activated))++window.audioTrace.tones;return start(...args);};return n;}
       };
       const speak=window.speechSynthesis.speak.bind(window.speechSynthesis);window.speechSynthesis.speak=(u)=>{window.audioTrace.utterances++;speak(u);};
       window.addEventListener('pointerdown',e=>{if(e.isTrusted)window.audioTrace.activated=true;},true);
       if(marker==='muted')localStorage.setItem('pt-board-call-voice-v1935','false');
     })()""".replace('STATION',json.dumps(station)).replace('MARKER',json.dumps(marker)))
     return c
    def poll(pg, expr, timeout=5000):
     until=time.monotonic()+timeout/1000
     while time.monotonic()<until:
      if pg.evaluate(expr):return
      pg.wait_for_timeout(90)
     raise AssertionError('Timeout observing '+expr+' '+str(pg.evaluate('({...audioTrace})')))
    def page(c,path):
     pg=c.new_page(); pg.set_default_timeout(5000)
     pg.on('pageerror',lambda ex:print('PAGE ERROR',path,str(ex),flush=True))
     pg.goto(origin+path,wait_until='domcontentloaded')
     return pg
    sender=page(context('desk','frontdesk'),'/?view=frontdesk')
    expect(sender.locator('#flowDockCall')).to_be_visible(timeout=13000)
    def call():
     d=sender.locator('#flowDockCall');d.locator('input').fill('00042');d.get_by_role('button',name='호출',exact=True).click()
     dialog=sender.get_by_role('dialog',name='환자 차트번호 확인');expect(dialog).to_be_visible()
     dialog.get_by_role('button',name='확인 후 호출',exact=True).click()
    assert opt in ('gesture','lease','signal','all','muted','same-station','dismissed'),opt
    if opt in ('gesture','all','muted','dismissed'):
     c=context('therapy','therapy',opt)
     pg=page(c,'/');expect(pg.locator('#flowDockCall')).to_be_visible()
     if opt=='muted':expect(pg.locator('#workCallStatus')).to_contain_text('수신 OFF')
     call();card=pg.locator('#queueCallNotices .queue-call-card');expect(card).to_have_count(1,timeout=10000)
     before=pg.evaluate('({...audioTrace})');assert before['tones']==0 and not before['activated'],before
     print('NEW WEB TAB POPUP, BEFORE GESTURE',before,flush=True)
     if opt=='dismissed':
      card.get_by_role('button',name='닫기',exact=True).click()
      expect(card).to_have_count(0)
      pg.wait_for_timeout(1600)
      assert pg.evaluate('audioTrace.tones')==0
      print('PASS dismissed call does not play on activation',flush=True)
     elif opt=='muted':
      pg.mouse.click(15,15);pg.wait_for_timeout(400)
      assert pg.evaluate('audioTrace.tones')==0
      print('PASS explicit browser mute retained',flush=True)
     else:
      pg.mouse.click(15,15)
      poll(pg,"audioTrace.state==='running'",timeout=5000)
      try: poll(pg,'audioTrace.tones === 1',timeout=3200)
      except:
       print('MISSED CALL after receiver activation',pg.evaluate('({...audioTrace})'),flush=True)
       raise
      pg.wait_for_timeout(400);assert pg.evaluate('audioTrace.tones')==1
      print('PASS pending call bell once after trusted gesture',pg.evaluate('({...audioTrace})'),flush=True)
     c.close()
    if opt in ('lease','all','same-station'):
     c=context('therapy','therapy')
     pg=page(c,'/');expect(pg.locator('#flowDockCall')).to_be_visible();pg.locator('#workCallStatus').click()
     poll(pg,"audioTrace.state==='running'")
     isolated=page(c,'/signal.html');expect(isolated.locator('#audio')).to_be_visible();expect(isolated.locator('#status')).to_contain_text('서버 연결됨')
     if opt!='same-station':
      with isolated.expect_response(lambda r:'/api/calls/pending?station=manual&' in r.url and r.ok, timeout=11000):
       isolated.locator('#signalStation').select_option('manual')
     isolated.locator('#audio').click();expect(isolated.locator('#audio')).to_have_text('호출 소리 ON')
     poll(pg,"Object.keys(localStorage).some(k=>k.startsWith('refoum-web-signal-receiver:'))")
     if opt=='same-station':
      poll(isolated,'audioTrace.tones>=1');before=isolated.evaluate('audioTrace.tones')
      call();expect(pg.locator('#queueCallNotices .queue-call-card')).to_have_count(1,timeout=10000)
      poll(isolated,f'audioTrace.tones==={before+1}',timeout=7000)
      assert pg.evaluate('audioTrace.tones')==0
      print('PASS same-station tabs dispatch exactly once with the web SIGNAL tab active',flush=True)
      c.close();b.close();return
     call();expect(pg.locator('#queueCallNotices .queue-call-card')).to_have_count(1,timeout=10000)
     try: poll(pg,'audioTrace.tones === 1',timeout=3500)
     except:
      print('WRONG STATION SILENCES WEB',pg.evaluate('({...audioTrace})'),flush=True)
      raise
     print('PASS other-station web SIGNAL does not suppress reception',flush=True);c.close()
    if opt=='signal':
     c=context('therapy','therapy');pg=page(c,'/signal.html');expect(pg.locator('#status')).to_contain_text('서버 연결됨')
     pg.locator('#audio').click();expect(pg.locator('#audio')).to_have_text('호출 소리 ON')
     poll(pg,'audioTrace.tones>=1',timeout=5000)
     pg.reload(wait_until='domcontentloaded');expect(pg.locator('#status')).to_contain_text('서버 연결됨')
     call();expect(pg.locator('#inbox .call-card')).to_have_count(1,timeout=10000)
     expect(pg.locator('#audio')).to_have_text(re.compile('호출 소리 (ON|켜기.*일시)'))
     pg.mouse.click(15,15);poll(pg,'audioTrace.tones>=1',timeout=4500)
     print('PASS web SIGNAL restores chosen sound after reload and alerts for new call',flush=True);c.close()
    b.close()
  finally:
   proc.terminate();proc.wait(timeout=5)
main()
