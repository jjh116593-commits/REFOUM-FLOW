"""Check the staged UI with disposable records. Pass runtime and a proof directory."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import expect, sync_playwright

SEED = """
(async () => {
  const auth = require('./server/local-auth.cjs'), core = require('./src/core.js')
  const {DATA_DIR, TEST_PASSWORD} = process.env
  const vault = await auth.createVault(DATA_DIR, 'owner', TEST_PASSWORD)
  let state = core.createState(Date.now(), true)
  for (const [i, name] of ['예시가', '예시나', '예시다', '예시라'].entries()) {
    state = core.reduce(state, {type:'QUEUE_ADD', chart:String(1234+i), name}, Date.now()+i, 'test')
  }
  require('node:fs').writeFileSync(DATA_DIR+'/board.enc', JSON.stringify(auth.seal(state, vault.key)))
  process.stdout.write(vault.key.toString('base64'))
})()
"""


def check_board(page, proof):
    page.locator("#flowDockCall input").wait_for()
    page.locator("#board .sgRing").first.wait_for()
    page.evaluate("document.fonts.ready")
    expect(page.locator("#maintenanceBanner")).to_be_hidden()
    expect(page.locator("#workServerLabel")).to_have_text("서버 정상")
    expect(page.locator("#board .rb-card").first).to_have_css("border-radius", "12px")
    expect(page.locator("#board .rb-card-tools .rb-control").first).to_have_css("border-radius", "8px")
    expect(page.locator("#board .rb-card-tools").first).to_have_css("column-gap", "4px")
    for width, height in [(1366,768), (1280,720), (984,660), (768,760), (390,844), (320,568)]:
        page.set_viewport_size(dict(width=width, height=height))
        if width == 984:
            close = page.locator("#flowToolsSide [data-action=split-tools-close]")
            if close.is_visible():
                close.click()
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
        page.wait_for_timeout(250)  # dock width transition
        metrics = page.evaluate("""() => {
          const box = s => document.querySelector(s).getBoundingClientRect()
          const call=box('#flowDockCall'), mode=box('#stdDock'), access=box('#r9Access')
          const board=box('#flowToolMain')
          const apart = (a,b)=>!a.width || !b.width || a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top
          return {width:innerWidth, doc:document.documentElement.scrollWidth,
                  dockGap:call.top-board.bottom, distinct:apart(mode,access)&&apart(call,access)&&apart(mode,call),
                  fits:[call,mode,access].every(b=>b.left>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1)}
        }""")
        print('FLOW', metrics, flush=True)
        assert metrics['doc'] <= width+1 and metrics['distinct'] and metrics['fits'] and metrics['dockGap'] >= 6
        page.screenshot(path=proof/f'flow-{width}.png')
        if width == 320:
            assert page.locator('#sgStrip').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
            page.locator('#r9Access summary').click()
            more = page.locator('#r9Access .r91-more-list')
            expect(more).to_be_in_viewport(ratio=1)
            page.keyboard.press('Escape')
        if width in (390, 1366):
            for button in page.locator('#board .rb-card-tools').nth(2).locator('button:visible').all():
                button.focus()
                button.scroll_into_view_if_needed()
                assert button.evaluate("""b=>{const r=b.getBoundingClientRect()
                    return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
            page.locator('#flowToolMain').evaluate('e=>e.scrollTop=0')
    page.keyboard.press('F8')
    expect(page.locator('#flowDockCall input')).to_be_focused()


def check_signal(page, proof):
    page.locator('.map .bed').first.wait_for(state='attached')
    for panel in ('beds', 'queue'):
        button = page.locator('[data-panel='+panel+']')
        if button.get_attribute('aria-expanded') == 'false':
            button.click()
    for width, height in [(420,680), (360,600), (320,650)]:
        page.set_viewport_size(dict(width=width, height=height))
        expect(page.locator('.queue .wardPick').first).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
        rows = page.locator('.queue .person-info')
        assert rows.count() >= 4
        print('SIGNAL', width, rows.first.bounding_box(), flush=True)
        page.screenshot(path=proof/f'signal-{width}.png')
    page.set_viewport_size(dict(width=420,height=720))
    page.locator('[data-density=detail]').first.click()
    page.locator('.map .bed').first.click()
    expect(page.locator('#quick-bed-menu')).to_be_visible()
    page.screenshot(path=proof/'signal-detail.png')
    page.keyboard.press('Escape')
    page.evaluate("window.rf180SetMode('mini')")
    page.set_viewport_size(dict(width=424,height=62))
    expand = page.locator('[data-m180-open=call]').first
    expect(expand).to_be_in_viewport(ratio=1)
    page.screenshot(path=proof/'mini.png')
    expand.click()
    page.set_viewport_size(dict(width=424,height=250))
    expect(page.locator('.workbar input').first).to_be_visible()
    page.screenshot(path=proof/'mini-call.png')


def check_work(page, origin, proof):
    """Use an authenticated synthetic fixture, one fresh page, and a loopback-only server."""
    assert origin.startswith("http://127.0.0.1:") and page.url.startswith(origin+"/")
    page.locator("#flowDockCall").wait_for(state="attached")
    page.evaluate("document.fonts.ready")

    def resize(width, height):
        page.set_viewport_size(dict(width=width, height=height))

    def check_width(selector):
        element = page.locator(selector)
        element.wait_for(state="visible")
        assert element.evaluate("e=>e.scrollWidth<=e.clientWidth+1"), (selector, page.viewport_size)

    def open_panel(action):
        page.locator(f'#workNavSurface [data-action="{action}"]').first.evaluate("e=>e.click()")
        page.locator(f'#modal[data-kind="{action}"]').wait_for(state="visible")

    def close_panel():
        page.locator('#modal .modal-head [data-action="close-modal"]').click()

    for action in ("statistics", "report", "appointments"):
        open_panel(action)
        for width, height in ((984,692),(320,568),(390,720)):
            resize(width, height)
            check_width("#modalBody")
            if width == 390:
                page.screenshot(path=proof/f"{action}-390.png")
        if action == "statistics":
            page.locator("#statsTherapyFilter [data-preset=none]").click()
            assert not page.locator("#statsTherapyFilter input:checked").count()
            page.locator("#statsTherapyFilter [data-preset=all]").click()
            assert page.locator("#statsTherapyFilter input:checked").count()
            page.locator("#statsFilters button").click()
            check_width("#modalBody")
            page.screenshot(path=proof/"statistics-refresh.png")
        if action == "appointments":
            buttons = page.locator('#modal .cal183 [data-action="calendar-shift"],#modal .cal183 [data-action="calendar-today"]')
            assert buttons.evaluate_all("items=>new Set(items.map(e=>Math.round(e.getBoundingClientRect().top))).size===1")
            date = page.locator("#appointmentDate")
            today = date.input_value()
            page.locator('#modal [data-action="calendar-shift"][data-step="1"]').click()
            assert date.input_value() != today
            page.locator('#modal [data-action="calendar-today"]').click()
            assert date.input_value() == today
        close_panel()
    resize(320, 568)
    page.evaluate("RFWeb180.open()")
    check_width(".d18web")
    page.screenshot(path=proof/"work-web.png")
    page.locator('.d18web input[type=search]').fill("synthetic")
    page.locator('.d18web').get_by_text("접기", exact=True).click()
    page.evaluate("RFWeb180.open()")
    assert page.locator('.d18web input[type=search]').input_value()=="synthetic"
    page.locator('.d18web').get_by_text("닫기", exact=True).click()
    page.goto(origin+"/fix67/index.html?view=chat&rf180=detached", wait_until="domcontentloaded")
    resize(398, 560)
    check_width(".chat-inner")
    field=page.locator(".compose textarea")
    field.fill("가상 검증용 메시지")
    send=page.locator(".compose button.primary")
    assert abs(field.bounding_box()["height"]-send.bounding_box()["height"]) <= 1
    send.click()
    page.locator(".history").get_by_text("가상 검증용 메시지", exact=True).wait_for()
    page.screenshot(path=proof/"chat.png")


def exercise(browser, origin, password, proof):
    errors = []

    def screen(width, height, route='/', place='therapy'):
        context = browser.new_context(viewport=dict(width=width,height=height),
                                      locale='ko-KR', timezone_id='Asia/Seoul')
        assert context.request.post(origin+'/api/auth/login',
            headers={'Origin':origin, 'X-Care-Version':'1.9.195'},
            data={'email':'owner', 'password':password}).ok
        context.add_init_script(f"""localStorage.setItem('pt-board-station-v1910','{place}');
            localStorage.setItem('pt-board-work-v3',JSON.stringify({{privacy:false}}));
            localStorage.setItem('refoum-signal-privacy','off');""")
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on('pageerror', lambda ex: errors.append(str(ex)))
        page.on('response', lambda res: errors.append(str(res.status)) if res.status == 426 else None)
        page.goto(origin+route, wait_until='domcontentloaded')
        return page

    board = screen(1366,768)
    check_board(board, proof)
    board.set_viewport_size(dict(width=1366, height=820))
    board.evaluate("() => window.RFRecovery188.health(() => fetch('/api/health188').then(r=>r.json()))")
    report = board.locator('dialog[open] details.perfReport')
    report.locator('summary').first.click()
    expect(report).to_contain_text('접속 세션')
    expect(report).to_contain_text('재연결')
    expect(report).to_contain_text('선택 기간 입실 호출 수신 보고')
    for width in (1366, 390):
        board.set_viewport_size(dict(width=width, height=820))
        report.locator('.perfData').evaluate("e=>e.scrollIntoView({block:'start'})")
        assert report.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        board.screenshot(path=proof/f'diagnostics-{width}.png')
    with board.expect_download() as exporting:
        report.get_by_text('진단 파일 저장', exact=True).click()
    result = json.loads(exporting.value.path().read_bytes())
    assert result['version']=='1.9.195' and result['live195']['sessions'] >= 1
    assert all(isinstance(x,(int,bool)) for x in result['live195'].values())
    assert '예시가' not in json.dumps(result,ensure_ascii=False)
    print('PASS aggregate diagnosis and export')
    board.close()
    signal = screen(420,680,'/fix67/index.html?view=quick&source=frontdesk&mode=all','frontdesk')
    check_signal(signal, proof)
    signal.close()
    check_work(screen(984,692), origin, proof)
    assert not errors, errors
    print('PASS FLOW, SIGNAL, mini, statistics, journal, appointments, work web and chat')


def main(runtime, proof):
    proof.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory() as data, socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port = sock.getsockname()[1]
        sock.close()
        origin = f'http://127.0.0.1:{port}'
        env = dict(os.environ, DATA_DIR=data, APP_MODE='local-secure', PORT=str(port),
                   HOST='127.0.0.1', PUBLIC_ORIGIN=origin, FLOW_LUNCH_ENABLED='0')
        password = secrets.token_urlsafe(22)+'!9Aa'
        env['PT_DATA_KEY'] = subprocess.check_output(['node','-e',SEED], cwd=runtime,
            env=dict(env,TEST_PASSWORD=password), text=True)
        proc = subprocess.Popen(['node','server/server.cjs'], cwd=runtime, env=env,
                                stdout=subprocess.DEVNULL)
        try:
            for _ in range(100):
                try:
                    with urllib.request.urlopen(origin+'/api/config',timeout=2) as res:
                        assert json.load(res)['version'] == '1.9.195'
                    break
                except OSError:
                    time.sleep(.1)
            else:
                raise RuntimeError('Fixture server did not start')
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=os.getenv('REFOUM_CHROME') or None)
                exercise(browser, origin, password, proof)
                browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=6)


if __name__ == '__main__':
    main(Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve())
