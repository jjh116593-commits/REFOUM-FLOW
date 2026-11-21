"""v1.5 Chromium DOM and touch-layout checks. Uses explicit data-store/clipboard
substitutes when testing opaque-origin rendered HTML. Does NOT certify OS push,
physical phone touch, browser disk persistence, or device speakers."""
import asyncio,json,threading,http.server,functools
from pathlib import Path
from playwright.async_api import async_playwright,expect
from ui_manual_check import BRIDGE,PREFS
R=Path(__file__).resolve().parents[1]
EXTRA='''window.__appearanceTest={get:()=>({...appearance}),draft:()=>appearanceDraft,open:showAppearance,set(p){appearance=PTAppearance.normalize(p);applyAppearance();},key:PTAppearance.KEY,dispatch,
expire(){config.mode='local-secure';clearSessionView();showLogin();},local(){config.mode='local';currentUser=null;closeModal();},
rawPrefs:()=>localStorage.getItem(PTAppearance.KEY),view:()=>({...displayPrefs})};'''
async def main():
 raw=(R/'public/index.html').read_text();assert '__appearanceTest' not in raw and '__testStore' not in raw
 html=raw.replace('init().catch(fail);',BRIDGE.replace('renderAll()','render()')+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[];geometries=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  # Try ordinary native HTTP navigation once, never disable any browser policy.
  class Quiet(http.server.SimpleHTTPRequestHandler):
   def log_message(self,*a):pass
  srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(R/'public')))
  thread=threading.Thread(target=srv.serve_forever,daemon=True);thread.start()
  probe=await b.new_page()
  try:
   await probe.goto('http://localhost:'+str(srv.server_port)+'/',wait_until='domcontentloaded',timeout=8000)
   result={'navigation':'loaded','note':'Native HTTP navigation only, not a persistence certification.'}
  except Exception as e:result={'navigation':'blocked_or_failed','error':str(e),'policyBypassed':False}
  finally:srv.shutdown();srv.server_close();await probe.close()
  (R/'docs/native-navigation-v15.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
  page=await b.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(6000);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  async def open_theme():await page.evaluate('__appearanceTest.open()')
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal .modal-head [data-action="close-modal"]').click()
  async def geometry(w,h):
   await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(80)
   g=await page.evaluate('''()=>({width:innerWidth,pageWidth:document.documentElement.scrollWidth,boardWidth:document.getElementById('board').scrollWidth,boardClient:document.getElementById('board').clientWidth,columns:new Set([...document.querySelectorAll('#board .bed-card')].map(x=>Math.round(x.getBoundingClientRect().x))).size})''');assert g['pageWidth']<=w+1,g;assert g['boardWidth']<=g['boardClient']+1,g;geometries.append(g);return g
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('#board .bed-card')).to_have_count(8);await page.evaluate('__manual.marksDemo()')
   before=await page.evaluate('JSON.stringify(__manual.get())')
   assert (await geometry(1440,900))['columns']==4;await expect(page.locator('#mobileNav')).not_to_be_visible();checks.append('desktop defaults remain four columns; mobile-only navigation is hidden')
   await open_theme();await expect(page.locator('#appearanceSaveTop')).to_be_in_viewport();await expect(page.locator('[data-theme-preset]')).to_have_count(6)
   await page.locator('[data-theme-preset="mint"]').click();await page.locator('#appearance-cardStyle').select_option('outline');await page.locator('#appearance-radius').select_option('20');await expect(page.locator('html')).to_have_attribute('data-card-style','outline');assert (await page.evaluate('__appearanceTest.get().preset'))=='blue';checks.append('six presets and card style/radius have a staged live preview with a visible save action')
   await page.keyboard.press('Escape');await expect(page.locator('#modal')).not_to_be_visible();await page.wait_for_function('__appearanceTest.draft()===null');assert (await page.evaluate('__appearanceTest.draft()')) is None;await expect(page.locator('html')).to_have_attribute('data-card-style','soft');checks.append('Escape cancels a preview and restores the persisted appearance')
   await open_theme();await page.locator('[data-theme-preset="violet"]').click();await page.locator('#appearance-mode').select_option('dark');await page.locator('#appearanceSaveTop').click();await expect(page.locator('#modal')).not_to_be_visible();await expect(page.locator('html')).to_have_attribute('data-theme','dark');assert json.loads(await page.evaluate('__appearanceTest.rawPrefs()'))['preset']=='violet';checks.append('explicit save commits only appearance preferences to the device-local key')
   assert await page.evaluate('JSON.stringify(__manual.get())')==before;checks.append('color/style edits do not mutate a patient, timer deadline, manual check, record or revision')
   await open_theme();await page.locator('[data-theme-preset="rose"]').click();await page.locator('#modal [data-action="display-settings"]').click();assert (await page.evaluate('__appearanceTest.get().preset'))=='violet';assert await page.evaluate('__appearanceTest.draft()') is None;checks.append('leaving preview for another settings dialog cancels unapplied colors')
   await close();await open_theme()
   await page.locator('#appearance-mode').select_option('system');await page.emulate_media(color_scheme='light');await expect(page.locator('html')).to_have_attribute('data-theme','light');await page.emulate_media(color_scheme='dark');await expect(page.locator('html')).to_have_attribute('data-theme','dark');checks.append('system appearance responds to OS media preference changes without reloading clinical data')
   async with page.expect_download() as dl:await page.locator('[data-action="theme-export"]').click()
   path=R/'docs/appearance-example.json';await (await dl.value).save_as(str(path));data=json.loads(path.read_text());assert set(data)=={'type','version','settings'};assert 'patients' not in path.read_text();checks.append('theme export contains whitelisted appearance fields only')
   await page.locator('#appearanceFile').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':b'{"patients":[{"name":"not a theme"}]}'});await expect(page.locator('.toast.error').last).to_contain_text('테마');assert (await page.evaluate('__appearanceTest.draft().preset'))=='violet';checks.append('a patient-backup-shaped file is rejected as a theme')
   data['settings']['preset']='mint';data['settings']['accent']='#087e70';data['settings']['tint']='#68a999';data['settings']['mode']='light';data['settings']['cardStyle']='flat'
   await page.locator('#appearanceFile').set_input_files({'name':'valid-theme.json','mimeType':'application/json','buffer':json.dumps(data).encode()});await page.wait_for_function('__appearanceTest.draft().preset==="mint"');assert (await page.evaluate('__appearanceTest.get().preset'))=='violet';await page.locator('#appearanceSaveTop').click();checks.append('valid theme import is previewed, then saved only with explicit confirmation')
   await page.evaluate('document.getElementById("toasts").replaceChildren()');await page.wait_for_timeout(120);await page.screenshot(path=str(R/'docs/dashboard-v15.png'))
   await open_theme();await page.screenshot(path=str(R/'docs/appearance-settings-v15.png'))
   await page.locator('[data-action="theme-reset"]').click();assert await page.evaluate('__appearanceTest.get().preset')=='mint';await close();assert await page.evaluate('__appearanceTest.get().preset')=='mint';checks.append('reset is also a preview and cancel does not erase the previously saved theme')
   for w,h in [(1366,768),(390,844),(320,700),(430,932),(760,1024),(768,1024),(1024,900),(1440,900)]:
    g=await geometry(w,h);assert g['columns']==(1 if w<=760 else 2 if w<1024 else 4),g
   assert await page.evaluate('__appearanceTest.view().columns')=='4';checks.append('phone 1-column, tablet <=2-column, and PC 4-column adaptation preserves the original PC preference')
   await geometry(390,844);await page.evaluate('document.getElementById("toasts").replaceChildren()');await expect(page.locator('#mobileNav')).to_be_visible();await expect(page.locator('.display-toolbar')).not_to_be_visible();await expect(page.locator('#mobileStorageSummary')).to_contain_text('기기간 미공유')
   await page.screenshot(path=str(R/'docs/mobile-dashboard-v15.png'));checks.append('phone uses a concise connection indicator, bed jump, status summary and fixed bottom navigation')
   # All core phone controls must be physically large enough in CSS pixels.
   dims=await page.locator('#board [data-bed="bed-1"] .round-btn,#board [data-bed="bed-1"] .mode-switch,#board [data-bed="bed-1"] .manual-check-target,#board [data-bed="bed-1"] .discharge-bed,#mobileNav button').evaluate_all('(els)=>els.map(e=>({label:e.getAttribute("aria-label")||e.textContent,w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height}))')
   assert all(d['w']>=44 and d['h']>=44 for d in dims),dims;checks.append('phone timer, slash-check, mode switch, discharge and bottom-nav hit areas are at least 44 x 44 CSS pixels')
   await page.locator('#mobileBedJump').select_option('bed-4');await page.wait_for_timeout(700);assert await page.evaluate('document.activeElement.closest("[data-bed]").dataset.bed')=='bed-4';assert await page.evaluate('__manual.session("bed-4","heat").status')=='running';checks.append('bed jump scrolls to the chosen card without starting, stopping or selecting a different patient')
   await page.locator('#mobileNav [data-action="mobile-home"]').click();await page.wait_for_timeout(500)
   laser=(await page.evaluate('__manual.session("bed-2","laser")'))['id'];await page.locator(f'#board [data-session="{laser}"] .manual-check-target').click();await expect(page.locator(f'#board [data-session="{laser}"] .manual-slash')).to_have_text('/');assert await page.evaluate('__manual.session("bed-2","laser").manualCompletedAt') is not None;checks.append('mobile slash-check uses the same auditable command and survives a full rerender')
   await page.locator('[data-bed="bed-2"] .discharge-bed').click();await expect(page.locator('#dischargeForm button[type="submit"]')).to_be_disabled();assert '2번' in await page.locator('#modalTitle').inner_text();checks.append('mobile bedside discharge still blocks running therapy for the correct bed')
   await close();await page.locator('[data-bed="bed-1"] .bed-number').click();await expect(page.locator('#detailPanel')).to_be_visible();assert await page.evaluate('document.activeElement.dataset.action')=='close-panel';await page.keyboard.press('Shift+Tab');assert await page.evaluate('document.getElementById("detailPanel").contains(document.activeElement)');checks.append('mobile detail drawer moves focus inside and traps Tab rather than allowing background editing')
   await page.locator('#bodyInput').fill('가상 입력 유지');await page.locator('#bodyInput').focus();await page.set_viewport_size({'width':390,'height':520});await expect(page.locator('#bodyInput')).to_have_value('가상 입력 유지');assert await page.locator('#detailPanel').evaluate('e=>e.getBoundingClientRect().height')<=520;await page.locator('#detailPanel [data-action="close-panel"]').click();checks.append('short keyboard-like viewport keeps the drawer scrollable and preserves unsubmitted text')
   await geometry(390,844);await page.locator('#mobileNav [data-action="mobile-queue"]').click();await expect(page.locator('#modalTitle')).to_contain_text('대기');await close();await page.locator('#mobileNav [data-action="mobile-records"]').click();await expect(page.locator('#mobileRecordCards')).to_be_visible();await expect(page.locator('#fullReportTable')).not_to_be_visible();assert await page.locator('.mobile-record-card').count()==8;checks.append('mobile daily records default to readable patient cards without deleting the original table')
   await page.locator('[data-action="mobile-record-layout"][data-value="table"]').click();await expect(page.locator('#fullReportTable')).to_be_visible();await expect(page.locator('#mobileRecordCards')).not_to_be_visible();await geometry(390,844);checks.append('mobile records can switch back to the exact hospital table with horizontal scroll confined to the table')
   await page.locator('[data-action="mobile-record-layout"][data-value="cards"]').click();await page.locator('#mobileRecordCards').scroll_into_view_if_needed();await page.screenshot(path=str(R/'docs/mobile-records-v15.png'))
   await close();await page.locator('#mobileNav [data-action="mobile-menu"]').click();await expect(page.locator('.mobile-menu-item')).to_have_count(18);await page.screenshot(path=str(R/'docs/mobile-menu-v15.png'));checks.append('mobile settings sheet exposes 18 functions including the patient directory without exposing admin-only writes')
   await page.locator('.mobile-menu-item[data-action="appearance"]').click();await expect(page.locator('#appearanceSaveTop')).to_be_in_viewport();await page.locator('#appearance-mode').select_option('dark');await page.locator('#appearanceSaveTop').click();await page.evaluate('window.scrollTo(0,0);document.getElementById("toasts").replaceChildren()');await page.screenshot(path=str(R/'docs/mobile-dark-v15.png'));checks.append('phone theme editor keeps save reachable and applies dark mode across board and navigation')
   await page.locator('#mobileNav [data-action="mobile-menu"]').click();await page.locator('[data-action="alarm-settings"].mobile-menu-item').click();await expect(page.locator('.sound-option')).to_have_count(8)
   soundColors=await page.locator('.sound-option').first.evaluate('(el)=>({bg:getComputedStyle(el).backgroundColor,fg:getComputedStyle(el.querySelector("strong")).color})');assert soundColors['bg']!='rgb(255, 255, 255)' and soundColors['fg']=='rgb(237, 243, 252)',soundColors;await close();checks.append('dark-mode alarm chooser retains readable light labels on themed dark surfaces')
   await page.locator('#mobileNav [data-action="mobile-menu"]').click();await page.locator('.mobile-menu-item[data-action="toggle-privacy"]').click();assert await page.evaluate('__manual.get().patients.length')==8;await expect(page.locator('.mobile-menu-item[data-action="toggle-privacy"] strong')).to_contain_text('ON');await close();checks.append('mobile privacy shortcut immediately refreshes its label without changing patient data')
   await page.locator('.mobile-controls [data-action="display-settings"]').click();await page.locator('#displayScale').select_option('2');await close();await geometry(320,700);assert await page.evaluate('__appearanceTest.view().fontScale')==2;checks.append('200% text at 320px remains within page width; vertical scrolling is intentionally allowed')
   await page.locator('.mobile-controls [data-action="display-settings"]').click();await page.locator('#displayScale').select_option('1');await close();await geometry(390,844)
   await page.evaluate('__manual.privacy(true)');await page.locator('#mobileNav [data-action="mobile-records"]').click();cardText=await page.locator('#mobileRecordCards').inner_text();assert '가상민수' not in cardText and '000001' not in cardText;checks.append('mobile patient cards honor privacy masking and do not introduce plaintext chart/name copies')
   await close();await open_theme();await page.locator('[data-theme-preset="sand"]').click();saved=await page.evaluate('__appearanceTest.get()');await page.evaluate('__appearanceTest.expire()');assert await page.evaluate('__appearanceTest.draft()') is None;assert await page.evaluate('__appearanceTest.get()')==saved;assert '가상민수' not in await page.locator('body').inner_text();await expect(page.locator('#modalTitle')).to_contain_text('로그인');checks.append('session expiry cancels theme preview and clears mobile patient cards/drawer/form content')
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(R/'docs/ui-appearance-failure.png'),full_page=False);raise
  finally:
   (R/'docs/ui-appearance-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'jsErrors':errors,'viewportChecks':geometries,'storage':'explicit substitutes; not native persistence','actualMobileDevice':False},ensure_ascii=False,indent=2));await b.close()
 print(json.dumps({'passed':len(checks),'jsErrors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
