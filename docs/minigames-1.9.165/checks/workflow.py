"""Clinical workspace layout and interaction checks on synthetic records."""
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
        c = b.new_context(viewport=dict(width=1650,height=1030), locale='ko-KR',timezone_id='Asia/Seoul')
        auth = c.request.post(origin+'/api/auth/login',
            headers={'Origin':origin,'X-Care-Version':'1.9.165'},
            data={'email':'owner','password':password})
        assert auth.ok, auth.status
        c.add_init_script("""localStorage.setItem('refoum-flow-glass-design-v2',JSON.stringify({on:true,reduce:false}));
          localStorage.setItem('pt-board-station-v1910','therapy');
          localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));""")
        pg = c.new_page()
        pg.set_default_timeout(9000)
        errors = []
        pg.on('pageerror', lambda error: errors.append(str(error)))
        pg.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        pg.goto(origin,wait_until='domcontentloaded')
        pg.locator('#flowDockCall').wait_for(state='attached')
        def action(name):
            pg.locator('[data-action="'+name+'"]').first.evaluate('(el)=>el.click()')
        def snap(name,selector=None):
            pg.evaluate('document.fonts.ready')
            pg.wait_for_timeout(350)
            (pg.locator(selector) if selector else pg).screenshot(path=str(output/(name+'.png')),animations='disabled',timeout=4000)
        def screen(w,h):pg.set_viewport_size({'width':w,'height':h});pg.wait_for_timeout(300)
        output.mkdir(parents=True,exist_ok=True)
        pg.locator('#board>article').first.wait_for()
        expect(pg.locator('#board .rb-bed-name').first).to_have_css('background-color','rgba(0, 0, 0, 0)')
        pg.wait_for_timeout(550)
        def region(name,sel,pad=6,limit=900):
            box=pg.evaluate("""args=>{const rects=[...document.querySelectorAll(args[0])].map(el=>el.getBoundingClientRect()),b=args[1];const x=Math.max(0,Math.floor(Math.min(...rects.map(r=>r.left))-b)),y=Math.max(0,Math.floor(Math.min(...rects.map(r=>r.top))-b));return{x,y,width:Math.min(innerWidth,Math.ceil(Math.max(...rects.map(r=>r.right))+b))-x,height:Math.min(innerHeight,Math.ceil(Math.max(...rects.map(r=>r.bottom))+b),y+args[2])-y}}""",[sel,pad,limit])
            pg.screenshot(path=str(output/(name+'.png')),clip=box,animations='disabled')
        def dock():
            pg.locator('#flowDockCall input').focus()
            pg.wait_for_timeout(220)
            region('dock','#flowDockCall,#r9Access',12,260)
        pg.locator('#flowDockCall input').fill('00115')

        # Test the initial glass layout with no saved board options.
        expect(pg.locator('#board')).to_have_attribute('data-rb-shape','tall')
        expect(pg.locator('#board .rb-card').first).to_have_attribute('data-rb-view','standard')
        assert pg.locator('#board').evaluate("e => getComputedStyle(e).gridTemplateColumns.split(' ').length===2")
        pg.locator('#flowDockCall input').click()
        expect(pg.locator('#workSoundLabel')).to_have_text('호출 100%')
        for selector, tip in [('#workServerSummary','#workServerTip'),('#workCallStatus','#workSoundTip')]:
            pg.locator(selector).hover()
            expect(pg.locator(tip)).to_be_visible()
            target, detail = pg.locator(selector).bounding_box(), pg.locator(tip).bounding_box()
            assert abs(target['x']-detail['x']) < 4
            pg.keyboard.press('Escape')
            expect(pg.locator(tip)).to_be_hidden()
        pg.locator('#workServerSummary').click()
        pg.locator('#workSaveDetail').click()
        expect(pg.locator('#modal')).to_have_attribute('data-kind','flow-save-detail')
        pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
        pg.locator('#workCallStatus').focus()
        expect(pg.locator('#workSoundTip')).to_be_visible()
        pg.keyboard.press('Enter')
        expect(pg.locator('#modal')).to_be_visible()
        pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
        pg.mouse.move(0,0)
        pg.keyboard.press('Escape')
        expect(pg.locator('#workExternalTop a').first).to_be_visible()
        expect(pg.locator('#workStatusSurface #flowSaveBadge')).to_be_hidden()
        expect(pg.locator('#callDeliveryHealth')).to_be_hidden()
        print('PASS tall two-column default, tooltips and status actions')
        row=pg.locator('.rf-wait-row').first
        name=row.locator('.waiting-patient-name')
        expect(row.locator('.rf-wait-chart')).to_have_text('00115')
        expect(row.locator('.waiting-body-label')).to_have_text('좌측 어깨')
        expect(row.locator('.rf-wait-reason')).to_have_text('처방 확인 중')
        assert row.evaluate('r=>r.clientHeight<110')
        def direct_wait():
            return row.locator('.waiting-ticket-actions > .btn').all_text_contents()
        def top_count():
            return pg.locator('#workExternalTop a:visible,#workMiniMenu button:visible,#dailyStaffGuide:visible,#workCloudSync:visible').count()
        assert direct_wait()==['호출','배정'] and top_count()==4
        name.hover()
        tip=pg.locator('#rfWaitInfo0')
        expect(tip).to_be_visible()
        expect(tip).to_contain_text('분 경과 대기')
        expect(tip).to_contain_text('직원 등록')
        pg.keyboard.press('Escape')
        expect(tip).to_be_hidden()
        pg.mouse.move(0,0)
        name.focus()
        expect(tip).to_be_visible()
        pg.keyboard.press('Tab')
        expect(tip).to_be_hidden()
        row.locator('.rf-wait-note').click()
        expect(row.locator('input[name=reason]')).to_have_value('처방 확인 중')
        expect(row.locator('input[name=reason]')).to_be_focused()
        expect(pg.locator('#modal')).to_be_hidden()
        row.locator('input[name=reason]').fill('다시 확인')
        row.locator('input[name=reason]').press('Escape')
        expect(row.locator('.rf-wait-reason')).to_have_text('처방 확인 중')
        row.locator('.rf-wait-note').click()
        row.locator('[data-clear]').click()
        expect(row.locator('.rf-wait-reason')).to_have_count(0)
        row.locator('.rf-wait-note').click()
        row.locator('input[name=reason]').fill('장비 대기')
        row.locator('.rf-save').click()
        expect(row.locator('.rf-wait-reason')).to_have_text('장비 대기')
        menu=row.locator('.rf-more')
        menu.click()
        expect(pg.locator('#rfWaitMenu0')).to_be_visible()
        expect(pg.locator('#rfWaitMenu0 [data-action=queue-identity]')).to_be_visible()
        expect(pg.locator('#rfWaitMenu0 [data-action=delete-queue]')).to_be_visible()
        expect(pg.locator('#rfWaitMenu0 [data-action=queue-identity]')).to_be_focused()
        pg.keyboard.press('End')
        expect(pg.locator('#rfWaitMenu0 .rf-customize')).to_be_focused()
        pg.keyboard.press('Escape')
        expect(menu).to_be_focused()
        menu.click()
        pg.locator('#rfWaitMenu0 .rf-customize').click()
        def option(action,value):
            pg.locator('#modal [data-action="work-mini-'+action+'"][data-value="'+value+'"]').click()
        def close_preferences():
            pg.locator('#modal .modal-footer [data-action=close-modal]').first.click()
        option('wait','queue-identity')
        option('wait','call-waiting')
        close_preferences()
        assert direct_wait()==['배정','환자 확인']
        pg.locator('#rfTopMore').click()
        expect(pg.locator('#rfTopList [data-action=work-hub]')).to_be_visible()
        pg.keyboard.press('Escape')
        expect(pg.locator('#rfTopMore')).to_be_focused()
        pg.locator('#rfTopSettings').click()
        expect(pg.locator('#rfVisibleCount')).to_have_text('최대 4개 · 현재 4개 표시')
        screen(1024,900)
        expect(pg.locator('#rfVisibleCount')).to_have_text('최대 4개 · 현재 3개 표시')
        expect(pg.locator('#rfWidthNote')).to_contain_text('예약표')
        screen(1650,1030)
        option('limit','3')
        option('tuck','queue')
        option('rise','work-call')
        close_preferences()
        pg.wait_for_timeout(300)
        assert top_count()==3
        expect(pg.locator('#workMiniMenu [data-action=queue]')).to_be_hidden()
        assert pg.locator('#workMiniMenu [data-action=work-call]').bounding_box()['x']<pg.locator('#workExternalTop a').first.bounding_box()['x']
        pg.reload(wait_until='domcontentloaded')
        row.wait_for()
        pg.wait_for_timeout(550)
        assert direct_wait()==['배정','환자 확인'] and top_count()==3
        expect(row.locator('.rf-wait-reason')).to_have_text('장비 대기')
        pg.locator('#rfTopMore').click()
        pg.locator('#rfTopList [data-action=queue]').click()
        expect(pg.locator('#modal')).to_be_visible()
        pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
        pg.locator('#rfTopSettings').click()
        option('limit','4')
        option('fall','work-call')
        option('tuck','queue')
        pg.locator('#modal [data-tab=waiting]').click()
        option('wait','queue-identity')
        option('wait','call-waiting')
        close_preferences()
        pg.wait_for_timeout(350)
        assert top_count()==4 and direct_wait()==['호출','배정']
        print('PASS memo save, hover, focus, keyboard, wait actions and shortcut persistence after reload')
        def audit(mode):
            for w in [320,390,768,1024,1280,1366,1440,1500,1650,1920]:
                pg.set_viewport_size({'width':w,'height':900})
                pg.wait_for_timeout(420)
                header = pg.locator('.work-status-top')
                assert header.evaluate("""row=>{
                    const items = [...row.querySelectorAll('a,summary,button')].filter(el=>el.offsetWidth&&!el.closest('#workConnectionDetails'));
                    const y=items.map(el=>el.getBoundingClientRect().top+el.offsetHeight/2);
                    return Math.max(...y)-Math.min(...y)<3;
                }"""), (mode,w,'toolbar wrap')
                expect(pg.locator('#rfTopSettings')).to_be_in_viewport()
                assert pg.locator('#rfTopSettings').evaluate('b=>b.getBoundingClientRect().right<=innerWidth+1')
                if w >= 1280:
                    assert header.evaluate('row=>row.scrollWidth<=row.clientWidth+1'), (mode,w,'toolbar overflow')
                if w==390 and mode=='normal':
                    pg.get_by_role('button',name='다음 메뉴 보기').click()
                    assert header.evaluate("row=>row.querySelector('.work-status-line').scrollLeft>0")
                    pg.get_by_role('button',name='이전 메뉴 보기').click()
                state=pg.evaluate("""()=>{
                    const bounds=e=>e.getBoundingClientRect(),get=q=>document.querySelector(q),r=q=>bounds(get(q)),a=r('#r9Access'),d=r('#flowDockCall'),s=get('#flowToolsSide'),b=r('#board'),visible=e=>e&&bounds(e).width>0;
                    const items=[...document.querySelectorAll('#board article.rb-card')].filter(visible);
                    let over=[];
                    for(const el of items){
                            const outer=bounds(el);
                            for (const item of el.querySelectorAll('button,.rb65-tools')){
                                    if(!visible(item))continue;
                                    const t=bounds(item);
                                    if(t.right>outer.right+1||t.left<outer.left-1) over.push(item.className+' '+item.innerText.slice(0,24))
                            }
                    }
                    const split=visible(s)&&s.parentElement.dataset.toolsCompact==='false'
                    return {page:document.documentElement.scrollWidth-innerWidth,board:[Math.round(b.width),items.length?Math.round(bounds(items[0]).width):0],split,clash:split&&(d.right>bounds(s).left+1||a.right>bounds(s).left+1),offscreen:d.width>0&&(d.left<0||d.right>innerWidth+1||d.bottom>a.top+1),over:[...new Set(over)]}
                }""")
                assert state['page']<=1 and not state['clash'] and not state['offscreen'] and not state['over'], (mode,w,state)
            print('PASS 10 viewport widths',mode)
        audit('normal')
        screen(1920,1080)
        snap('std')
        region('header','#workStatusSurface,.topbar',0,190)
        dock()
        screen(1350,880)
        snap('medium')
        screen(390,844)
        snap('mobile')
        pg.locator('#workNavSurface [data-action=queue]').first.evaluate('(el)=>el.click()')
        pg.locator('#modal').wait_for()
        snap('phoneForm')
        pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
        screen(1650,1030)
        snap('board')
        region('beds','#board .rb-card:nth-child(-n+6)',5,610)
        pg.locator('#workNavSurface [data-action=queue]').first.evaluate('(el)=>el.click()')
        pg.locator('#modal').wait_for()
        snap('modal','#modal')
        pg.locator('#modal .modal-head [data-action=close-modal]').first.click()
        action('split-tools-quick')
        pg.locator('#flowOpenChoices button').first.click()
        if not pg.locator('#flowChatSide').is_visible(): action('split-sidebar-chat')
        pg.wait_for_timeout(650)
        pg.locator('#flowToolsSide').wait_for()
        pg.locator('#flowToolGrip').press('Home')
        pg.locator('#flowToolGrip').press('End')
        pg.wait_for_timeout(350)
        for msg in ('오후 예약표 확인했습니다.', '치료기기 점검은 세 시에 진행할게요.'):
            pg.locator('[data-chat-form=chat] textarea').fill(msg)
            pg.locator('[data-chat-form=chat] button[type=submit]').click()
            pg.locator('.staff-chat-item').filter(has_text=msg).first.wait_for()
        pg.locator('#flowDockCall input').fill('')
        pg.wait_for_timeout(300)
        region('equipment','#equipmentDock',7,480)
        snap('side','#flowToolsSide')
        frame=pg.locator('#flowQuickFrame').content_frame
        frame.locator('.quick-green').wait_for()
        q=frame.locator('[data-panel=queue]')
        if q.get_attribute('aria-expanded')=='false':q.click()
        if frame.locator('[data-panel=beds]').get_attribute('aria-expanded')=='true':frame.locator('[data-panel=beds]').click()
        pg.wait_for_timeout(300)
        snap('queue','#flowToolsSide')
        def queueFit():
            btn=frame.locator('.queue .row-call:not(.queue-more)').first
            fit=btn.evaluate('e=>e.clientWidth>=e.scrollWidth-1&&getComputedStyle(e).whiteSpace==="nowrap"')
            assert fit, 'Queue action is clipped'
        queueFit()
        snap('split')
        pg.locator('#flowToolGrip').press('Home')
        snap('thin','#flowToolsSide')
        queueFit()
        pg.locator('#flowToolGrip').press('End')
        frame.locator('.queue-more').first.wait_for()
        frame.locator('.queue-more').first.click()
        snap('menu','#flowToolsSide')
        region('cancel','#flowQuickFrame',0,345)
        pg.keyboard.press('Escape')
        expect(frame.locator('.queue-context-menu')).to_be_hidden()
        expect(frame.locator('.queue .row-call:not(.queue-more)').first).to_have_text('입력')
        frame.locator('.queue .row-call:not(.queue-more)').first.click()
        expect(pg.locator('#flowDockCall input')).to_have_value('00115')
        expect(frame.locator('.queue li[data-queue-id]')).to_have_count(2)
        pg.locator('[data-chat-tab=lunch]').wait_for()
        screen(1650,1200)
        pg.emulate_media(color_scheme='dark')
        pg.locator('[data-chat-tab=lunch]').click()
        pg.wait_for_timeout(450)
        expect(pg.locator('.refoum-lunch select[name=mode]')).to_have_css('background-color','rgb(255, 255, 255)')
        expect(pg.locator('.refoum-lunch [data-draw]')).to_have_css('color','rgb(255, 255, 255)')
        snap('lunch','#flowToolsSide')
        region('meal','#staffChatWindow',0,520)
        pg.locator('.refoum-lunch [data-gear]').click()
        expect(pg.locator('.refoum-lunch [data-settings]')).to_be_visible()
        pg.locator('.refoum-lunch [data-gear]').click()
        pg.locator('#flowToolGrip').press('Home')
        snap('smallMeal','#flowToolsSide')
        pg.locator('#flowToolGrip').press('End')
        audit('split')
        # The mobile employee panel is a full overlay. Dismiss it before using the menu.
        screen(390,844)
        pg.locator('#flowToolsSide [data-action=split-tools-close]').click()
        expect(pg.locator('#flowToolsSide')).to_be_hidden()
        pg.get_by_role('button',name='다음 메뉴 보기').click()
        assert pg.locator('.work-status-top').evaluate("row=>row.querySelector('.work-status-line').scrollLeft>0")
        pg.get_by_role('button',name='이전 메뉴 보기').click()
        screen(1650,1030)
        # The default never replaces an explicitly chosen board layout.
        pg.evaluate('''localStorage.setItem('refoum-bed-board-glass-v2',
            JSON.stringify({mode:'summary',shape:'wide',beds:'3',treatments:'2'}))''')
        pg.reload(wait_until='domcontentloaded')
        expect(pg.locator('#board')).to_have_attribute('data-rb-shape','wide')
        expect(pg.locator('#board .rb-card').first).to_have_attribute('data-rb-view','summary')
        pg.locator('.work-status-top').wait_for()
        # Synthetic UI-only warning conditions, with no changes to server state.
        warning = pg.evaluate("""async()=>{
            const get=id=>document.getElementById(id);
            get('workSoundText').textContent='호출 100% · 소리 수신 OFF';
            get('workConnectionState').textContent='저장 실패 · 확인 필요';
            get('workConnectionState').className='warning';
            await Promise.resolve();
            return [get('workSoundLabel').innerText,get('workServerLabel').innerText];
        }""")
        assert warning==['호출음 수신 OFF','저장 실패'],warning
        print('PASS preference preservation and visible warning labels')
        screen(320,860)
        pinned=pg.evaluate('''async()=>{
            const get=id=>document.getElementById(id);
            get("workConnectionState").className="warning";
            get("workConnectionState").textContent="저장 실패 · 확인 필요";
            get("workSoundText").textContent="호출 100% · 소리 수신 OFF";
            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
            return [get("rfPinned").innerText, get("rfTopSettings").getBoundingClientRect().right];
        }''')
        assert all(text in pinned[0] for text in ('저장 실패','호출음 수신 OFF')) and pinned[1]<=320,pinned
        print('PASS 320px pinned warnings and settings')
        assert not errors,errors
        print('PASS synthetic chat, queue menu, Escape, draft only, lunch settings and layout screenshots',flush=True)
        b.close()
finally:
    proc.terminate()
    proc.wait(timeout=15)
