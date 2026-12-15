"""End-to-end restart with real random dice, an ephemeral vault and independent profiles."""
from pathlib import Path
import os,sys,subprocess,secrets,tempfile
from playwright.sync_api import sync_playwright,expect
from uuid import uuid4
output=Path(sys.argv[1]).resolve()
output.mkdir(parents=True,exist_ok=True)
password='Ui!'+secrets.token_hex(16)
def startServer():
    proc = subprocess.Popen(['node','resume-test.cjs'],cwd=Path(__file__).resolve().parent,env={**os.environ,'TEST_TRAVEL_DIR':d,'TEST_TRAVEL_PASSWORD':password},stdout=subprocess.PIPE,text=True,encoding='utf-8')
    for line in proc.stdout:
        if line.startswith('READY http://127.0.0.1:'):return proc,line.split()[-1]
    raise RuntimeError('Server startup failed')
with tempfile.TemporaryDirectory(prefix='test-rf-travel-') as d, sync_playwright() as pw:
    proc,origin=startServer()
    def browser():return pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME') or None)
    b=browser()
    try:
        errors=[]; shared=[]
        headers={'Origin':origin,'X-Care-Version':'1.9.166'}
        url=origin+'/api/staff/gomoku'
        def login(username,load=True):
            c=b.new_context(viewport=dict(width=1650,height=1050),locale='ko-KR',timezone_id='Asia/Seoul')
            auth=c.request.post(origin+'/api/auth/login',headers=headers,data={'email':username,'password':password})
            assert auth.ok,(username,auth.status)
            if not load:return c
            c.add_init_script("""localStorage.setItem('refoum-flow-glass-design-v2',JSON.stringify({on:true,reduce:false}));
              localStorage.setItem('pt-board-station-v1910','therapy');
              localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));""")
            pg=c.new_page()
            pg.set_default_timeout(6300)
            pg.on('pageerror',lambda e:(errors.append(str(e)),print(username,e,e.stack[:380])))
            pg.on('request',lambda r:shared.append(r.url) if r.method=='POST' and r.url.endswith(('/api/signal/chat','/api/staff/message')) else None)
            pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
            pg.goto(origin,wait_until='domcontentloaded')
            pg.locator('#board>article').first.wait_for()
            return pg
        def sidebar(p):
            p.locator('[data-action="split-tools-chat"]').first.evaluate('(el)=>el.click()')

            p.locator('#flowToolsSide').wait_for()
            p.locator('#flowToolGrip').press('End')
            p.wait_for_timeout(250)
        def snap(pg,name,selector='#staffChatWindow'):
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(230)
            pg.locator(selector).screenshot(path=str(output/(name+'.png')),animations='disabled',timeout=4000)
        import json, time, re
        def auth_quick(username,w=390,h=836,scale=1,native=True):
            cx=b.new_context(viewport=dict(width=w,height=h),locale='ko-KR',timezone_id='Asia/Seoul',device_scale_factor=scale,has_touch=True)
            if native:cx.add_init_script('window.__REFOUM_UNIFIED_CONTEXT__={station:"therapy",topMost:false};')
            auth=cx.request.post(origin+'/api/auth/login',headers=headers,data={'email':username,'password':password})
            assert auth.ok,(username,auth.status)
            pg=cx.new_page()
            pg.set_default_timeout(6000)
            pg.on('pageerror',lambda e:(errors.append(str(e)),print(username,e,e.stack[:380])))
            pg.on('request',lambda r:shared.append(r.url) if r.method=='POST' and r.url.endswith(('/api/signal/chat','/api/staff/message')) else None)
            pg.on('console',lambda e:print(username,e.type,e.text[:200]) if e.type=='error' and not ('status of 4' in e.text) else None)
            pg.goto(origin+'/fix67/index.html?view=quick&mode=all',wait_until="domcontentloaded")
            expect(pg.locator('.rfPad')).to_have_count(1)
            assert not pg.evaluate("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/mini/app.js')||r.name.endsWith('/mini/worker.js')||r.name.endsWith('.webp'))")
            return pg
        def launch(pg):
            pg.locator('.rfPad').click()
            pg.locator('.game').wait_for()
        def act(pg,key):return pg.locator(f'[data-m="{key}"]').first
        def click(pg,*keys):
            for k in keys:act(pg,k).click()
        def get(pg,what):
            return pg.evaluate('k=>JSON.parse(localStorage[Object.keys(localStorage).find(x=>x.startsWith("refoum-mini-165:")&&x.endsWith(":"+k))]||"null")',what)
        def size(pg,w,h):
            pg.set_viewport_size(dict(width=w,height=h))
            pg.wait_for_timeout(130)
        def fit(pg,expectGrid=False):
            pg.wait_for_timeout(90)
            m=pg.locator('#rfMini').evaluate("""x=>{
             let query=s=>x.shadowRoot.querySelector(s),frame=query('.frame'),f=frame?.getBoundingClientRect();
             return [document.documentElement.scrollWidth-innerWidth,x.scrollWidth-x.clientWidth,query('.game').scrollWidth-query('.game').clientWidth, f?Math.abs(f.height-f.width):null,query('.pad')?getComputedStyle(query('.pad')).gridTemplateColumns.split(' ').length:0,x.scrollHeight-x.clientHeight]}""")
            assert max(m[:3])<=1,(pg.viewport_size,m)
            if expectGrid:
                assert m[3]!=None and m[3]<1,(pg.viewport_size,m)
                if m[4]:assert m[4]==(9 if pg.viewport_size['width']<652 else 3),(pg.viewport_size,m)
            return m
        def theme(pg,name):
            click(pg,'theme')
            expect(pg.locator('.themes .select')).to_have_count(3)
            click(pg,'theme-'+name)
            expect(pg.locator('.game')).to_have_attribute('data-theme',name)
        def screen(pg,name,sel='#work'):
            pg.mouse.move(1,1)
            pg.wait_for_timeout(270)
            pg.evaluate('document.fonts.ready')
            pg.locator(sel).screenshot(path=str(output/(name+'.png')),animations='disabled',timeout=4500)
        def data(pg):return pg.request.get(url,headers=headers).json()
        def send(pg,cmd):return pg.request.post(url,headers=headers,data=cmd)
        def board(pg,k):expect(pg.locator('.game .pt.occupied')).to_have_count(k,timeout=4500)
        def move(pg,k):
            expect(act(pg,'pt-'+str(k))).to_have_attribute('aria-disabled','false')
            click(pg,'pt-'+str(k))
            expect(pg.locator('.game .ghost')).to_have_count(1)
            click(pg,'put')
        def say(pg,text):
            msg=pg.locator('.game input[name=talk]')
            msg.fill(text)
            msg.press('Enter')
            expect(msg).to_have_value('')

        p,q=[auth_quick(n,390,870) for n in ('owner','staff2')]
        def state(u):return data(u)['travel']['room']
        def cmd(u,op,**payload):
            m=state(u)
            req=dict(op='travel',action=op,room=m['id'] if m else None,rev=m['rev'] if m else None,nonce=str(uuid4()))
            req.update(payload)
            r=send(u,req)
            assert r.ok,(r.status,r.text()[:130])
            return r.json()['travel']['room']
        def view(r):return {k:r[k] for k in ('id','round','map','mode','step','dice','offer','turn','tiles','remaining')}|{'players':[(s['id'],s['pos'],s['cash'],s['tickets']) for s in r['seats']]}
        room=cmd(p,'create',mode=3,map=5,skill=1,bots=0,size=2)
        cmd(q,'join',code=room['code']);cmd(q,'ready');cmd(p,'start')
        for n in range(12):
            r=state(p)
            who=p if r['seats'][r['turn']]['id']==data(p)['me']['id'] else q
            if r['step']=='buy':break
            cmd(who,'roll' if r['step']=='roll' else 'ok')
        assert r['step']=='buy'
        cmd(p,'pause')
        r=cmd(q,'agree')
        assert r['phase']=='paused'
        before=view(r)
        target=r['turn']
        balance=r['seats'][target]['cash']
        pos=r['seats'][target]['pos']
        assert r['offer']['cost']==200
        for u in [p,q]:
            launch(u);click(u,'travel')
            expect(act(u,'t-resume')).to_be_visible()
        p.screenshot(path=str(output/'paused.png'),animations='disabled')
        priorPid=proc.pid
        b.close()
        if os.environ.get('REFOUM_LONG_REST')=='1':
            import time
            began=time.monotonic()
            print('Real-time pause started with all clients closed',time.strftime('%Y-%m-%d %H:%M:%S UTC',time.gmtime()),flush=True)
            time.sleep(31*60)
            assert proc.poll() is None
            elapsed=time.monotonic()-began
            assert elapsed>=1860
            print('PASS elapsed wall-clock wait',round(elapsed,2),'seconds',flush=True)
        proc.kill();proc.wait(timeout=15)
        print('PASS purchase frozen, both client sessions and server closed')
        proc,origin=startServer()
        assert proc.pid!=priorPid
        b=browser()
        url=origin+'/api/staff/gomoku'
        headers['Origin']=origin
        p=login('owner')
        p.locator('[data-action=split-tools-games]').first.evaluate('(el)=>el.click()')
        expect(p.locator('.cover.travel')).to_contain_text('이어하기')
        click(p,'travel')
        q=auth_quick('staff2',420,825);launch(q);click(q,'travel')
        assert view(state(p))==before==view(state(q))
        print('PASS process restart, new browser profiles FLOW and SIGNAL, identical dice, seats, tiles, balances, positions, purchase and remaining ms',before['remaining'])
        click(p,'t-resume')
        expect(q.locator('.jRest')).to_contain_text('준비 1명')
        click(q,'t-resume')
        actor=p if r['seats'][target]['id']==data(p)['me']['id'] else q
        expect(act(actor,'t-buy')).to_be_visible(timeout=6500)
        now=state(actor)
        assert now['dice']==r['dice'] and now['offer']==r['offer']
        assert 0<=r['remaining']-now['remaining']<2400
        req=dict(op='travel',action='buy',room=r['id'],rev=now['rev'],nonce=str(uuid4()))
        for _ in range(2):
            result=send(actor,req)
            assert result.ok,result.status
            current=result.json()['travel']['room']
            assert current['seats'][target]['cash']==balance-200 and current['tiles'][pos]['owner']==target and current['turn']!=target
        assert send(actor,{**req,'nonce':str(uuid4())}).status==409
        assert state(q)['seats'][target]['cash']==balance-200
        assert not errors,errors
        print('PASS duplicate request and stale new command, single charge',balance,'->',balance-200)


    finally:
        b.close()
        if proc.poll() is None:proc.terminate()
        proc.wait(timeout=9)
