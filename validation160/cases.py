import os, socket, subprocess, tempfile, time, urllib.request, json, sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parent
runtime=Path(sys.argv[1]).resolve()

creator="""(async()=>{
   const A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs');
   const v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic158-Local!');
   const S=C.createState(Date.now(),false),now=Date.now();
   S.patients=[{id:'synthetic-a',name:'가상알림',chart:'00042',createdAt:now},{id:'synthetic-b',name:'동명이인',chart:'00043',createdAt:now},{id:'synthetic-c',name:'동명이인',chart:'00055',createdAt:now},{id:'synthetic-d',name:'가상복구',chart:'00056',createdAt:now}];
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
    def page(c,path):
     pg=c.new_page(); pg.set_default_timeout(5000)
     pg.on('pageerror',lambda ex:print('PAGE ERROR',path,str(ex),flush=True))
     pg.goto(origin+path,wait_until='domcontentloaded')
     return pg
    desk=context('desk','manual') # local receiver setting intentionally differs
    role={'station':'frontdesk','chatHost':True,'privacy':False,'target':'therapy','phrases':[]}
    diag=desk.request.get(origin+'/api/me').json()
    desk.add_init_script("""(() => {
      const k='refoum-fix67-quick-green-v1:' + ACCOUNT;
      if (!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify({source:'therapy',target:'frontdesk'}));
      if(location.pathname.includes('/fix67/') && !location.search.includes('embedded=1'))window.__REFOUM_UNIFIED_CONTEXT__=HOST;
    })()""".replace('ACCOUNT',json.dumps(diag['id'])).replace('HOST',json.dumps(role)))
    rc=context('therapy','therapy'); receiver=page(rc,'/')
    expect(receiver.locator('#flowDockCall')).to_be_visible()
    count=lambda : receiver.locator('#queueCallNotices .queue-call-card')
    api_state=lambda: owner.request.get(origin+'/api/state').json()['state']
    def chart_for(scope,field,button,name,choice,chart=None,receiver_route=None):
     field.fill(name);button.click()
     dialog=scope.get_by_role('dialog',name='환자 차트번호 확인')
     expect(dialog).to_be_visible()
     if receiver_route:expect(dialog).to_contain_text(receiver_route)
     if chart:dialog.get_by_label('차트번호').fill(chart)
     dialog.get_by_role('button',name=choice,exact=True).click()
    def select(scope,name,choice,chart=None):
     return chart_for(scope,scope.locator('.query input'),scope.locator('.query .call'),name,choice,chart,'안내데스크 → 물리치료실')
    quick=page(desk,'/fix67/index.html?view=quick')
    posts=[]
    quick.on('request',lambda r: posts.append(r.post_data_json) if r.method=='POST' and r.url.endswith('/api/desk/chat-call') else None)
    expect(quick.locator('.connection')).to_have_text('서버 연결')
    select(quick,'가상알림','확인 후 호출')
    expect(count()).to_have_count(1)
    assert posts[-1]['sourceMode']=='frontdesk' and posts[-1]['targetStation']=='therapy' and posts[-1]['chart']=='00042'
    select(quick,'가상알림','확인 후 호출')
    expect(quick.locator('.feedback')).to_contain_text('방금 안내했습니다.')
    expect(quick.get_by_role('button',name='전송 결과 확인',exact=True)).to_be_hidden()
    select(quick,'테스트','확인 후 호출','00990')
    expect(count()).to_have_count(2)
    st=api_state(); assert sum(x['chart']=='00990' for x in st['queue'])==1
    print('PASS Quick WebView-like context: stale receiver setting cannot route calls backward; known/new/cooldown',flush=True)

    fresh=page(desk,'/?view=frontdesk')
    expect(fresh.locator('#flowDockCall')).to_be_visible()
    fresh.locator('[data-action="split-tools-quick"]').click()
    fresh.get_by_role('button',name='사이드바로 열기').click()
    pane_host=fresh.locator('#flowQuickFrame')
    expect(pane_host).to_have_attribute('src',re.compile(r'[?&]source=frontdesk&target=therapy'))
    pane=fresh.frame_locator('#flowQuickFrame')
    select(pane,'동명이인','00055')
    expect(count()).to_have_count(3)
    assert any(q['chart']=='00055' and q.get('identityPatientId')=='synthetic-c' for q in api_state()['queue'])
    assert not any(q['chart']=='00043' for q in api_state()['queue'])
    print('PASS Web Quick side panel: actual chosen namesake and frontdesk-to-therapy popup',flush=True)


    dock=fresh.locator('#flowDockCall')
    chart_for(fresh,dock.locator('input'),dock.locator('button'),'동명이인','취소',None,'안내데스크 → 물리치료실')
    expect(dock.locator('output')).to_contain_text('취소')
    expect(count()).to_have_count(3)
    chart_for(fresh,dock.locator('input'),dock.locator('button'),'00043','확인 후 호출',None,'안내데스크 → 물리치료실')
    expect(count()).to_have_count(4)
    expect(dock.locator('output')).to_have_text('수신 확인')
    assert sum(x['chart']=='00043' for x in api_state()['queue'])==1
    print('PASS Dock chart confirmation/cancel/leading zeros and received status',flush=True)

    rec=page(desk,'/reception.html')
    expect(rec.locator('#send')).to_be_enabled()
    rec.locator('#callName').fill('00055')
    rec.locator('#callTarget').select_option('manual')
    man=context('therapy','manual');manual=page(man,'/?view=manual')
    expect(manual.locator('#flowDockCall')).to_be_visible()
    with rec.expect_response(lambda r:r.url.endswith('/api/desk/announce') and r.request.method=='POST') as response:
     rec.locator('#send').click(); dlg=rec.get_by_role('dialog',name='환자 차트번호 확인')
     expect(dlg).to_contain_text('00055');dlg.get_by_role('button',name='네, 맞습니다',exact=True).click()
    res=response.value
    assert res.ok and res.json()['registration']['status']=='waiting'
    assert res.request.post_data_json['sourceMode']=='frontdesk' and res.request.post_data_json['targetStation']=='manual'
    expect(manual.locator('#queueCallNotices .queue-call-card')).to_have_count(1)
    assert sum(q['chart']=='00055' for q in api_state()['queue'])==1
    print('PASS Reception web: chart confirm, same waiting entry reused, selected recipient only',flush=True)
    rec.close();manual.close()

    dropped=[]
    def after_commit(route):
     dropped.append(route.request.post_data_json['requestId'])
     if len(dropped)==1:
      result=route.fetch()
      assert result.ok,result.text()
      route.abort('failed')
     else:route.continue_()
    quick.route('**/api/desk/chat-call',after_commit)
    select(quick,'가상복구','확인 후 호출')
    expect(count()).to_have_count(5)
    expect(quick.locator('.feedback')).to_contain_text('저장을 확인')
    assert len(dropped)==1
    st=api_state()
    assert sum(x['chart']=='00056' for x in st['queue'])==1
    assert sum(x['callName']=='가상복구' for x in st['deskCallStatuses'])==1
    print('PASS Lost POST response: saved result recovered, no duplicate registration or popup',flush=True)

    # Reverse path through actual browser app with a distinct receiving station.
    rev_ctx=context('desk','frontdesk'); rev=page(rev_ctx,'/?view=frontdesk')
    expect(rev.locator('#flowDockCall')).to_be_visible()
    rdock=receiver.locator('#flowDockCall')
    chart_for(receiver,rdock.locator('input'),rdock.locator('button'),'00042','확인 후 호출',None,'물리치료실 → 안내데스크')
    expect(rev.locator('#queueCallNotices .queue-call-card')).to_have_count(1,timeout=10000)
    print('PASS Reverse therapy-to-frontdesk call appears on the receiving browser',flush=True)
    b.close()
  finally:
   proc.terminate();proc.wait(timeout=5)
main()
