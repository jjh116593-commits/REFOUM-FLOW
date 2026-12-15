"""Usage: python ui.py <output folder> <suite>. Optional REFOUM_CHROME points at Chromium."""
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


        if sys.argv[2]=='compare':
            p=auth_quick('owner',360,856)
            def shot(user,name):
                user.mouse.move(5,5)
                user.wait_for_timeout(340)
                user.screenshot(path=str(output/(name+'.png')),animations='disabled')
            expect(p.locator('.note-action').first).to_be_visible()
            shot(p,'tools')
            size(p,360,542)
            p.locator('button[data-tab=chat]').click()
            field=p.locator('.compose .inline-form textarea')
            expect(field).to_be_visible()
            assert field.bounding_box()['y']+field.bounding_box()['height']<=542
            shot(p,'chat')
            field.fill('인계 연습')
            size(p,360,820)
            launch(p);shot(p,'games')
            click(p,'travel');shot(p,'setup')
            p.locator('button[data-tab=chat]').click()
            expect(field).to_have_value('인계 연습')
            p.context.close()
            q=login('owner')
            size(q,1460,910)
            def openTool(name):q.locator('[data-action=split-tools-'+name+']').first.evaluate('(button)=>button.click()')
            openTool('quick')
            expect(q.frame_locator('#flowQuickFrame').locator('.panel-actions')).to_be_visible()
            q.locator('#flowToolGrip').press('End')
            openTool('chat')
            expect(q.locator('#flowToolSplit')).to_be_visible()
            snap(q,'both','#flowToolsSide')
            for name in ['chat','quick','games']:
                expect(q.locator('[data-action=split-sidebar-'+name+']')).to_have_count(1)
            txt=q.locator('#staffChatWindow [data-chat-form=chat] textarea')
            txt.fill('업무 인계 연습')
            q.locator('#flowToolSplit').press('ArrowUp')
            before=q.locator('#flowToolSplit').get_attribute('aria-valuenow')
            txt.focus()
            q.locator('[data-action=split-sidebar-games]').evaluate('e=>e.click()')
            expect(q.locator('.covers')).to_be_visible()
            snap(q,'side','#flowToolsSide');shot(q,'desktop')
            q.locator('[data-action=split-sidebar-chat]').evaluate('e=>e.click()')
            expect(txt).to_have_value('업무 인계 연습')
            expect(txt).to_be_focused()
            assert abs(int(before)-int(q.locator('#flowToolSplit').get_attribute('aria-valuenow')))<=2
            q.locator('#flowToolsSide [data-action=split-tools-close]').click()
            expect(q.locator('#flowToolsSide')).to_be_hidden()
            openTool('chat')
            expect(txt).to_have_value('업무 인계 연습')
            print('PASS matched sizes, short chat, draft, split, focus, close and reopen')
            for w in [175,215]:
                boxes=q.locator('#flowToolButtons').evaluate("""(root,w)=>{root.style.setProperty('width',w+'px','important');return [...root.querySelectorAll('button')].map(b=>{const a=b.getBoundingClientRect();return [a.x,a.y,a.right,a.bottom]})}""",w)
                assert len(boxes)==3
                col=w==175
                assert all((r[1]>=a[3] and r[0]==a[0]) if col else (r[0]>=a[2] and r[1]==a[1]) for a,r in zip(boxes,boxes[1:])),boxes
                print('PASS narrow tool area',w,'vertical' if col else 'horizontal')

        if sys.argv[2]=='toolbar':
            def edit(p):
                p.locator('.signalMore').click()
                p.locator('.signalFly').get_by_text('상단 메뉴 편집',exact=True).click()
            def checkbar(pg,expected):
                expect(pg.locator('.title-tools button:visible')).to_have_count(4+len(expected))
                assert pg.locator('.title-tools button:visible').evaluate_all('bs=>bs.slice(0,-4).map(b=>b.getAttribute("aria-label"))')==expected
                assert pg.locator('.title-tools button:visible').evaluate_all('bs=>bs.every(el=>el.getBoundingClientRect().right<=innerWidth)')
            def apply(p):
                p.locator('.signalEdit .apply').click()
                expect(p.locator('.signalEdit')).to_be_hidden()
            p=auth_quick('owner',815,770)
            checkbar(p,[])
            edit(p)
            for v in ['pin-top','flow-top','replay-hide']:p.locator('[data-option='+v+']').click()
            p.locator('.signalEdit [aria-label="FLOW 전체화면 열기 위로"]').click()
            wide=['FLOW 전체화면 열기','항상 위에 표시']
            checkbar(p,wide)
            apply(p)
            size(p,340,750)
            checkbar(p,wide[:1])
            p.locator('.signalMore').click()
            expect(p.locator('.signalFly [aria-label="항상 위에 표시"]')).to_be_visible()
            expect(p.locator('.signalFly [aria-label="FLOW 전체화면 열기"],.signalFly [aria-label="마지막 호출 다시 듣기"]')).to_have_count(0)
            p.keyboard.press('Escape')
            expect(p.locator('.signalFly')).to_be_hidden()
            size(p,740,850)
            checkbar(p,wide)
            print('PASS optional pin ordering, overflow to more and back, hide, Escape')
            launch(p);theme(p,'night')
            p.wait_for_timeout(400)
            other=auth_quick('staff2',780,790)
            checkbar(other,[])
            launch(other)
            expect(other.locator('.game')).to_have_attribute('data-theme','cozy')
            theme(other,'lunch')
            other.wait_for_timeout(350)
            p.context.close()
            again=auth_quick('owner',770,775)
            checkbar(again,wide)
            launch(again)
            expect(again.locator('.game')).to_have_attribute('data-theme','night')
            expect(other.locator('.game')).to_have_attribute('data-theme','lunch')
            again.locator('button[data-tab=work]').click()
            edit(again)
            again.get_by_text('기본값 복원',exact=True).click()
            again.keyboard.press('Escape')
            checkbar(again,wide)
            edit(again)
            again.get_by_text('기본값 복원',exact=True).click()
            def deny(route):
                if route.request.method=='POST':route.fulfill(status=503,body='{}',content_type='application/json')
                else:route.continue_()
            again.route('**/api/staff/gomoku',deny)
            again.locator('.signalEdit .apply').click()
            expect(again.locator('.signalEdit')).to_contain_text('저장하지 못했습니다')
            again.unroute('**/api/staff/gomoku')
            apply(again);checkbar(again,[])
            again.reload()
            checkbar(again,[])
            print('PASS new profile reload, personal themes and actions, cancelled edit, offline failure retry, restore defaults')

        if sys.argv[2]=='row':
            p=auth_quick('owner',360,820)
            row=p.locator('.queue li').filter(has_text='00115')
            expect(row).to_contain_text('좌측 어깨')
            expect(row).to_contain_text('처방 확인 중')
            row.locator('.person').focus()
            expect(row.locator('.person')).to_have_attribute('data-tip',re.compile('분 대기'))
            row.locator('.note-action').click()
            p.locator('dialog[open] input').first.fill('순서 확인')
            p.locator('dialog[open] button.call').click()
            expect(row).to_contain_text('순서 확인')
            expect(p.locator('dialog[open]')).to_have_count(0)
            p.mouse.move(2,1);p.screenshot(path=str(output/'wait.png'))
            assert all(v not in str(data(p)) for v in ['00115','순서 확인','좌측 어깨','연습가'])
            print('PASS waiting reason, treatment area, elapsed tooltip, isolated data')
            q=login('owner')
            q.locator('[data-action=split-tools-quick]').first.evaluate('(el)=>el.click()')
            q.wait_for_timeout(400)
            for width in [1560,1040,790,620]:
                size(q,width,830)
                print('GEOMETRY',width,q.locator('#flowToolButtons').evaluate("""e=>[e.getBoundingClientRect().width,...[...e.querySelectorAll('button:not([hidden])')].map(x=>[x.dataset.action,...['x','y','width','height'].map(k=>Math.round(x.getBoundingClientRect()[k]))])]"""))

        if sys.argv[2]=='flow':
            p=login('owner')
            p.set_viewport_size({'width':1490,'height':940})
            def openMenu(k):p.locator('[data-action=split-tools-'+k+']').first.evaluate('(el)=>el.click()')
            def subMenu(k):p.locator('[data-action=split-sidebar-'+k+']').click()
            openMenu('games')
            expect(p.locator('#rfGamesHost .cover')).to_have_count(3)
            assert not p.locator('#flowQuickFrame').get_attribute('src')
            expect(p.locator('#staffChatWindow')).to_have_count(0)
            snap(p,'games','#flowToolsSide')
            p.locator('#flowToolGrip').press('End')
            subMenu('quick')
            f=p.frame_locator('#flowQuickFrame')
            expect(f.locator('.panel-actions')).to_be_visible()
            openMenu('chat')
            txt=p.locator('#staffChatWindow [data-chat-form=chat] textarea')
            txt.fill('인계 연습')
            snap(p,'both','#flowToolsSide')
            subMenu('games')
            click(p,'travel','t-create','t-start')
            p.wait_for_timeout(400)
            p.screenshot(path=str(output/'main.png'))
            snap(p,'board','#flowToolsSide')
            subMenu('chat')
            expect(txt).to_have_value('인계 연습')
            expect(p.locator('#flowQuickFrame')).to_be_visible()
            subMenu('games')
            expect(act(p,'t-resume')).to_be_visible()
            print('PASS',errors)

        if sys.argv[2]=='clinical':
            def test_clinical():
                from uuid import uuid4
                pg=login('owner')
                ctx=login('staff2',False)
                sidebar(pg)
                draft=pg.locator('#staffChatWindow [data-chat-form=chat] textarea')
                draft.fill('직원 메시지 작성 중')
                gameTab=pg.locator('[data-action=split-sidebar-games]')
                expect(gameTab).to_have_count(1);gameTab.click()
                pg.locator('#rfGamesHost [data-m=su]').click()
                click(pg,'new-su')
                expect(pg.locator('#rfGamesHost .sq')).to_have_count(81)
                theme(pg,'night')
                screen(pg,'staff-chat','#flowToolsSide')
                click(pg,'work')
                expect(draft).to_have_value('직원 메시지 작성 중')
                pg.locator('[data-action="split-tools-chat"]').first.evaluate('(el)=>el.click()')

                f=pg.frame_locator('#flowQuickFrame')
                f.locator('.panel-actions').wait_for()
                pg.wait_for_timeout(300)
                expect(gameTab).to_be_visible()
                expect(f.locator('.rfPad')).to_have_count(0)
                splitter=pg.locator('#flowToolSplit')
                expect(splitter).to_be_visible()
                split=splitter.get_attribute('aria-valuenow')
                q=pg.locator('#flowDockCall input')
                q.fill('임시 초안')
                gameTab.click()
                expect(pg.locator('.game')).to_have_attribute('data-theme','night')
                if act(pg,'su').is_visible():click(pg,'su')
                expect(pg.locator('.game .sq')).to_have_count(81)
                expect(splitter).to_be_hidden()
                screen(pg,'flow-side','#flowToolsSide')
                def businessChat(text):
                    r=ctx.request.post(origin+'/api/signal/chat',headers=headers,data={'text':text,'requestId':str(uuid4())})
                    assert r.ok,r.text()
                businessChat('진료실 확인했습니다.')
                expect(pg.locator('[data-action=split-sidebar-chat]')).to_have_attribute('data-unread',re.compile(r'\d+'))
                pg.locator('[data-action=split-sidebar-chat]').click()
                expect(pg.locator('#rfGamesHost')).to_be_hidden()
                expect(splitter).to_be_visible()
                expect(draft).to_have_value('직원 메시지 작성 중')
                expect(q).to_have_value('임시 초안')
                assert abs(int(splitter.get_attribute('aria-valuenow'))-int(split))<=2
                expect(pg.locator('[data-chat-row]').filter(has_text='진료실 확인했습니다.')).to_have_count(1)
                screen(pg,'return-chat','#flowToolsSide')
                print('PASS independent games tab, exactly one sidebar tab, saved theme between hosts, chat notification, restored split and both drafts')
                gameTab.click()
                pg.locator('.game .sq').first.wait_for()
                r=ctx.request.post(origin+'/api/desk/chat-call',headers=headers,data=dict(fix67Quick=True,identityStatus='unresolved',callKind='patient',chart='0165',name='가상검증',template='{name}님 치료실로 들어오세요.',sourceMode='frontdesk',targetStation='therapy',requestId=str(uuid4())))
                assert r.ok,(r.status,r.text())
                expect(pg.locator('#queueCallNotices .queue-call-card')).to_have_count(1,timeout=9500)
                expect(pg.locator('#rfGamesHost')).to_be_hidden()
                expect(draft).to_have_value('직원 메시지 작성 중')
                expect(q).to_have_value('임시 초안')
                screen(pg,'priority-call','#queueCallNotices .queue-call-card')
                print('PASS authenticated patient call preempts Sudoku and preserves drafts')
                q.fill('');draft.fill('')
                pg.context.close()
                a=auth_quick('staff3',385,805)
                a.locator('.query input').fill('001')
                launch(a)
                click(a,'go','ai')
                businessChat('직원채팅 수신 확인')
                expect(a.locator('button[data-tab=chat]')).to_have_attribute('data-badge',re.compile(r'\d+'))
                a.locator('button[data-tab=chat]').click()
                expect(a.locator('#rfMini')).to_be_hidden()
                field=a.locator('.compose .inline-form textarea')
                expect(field).to_be_visible()
                field.fill('직원채팅 전송 확인')
                a.locator('.compose .inline-form button').click()
                expect(field).to_have_value('')
                assert any('직원채팅 전송 확인' in str(x) for x in ctx.request.get(origin+'/api/signal/chat',headers=headers).json()['messages'])
                print('PASS QuickWork chat notification opens unchanged chat and sends')
                assert not errors,errors

            test_clinical()

        if sys.argv[2]=='therapy':
            def test_therapy():
                from uuid import uuid4
                pg=login('owner')
                other=login('staff2',False)
                sidebar(pg)
                draft=pg.locator('#staffChatWindow [data-chat-form=chat] textarea')
                draft.fill('기기 점검 예정')
                pg.locator('[data-action=split-sidebar-games]').click()
                pg.locator('#rfGamesHost [data-m=su]').click()
                click(pg,'new-su')
                expect(pg.locator('#rfGamesHost .sq')).to_have_count(81)
                def readBoard():
                    a=other.request.get(origin+'/api/state',headers=headers)
                    assert a.ok
                    return a.json()['state']
                def command(**arg):
                    state=readBoard()
                    r=other.request.post(origin+'/api/command',headers=headers,data={'revision':state['revision'],'requestId':str(uuid4()),'command':arg})
                    assert r.ok,(r.status,r.text()[:175])
                snapshot=readBoard()
                tid=snapshot['sessions'][0]['id']
                command(type='SET_TIME',sessionId=tid,seconds=3)
                command(type='START',sessionId=tid)
                expect(pg.locator('#rfGamesHost .sq')).to_have_count(81)
                alarm=pg.locator('#alarmModal[open] .treatment-notice')
                expect(alarm).to_be_visible(timeout=12800)
                expect(alarm).to_contain_text('치료 종료 알림')
                assert pg.locator('#alarmModal').evaluate('d=>d.matches(":modal")')
                expect(alarm.locator('[data-action=ack]')).to_be_enabled()
                screen(pg,'therapy-priority','#alarmModal')
                alarm.locator('[data-action=ack]').click()
                expect(pg.locator('#alarmModal')).to_be_hidden()
                assert any(x.get('ackAt') and x['sessionId']==tid for x in readBoard()['alerts'])
                if act(pg,'work').is_visible():click(pg,'work')
                expect(draft).to_have_value('기기 점검 예정')
                print('PASS real three-second timer on synthetic bed, treatment modal above Sudoku, acknowledge on server, message draft')
                assert not errors,errors

            test_therapy()

        if sys.argv[2]=='profiles':
            def test_profiles():
                from uuid import uuid4
                a=auth_quick('owner',365,790)
                def swap(who):
                    a.goto('about:blank')
                    assert a.request.post(origin+'/api/auth/logout',headers=headers,data={}).ok
                    assert a.request.post(origin+'/api/auth/login',headers=headers,data={'email':who,'password':password}).ok
                    a.goto(origin+'/fix67/index.html?view=quick&mode=all')
                def myID():return a.request.get(origin+'/api/me',headers=headers).json()['id']
                def cfg(k):return a.evaluate('k=>JSON.parse(localStorage.getItem("refoum-mini-165:"+encodeURIComponent(k)+":config"))',k)
                owner=myID()
                a.evaluate("id=>localStorage.setItem('refoum-gomoku-theme:'+id,JSON.stringify('starry'))",owner)
                launch(a)
                expect(a.locator('.game')).to_have_attribute('data-theme','night')
                assert cfg(owner)['theme']=='night'
                click(a,'go','ai')
                move(a,112);board(a,2)
                a.locator('button[data-tab=work]').first.click()
                swap('staff2')
                s=myID()
                assert owner!=s
                launch(a);assert cfg(s)['theme']=='cozy'
                expect(act(a,'go')).to_contain_text('시작하기')
                theme(a,'lunch')
                click(a,'settings','toggle-reduced','toggle-auto','close')
                assert not cfg(s)['auto'] and cfg(s)['reduced']
                assert cfg(owner)['theme']=='night' and cfg(owner)['auto'] and not cfg(owner)['reduced']
                a.locator('button[data-tab=work]').first.click();swap('owner');launch(a)
                expect(a.locator('.game')).to_have_attribute('data-theme','night')
                expect(act(a,'go')).to_contain_text('이어하기')
                click(a,'go');board(a,2)
                print('PASS same browser re-login, per-account settings, progress and migration of scoped legacy theme')
                click(a,'menu','su','new-su')
                a.locator('.game .sq').first.wait_for()
                a.evaluate('window.refoumMiniVisibility(false)')
                frozen=get(a,'puzzle')['elapsed']
                a.wait_for_timeout(1220)
                assert get(a,'puzzle')['elapsed']==frozen
                a.evaluate('window.refoumMiniVisibility(true)')
                a.wait_for_timeout(1240)
                assert get(a,'puzzle')['elapsed']>frozen
                print('PASS native-window hide and resume script pauses timer')
                a.locator('button[data-tab=work]').first.click()
                z=auth_quick('staff3',380,760)
                z.route('**/mini/app.js',lambda r:r.abort())
                z.locator('.rfPad').click()
                expect(z.locator('.rfPad')).to_have_attribute('title','불러오지 못했습니다. 다시 시도하세요.')
                z.locator('.query input').fill('정상 입력')
                expect(z.locator('.query input')).to_have_value('정상 입력')
                assert not errors
                print('PASS injected module-load fault leaves original QuickWork controls usable')


            test_profiles()

        if sys.argv[2]=='goqa':
            def test_goqa():
                pg=auth_quick('owner',387,804,2)
                launch(pg);click(pg,'go')
                for k in (0,1,2):
                    click(pg,'ai-'+str(k),'rule-'+str(k%2),'ai')
                    move(pg,112);board(pg,2)
                    assert get(pg,'go')['ai']==k
                    assert get(pg,'go')['moves'][0]==112
                    click(pg,'undo-go')
                    assert get(pg,'go')['moves']==[]
                    if k!=2:click(pg,'go-options')
                print('PASS three actual AI worker levels with undo')
                pg.evaluate("""()=>{
                window.testWorkers=[];
                const W=window.Worker;
                window.Worker=class extends W {constructor(...a){super(...a);window.testWorkers.push(this);this.stopped=false} terminate(){this.stopped=true;super.terminate()}}
                const el=k=>document.querySelector('#rfMini').shadowRoot.querySelector('[data-m='+k+']');
                el('pt-112').click();el('put').click();el('work').click()
                }""")
                pg.wait_for_timeout(250)
                assert len(get(pg,'go')['moves'])==1
                assert pg.evaluate('testWorkers.length>0&&testWorkers.every(w=>w.stopped)')
                launch(pg);board(pg,2)
                click(pg,'go-options','ai-1','rule-0','ai')
                for i in [112,96,99,126,97]:
                    g=get(pg,'go')
                    if g['done']:break
                    if i in g['moves']:i=next(k for k in range(94,105) if k not in g['moves'])
                    move(pg,i);board(pg,len(g['moves'])+2)
                j=next(k for k in [98,110,113,114,127,141] if k not in get(pg,'go')['moves'])
                click(pg,'pt-'+str(j))
                before=get(pg,'go')
                for t in ['cozy','lunch','night']:
                    theme(pg,t)
                    for w,h in [(340,710),(385,784),(420,840),(750,693),(935,755),(1280,940)]:
                        size(pg,w,h)
                        print('go fit',t,w,fit(pg,True))
                        if w==385:screen(pg,'go-'+t)
                        if w==935:screen(pg,'go-'+t+'-wide')
                    assert get(pg,'go')==before
                    assert pg.locator('.game .pt.picked').count()==1
                    assert pg.locator('.game .pt.last').count()==1
                    r=pg.locator('.game .crosses').bounding_box()
                    for i in (0,81,112,224):
                        rect=act(pg,'pt-'+str(i)).bounding_box()
                        assert abs((rect['x']+rect['width']/2-r['x'])/r['width']-(i%15+.5)/15)<.001
                        assert abs((rect['y']+rect['height']/2-r['y'])/r['height']-(i//15+.5)/15)<.001
                print('PASS hide terminates worker, resume AI, preview and last move kept, 18 layout combinations, centered intersections')
                click(pg,'go-options','pair')
                for k in [110,80,111,81,112,82,113,83,114]:
                    move(pg,k)
                assert get(pg,'go')['done']
                expect(pg.locator('.game .victory')).to_have_count(1)
                theme(pg,'cozy')
                assert get(pg,'go')['winner']==1
                click(pg,'again-local')
                assert not get(pg,'go')['moves']
                print('PASS local 2-player finish, victory preserved and reset')
                assert not errors,errors

            test_goqa()

        if sys.argv[2]=='puzzles':
            def test_puzzles():
                pg=auth_quick('owner',384,835,2)
                query=pg.locator('.query input')
                query.fill('이전 입력 001')
                launch(pg)
                expect(pg.locator('.game')).to_have_attribute('data-theme','cozy')
                assert get(pg,'config')['sound']==False
                screen(pg,'menu')
                click(pg,'theme');screen(pg,'themes')
                click(pg,'close','su')
                screen(pg,'difficulty')
                for k in [0,1,3,4,2]:
                    click(pg,'level-'+str(k),'new-su')
                    expect(pg.locator('.game .sq')).to_have_count(81)
                    p=get(pg,'puzzle')
                    assert p['level']==k
                    assert pg.evaluate('s=>RFGameRules.solve(s.given).count===1',p)
                    assert len(p['answer'])==81
                    if k!=2:click(pg,'su-options')
                print('PASS lazy load, default theme, muted start, five unique difficulty levels')
                def puzzle():return get(pg,'puzzle')
                def square(k):return act(pg,'sq-'+str(k))
                def press(k,n):
                    square(k).click()
                    pg.keyboard.press(str(n))
                def state(v):return [v[z] for z in ['idx','given','values','notes','undo','errors','seed','hints']]
                given=next(i for i,v in enumerate(p['given']) if v)
                press(given,p['given'][given]%9+1)
                assert puzzle()['values']==p['given']
                available=[i for i,v in enumerate(p['given']) if not v and i!=40]
                i=next(i for i in available if any(j!=i and j//9==i//9 for j in available))
                j=next(j for j in available if j!=i and j//9==i//9)
                n=p['answer'][i]
                square(j).tap()
                click(pg,'pencil','key-'+str(n),'pencil')
                assert puzzle()['notes'][j]==1<<n
                press(i,n)
                assert puzzle()['values'][i]==n and puzzle()['notes'][j]==0
                click(pg,'undo')
                assert puzzle()['values'][i]==0 and puzzle()['notes'][j]==1<<n
                square(j).click();click(pg,'clear')
                assert not puzzle()['notes'][j]
                duplicate=next(p['given'][k] for k in range(81) if (k//9==i//9 or k%9==i%9 or (k//27==i//27 and k%9//3==i%9//3)) and p['given'][k])
                press(i,duplicate)
                expect(square(i)).to_have_class(re.compile('bad'))
                assert puzzle()['errors']==1
                click(pg,'hint')
                expect(pg.locator('.game div.hint')).to_contain_text('잘못 입력')
                click(pg,'clear','hint')
                expect(pg.locator('.game div.hint')).to_contain_text('살펴보세요')
                k=puzzle()['idx']
                click(pg,'hint')
                expect(pg.locator('.game div.hint')).to_contain_text('정답 입력')
                screen(pg,'hint')
                click(pg,'hint')
                assert puzzle()['values'][k]==p['answer'][k] and puzzle()['hints']==1
                click(pg,'undo')
                assert puzzle()['values'][k]==0
                click(pg,'su-options','reset-su')
                expect(pg.locator('.game .sq')).to_have_count(81)
                assert puzzle()['given']==p['given'] and puzzle()['errors']==0 and not puzzle()['undo']
                print('PASS locked givens, keyboard and touch, auto candidate cleanup, undo, delete, duplicate, mistake, error-first hint and 3 stages, retry')
                fill=[available[j] for j in [0,5,12,18,26,30,37]]
                for i in fill:press(i,p['answer'][i])
                click(pg,'pencil')
                for k in [1,10,20,32]:
                    i=available[k]
                    opts=pg.evaluate('s=>RFGameRules.digits.filter(n=>!RFGameRules.peers[s.i].some(j=>s.p.values[j]===n))',dict(i=i,p=puzzle()))
                    square(i).click()
                    for n in opts[:3]:click(pg,'key-'+str(n))
                click(pg,'pencil')
                square(40).click()
                expect(pg.locator('.game .sq.peer')).to_have_count(20)
                original=state(puzzle())
                print('saved notes',sum(bool(z) for z in puzzle()['notes']))
                for key in ['cozy','lunch','night']:
                    theme(pg,key)
                    for w,h in [(340,735),(384,835),(420,905),(680,812),(860,680),(980,780),(1280,920),(1440,900)]:
                        size(pg,w,h)
                        print('fit',key,w,fit(pg,True))
                        if w==384:screen(pg,'su-'+key)
                        if w==980:screen(pg,'su-'+key+'-wide')
                    assert original==state(puzzle())
                print('PASS 24 theme and viewport combinations, memo and undo survive theme changes')
                size(pg,390,844)
                click(pg,'pause')
                x=puzzle()
                pg.wait_for_timeout(1190)
                assert puzzle()['elapsed']==x['elapsed'] and x['paused']
                click(pg,'pause')
                pg.wait_for_timeout(1130)
                assert puzzle()['elapsed']>x['elapsed']
                click(pg,'work')
                expect(query).to_have_value('이전 입력 001')
                x=puzzle();pg.wait_for_timeout(1150)
                assert puzzle()==x
                launch(pg)
                assert original==state(puzzle())
                click(pg,'menu','go','ai')
                expect(pg.locator('.game .pt')).to_have_count(225)
                expect(pg.locator('.game')).to_have_attribute('data-theme','night')
                click(pg,'menu','su')
                assert original==state(puzzle())
                click(pg,'menu')
                pg.reload(wait_until='domcontentloaded');launch(pg)
                expect(pg.locator('.game')).to_have_attribute('data-theme','night')
                expect(act(pg,'su')).to_contain_text('이어하기')
                click(pg,'su')
                assert original==state(puzzle())
                print('PASS paused timer, draft return, game switch and same account restart')
                click(pg,'menu','daily')
                expect(pg.locator('.game .sq')).to_have_count(81)
                daily=get(pg,'daily')
                assert daily['date'] in pg.locator('.game .day').text_content()
                click(pg,'menu','daily')
                assert get(pg,'daily')['seed']==daily['seed']
                pg.evaluate("""s=>{
                  const q=k=>document.querySelector('#rfMini').shadowRoot.querySelector('[data-m='+k+']')
                  for(let i=0;i<81;i++)if(!s.values[i]){q('sq-'+i).click();q('key-'+s.answer[i]).click()}
                }""",daily)
                expect(pg.locator('.game .yay')).to_contain_text('오늘의 도전 성공')
                rec=get(pg,'records')
                assert rec['today']==daily['date'] and rec['best']['2'] and rec['solved']==1
                assert get(pg,'daily')['done']
                screen(pg,'success')
                click(pg,'menu','stats')
                expect(pg.locator('.game .earned')).to_have_count(3)
                screen(pg,'badges')
                click(pg,'close','settings')
                click(pg,'toggle-auto','toggle-reduced','sound')
                cfg=get(pg,'config')
                assert not cfg['auto'] and cfg['reduced'] and cfg['sound']
                click(pg,'sound','close','su')
                assert original==state(puzzle())
                print('PASS daily completion via 47 UI inputs, badge and personal best, independent regular puzzle, automatic check, sound, reduced motion')
                assert not errors,errors

            test_puzzles()

        if sys.argv[2]=='match':
            def test_match():
                a=auth_quick('owner',420,970,1.5)
                d=auth_quick('staff2',880,730)
                v=login('viewer',False)
                assert v.request.get(url,headers=headers).status==403
                c=login('staff3',False)
                launch(a);launch(d)
                click(a,'codes','online')
                click(d,'codes','online')
                expect(a.locator('.game .person')).to_have_count(1)
                click(a,'invite-0')
                act(d,'decline').wait_for()
                screen(d,'invite')
                click(d,'decline')
                expect(a.locator('.game .waiting h2')).to_contain_text('거절')
                click(a,'dismiss');click(d,'dismiss')
                print("PASS dedicated launcher, direct invite and decline, role check")
                click(a,'rule-1','create')
                code=a.locator('.game .code').text_content()
                assert re.fullmatch('[0-9]{6}',code)
                d.locator('.game input[name=code]').fill(code)
                d.locator('.game button[type=submit]').click()
                act(d,'accept').wait_for()
                click(d,'accept')
                for pg in (a,d):expect(pg.locator('.game .pt')).to_have_count(225)
                room=data(a)['room'];assert room['rule']=='renju' and room['phase']=='play'
                assert send(d,{'op':'move','room':room['id'],'cell':112,'ply':0}).status==409
                assert send(a,{'op':'move','room':room['id'],'cell':225,'ply':0}).status==400
                print("PASS code join, accept, server rejects wrong side and invalid position")
                for i,k in enumerate([111,0,113,3,97,5,127,7]):
                    player,peer=(a,d) if i%2==0 else (d,a)
                    move(player,k);board(peer,i+1)
                assert send(a,{'op':'move','room':room['id'],'cell':111,'ply':8}).status==400
                move(a,112)
                expect(a.locator('.game .notice')).to_contain_text('삼삼')
                board(d,8)
                click(a,'pt-114')
                theme(a,'night')
                board(a,8)
                expect(act(a,'pt-114')).to_have_attribute('aria-pressed','true')
                expect(d.locator('.game')).to_have_attribute('data-theme','cozy')
                click(a,'put');board(d,9)
                print('PASS authoritative double-three and occupied cell, preview and independent themes during match')
                say(a,'좋은 대국이에요!')
                expect(d.locator('.game .messages')).to_contain_text('좋은 대국이에요!')
                say(d,'중앙에서 만났네요.')
                expect(a.locator('.game .messages')).to_contain_text('중앙에서')
                assert c.request.get(url,headers=headers).json()['room'] is None
                assert not a.request.get(origin+'/api/signal/chat',headers=headers).json()['messages']
                assert not shared,shared
                theme(d,'lunch')
                click(d,'pt-112')
                size(d,975,802)
                screen(d,'duel-wide')
                screen(a,'duel')
                say(a,'<b>안녕</b> & 감사합니다')
                expect(d.locator('.game .messages')).to_contain_text('<b>안녕</b> &')
                assert not d.locator('.game .messages b').count()
                click(a,'work')
                click(d,'put')
                expect(d.locator('.game .pt.occupied')).to_have_count(10)
                launch(a);board(a,10)
                d.reload(wait_until='domcontentloaded')
                launch(d);click(d,'go');board(d,10)
                expect(d.locator('.game .messages')).to_contain_text('중앙에서')
                print("PASS private two-way game chat, escaping, business return, rejoin after reload")
                click(d,'resignAsk','resign')
                act(a,'again').wait_for()
                expect(a.locator('.game .yay')).to_contain_text('승리')
                click(a,'again')
                click(d,'go')
                click(d,'accept')
                for i,k in enumerate([96,111,97,112,98,113,99,114,100]):
                    player,peer=(a,d) if i%2==0 else (d,a)
                    move(player,k);board(peer,i+1)
                for pg in [a,d]:
                    expect(pg.locator('.game .victory')).to_have_count(1)
                    expect(pg.locator('.game .pt.win')).to_have_count(5)
                assert data(a)['room']['winner']==1
                assert get(a,'records')['online']==2
                screen(a,'winner')
                print("PASS resignation, rematch, 5-stone victory line, online achievement")
                assert not errors,errors

            test_match()

        if sys.argv[2]=='signal':
            p=auth_quick('owner',360,820)
            def capture(name):
             p.wait_for_timeout(360)
             p.screenshot(path=str(output/(name+'.png')),animations='disabled')
            p.locator('.query input').fill('연습')
            capture('signal')
            p.locator('.signalMore').click()
            p.get_by_text('상단 메뉴 편집',exact=True).click()
            p.locator('[data-option=pin-top]').click()
            p.locator('[data-option=replay-hide]').click()
            capture('edit')
            p.locator('.signalEdit .apply').click()
            p.locator('.signalEdit').wait_for(state='hidden',timeout=3000)
            p.locator('[data-tab=chat]').first.click()
            capture('chat')
            launch(p)
            capture('games')
            click(p,'travel','t-create')
            capture('lobby')
            click(p,'t-start')
            capture('board')
            click(p,'t-pause')
            capture('rest')
            click(p,'t-save')
            p.locator('button[data-tab=work]').first.click()
            expect(p.locator('.query input')).to_have_value('연습')
            print("PASS",errors)

        if sys.argv[2]=='party':
            ps=[auth_quick(n,w,h,s) for n,w,h,s in [('owner',360,840,1),('staff2',390,885,1.25),('staff3',960,840,1.5),('staff4',340,850,2)]]
            p,q,v,z=ps
            def screenshot(user,filename):
                user.mouse.move(2,1)
                user.wait_for_timeout(230)
                user.screenshot(path=str(output/(filename+'.png')),animations='disabled',scale='css')
            for u in ps:launch(u);click(u,'travel')
            theme(q,'lunch')
            theme(v,'night')
            click(p,'t-size:4','t-bots:0','t-mode:3','t-map:3')
            screenshot(p,'create')
            click(p,'t-create')
            code=p.locator('.jDigits').inner_text()
            assert len(code)==6
            def inv(name):
                p.locator('[data-m^="t-invite:"]').filter(has_text=name).click()
            inv('민준')
            q.locator('[data-m^="t-decline:"]').click()
            expect(q.locator('.jInvite')).to_have_count(0)
            p.wait_for_timeout(330)
            inv('민준')
            q.locator('[data-m^="t-accept:"]').click()
            expect(p.locator('.jGuest')).to_have_count(2)
            print('PASS invite decline accept')
            for i,u in enumerate((v,z),3):
                f=u.locator('.jCode input')
                f.fill(code)
                f.press('Enter')
                expect(p.locator('.jGuest')).to_have_count(i)
            for i,u in enumerate((q,v,z),1):
                click(u,'t-ready')
                expect(p.locator('.jGuest').filter(has_text='준비 완료')).to_have_count(i)
            p.locator('.jChat input').fill('여행 준비 완료')
            p.locator('.jChat input').press('Enter')
            expect(q.locator('.jTalk')).to_contain_text('여행 준비 완료')
            print('PASS code, ready, room-only chat')
            assert not shared,shared
            screenshot(p,'lobby')
            click(p,'t-start')
            for u in ps:expect(u.locator('.jTile')).to_have_count(32)
            who=[u for u in ps if u.locator('.jBar strong').inner_text()=='내 차례']
            assert len(who)==1
            if act(who[0],'t-roll').is_visible():click(who[0],'t-roll')
            expect(who[0].locator('.jRoll')).to_have_count(0)
            click(p,'t-pause')
            click(q,'t-reject')
            expect(p.locator('.jInvite')).to_have_count(0)
            p.wait_for_timeout(350)
            click(q,'t-pause')
            for i,u in enumerate((p,v,z),1):
                expect(u.locator('.jInvite')).to_contain_text(str(i)+'명 동의')
                click(u,'t-agree')
            for i,u in enumerate(ps):
                expect(act(u,'t-save')).to_be_visible()
                fit(u)
                screenshot(u,'pause'+str(i))
            print('PASS synchronized roll, decline + pause + 4 screen sizes')
            stale=p.locator('.jDice').inner_text()
            left=p.locator('[data-journey-time]').inner_text()
            pos=p.locator('.jTile.here').get_attribute('data-m')
            click(q,'t-save')
            expect(q.locator('.cover.travel')).to_contain_text('이어하기')
            q.context.close()
            q=login('staff2')
            q.locator('[data-action=split-tools-games]').first.evaluate('(el)=>el.click()')
            click(q,'travel')
            expect(q.locator('.game')).to_have_attribute('data-theme','lunch')
            expect(act(q,'t-resume')).to_be_visible()
            assert q.locator('.jDice').inner_text()==stale and q.locator('[data-journey-time]').inner_text()==left and q.locator('.jTile.here').get_attribute('data-m')==pos
            print('PASS restored after SWITCH signal to web + account theme')
            for i,u in enumerate((p,v,z,q)):
                expect(u.locator('.jRest')).to_contain_text('준비 '+str(i)+'명')
                click(u,'t-resume')
            expect(act(p,'t-pause')).to_be_visible(timeout=7200)
            print('PASS countdown, resume')
            screenshot(v,'wide')
            click(z,'t-chat')
            click(z,'t-emoji:😊')
            click(v,'t-chat')
            expect(v.locator('.jTalk')).to_contain_text('😊')
            p.locator('button[data-tab=work]').first.click()
            expect(p.locator('.query input')).to_be_visible()
            expect(act(v,'t-pause')).to_be_visible()
            assert not shared
            print('PASS return work, emoji, other seat still active',errors)

        if sys.argv[2]=='routes':
            p=auth_quick('owner',360,836)
            q=auth_quick('staff2',420,830)
            launch(p);launch(q)
            def withdraw(pg):
                click(pg,'t-exit')
                for retry in range(8):
                    click(pg,'t-confirm')
                    pg.wait_for_timeout(360)
                    if pg.locator('.covers').is_visible():return
                    expect(pg.locator('.journey .notice')).to_contain_text('게임 상태가 바뀌었습니다')
                    print('PASS competing AI move, stale decision denied, confirm on current state')
                raise AssertionError('withdraw confirmation did not settle')
            for i,n in enumerate([2,3,4,2,3,4]):
                humans=1 if n==2 else 2
                mode=[0,1,2,3,2,3][i]
                w=[390,420,340,360,840,965][i]
                size(p,w,835)
                for u in (p,q)[:humans]:
                    click(u,'travel')
                    expect(act(u,'t-create')).to_be_visible()
                theme(p,['cozy','lunch','night'][i%3])
                p.wait_for_timeout(260)
                click(p,'t-size:'+str(n),'t-bots:'+str(n-humans),'t-mode:'+str(mode),'t-map:'+str(i),'t-skill:'+str(1+(i%3)),'t-create')
                if humans==2:
                    code=p.locator('.jDigits').inner_text()
                    f=q.locator('.jCode input')
                    f.fill(code);f.press('Enter')
                    click(q,'t-ready')
                click(p,'t-start')
                expect(p.locator('.jTile')).to_have_count([20,20,28,32][mode])
                fit(p)
                def snapshot(u):return data(u)['travel']['room']
                saved=snapshot(p)
                assert saved['map']==i and saved['mode']==mode and saved['size']==n
                assert saved['skill']==1+i%3
                assert len([x for x in saved['seats'] if x.get('ai')])==n-humans
                expect(p.locator('.jRide')).to_have_count(1)
                p.wait_for_timeout(380)
                p.screenshot(path=str(output/('map'+str(i)+'.png')),animations='disabled')
                if humans==2:
                    withdraw(q)
                    expect(q.locator('.covers')).to_be_visible()
                    expect(p.locator('.jPlayer').filter(has_text='기권')).to_have_count(1)
                withdraw(p)
                expect(p.locator('.covers')).to_be_visible()
                assert snapshot(p)==None and snapshot(q)==None
                print('PASS map',i,'mode',mode,'players',n,'human',humans,'size',w)
            print('PASS 6 maps, 4 modes, 3 themes, 3 AI levels, mixed seats, confirmed withdrawal')

        if sys.argv[2]=='sizes':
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
                expect(pg.locator('.covers')).to_be_visible()
                for w in [340,360,390,420,740,1060]:
                    size(pg,w,760 if w<740 else 825)
                    verify_tabs(pg);fit(pg)
                    expect(pg.locator('.covers>.cover')).to_have_count(3)
                    rects=pg.locator('.covers>.cover').evaluate_all('els=>els.map(x=>x.getBoundingClientRect().left)')
                    assert len(set(rects))==(1 if w<740 else 2 if w==740 else 3),(w,rects)
                click(pg,'travel')
                for w in [340,360,390,420,740,1060]:
                    size(pg,w,660 if w<740 else 800)
                    verify_tabs(pg);fit(pg)
                    expect(pg.locator('.jPlace')).to_have_count(6)
                print('PASS SIGNAL work / chat / games / travel, scale',scale)
                pg.context.close()
            for n in [4,6,10]:
                pg=auth_quick('owner',340,735)
                def inject(route):
                    response=route.fetch()
                    js=response.text()
                    body="""for(let q=4;q<=%d;q++)registry.register({id:'sample'+q,name:'연습 '+q,order:30+q,modes:q%%2?1:2,cover:()=>'',status:()=>['검사용',false],launch:()=>{},suspend:()=>{}});
                    async function visit(){"""%n
                    route.fulfill(response=response,body=js.replace("async function visit(){",body))
                pg.route('**/mini/app.js',inject)
                launch(pg)
                cards=pg.locator('.covers>.cover')
                for w in [340,420,740,1060]:
                    size(pg,w,750);verify_tabs(pg);fit(pg)
                    expect(cards).to_have_count(n)
                    expect(pg.locator('.catalogHead h2 b')).to_have_text(str(n))
                search=pg.locator('[name=findGame]')
                if n>=6:
                    search.fill('세계 여행');expect(cards).to_have_count(1)
                    search.fill('')
                    click(pg,'filter-1')
                    expect(cards).to_have_count(3+(n-3)//2)
                    click(pg,'filter-2')
                    expect(cards).to_have_count(2+(n-2)//2)
                    click(pg,'filter-0')
                    expect(cards).to_have_count(n)
                else:expect(search).to_have_count(0)
                print('PASS test-only catalog',n)
                pg.context.close()

        assert sys.argv[2] in ['compare', 'toolbar', 'row', 'flow', 'clinical', 'therapy', 'profiles', 'goqa', 'puzzles', 'match', 'signal', 'party', 'routes', 'sizes']
        assert not errors,errors
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=8)
