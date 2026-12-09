"""v158 user-entry tests: isolated synthetic app, no network beyond local test server."""
import json, os, re, socket, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root=Path(__file__).resolve().parent
runtime=Path(os.environ.get('REFOUM_RUNTIME') or root/'runtime').resolve()
out=Path(os.environ.get('REFOUM_PROOF_DIR') or root/'reports').resolve()
out.mkdir(exist_ok=True,parents=True)
scenario=sys.argv[1] if len(sys.argv)>1 else 'all'
assert scenario in ('all','call','sidebar')
with tempfile.TemporaryDirectory(prefix='refoum-v158-synthetic-') as data:
 with socket.socket() as sock:
  sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
 origin=f'http://127.0.0.1:{port}'
 creator='''(async()=>{
   const A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs');
   const v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic158-Local!');
   const S=C.createState(Date.now(),false);
   const now=Date.now();S.patients=[{id:'synthetic-a',name:'가상단일',chart:'00042',createdAt:now},{id:'synthetic-b',name:'가상동명',chart:'00085',createdAt:now},{id:'synthetic-c',name:'가상동명',chart:'00098',createdAt:now},{id:'synthetic-d',name:'가상격리',chart:'00777',createdAt:now}];
   fs.writeFileSync(process.env.DATA_DIR+'/board.enc',JSON.stringify(A.seal(S,v.key)));process.stdout.write(v.key.toString('base64'));v.key.fill(0);
 })()'''
 env=dict(os.environ,DATA_DIR=data,APP_MODE='local-secure',PORT=str(port),HOST='127.0.0.1',PUBLIC_ORIGIN=origin,FLOW_LUNCH_ENABLED='0')
 env['PT_DATA_KEY']=subprocess.check_output(['node','-e',creator],cwd=runtime,env=env,text=True)
 proc=subprocess.Popen(['node','server/server.cjs'],cwd=runtime,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 try:
  for _ in range(100):
   try:
    with urllib.request.urlopen(origin+'/api/config',timeout=2) as f: version=json.load(f)['version'];break
   except OSError: time.sleep(.1)
  else: raise RuntimeError('Private fixture startup failed: '+proc.stdout.read(1600).decode(errors='replace'))
  with sync_playwright() as p:
   local_chrome=root/'../refoum-v157-work/chrome-test/chrome-headless-shell-linux64/chrome-headless-shell'
   browser=p.chromium.launch(executable_path=os.environ.get('REFOUM_CHROME') or (str(local_chrome) if local_chrome.is_file() else None),args=['--no-sandbox','--disable-dev-shm-usage'])
   headers={'Origin':origin,'X-Care-Version':version}
   admin=browser.new_context()
   assert admin.request.post(origin+'/api/auth/login',headers=headers,data={'email':'owner','password':'Synthetic158-Local!'}).ok
   for role in ('desk','therapy'):
    assert admin.request.post(origin+'/api/accounts',headers=headers,data={'action':'create','username':role+'-v158','password':'Synthetic-'+role+'-Only158!','role':'staff','permissions':['view','call','message']}).ok
    assert admin.request.post(origin+'/api/auth/login',headers=headers,data={'email':'owner','password':'Synthetic158-Local!'}).ok
   errors=[]
   def new_screen(role, receive_station, view='/'):
    c=browser.new_context(viewport={'width':1600,'height':980},locale='ko-KR',timezone_id='Asia/Seoul')
    login=c.request.post(origin+'/api/auth/login',headers=headers,data={'email':role+'-v158','password':'Synthetic-'+role+'-Only158!'})
    assert login.ok,login.text()
    c.add_init_script("try{localStorage.setItem('pt-board-station-v1910', "+json.dumps(receive_station)+");if(!localStorage.getItem('pt-board-work-v3'))localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));}catch{}")
    pg=c.new_page();pg.set_default_timeout(4000)
    pg.on('pageerror',lambda ex: errors.append(str(ex)))
    pg.goto(origin+view,wait_until='domcontentloaded')
    expect(pg.locator('#flowDockCall')).to_be_visible(timeout=7000)
    return c,pg
   c,pg=new_screen('therapy','therapy')
   def has_leave_warning(page):
    return page.evaluate("(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()")
   def count(name):
    state=admin.request.get(origin+'/api/state').json()['state']
    return len([row for row in state.get('deskCallStatuses',[]) if row['callName']==name])
   if scenario in ('call','all'):
    dock=pg.locator('#flowDockCall');field=dock.locator('input')
    # Verify the lower name field does not swell to the primary button or overlap adjacent UI.
    previous_viewport=pg.viewport_size
    for width, height in [(1600,980),(420,700),(340,510)]:
     pg.set_viewport_size({'width':width,'height':height})
     expect(dock).to_be_visible()
     pg.wait_for_function("(()=>{const e=document.querySelector('#flowDockCall');return !!e&&!!e.style.bottom})()")
     field.focus()
     metrics=dock.evaluate("""e=>{
       const rect=x=>{const r=x.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,w:r.width,h:r.height,cy:(r.top+r.bottom)/2};};
       const nav=document.querySelector('#r9Access'),mob=document.querySelector('#mobileNav'), input=e.querySelector('input'),btn=e.querySelector('button'),label=e.querySelector('.flow-dock-input'),route=e.querySelector('.flow-dock-route'),row=e.querySelector('.flow-dock-row'), computed=getComputedStyle(e);
       return {dock:rect(e),nav:rect(nav),mobile:mob&&getComputedStyle(mob).display!=='none'?rect(mob):null,input:rect(input),btn:rect(btn),label:rect(label),route:rect(route),row:rect(row),padTop:parseFloat(computed.paddingTop),padBottom:parseFloat(computed.paddingBottom),focus:getComputedStyle(label).outlineStyle,active:document.activeElement===input,dpr:devicePixelRatio};
     }""")
     assert 28<=metrics['input']['h']<=36,metrics
     assert metrics['btn']['h']>=44 and abs(metrics['label']['cy']-metrics['btn']['cy'])<=1,metrics
     assert all(metrics[k]>=8 for k in ('padTop','padBottom')),metrics
     assert metrics['dock']['h']<=70,metrics
     assert metrics['active'] and metrics['focus']!='none',metrics
     assert metrics['dock']['bottom']+6<=metrics['nav']['top'] and metrics['dock']['left']>=0 and metrics['dock']['right']<=width+1,metrics
     mobile=metrics['mobile']
     if mobile and mobile['top']>0 and mobile['h']>0:
      assert metrics['nav']['bottom']<=mobile['top']+1,metrics
     if width==340:
      assert metrics['route']['bottom']<=metrics['input']['top']+1,metrics
      field.fill('00042');dock.get_by_role('button',name='호출',exact=True).click()
      compact_dialog=pg.get_by_role('dialog',name='환자 차트번호 확인')
      expect(compact_dialog).to_be_visible()
      expect(compact_dialog).to_contain_text('00042')
      compact_dialog.get_by_role('button',name='취소',exact=True).click()
      assert count('가상단일')==0
      field.fill('');field.blur();dock.screenshot(path=out/'dock-compact-158.png')
     if width==1600:
      field.blur();dock.screenshot(path=out/'dock-normal-158.png')
     print(f"PASS dock sizing at {width}x{height}: field {metrics['input']['h']}px / button {metrics['btn']['h']}px / container {metrics['dock']['h']}px",flush=True)
    pg.set_viewport_size(previous_viewport)
    field.fill('가상단일');dock.get_by_role('button',name='호출',exact=True).click()
    dialog=pg.get_by_role('dialog',name='환자 차트번호 확인')
    expect(dialog).to_be_visible(timeout=2000)
    expect(dialog).to_contain_text('00042')
    expect(dialog).to_contain_text('안내데스크')
    assert count('가상단일')==0
    dialog.get_by_role('button',name='취소',exact=True).click()
    assert count('가상단일')==0
    # Canceling the chart dialog retains the deliberate unsent query. Use the
    # application's own guard state, without mocking or auto-dismissing the draft.
    assert has_leave_warning(pg)
    field.fill('')
    assert not has_leave_warning(pg),"Cleared dock query must not leave a phantom unsaved edit"
    print('PASS registered exact chart confirmation, cancellation, and draft warning')
    for query,choice in [('00042','확인 후 호출'),('가상동명','00098')]:
     field.fill(query);dock.get_by_role('button',name='호출',exact=True).click()
     expect(dialog).to_be_visible()
     if choice=='00098':expect(dialog.locator('.chart-number')).to_have_count(2)
     if query=='00042':pg.screenshot(path=out/'dock-confirm-158.png')
     dialog.get_by_role('button',name=choice,exact=True).click()
     expect(dock.locator('output')).to_contain_text('수신 미확인',timeout=6000)
    assert count('가상단일')==count('가상동명')==1
    field.fill('가상신규');dock.get_by_role('button',name='호출',exact=True).click()
    expect(dialog.get_by_role('textbox',name='차트번호')).to_be_visible()
    dialog.get_by_role('textbox',name='차트번호').fill('00022')
    dialog.get_by_role('button',name='확인 후 호출',exact=True).click()
    expect(dock.locator('output')).to_contain_text('수신 미확인',timeout=6000)
    assert count('가상신규')==1
    print('PASS numeric, same-name, manual leading-zero chart paths')
    dc,dp=new_screen('desk','frontdesk','/?view=frontdesk')
    th_in=pg.locator('#queueCallNotices .queue-call-card')
    de_in=dp.locator('#queueCallNotices .queue-call-card')
    for sender,receiver,name,dst,loss in [(pg,de_in,'가상격리','frontdesk','after'),(dp,th_in,'가상동명','therapy','before')]:
     attempts=[]
     def break_send(route):
      body=route.request.post_data_json
      assert body['targetStation']==dst,(body,dst)
      attempts.append(body['requestId'])
      assert body.get('chart') in ('00777','00085')
      if len(attempts)==1 and loss=='before':route.abort('timedout');return
      real=route.fetch(); assert real.ok,real.text()
      if len(attempts)==1 and loss=='after':route.abort('timedout');return
      route.fulfill(response=real)
     sender.route('**/api/desk/chat-call',break_send)
     d=sender.locator('#flowDockCall')
     d.locator('input').fill(name);d.get_by_role('button',name='호출',exact=True).click()
     dialog=sender.get_by_role('dialog',name='환자 차트번호 확인')
     dialog.get_by_role('button',name='00085' if dst=='therapy' else '확인 후 호출',exact=True).click()
     expect(d.locator('output')).to_contain_text('수신 확인',timeout=10000)
     expect(receiver.filter(has_text=name)).to_have_count(1,timeout=10000)
     assert len(set(attempts))==1 and len(attempts)==(1 if loss=='after' else 2),attempts
     sender.unroute('**/api/desk/chat-call',break_send)
    print('PASS both lower call bars, independently authenticated roles and receipt, retry and no double notification')
    # Higher reception settings and its lower dock reflect the same effective target.
    dp.locator('#fdCallTarget').select_option('manual')
    expect(dp.locator('#flowDockRoute')).to_contain_text('도수치료실')
    live=dp.locator('#flowDockCall')
    live.locator('input').fill('00098')
    live.get_by_role('button',name='호출',exact=True).click()
    choice=dp.get_by_role('dialog',name='환자 차트번호 확인')
    expect(choice).to_contain_text('도수치료실')
    dp.evaluate("document.querySelector('#fdCallTarget').value='therapy'; document.querySelector('#fdCallTarget').dispatchEvent(new Event('change',{bubbles:true}));")
    expect(choice).to_have_count(0)
    expect(dp.locator('#flowDockRoute')).to_contain_text('물리치료실')
    assert count('가상동명')==2
    # If the sender interrupts a committed response by reloading, retain only the UUID.
    reload_attempts=[]
    def interrupt(route):
     reload_attempts.append(route.request.post_data_json['requestId'])
     real=route.fetch()
     assert real.ok,real.text()
     route.abort('timedout')
    dp.route('**/api/desk/chat-call',interrupt,times=1)
    dp.route('**/api/desk/call-receipt?*',lambda r:r.abort('timedout'))
    live.locator('input').fill('가상새로고침')
    live.get_by_role('button',name='호출',exact=True).click()
    choice.get_by_role('textbox',name='차트번호').fill('00919')
    choice.get_by_role('button',name='확인 후 호출',exact=True).click()
    expect(live.locator('output')).to_contain_text('전송 결과 미확인')
    state=dp.evaluate("Object.entries(sessionStorage).filter(([k])=>k.startsWith('refoum-dock-last-request:')).map(([,v])=>JSON.parse(v))")
    assert len(state)==1 and set(state[0])=={'id','at'} and state[0]['id']==reload_attempts[0]
    dp.unroute('**/api/desk/call-receipt?*')
    dp.reload(wait_until='domcontentloaded')
    expect(live.locator('output')).to_contain_text('수신 확인',timeout=10000)
    expect(th_in.filter(has_text='가상새로고침')).to_have_count(1)
    assert count('가상새로고침')==1 and len(reload_attempts)==1
    print('PASS configured route is shown; stale modal cancelled; committed interrupted send recovered after reload without duplicate or patient data persisted')
    assert dock.locator('output').get_attribute('data-state')=='received'
    # Close inbound popups before measuring sender controls; keep the RECEIVED line in the dock.
    for notices in (th_in,de_in):
     for _ in range(notices.count()):
      notices.first.get_by_role('button',name='알림 닫기').click()
     expect(notices).to_have_count(0)


   if scenario in ('sidebar','all'):
    from uuid import uuid4
    def action(s):return pg.locator('#flowToolButtons [data-action="split-tools-'+s+'"]')
    if not action('quick').is_visible():pg.locator('#workSidebarToggle').click()
    for kind in ('quick','chat'):
     action(kind).click()
     pg.locator('#flowOpenChoices').get_by_role('button',name='사이드바로 열기').click()
    side=pg.locator('#flowToolsSide')
    frame=pg.frame_locator('#flowQuickFrame')
    expect(frame.locator('.query input')).to_be_visible()
    expect(frame.locator('#r9QuickLayout, .r9-chat-pane, .title-tools, .titlebar')).to_have_count(0)
    expect(frame.get_by_role('button',name='빠른 호출 설정')).to_have_count(1)
    quick_input=frame.locator('.query input')
    quick_input.fill('합성 검색 초안')
    quick_queue=frame.locator('[data-panel="queue"]')
    expect(quick_queue).to_have_attribute('aria-expanded','true')
    quick_queue.click()
    expect(quick_queue).to_have_attribute('aria-expanded','false')
    mounted_frame=side.locator('#flowQuickFrame').element_handle()
    expect(side.locator('#staffChatWindow')).to_have_count(1)
    grip=side.get_by_role('separator',name='간편업무와 직원 채팅 높이 조절')
    expect(grip).to_be_visible()
    chat=side.locator('#staffChatWindow')
    compose=chat.locator('form[data-chat-form=chat] textarea')
    expect(compose).to_be_visible()
    history=chat.locator('.staff-chat-history').first
    lines=history.locator('[data-chat-row]')
    for i in range(1,9):
     response=admin.request.post(origin+'/api/signal/chat',headers=headers,data={
        'text':f'합성 직원 채팅 {i} · 장비 점검 확인 중입니다.',
        'requestId':str(uuid4()),
     })
     assert response.ok,response.text()
    expect(lines).to_have_count(8)
    compose.fill('합성 입력 초안')
    height=chat.bounding_box()['height']
    grip.focus();grip.press('ArrowUp')
    assert chat.bounding_box()['height']>height+6
    grip.press('ArrowDown')
    box=grip.bounding_box()
    pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
    pg.mouse.down();pg.mouse.move(box['x']+box['width']/2,box['y']-32,steps=4);pg.mouse.up()
    stored=int(grip.get_attribute('aria-valuenow'))
    assert chat.bounding_box()['height']>height+12
    side.screenshot(path=out/'sidebar-split-158.png')
    side.get_by_role('button',name='간편업무',exact=True).click()
    expect(grip).to_be_hidden()
    assert chat.bounding_box()['height']>height+50
    expect(compose).to_have_value('합성 입력 초안')
    side.screenshot(path=out/'sidebar-chat-only-158.png')
    side.get_by_role('button',name='간편업무',exact=True).click()
    expect(grip).to_be_visible()
    assert abs(int(grip.get_attribute('aria-valuenow'))-stored)<=2
    assert mounted_frame.evaluate('node=>node===document.querySelector("#flowQuickFrame")')
    expect(quick_input).to_have_value('합성 검색 초안')
    expect(quick_queue).to_have_attribute('aria-expanded','false')
    notes=chat.locator('[data-chat-tab="notes"]')
    notes.click()
    note_input=chat.locator('form[data-chat-form=notes] textarea')
    note_input.fill('합성 쪽지 초안')
    quick_button=side.get_by_role('button',name='간편업무',exact=True)
    quick_button.click();quick_button.click()
    expect(notes).to_have_attribute('aria-pressed','true')
    expect(note_input).to_have_value('합성 쪽지 초안')
    chat.locator('[data-chat-tab="chat"]').click()
    expect(compose).to_have_value('합성 입력 초안')
    pg.locator('#privacyButton').evaluate('button=>button.click()')
    expect(side.locator('#flowQuickFrame')).to_have_attribute('src',re.compile(r'[?&]privacy=1'))
    expect(quick_input).to_have_value('')
    assert not mounted_frame.evaluate('node=>node.isConnected')
    pg.locator('#privacyButton').evaluate('button=>button.click()')
    expect(quick_input).to_be_visible()
    pg.reload(wait_until='domcontentloaded')
    expect(grip).to_be_visible(timeout=7000)
    assert abs(int(grip.get_attribute('aria-valuenow'))-stored)<=2
    for w,h in [(700,720),(400,630),(340,510)]:
     pg.set_viewport_size({'width':w,'height':h})
     side.scroll_into_view_if_needed()
     expect(compose).to_be_visible()
     expect(grip).to_be_visible()
     measure=side.evaluate('''e=>{
       const s=e.getBoundingClientRect(),q=e.querySelector('#flowQuickSide').getBoundingClientRect(),c=e.querySelector('#flowChatSide').getBoundingClientRect(),f=e.querySelector('form[data-chat-form=chat]').getBoundingClientRect();
       const dock=document.querySelector('#flowDockCall'),d=dock?.getBoundingClientRect();
       const hits=sel=>{
         const node=e.querySelector(sel), r=node.getBoundingClientRect();
         return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
       };
       return {
         sw:s.width,qh:q.height,ch:c.height,height:s.height,top:s.top,bottom:s.bottom,delta:f.bottom-s.bottom,scroll:e.scrollHeight-e.clientHeight,
         controls: hits('.flow-tools-close')&&hits('#flowToolSplit')&&hits('form[data-chat-form=chat] textarea'),
         dockClear: !d?.height||s.right<=d.left||s.left>=d.right||s.bottom<=d.top+1
       };
     }''')
     assert measure['sw']<=w+2 and measure['height']<=h and measure['top']>=0 and measure['bottom']<=h and measure['delta']<2 and measure['scroll']<=2 and measure['ch']>=150 and measure['qh']>=65 and measure['controls'] and measure['dockClear'],measure
    # Follow the native-sized scale sequence in a fresh real sender tab; do not
    # reuse previously interrupted request state or remove its resulting banner.
    wc,wp=new_screen('therapy','manual')
    wp.set_viewport_size({'width':1018,'height':679})
    actual=wp.locator('#flowDockCall')
    if scenario=='all':
     actual.locator('input').fill('합성배율확인')
     actual.locator('button[type=submit]').click()
     cf=wp.get_by_role('dialog',name='환자 차트번호 확인')
     cf.get_by_role('textbox',name='차트번호').fill('00462')
     cf.get_by_role('button',name='확인 후 호출').click()
     expect(de_in.filter(has_text='합성배율확인')).to_have_count(1,timeout=10000)
     expect(actual.locator('output')).to_have_attribute('data-state','received',timeout=10000)
     assert not has_leave_warning(wp),"Committed dock call must not leave a phantom unsaved edit"
    for kind in ('quick','chat'):
     wp.locator(f'#flowToolButtons [data-action="split-tools-{kind}"]').evaluate('button=>button.click()')
     wp.locator('#flowOpenChoices').get_by_role('button',name='사이드바로 열기').evaluate('button=>button.click()')
    cdp=wc.new_cdp_session(wp)
    for scale,w,h in [(1,1018,679),(1.25,814,543),(1.5,679,453),(1.5,620,410)]:
     wp.set_viewport_size({'width':w,'height':h})
     cdp.send('Emulation.setDeviceMetricsOverride',dict(width=w,height=h,deviceScaleFactor=scale,mobile=False))
     wp.wait_for_function('''()=>{const p=document.querySelector('#flowToolsSide'),d=document.querySelector('#flowDockCall'),g=document.querySelector('#flowToolSplit'),c=p?.querySelector('#staffChatWindow form[data-chat-form=chat] textarea');if(!p||!d||!g||!c||p.hidden||g.hidden)return false;const a=p.getBoundingClientRect(),b=d.getBoundingClientRect(),r=c.getBoundingClientRect();return p.querySelectorAll('#staffChatWindow').length===1&&a.top>=0&&a.bottom<=innerHeight+1&&(a.right<=b.left||a.left>=b.right||a.bottom<=b.top+1)&&c.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}''',timeout=3500)
     assert wp.evaluate('devicePixelRatio')==scale
     assert wp.locator('#flowQuickSide').is_visible()
     if scenario=='all': assert actual.locator('output').get_attribute('data-state')=='received'
     if w==679:wp.locator('#flowToolsSide').screenshot(path=out/'sidebar-windows-150-158.png')
    if scenario=='all':
     leave=wp.evaluate("(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()")
     assert leave is False,'Saved call leaves no false unsaved draft on refresh'
     wp.locator('#flowToolSplit').press('ArrowUp')
     split=wp.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('refoum-flow-tools:'))")
     wp.evaluate("window.__refoumOldSyntheticDocument=true")
     wp.reload(wait_until='domcontentloaded')
     expect(wp.locator('#flowToolSplit')).to_be_visible()
     assert wp.evaluate('!window.__refoumOldSyntheticDocument')
     assert wp.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('refoum-flow-tools:'))")==split
     # A different dirty workflow still uses the unchanged global guard.
     wp.evaluate("document.querySelector('#flowDockCall input').value=' unsubmitted ';document.querySelector('#flowDockCall input').dispatchEvent(new Event('input',{bubbles:true}));")
     assert has_leave_warning(wp)
     wp.evaluate("(()=>{const f=document.createElement('form'),i=f.appendChild(document.createElement('input'));document.body.append(f);i.value='independent synthetic edit';i.dispatchEvent(new Event('input',{bubbles:true}));f.remove();const d=document.querySelector('#flowDockCall input');d.value='';d.dispatchEvent(new Event('input',{bubbles:true}));})()")
     assert has_leave_warning(wp),'Clearing the dock must not bypass the unrelated dirty-form guard' 
    wc.close()
    print('PASS native-sized 100/125/150 Chromium geometry with a positive receipt and a genuine reload' if scenario=='all' else 'PASS native-sized 100/125/150 Chromium layout in one tab')
    # Very short windows must keep a live composer and an accessible Quick view, not crop a double pane.
    compose.fill('합성 좁은 창 채팅 초안')
    tiny_draft='합성 좁은 창 검색 초안'
    small_state=pg.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('refoum-flow-tools:'))")
    for w,h in [(460,300),(426,275),(400,250)]:
     pg.set_viewport_size({'width':w,'height':h})
     expect(grip).to_be_hidden()
     expect(side.get_by_role('button',name='직원 채팅',exact=True)).to_have_attribute('aria-pressed','true')
     result=side.evaluate('''e=>{const p=e.getBoundingClientRect(),a=e.querySelector('#flowChatSide'),b=e.querySelector('form[data-chat-form=chat] textarea'),d=document.querySelector('#flowDockCall'),dr=d.getBoundingClientRect(),s=b.getBoundingClientRect(),hit=document.elementFromPoint(s.x+s.width/2,s.y+s.height/2);return {h:innerHeight,p:p.toJSON(),chat:a.getBoundingClientRect().toJSON(),input:s.toJSON(),hit:hit?.tagName,hitClass:String(hit?.className||''),clickable:b.contains(hit),calldock:dr.toJSON(),separate:p.bottom<=dr.top+1||p.right<=dr.left||p.left>=dr.right}}''')
     if not result['clickable'] or not result['separate']:pg.screenshot(path=out/f'short-webview-red-{w}.png')
     assert result['clickable'] and result['separate'],result
     expect(compose).to_have_value('합성 좁은 창 채팅 초안')
     side.get_by_role('button',name='간편업무',exact=True).press('Enter')
     expect(side.locator('#flowQuickSide')).to_be_visible()
     expect(compose).to_be_hidden()
     expect(quick_input).to_be_visible()
     if w==460:quick_input.fill(tiny_draft)
     else:expect(quick_input).to_have_value(tiny_draft)
     side.get_by_role('button',name='직원 채팅',exact=True).press('Enter')
     expect(compose).to_have_value('합성 좁은 창 채팅 초안')
     assert pg.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('refoum-flow-tools:'))")==small_state
     assert side.locator('#staffChatWindow').count()==1
    pg.set_viewport_size({'width':679,'height':453})
    expect(grip).to_be_visible()
    expect(quick_input).to_have_value(tiny_draft)
    expect(compose).to_have_value('합성 좁은 창 채팅 초안')
    assert pg.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('refoum-flow-tools:'))")==small_state
    print('PASS tiny-window keyboard panel switching, untouched drafts, saved mode and automatic split restoration')
    pg.set_viewport_size({'width':340,'height':510})
    side.screenshot(path=out/'sidebar-compact-158.png')
    side.get_by_role('button',name='업무 패널 닫기').click()
    pg.locator('#workSidebarToggle').click()
    action('quick').click()
    pg.locator('#flowOpenChoices').get_by_role('button',name='사이드바로 열기').click()
    expect(side.get_by_role('button',name='업무 패널 닫기')).to_be_focused()
    assert not pg.locator('body').evaluate('body=>body.classList.contains("work-sidebar-open")')
    side.get_by_role('button',name='업무 패널 닫기').click()
    expect(pg.locator('#workSidebarToggle')).to_be_focused()
    # Simulate scaled desktop layout with matching CSS viewport and browser DPR, not Windows OS DPI.
    for scale in (1,1.25,1.5):
     width,height=round(1600/scale),round(980/scale)
     scaled=browser.new_context(viewport={'width':width,'height':height},device_scale_factor=scale,locale='ko-KR',timezone_id='Asia/Seoul',storage_state={'cookies':c.cookies(),'origins':[]})
     scaled.add_init_script("try{localStorage.setItem('pt-board-station-v1910','manual');if(!localStorage.getItem('pt-board-work-v3'))localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));}catch{}")
     zp=scaled.new_page()
     zp.goto(origin,wait_until='domcontentloaded')
     sa=zp.locator('#flowToolsSide')
     sd=zp.locator('#flowDockCall')
     expect(sd).to_be_visible(timeout=7000)
     za=zp.locator('#flowToolButtons [data-action="split-tools-quick"]')
     if not za.is_visible():zp.locator('#workSidebarToggle').click()
     for kind in ('quick','chat'):
      zp.locator('#flowToolButtons [data-action="split-tools-'+kind+'"]').click()
      zp.locator('#flowOpenChoices').get_by_role('button',name='사이드바로 열기').click()
     g=sa.locator('#flowToolSplit')
     expect(g).to_be_visible()
     sc=sa.locator('form[data-chat-form=chat] textarea')
     expect(sc).to_be_visible()
     g.press('ArrowUp')
     value=int(g.get_attribute('aria-valuenow'))
     zp.reload(wait_until='domcontentloaded')
     expect(g).to_be_visible(timeout=7000)
     assert abs(int(g.get_attribute('aria-valuenow'))-value)<=2
     zp.wait_for_function('''()=>{const p=document.querySelector('#flowToolsSide'),d=document.querySelector('#flowDockCall');if(!p||!d)return false;const a=p.getBoundingClientRect(),b=d.getBoundingClientRect();return a.right<=b.left||a.left>=b.right||a.bottom<=b.top+1;}''',timeout=4000)
     m=sa.evaluate('''e=>{
      const bounds=e.getBoundingClientRect(), dock=document.querySelector('#flowDockCall').getBoundingClientRect(), input=e.querySelector('form[data-chat-form=chat] textarea'),r=input.getBoundingClientRect();
      return {dpr:devicePixelRatio,geometry:{sideBottom:bounds.bottom,sideTop:bounds.top,dockTop:dock.top,sidebarReserve:getComputedStyle(e).getPropertyValue('--flow-sidebar-floor'),reserve:getComputedStyle(document.body).getPropertyValue('--r91-access-reserve'),topVar:getComputedStyle(e).getPropertyValue('--flow-sidebar-top')},inside:bounds.top>=0&&bounds.bottom<=innerHeight+1&&bounds.right<=innerWidth+1,
       compose:input.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
       noOverlap:bounds.right<=dock.left||bounds.left>=dock.right||bounds.bottom<=dock.top+1,
       duplicate:e.querySelectorAll('#staffChatWindow').length};
     }''')
     if not m['noOverlap'] or not m['compose']:zp.screenshot(path=out/f'dpi-overlap-red-{round(scale*100)}.png')
     assert abs(m['dpr']-scale)<.001 and m['inside'] and m['compose'] and m['noOverlap'] and m['duplicate']==1,m
     print(f'PASS browser layout and persisted split at {round(scale*100)}% simulated display scale ({width}x{height} CSS px)')
     scaled.close()
    stand=c.new_page()
    stand.goto(origin+'/fix67/index.html?view=quick&mode=all',wait_until='domcontentloaded')
    expect(stand.get_by_role('button',name='직원채팅')).to_be_visible()
    stand.get_by_role('button',name='직원채팅').click()
    expect(stand.locator('#r9QuickLayout .r9-chat-pane')).to_be_visible()
    print('PASS single sidebar chat, Quick/Notes drafts and privacy, persisted keyboard/drag split, usable compact overlay and dock bounds, standalone mode')
   assert not errors,errors
   browser.close()
 finally:
  proc.terminate();proc.wait(timeout=10)
