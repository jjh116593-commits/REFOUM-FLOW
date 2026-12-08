"""Exercise the patched web client with an isolated, synthetic encrypted local server."""
import json, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request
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
            response=ctx.request.post(origin+'/api/auth/login',headers={'Origin':origin,'X-Care-Version':'1.9.157'},data={'email':'owner','password':'Synthetic157-Only!'})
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
            submit('가상단일');expect(name).to_have_value('')
            submit('가상동명');dialog=page.get_by_role('dialog',name='환자 차트번호 확인')
            expect(dialog.locator('.chart-number')).to_have_count(2)
            dialog.get_by_role('button',name='T1003').click();expect(name).to_have_value('')
            submit('가상신규');expect(dialog.locator('input')).to_be_visible()
            dialog.locator('input').fill('T1004');dialog.get_by_role('button',name='확인',exact=True).click();expect(name).to_have_value('')
            receipt=form.locator('output')
            expect(receipt).to_have_text('호출을 저장했습니다. 수신 PC 연결을 확인하세요.')
            def check_receipt():
                assert receipt.evaluate('''o=>{
                  const range=document.createRange();range.selectNodeContents(o);
                  const lines=[...range.getClientRects()],box=o.getBoundingClientRect();
                  return lines.length===1 && lines[0].left>=box.left-1 && lines[0].right<=box.right+1 && box.right<=document.documentElement.clientWidth+1;
                }'''), 'Full delivery receipt must fit in one line'
                assert receipt.evaluate('e=>getComputedStyle(e).fontSize')=='11px'
                assert form.evaluate('''f=>getComputedStyle(f.querySelector('input'),'::placeholder').fontSize===getComputedStyle(f.querySelector('button')).fontSize''')
            def check_dock_controls():
                assert form.evaluate('''f=>{
                  const input=f.querySelector('input').getBoundingClientRect(),button=f.querySelector('button').getBoundingClientRect();
                  const outer=f.getBoundingClientRect(),style=getComputedStyle(f),width=document.documentElement.clientWidth;
                  return button.height>=44&&button.width>=62&&input.height>=44&&button.left-input.right>=8
                    &&parseFloat(style.paddingLeft)>=10&&parseFloat(style.paddingTop)>=8
                    &&outer.left>=8&&outer.right<=width-8&&input.width>=100;
                }'''), 'Call dock must leave breathing room without reducing the touch target'
            check_receipt();check_dock_controls()
            for w in (360,320):
                page.set_viewport_size({'width':w,'height':820})
                expect(form).to_be_visible()
                page.wait_for_timeout(200)
                check_receipt();check_dock_controls()
            form.screenshot(path=out/'08-call-compact.png')
            page.set_viewport_size({'width':1680,'height':980})
            def action(k):
                return page.locator('#flowToolButtons [data-action="split-tools-'+k+'"]')
            if not action('quick').is_visible():
                page.locator('#workSidebarToggle').click()
            pop=page.locator('#flowOpenChoices')
            action('quick').click();expect(pop).to_be_visible()
            assert pop.evaluate("e=>getComputedStyle(e).position==='fixed'")
            pop.get_by_role('button',name='사이드바로 열기').click()
            sidebar=page.locator('#flowToolsSide')
            nav=sidebar.get_by_role('group',name='직원 업무 도구')
            quick=nav.get_by_role('button',name='간편업무',exact=True)
            chat=nav.get_by_role('button',name='직원 채팅',exact=True)
            expect(quick).to_have_attribute('aria-pressed','true')
            expect(chat).to_have_attribute('aria-pressed','false')
            heading=page.get_by_role('heading',name='직원 업무',exact=True)
            expect(heading).to_be_visible()
            assert nav.evaluate('''e=>e.getBoundingClientRect().width>=e.parentElement.clientWidth-1'''), 'Use the full shared header width'
            frame=page.frame_locator('#flowQuickFrame')
            expect(frame.locator('.query input')).to_be_visible()
            assert frame.locator('.workbar').evaluate('e=>parseFloat(getComputedStyle(e).paddingLeft)')>=2
            sidebar.screenshot(path=out/'07-quick-only.png')
            action('chat').click();pop.get_by_role('button',name='사이드바로 열기').click()
            expect(page.locator('#flowToolLayout')).to_have_attribute('data-tools','both')
            expect(chat).to_have_attribute('aria-pressed','true')
            expect(quick).to_have_attribute('aria-pressed','true')
            expect(sidebar.locator('#staffChatWindow .chat-quick-call')).to_be_hidden()
            expect(sidebar.get_by_role('heading',name='직원 채팅',exact=True)).to_be_visible()
            def rect(selector):return page.locator(selector).first.bounding_box()
            bed,waiting,right=map(rect,['.beds-region','#sidePanelList','#flowToolsSide'])
            assert bed['x']+bed['width']<=waiting['x']+2 and waiting['x']+waiting['width']<=right['x']+2,(bed,waiting,right)
            expect(page.locator('#sidePanelList #waitingDock')).to_be_visible()
            expect(page.locator('#sidePanelList #equipmentDock')).to_be_visible()
            dock=page.locator('#equipmentDock')
            expect(dock.locator('.care-stopped')).to_be_hidden()
            dock.scroll_into_view_if_needed()
            assert dock.evaluate('''el=>{
              const bounds=el.getBoundingClientRect();
              return [...el.querySelectorAll('.equipment-badge,[data-action=care-hub],[data-action=next-undo]')].every(node=>{
                const box=node.getBoundingClientRect();
                return box.width>0 && box.height>0 && box.top>=bounds.top && box.bottom<=bounds.bottom && box.left>=bounds.left && box.right<=bounds.right+1;
              })
            }'''), 'Equipment controls must fit inside the visible device card'
            assert dock.locator('[data-action=care-hub]').evaluate('''button=>{
              const lines=[...button.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).flatMap(node=>{
                const text=document.createRange();text.selectNodeContents(node);
                return [...text.getClientRects()].map(box=>Math.round(box.top));
              });
              return lines.length===1 && getComputedStyle(button).whiteSpace==='nowrap'
            }'''), 'Device inspection shortcut must use a single line'
            page.locator('#sidePanelList').evaluate('e=>e.scrollTop=0')
            page.screenshot(path=out/'01-workspace.png')
            form.screenshot(path=out/'05-call.png')
            page.locator('#flowToolsSide').screenshot(path=out/'06-staff-tools.png')
            action('chat').click();page.screenshot(path=out/'02-open-options.png');page.keyboard.press('Escape');expect(pop).to_be_hidden()
            badges=page.locator('#equipmentDock .equipment-idle .equipment-badge')
            expect(badges).to_have_count(4)
            assert len({round(badges.nth(i).bounding_box()['y']) for i in range(4)})==1
            page.locator('#equipmentDock').screenshot(path=out/'03-equipment.png')
            notes=sidebar.get_by_role('button',name='쪽지',exact=True)
            notes.click();expect(notes).to_have_attribute('aria-pressed','true')
            note=sidebar.locator('[data-chat-form="notes"] textarea[name="message"]')
            expect(note).to_be_visible();note.fill('가상 쪽지 초안')
            chat.click();expect(chat).to_have_attribute('aria-pressed','false')
            expect(page.locator('#flowToolLayout')).to_have_attribute('data-tools','quick')
            chat.click();expect(notes).to_have_attribute('aria-pressed','true');expect(note).to_have_value('가상 쪽지 초안')
            quick.click();expect(quick).to_have_attribute('aria-pressed','false')
            expect(page.locator('#flowToolLayout')).to_have_attribute('data-tools','chat')
            expect(note).to_have_value('가상 쪽지 초안')
            expect(sidebar.locator('#staffChatWindow .chat-quick-call')).to_be_visible()
            sidebar.screenshot(path=out/'10-chat-only.png')
            quick.click();expect(notes).to_have_attribute('aria-pressed','true')
            page.set_viewport_size({'width':800,'height':900})
            expect(page.locator('#flowToolMain')).to_be_visible();assert not page.locator('#flowToolMain').evaluate('e=>e.inert')
            page.set_viewport_size({'width':360,'height':820})
            expect(quick).to_be_visible();expect(chat).to_be_visible()
            assert nav.evaluate('''e=>[...e.querySelectorAll('button')].every(b=>{
               const r=b.getBoundingClientRect(),w=document.documentElement.clientWidth;
               return r.height>=36&&r.left>=0&&r.right<=w;
            })'''), 'Each independent tool must stay reachable in a compact workspace'
            sidebar.evaluate("s=>window.scrollBy(0,s.getBoundingClientRect().top-document.querySelector('#workStatusSurface').getBoundingClientRect().bottom-10)")
            inline=sidebar.bounding_box()
            assert inline['y']>=page.locator('#workStatusSurface').bounding_box()['height']
            page.screenshot(path=out/'09-staff-tools-compact.png')
            page.set_viewport_size({'width':1440,'height':950})
            training=ctx.new_page();training.goto(origin+'/training.html',wait_until='domcontentloaded')
            frame=training.frame_locator('#practice');lesson=frame.locator('#trainingGuide')
            expect(lesson.locator('.lesson-phases span')).to_have_count(4)
            lesson.get_by_role('button',name='가상 환자 접수·호출').click()
            expect(lesson.get_by_role('button',name='빈 베드 선택')).to_be_visible()
            training.screenshot(path=out/'04-practice.png')
            assert not frame.locator('#flowDockCall').count()
            ctx.close();browser.close()
    finally:
        proc.terminate();proc.wait(timeout=10)
