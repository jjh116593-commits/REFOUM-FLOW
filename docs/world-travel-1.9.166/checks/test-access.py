"""Usage: python ui166/test-access.py <new screenshot folder>. Optional REFOUM_CHROME points at Chromium."""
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

        p=auth_quick('owner',360,835)
        def check(pg,sel,mode):
          values=pg.locator(sel).evaluate_all("""list=>{
           const channels=c=>(c.match(/[\\d.]+/g)||[]).map(Number);
           function y([r,g,b]){
            const [x1,x2,x3]=[r,g,b].map(x=>x/255).map(x=>x<=0.04045?x/12.92:((x+.055)/1.055)**2.4)
            return .2126*x1+.7152*x2+.0722*x3;
           }
           const tab=[];
           for(const e of list){
            if(!e.getClientRects().length||!e.textContent.trim()||e.disabled)continue;
            let bg,ok=true;
            for(let a=e;a;a=a.parentElement||a.getRootNode()?.host){
              const z=getComputedStyle(a),b=channels(z.backgroundColor);
              if(z.backgroundImage!=='none'||z.opacity!=1||b.length===4&&b[3]>0&&b[3]<1){ok=false;break;}
              if(b.length===3||b[3]===1){bg=b;break}
            }
            const style=getComputedStyle(e),c=channels(style.color);
            if(!bg||!ok||c.length!==3)continue;
            const a=y(c),b=y(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
            tab.push([e.textContent.trim().slice(0,14),+ratio.toFixed(2),style.fontSize]);
           }
           return tab;
          }""")
          print('WCAG',mode,len(values),'min',min((x[1] for x in values),default=None),'below4.5',[x for x in values if x[1]<4.5])
        check(p,'.r9-narrow-tabs button,.queue .person strong,.wait-reason,.queue .row-call,.tab,.cardhead h2,.queue .wait','signal')
        p.locator('.signalMore').click()
        expect(p.locator('.signalFly button:focus')).to_have_count(1)
        p.keyboard.press('Escape');expect(p.locator('.signalMore')).to_be_focused()
        p.locator('button[data-tab=work]').press('End')
        expect(p.locator('.covers')).to_be_visible()
        for key in ['cozy','lunch','night']:
            theme(p,key)
            check(p,'.menu .row,.catalogHead h2,.cover b','menu-'+key)
            click(p,'travel')
            expect(act(p,'t-create')).to_be_visible()
            check(p,'.jSetup h3,.jSetup small,.jChoice button,.jPlace,.jSetup button.primary','travel-'+key)
            act(p,'t-create').press('Escape')
            expect(p.locator('.covers')).to_be_visible()
        p.locator('.rfPad').press('Home');expect(p.locator('.query input')).to_be_visible()
        print('PASS keyboard menu focus, Escape, End and Home, all themes')

        assert not errors,errors
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=8)
