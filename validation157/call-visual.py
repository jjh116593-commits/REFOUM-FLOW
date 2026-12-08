"""Exercise the patched web client with an isolated, synthetic encrypted local server."""
import re, json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
runtime=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
out.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as data:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    origin=f'http://127.0.0.1:{port}'
    create="""(async()=>{let A=require('./server/local-auth.cjs'),C=require('./src/core.js'),fs=require('fs');let v=await A.createVault(process.env.DATA_DIR,'owner','Synthetic157-Only!'),s=C.createState(Date.now(),false);
    s.patients=[{id:'test-a',name:'가상단일',chart:'T1001',createdAt:Date.now()},{id:'test-b',name:'가상동명',chart:'T1002',createdAt:Date.now()},{id:'test-c',name:'가상동명',chart:'T1003',createdAt:Date.now()}];
    s=C.reduce(s,{type:'ADMIT',bedId:s.beds[0].id,name:'연습환자 하나',chart:'T2001',body:'어깨',therapies:[{therapyId:'heat',trackingMode:'timer'}]},Date.now(),'owner');
    s=C.reduce(s,{type:'SET_EQUIPMENT_COUNTS',counts:{deep:2,laser:1,ion:1},expectedRevision:s.revision},Date.now(),'owner');
    fs.writeFileSync(process.env.DATA_DIR+'/board.enc',JSON.stringify(A.seal(s,v.key)));process.stdout.write(v.key.toString('base64'));v.key.fill(0)})()"""
    env=dict(os.environ,DATA_DIR=data,APP_MODE='local-secure',PORT=str(port),HOST='127.0.0.1',PUBLIC_ORIGIN=origin)
    env['PT_DATA_KEY']=subprocess.check_output(['node','-e',create],cwd=runtime,env=env,text=True)
    proc=subprocess.Popen(['node','server/server.cjs'],cwd=runtime,env=env)
    try:
        for _ in range(100):
            try:
                with urllib.request.urlopen(origin+'/api/config',timeout=2):break
            except OSError:time.sleep(.2)
        with sync_playwright() as p:
            browser=p.chromium.connect_over_cdp(os.environ['REFOUM_CDP']) if os.environ.get('REFOUM_CDP') else p.chromium.launch(executable_path=os.environ.get('REFOUM_CHROME') or shutil.which('google-chrome'),args=['--no-sandbox','--disable-dev-shm-usage'])
            ctx=browser.new_context(viewport={'width':1680,'height':980},locale='ko-KR',timezone_id='Asia/Seoul')
            admin=browser.new_context()
            headers={'Origin':origin,'X-Care-Version':'1.9.157'}
            login=lambda context,user:context.request.post(origin+'/api/auth/login',headers=headers,data={'email':user,'password':'Synthetic157-Only!'})
            for account in ('test.reception','test.therapy'):
                assert login(admin,'owner').ok
                assert admin.request.post(origin+'/api/accounts',headers=headers,data={'action':'create','username':account,'password':'Synthetic157-Only!','role':'staff','permissions':['view','call']}).ok
            response=login(ctx,'test.therapy')
            assert response.ok,response.status
            ctx.add_init_script("try{if(!localStorage.getItem('pt-board-work-v3'))localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));}catch{}")
            page=ctx.new_page();page.set_default_timeout(15000);expect.set_options(timeout=15000)
            page.on('pageerror',lambda error: print('Browser error:',error,flush=True))
            page.goto(origin,wait_until='domcontentloaded')
            form=page.locator('#flowDockCall')
            try:expect(form).to_be_visible()
            except AssertionError:
                print('Synthetic screen:',page.locator('body').inner_text()[:1200],flush=True)
                page.screenshot(path=out/'diagnostic.png')
                raise
            name=form.locator('input')
            def submit(label):
                name.fill(label);name.press('Enter')
            # Use independent front-desk and therapy browser contexts, keeping their receiver routes distinct.
            desk=browser.new_context(viewport={'width':1440,'height':900},locale='ko-KR',timezone_id='Asia/Seoul')
            assert login(desk,'test.reception').ok
            assert ctx.request.get(origin+'/api/me').json()['role']=='staff'
            assert desk.request.get(origin+'/api/me').json()['role']=='staff'
            rp=desk.new_page()
            rp.goto(origin+'/reception.html',wait_until='domcontentloaded')
            expect(rp.locator('#send')).to_be_enabled()
            seen=[]
            def committed_without_reply(route):
                data=route.request.post_data_json; seen.append(data['requestId'])
                real=route.fetch(); assert real.ok,real.text()
                assert real.json()['station']=='frontdesk'
                route.abort('timedout')
            page.route('**/api/desk/chat-call',committed_without_reply,times=1)
            submit('가상단일');expect(form.locator('output')).to_have_text('이미 처리된 호출입니다.')
            assert len(seen)==1
            received=rp.locator('#inbox [data-call-id]')
            expect(received).to_have_count(1)
            body_ids=[]
            def dropped_before_accept(route):
                body_ids.append(route.request.post_data_json['requestId'])
                if len(body_ids)==1: route.abort('timedout')
                else:
                    real=route.fetch()
                    assert real.ok,real.text()
                    assert real.json()['station']=='therapy'
                    route.fulfill(response=real)
            rp.route('**/api/desk/announce',dropped_before_accept)
            rp.locator('#callName').fill('가상동명')
            rp.locator('#callTarget').select_option('therapy')
            rp.locator('#send').click()
            rp.get_by_role('dialog',name='환자 차트번호 확인').get_by_role('button',name='T1002').click()
            expect(rp.locator('#callResult')).to_contain_text(re.compile('서버 전송 완료|호출 저장 완료'))
            pop=page.locator('#queueCallNotices .queue-call-card')
            expect(pop).to_have_count(1)
            expect(pop.first).to_contain_text('가상동명')
            assert len(body_ids)==2 and len(set(body_ids))==1,body_ids
            board=ctx.request.get(origin+'/api/state').json()['state']
            assert len([r for r in board['deskCallStatuses'] if r['callName'] in ('가상단일','가상동명')])==2
            assert len([r for r in board['callRegistrationReceipts'] if r['id'] in [seen[0],body_ids[0]]])==2
            print('PASS: therapy > front desk after commit/lost response, front desk > therapy after failed send and same-ID retry. One notice each, two receipts.',flush=True)
            browser.close()
    finally:
        proc.terminate();proc.wait(timeout=10)
