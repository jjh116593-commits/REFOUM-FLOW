"""Usage: python layout/check.py <new screenshot folder>. Optional REFOUM_CHROME points at Chromium."""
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
        headers={'Origin':origin,'X-Care-Version':'1.9.181'}
        url=origin+'/api/staff/gomoku'
        import json, time, re
        sessions={}
        def auth_quick(username,w=390,h=836,scale=1,native=True):
            cx=b.new_context(storage_state=sessions.get(username),viewport=dict(width=w,height=h),locale='ko-KR',timezone_id='Asia/Seoul',device_scale_factor=scale,has_touch=True)
            if native:cx.add_init_script('window.__REFOUM_UNIFIED_CONTEXT__={station:"therapy",topMost:false};')
            # Authenticate once. Repeated geometry checks must respect the server login limit.
            if username not in sessions:
                auth=cx.request.post(origin+'/api/auth/login',headers=headers,data={'email':username,'password':password})
                assert auth.ok,(username,auth.status)
                sessions[username]=cx.storage_state()
            pg=cx.new_page()
            pg.set_default_timeout(12000)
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
        def verify_tabs(pg):
            bar=pg.locator('.r9-narrow-tabs')
            assert bar.locator('button:visible').count()==3
            return bar.evaluate("""x=>{
              const buttons=[...x.querySelectorAll('button')],rects=buttons.map(b=>b.getBoundingClientRect());
              if(!buttons.every(b=>b.scrollWidth<=b.clientWidth+1)||rects.some(r=>r.right>innerWidth+0.5||Math.abs(r.y-rects[0].y)>1))throw Error('tab layout');
              if(document.documentElement.scrollWidth>innerWidth+1)throw Error('page overflow');
              if(![...document.querySelectorAll('.title-tools button')].every(b=>b.getBoundingClientRect().right<=innerWidth))throw Error('window overflow');
              return buttons.map(b=>b.innerText.replace('▦','').trim()).join(' ')}""")
        for scale in [1,1.25,1.5,2]:
            pg=auth_quick('owner',360,800,scale)
            assert pg.evaluate("devicePixelRatio")==scale
            expect(pg.locator('.title-tools button:visible')).to_have_count(4)
            assert verify_tabs(pg)=='간편업무 직원채팅 미니게임'
            pg.locator('button[data-tab=work]').press('ArrowRight')
            expect(pg.locator('button[data-tab=chat]')).to_have_attribute('aria-pressed','true')
            pg.locator('button[data-tab=chat]').press('ArrowRight')
            expect(pg.locator('.collection')).to_be_visible()
            for w in [340,360,390,420,740,1060]:
                size(pg,w,760 if w<740 else 825)
                verify_tabs(pg);fit(pg)
                expect(pg.locator('.collection>.gamecard')).to_have_count(8)
                expected=['버블팡','사천성','캐릭터 카드 뒤집기','틀린 그림 찾기','마피아','오목','스도쿠','두근두근 세계여행']
                assert sorted(pg.locator('.collection>.gamecard .cardtext b').all_text_contents())==sorted(expected)
                rects=pg.locator('.collection>.gamecard').evaluate_all('els=>els.map(x=>x.getBoundingClientRect().left)')
                assert len(set(rects))==(2 if w<650 else 3 if w<810 else 4),(w,rects)
            click(pg,'travel')
            for w in [340,360,390,420,740,1060]:
                size(pg,w,660 if w<740 else 800)
                verify_tabs(pg);fit(pg)
                expect(pg.locator('.jPlace')).to_have_count(6)
            print('PASS SIGNAL work / chat / games / travel, scale',scale)
            pg.context.close()
        for n in [6,7,8,9,10,13]:
            pg=auth_quick('owner',340,735)
            def inject(route):
                response=route.fetch()
                js=response.text()
                # Keep the historical six- and seven-entry responsive fixtures.
                if n<8:js=js.replace('...arc.newEntries(),',f'...arc.newEntries().slice(0,{n-5}),')
                body="""for(let q=9;q<=%d;q++)registry.register({id:'sample'+q,name:'연습 '+q,order:30+q,modes:q%%2?1:2,cover:()=>'',status:()=>['검사용',false],launch:()=>{},suspend:()=>{}});
                async function visit(){"""%n
                route.fulfill(response=response,body=js.replace("async function visit(){",body))
            pg.route('**/mini/app.js',inject)
            launch(pg)
            cards=pg.locator('.collection>.gamecard')
            for w in [340,420,740,1060]:
                size(pg,w,750);verify_tabs(pg);fit(pg)
                expect(cards).to_have_count(n)
                expect(pg.locator('.filters b')).to_have_text(str(n))
            search=pg.locator('[name=findGame]')
            if n>=6:
                search.fill('세계 여행');expect(cards).to_have_count(1)
                search.fill('')
                click(pg,'filter-1')
                expect(cards).to_have_count(min(8,n)+max(0,n-7)//2)
                click(pg,'filter-2')
                expect(cards).to_have_count(min(8,n)-1+max(0,n-8)//2)
                click(pg,'filter-0')
                expect(cards).to_have_count(n)
            else:expect(search).to_have_count(0)
            print('PASS test-only catalog',n)
            pg.context.close()

        assert not errors,errors
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=8)
