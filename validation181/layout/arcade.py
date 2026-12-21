"""Usage: python layout/arcade.py <new screenshot folder>. Optional REFOUM_CHROME points at Chromium."""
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
        def auth_quick(username,w=390,h=836,scale=1,native=True):
            cx=b.new_context(viewport=dict(width=w,height=h),locale='ko-KR',timezone_id='Asia/Seoul',device_scale_factor=scale,has_touch=True)
            if native:cx.add_init_script('window.__REFOUM_UNIFIED_CONTEXT__={station:"therapy",topMost:false};')
            auth=cx.request.post(origin+'/api/auth/login',headers=headers,data={'email':username,'password':password})
            assert auth.ok,(username,auth.status)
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
        def snap(p,k):
            p.mouse.move(0,0);p.wait_for_timeout(250)
            p.locator('#rfMini').evaluate('el=>el.scrollTop=0')
            p.screenshot(path=output/(k+'.png'),animations='disabled')
        def check_theme(p,k):
            expect(p.locator('.game')).to_have_attribute('data-theme',k)
        def game(p,key):
            return p.evaluate("""slot=>JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.endsWith(':board-'+slot))))""",key)
        def data(pg):
            rsp=pg.context.request.get(url)
            assert rsp.ok
            return rsp.json()['arcade']
        a=auth_quick('owner',396,888)
        a.locator('.query input').fill('only-test-draft')
        launch(a);check_theme(a,'cozy')
        expect(a.locator('.gamecard')).to_have_count(8)
        click(a,'arc-fav-links','arc-group-1')
        expect(a.locator('.gamecard')).to_have_count(1)
        click(a,'arc-group-0')
        snap(a,'01-cozy')
        click(a,'theme','theme-wave')
        check_theme(a,'wave');snap(a,'02-menu')
        click(a,'bubble')
        a.locator('.range').tap(position={'x':140,'y':168})
        a.locator('.range').press('ArrowRight')
        click(a,'arc-swap','arc-power-bomb','arc-fire')
        a.wait_for_timeout(520)
        g=game(a,'bubble');assert g['turn']==1 and g['power']==0 and g['score']>0,g
        click(a,'theme','theme-lunch')
        assert game(a,'bubble')['board']==g['board']
        click(a,'theme','theme-wave')
        snap(a,'03-bubble')
        click(a,'arc-setup','arc-mode-1','arc-begin')
        assert game(a,'bubble')['mode']=='endless'
        click(a,'arc-pause','arc-resume','menu','challenges','arc-daily-bubble')
        assert game(a,'bubble-day')['mode']=='daily' and game(a,'bubble')['mode']=='endless'
        click(a,'menu','links','arc-hint')
        pieces=a.locator('.piece.focus')
        expect(pieces).to_have_count(2)
        pair=pieces.evaluate_all('els=>els.map(e=>e.dataset.m)')
        click(a,*pair);a.wait_for_timeout(420)
        assert game(a,'links')['remaining']==39
        # Delay only the old theme request to reproduce a quick preference change over slow LAN.
        a.evaluate("""() => {
          const f=window.fetch;
          window.fetch=async(...args)=>{
            if(typeof args[1]?.body==='string' && args[1].body.includes('"prefs"') && args[1].body.includes('"night"')){
              window.fetch=f;
              await new Promise(resolve=>setTimeout(resolve,1050));
            }
            return f(...args);
          }
        }""")
        click(a,'arc-style-1','theme','theme-night','arc-undo')
        expect(a.locator('.kanji')).to_have_count(80)
        assert game(a,'links')['remaining']==40
        click(a,'arc-shuffle','theme','theme-wave','arc-hint')
        snap(a,'04-mahjong')
        click(a,'arc-style-0')
        snap(a,'05-shisen')
        click(a,'work')
        expect(a.locator('.query input')).to_have_value('only-test-draft')
        el=game(a,'links')['elapsed'];a.wait_for_timeout(1200);assert el==game(a,'links')['elapsed']
        launch(a);check_theme(a,'wave');click(a,'arc-setup','arc-mode-2','arc-size-0','arc-shape-1','arc-limit-0','arc-begin')
        assert game(a,'links')['seconds']==60 and game(a,'links')['w']==6
        click(a,'menu','go','pair','pt-112','put','pt-113','put')
        expect(a.locator('.pt.occupied .wavePic')).to_have_count(2)
        snap(a,'06-gomoku')
        click(a,'theme','theme-night','theme','theme-wave')
        expect(a.locator('.pt.occupied .wavePic')).to_have_count(2)
        click(a,'menu','su','new-su')
        expect(a.locator('.sq')).to_have_count(81)
        click(a,'hint')
        expect(a.locator('.hint .wavePic')).to_have_count(1)
        click(a,'hideTip')
        snap(a,'07-sudoku')
        click(a,'menu','travel')
        expect(a.locator('.waveCrew .wavePic')).to_have_count(4)
        snap(a,'08-trip')
        click(a,'menu','arc-group-2')
        expect(a.locator('.gamecard')).to_have_count(5)
        print('PASS poster portraits on all five games, theme persistence, draft, clocks, undo, specials',flush=True)
        other=auth_quick('owner')
        launch(other);check_theme(other,'wave');other.context.close()
        a.reload();launch(a);check_theme(a,'wave')
        click(a,'arc-group-1')
        expect(a.locator('.gamecard')).to_have_count(1)
        click(a,'arc-group-0')
        for w in [340,360,420,740,1000]:
            size(a,w,860)
            fit(a)
            if w==1000:snap(a,'09-wide-menu')
            click(a,'bubble')
            fit(a)
            if w==1000:snap(a,'10-wide-bubble')
            click(a,'menu','links')
            fit(a)
            click(a,'arc-style-1')
            fit(a)
            click(a,'arc-style-0','menu')
        size(a,396,870)
        print('PASS narrow and wide layouts',flush=True)
        peers=[auth_quick('staff'+str(j),390,920) for j in [2,3,4]]
        for p in peers:launch(p);check_theme(p,'cozy')
        z=peers[0]
        click(a,'codes','arc-room-links','arc-create')
        expect(a.locator('.code')).to_be_visible()
        wait=data(a)['room']
        assert wait['max']==4
        click(a,'arc-pull')
        a.locator('.person',has_text='민준').locator('button').click()
        expect(act(z,'arc-race')).to_be_visible()
        click(z,'arc-race','arc-decline')
        expect(a.locator('.person',has_text='민준').locator('button')).to_be_enabled()
        a.locator('.person',has_text='민준').locator('button').click()
        click(z,'arc-accept')
        for p in peers[1:]:
            click(p,'codes','arc-room-links')
            p.locator('[name=arcCode]').fill(wait['code'])
            p.locator('.arJoin button').click()
            expect(p.locator('.code')).to_be_visible()
        expect(a.locator('.arPlayer')).to_have_count(4)
        click(a,'arc-start')
        for p in [a,*peers]:expect(p.locator('.piece')).to_have_count(80)
        assert data(a)['room']['state']['board']==data(z)['room']['state']['board']
        click(z,'arc-pause')
        expect(act(a,'arc-resume')).to_be_visible()
        click(a,'arc-resume')
        expect(a.locator('.piece')).to_have_count(80)
        ids=a.evaluate("s=>RFArcade.hint(s).ids",data(a)['room']['state'])
        click(a,*['arc-tile-'+str(k) for k in ids])
        expect(a.locator('.piece')).to_have_count(78)
        a.locator('[name=arcText]').fill('연결 확인')
        a.locator('.arSay button').click()
        expect(z.locator('.messages')).to_contain_text('연결 확인')
        a.reload();launch(a);click(a,'links')
        expect(a.locator('.piece')).to_have_count(78)
        for p in peers:click(p,'arc-exit','arc-leave')
        expect(act(a,'arc-rematch')).to_be_visible()
        click(a,'arc-exit')
        expect(a.locator('.collection')).to_be_visible()
        print('PASS 4-account invitation, decline, code join, shared pause, chat, reconnect, victory by forfeit',flush=True)
        click(a,'codes','arc-room-bubble','arc-create')
        expect(a.locator('.code')).to_be_visible()
        click(z,'codes','arc-room-bubble')
        z.locator('[name=arcCode]').fill(data(a)['room']['code'])
        z.locator('.arJoin button').click();click(a,'arc-start')
        expect(z.locator('.range')).to_be_visible()
        click(a,'arc-fire')
        expect(a.locator('.slimtop .stat.left b')).to_have_text('19')
        assert data(z)['room']['state']['ammo']==20
        click(z,'arc-exit','arc-leave')
        click(a,'arc-rematch')
        expect(a.locator('.code')).to_be_visible()
        click(a,'arc-exit')
        print('PASS two-person bubble scoring, independent shot counts and new match',flush=True)
        for p in peers:p.context.close()
        a.set_viewport_size(dict(width=1440,height=920));a.goto(origin+'/')
        a.locator('#board article').first.wait_for(state='attached')
        a.locator('#sgNav .s-game:visible,[data-action=split-sidebar-games]:visible,[data-action=split-tools-games]:visible').first.click()
        expect(a.locator('#rfGamesHost .gamecard')).to_have_count(8)
        click(a,'bubble');expect(a.locator('.range')).to_be_visible()
        check_theme(a,'wave')
        a.locator('#rfGamesHost').screenshot(path=output/'11-sidebar.png')
        assert not errors and not shared,(errors,shared)
        print('PASS FLOW sidebar. No uncaught errors, game chat kept separate',flush=True)
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=8)

