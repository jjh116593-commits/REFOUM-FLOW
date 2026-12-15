"""Usage: python ui166/test-finale.py <new screenshot folder>. Optional REFOUM_CHROME points at Chromium."""
from pathlib import Path
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright, expect

output = Path(sys.argv[1]).resolve()
output.mkdir(parents=True,exist_ok=True)
proc = subprocess.Popen(
    ['node', 'preview.cjs'], cwd=Path(__file__).resolve().parent,
    stdout=subprocess.PIPE, text=True, encoding='utf-8'
)
try:
    origin = password = None
    for line in proc.stdout:
        if line.startswith('주소  '):
            origin = line.split()[-1]
        if line.startswith('암호  '):
            password = line.split()[-1]
            break
    assert origin and origin.startswith('http://127.0.0.1:') and password
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME') or None)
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

        ps=[auth_quick('owner',420,900),auth_quick('staff2',390,840)]
        import time
        p,q=ps
        for x in ps:launch(x);click(x,'travel')
        theme(q,'night')
        click(p,'t-map:5','t-mode:0','t-bots:0','t-create')
        join=q.locator('.jCode input');join.fill(p.locator('.jDigits').inner_text());join.press('Enter')
        click(q,'t-ready')
        def state(u):return data(u)['travel']['room']
        ids=[data(u)['me']['id'] for u in ps]
        click(p,'t-start')
        expect(p.locator('.jTile')).to_have_count(20)
        initial=state(p)
        started=time.monotonic()
        steps=0
        while time.monotonic()-started<145:
            r=state(p)
            if r['phase']=='over':break
            x=ps[ids.index(r['seats'][r['turn']]['id'])]
            action={'roll':'roll','buy':'buy','build':'build','toll':('ticket' if r['seats'][r['turn']]['tickets'] else 'pay'),'card':'ok','settled':'ok'}[r['step']]
            ctrl=act(x,'t-'+action)
            if ctrl.is_visible() and ctrl.is_enabled():
                try:ctrl.click(timeout=570)
                except Exception:
                    if state(x)['rev']==r['rev']:raise
                steps+=1
            x.wait_for_timeout(170)
        assert r['phase']=='over' and r['round']==12
        for x in ps:
            expect(x.locator('.jResult')).to_have_count(2)
            stats=data(x)['travel']['stats']
            assert stats['finished']==1
            mine=next(s for s in r['seats'] if s['id']==data(x)['me']['id'])
            assert mine['total']==mine['invested']+mine['cash'] and stats['best'][0]==mine['total']
            assert stats['wins']==int(mine['rank']==1)
            x.screenshot(path=str(output/('results'+str(ps.index(x))+'.png')),animations='disabled')
        print('PASS browser final scores, 2 profiles, 12 rounds, UI clicks',steps,'automation wall seconds',round(time.monotonic()-started,1))
        click(p,'t-rematch')
        expect(p.locator('.jGuest')).to_have_count(1)
        expect(q.locator('.jResult')).to_have_count(2)
        click(q,'t-dismiss')
        click(q,'travel')
        q.locator('[data-m^="t-accept:"]').click()
        click(q,'t-ready');click(p,'t-start')
        expect(p.locator('.jTile')).to_have_count(20)
        for x in ps:
            m=state(x)
            assert m['id']!=initial['id'] and m['map']==initial['map'] and m['mode']==0 and m['round']==1
            assert data(x)['travel']['stats']['finished']==1
        print('PASS both employees consent, same configuration, new game id, results credited only once')

        assert not errors,errors
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=8)
