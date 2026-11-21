"""v0.3 interaction checks in Chromium with explicit in-memory storage substitutes.
The sandbox disallows file/HTTP navigation. These checks do not claim native
IndexedDB persistence, physical audio output, Supabase or actual push delivery.
"""
import asyncio, json, zipfile
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
OBSERVE=r'''(function(){
 const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem(k){return prefs.get(k)||null;},setItem(k,v){prefs.set(k,String(v));},removeItem(k){prefs.delete(k);}}});
 window.__soundEvents=[];const AC=window.AudioContext||window.webkitAudioContext;
 if(AC){const make=AC.prototype.createBufferSource;AC.prototype.createBufferSource=function(){const node=make.call(this),start=node.start.bind(node),stop=node.stop.bind(node),info={loop:false,stopped:false};window.__soundEvents.push(info);node.start=function(...args){info.loop=node.loop;return start(...args);};node.stop=function(...args){info.stopped=true;return stop(...args);};return node;};}
 window.__loops=()=>window.__soundEvents.filter(x=>x.loop&&!x.stopped).length;
})();'''
async def run():
 html=(ROOT/'public/index.html').read_text();shim=(ROOT/'tests/browser_storage_shim.js').read_text()
 html=html.replace('<script>','<script>'+shim+OBSERVE+'</script><script>',1)
 checks=[];errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1920,'height':1200},device_scale_factor=1,accept_downloads=True)
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  await page.set_content(html,wait_until='load');await page.wait_for_selector('.bed-card')
  page.set_default_timeout(6500)
  async def saved():return await page.evaluate('window.__testStore.read()')
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal .modal-head [data-action="close-modal"]').click()
  async def add_staff(name):
   await page.locator('#modal [data-action="new-staff"]').click();await page.locator('#staffName').fill(name)
   await page.locator('#staffForm button[type="submit"]').click();await expect(page.locator('#modalTitle')).to_have_text('담당 치료사 · 알림 분담')
  async def assign(bed,sid):
   await page.locator(f'[data-bed="{bed}"] .bed-assignee').click();await page.locator('#assignmentStaff').select_option(sid)
   await page.locator('#assignmentReason').fill('테스트 인계');await page.locator('#assignmentForm button[type="submit"]').click()
   await expect(page.locator('#modal')).not_to_be_visible()
  async def set_time(bed,index,sec):
   await page.locator(f'[data-bed="{bed}"] [data-action="timer"]').nth(index).click()
   await page.locator('#timerMinutes').fill('0');await page.locator('#timerSeconds').fill(str(sec))
   await page.locator('#timeReason').fill('UI 종료 알림 확인 시험');await page.locator('[data-action="save-time"]').click()
   await expect(page.locator('#modal')).not_to_be_visible()
  try:
   await expect(page.locator('.bed-card')).to_have_count(8)
   await page.locator('#privacyButton').click()
   await expect(page.locator('[data-bed="bed-1"] .patient-name')).to_contain_text('김○수')
   board=await page.locator('#board').inner_html();assert '김민수' not in board and 'D001' not in board
   assert '김민수' not in await page.locator('#dailyTable').inner_text()
   await expect(page.locator('#detailPanel .panel-patient')).not_to_contain_text('김민수')
   await page.locator('#detailPanel [data-action="reveal-patient"]').click()
   await expect(page.locator('#detailPanel .panel-patient')).to_contain_text('김민수')
   await page.locator('[data-bed="bed-2"] .bed-number').click();await page.locator('[data-bed="bed-1"] .bed-number').click()
   await expect(page.locator('#detailPanel .panel-patient')).not_to_contain_text('김민수')
   checks.append('privacy masks names/charts and accessible board labels; explicit detail reveal resets on bed change')
   await page.locator('.tool-right [data-action="report"]').click();await expect(page.locator('#exportOriginal')).not_to_be_checked()
   async with page.expect_download() as dl:await page.locator('#modal [data-action="xlsx"]').click()
   file=await dl.value;path=ROOT/'docs/test-masked-v03.xlsx';await file.save_as(str(path))
   with zipfile.ZipFile(path) as z:raw=z.read('xl/worksheets/sheet1.xml').decode()
   assert '김민수' not in raw and '김○수' in raw and 'D001' not in raw and 'A1:U' in raw
   await page.locator('#exportOriginal').check()
   async with page.expect_download() as dl:await page.locator('#modal [data-action="xlsx"]').click()
   file=await dl.value;path=ROOT/'docs/test-original-v03.xlsx';await file.save_as(str(path))
   with zipfile.ZipFile(path) as z:raw=z.read('xl/worksheets/sheet1.xml').decode()
   assert '김민수' in raw and 'D001' in raw
   await close();checks.append('masked XLSX export omits original identities; original export requires explicit selection')
   await page.locator('.workflow-actions [data-action="team"]').click();await add_staff('치료사 A');await add_staff('치료사 B')
   await expect(page.locator('.staff-row')).to_have_count(2)
   s=await saved();A,B=[x['id'] for x in s['staff']];await close()
   before=await saved();deadline=before['sessions'][0]['deadlineAt'];await assign('bed-1',A)
   after=await saved();assert after['sessions'][0]['deadlineAt']==deadline
   await expect(page.locator('[data-bed="bed-1"] .bed-assignee')).to_contain_text('치료사 A')
   await assign('bed-2',B);checks.append('staff creation and per-bed reassignment preserve active timer deadline')
   await page.locator('.workflow-actions [data-action="team"]').click()
   await page.locator('#routeStaff').select_option(A);await page.locator('#routeScope').select_option('mine');await page.locator('#routeUnassigned').uncheck()
   await page.locator('#routingForm button[type="submit"]').click()
   await expect(page.locator('#deviceRouteLabel')).to_contain_text('치료사 A 담당 알림')
   await page.screenshot(path=str(ROOT/'docs/staff-settings-v03.png'),full_page=True);await close()
   await page.locator('#soundButton').click()
   await set_time('bed-2',0,1);await page.locator('[data-bed="bed-2"] [data-action="start"]').first.click()
   await page.wait_for_timeout(1800)
   assert not await page.locator('#alarmModal').is_visible();assert await page.evaluate('window.__loops()')==0
   s=await saved();B_alert=next(a for a in s['alerts'] if not a['ackAt']);assert B_alert['staffId']==B
   checks.append('other-staff timer completes and remains globally visible without this device popup or repeat loop')
   await set_time('bed-1',0,1);await expect(page.locator('#alarmModal')).to_be_visible()
   assert await page.evaluate('window.__loops()')==1
   await expect(page.locator('#alarmBody')).to_contain_text('1번 베드')
   assert '2번 베드' not in await page.locator('#alarmBody').inner_text()
   await page.locator('#alarmBody [data-action="ack"]').click();await expect(page.locator('#alarmModal')).not_to_be_visible()
   s=await saved();assert next(a for a in s['alerts'] if a['id']==B_alert['id'])['ackAt'] is None
   assert await page.evaluate('window.__loops()')==0
   checks.append('own timer triggers native Web Audio loop; confirming it does not acknowledge another therapist alarm')
   await assign('bed-2',A);await expect(page.locator('#alarmModal')).to_be_visible()
   await expect(page.locator('#alarmBody')).to_contain_text('2번 베드')
   await page.locator('#alarmBody [data-action="ack"]').click();await expect(page.locator('#alarmModal')).not_to_be_visible()
   assert await page.evaluate('window.__loops()')==0
   checks.append('pending alarm reassignment immediately changes recipient; confirmation stops its loop')
   await page.wait_for_timeout(4200);await page.screenshot(path=str(ROOT/'docs/dashboard-v03.png'),full_page=True)
   await page.locator('.workflow-actions [data-action="closing"]').click()
   await expect(page.locator('#closingLive')).to_contain_text('모든 날짜')
   await page.locator('#checkEquipment').check();await page.locator('#checkBackup').check()
   await expect(page.locator('#completeClosing')).to_be_disabled()
   before=await saved();await page.locator('#closingNote').fill('중간 점검 - 남은 치료 확인 필요')
   await page.locator('[data-action="save-closing"][data-mode="review"]').click()
   await page.wait_for_function("window.__testStore.read().closingChecks?.length > 0");s=await saved();assert s['closingChecks'][-1]['status']=='review';assert s['closingChecks'][-1]['counts']['occupied']>0
   assert len(s['sessions'])==len(before['sessions']);assert len(s['patients'])==len(before['patients'])
   await page.screenshot(path=str(ROOT/'docs/closing-review-v03.png'),full_page=True)
   checks.append('closing blocks completion with unresolved work and saves a non-destructive intermediate review')
   await close()
   await page.set_viewport_size({'width':390,'height':844});await page.screenshot(path=str(ROOT/'docs/mobile-dashboard-v03.png'),full_page=True)
   assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'horizontal page overflow'
   await page.locator('.workflow-actions [data-action="closing"]').click();await page.screenshot(path=str(ROOT/'docs/mobile-closing-v03.png'),full_page=True)
   rect=await page.locator('#modal').bounding_box();assert rect['width']<=390 and rect['x']>=0
   await close();checks.append('390px mobile dashboard and closing dialog fit viewport')
   await page.set_viewport_size({'width':1920,'height':1200})
   await page.locator('.top-actions [data-action="storage"]').click();await page.locator('[data-action="reset-demo"]').click();await expect(page.locator('#modal')).not_to_be_visible()
   await expect(page.locator('#deviceRouteLabel')).to_contain_text('전체 알림 수신')
   checks.append('missing/deactivated device assignee falls back to all alerts with a visible notice')
   await page.locator('.workflow-actions [data-action="closing"]').click()
   await expect(page.locator('#completeClosing')).to_be_disabled()
   await page.locator('#checkEquipment').check();await page.locator('#checkBackup').check();await expect(page.locator('#completeClosing')).to_be_enabled()
   await page.locator('#closingNote').fill('실습용 마감 완료');await page.locator('#completeClosing').click()
   await page.wait_for_function("window.__testStore.read().closingChecks?.at(-1)?.status === 'complete'");s=await saved();assert s['closingChecks'][-1]['status']=='complete';assert s['closingChecks'][-1]['asOfRevision']==s['revision']
   await page.screenshot(path=str(ROOT/'docs/closing-complete-v03.png'),full_page=True)
   await close();checks.append('closing requires both manual checks; complete snapshot saves when all unresolved work is cleared')
   await page.locator('[data-bed="bed-1"] [data-action="select-bed"]').last.click()
   await page.locator('#chartInput').fill('NEW-DAY');await page.locator('#nameInput').fill('새가상환자');await page.locator('#admitForm button[type="submit"]').click()
   await page.locator('.workflow-actions [data-action="closing"]').click()
   await expect(page.locator('#closingHistory')).to_contain_text('점검 이후 변경됨')
   s=await saved();assert len(s['closingChecks'])==1 and s['beds'][0]['visitId']
   checks.append('new admission remains possible after closing and marks earlier completion as stale')
   assert not errors,errors
   result={'passed':checks,'count':len(checks),'pageErrors':errors,'storage':'in-memory test substitutes; native persistence not certified','push':'server routing unit tests only; real delivery untested'}
   (ROOT/'docs/ui-test-results-v03.json').write_text(json.dumps(result,ensure_ascii=False,indent=2));print(json.dumps(result,ensure_ascii=False,indent=2))
  except Exception:
   await page.screenshot(path=str(ROOT/'docs/ui-v03-failure.png'),full_page=True)
   print('COMPLETED CHECKS',checks);print('JS ERRORS',errors);print('TOASTS',await page.locator('#toasts').inner_text());raise
  finally:await browser.close()
if __name__=='__main__':asyncio.run(run())
