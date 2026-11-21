"""Chromium UI integration tests, using explicit test-only storage substitutes
because this sandbox blocks file/HTTP page navigation. Native Web Audio objects
are observed, not replaced. Physical speaker output and persistent IndexedDB are
not validated here. The HTTP server has separate disk/restart integration tests.
"""
import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
OBSERVE=r'''(function(){
 const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem(k){return prefs.get(k)||null;},setItem(k,v){prefs.set(k,String(v));},removeItem(k){prefs.delete(k);}}});
 window.__soundEvents=[];const AC=window.AudioContext||window.webkitAudioContext;
 if(AC){const make=AC.prototype.createBufferSource;AC.prototype.createBufferSource=function(){const node=make.call(this),start=node.start.bind(node),stop=node.stop.bind(node),info={loop:false,stopped:false};window.__soundEvents.push(info);node.start=function(...args){info.loop=node.loop;info.startedAt=this.context.currentTime;info.context=this.context;return start(...args);};node.stop=function(...args){info.stopped=true;return stop(...args);};return node;};}
 window.__loops=()=>window.__soundEvents.filter(x=>x.loop&&!x.stopped).length;
})();'''
async def run():
 html=(ROOT/'public/index.html').read_text();shim=(ROOT/'tests/browser_storage_shim.js').read_text()
 html=html.replace('<script>','<script>'+shim+OBSERVE+'</script><script>',1)
 checks=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1920,'height':1160},device_scale_factor=1)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  await page.set_content(html,wait_until='load');await page.wait_for_selector('.bed-card')
  await expect(page.locator('.bed-card')).to_have_count(8)
  await page.screenshot(path=str(ROOT/'docs/desktop-preview.png'),full_page=True)
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal .modal-head [data-action="close-modal"]').click()
  async def saved():return await page.evaluate('window.__testStore.read()')
  # Hospital settings must be independent of treatment records.
  before=await saved();await page.locator('.tool-right [data-action="clinic"]').click()
  await page.locator('#clinicInput').fill('새봄 재활의원')
  await page.locator('#departmentInput').fill('물리치료센터')
  await page.locator('#boardTitleInput').fill('물리치료실 치료 현황표')
  await page.locator('#clinicPhone').fill('053-000-0000')
  await page.locator('#clinicAddress').fill('대구광역시 (가상 주소)')
  await page.screenshot(path=str(ROOT/'docs/clinic-settings.png'),full_page=True)
  await page.locator('#clinicForm button[type="submit"]').click()
  await expect(page.locator('#clinicName')).to_contain_text('새봄 재활의원 · 물리치료센터')
  after=await saved();assert before['patients']==after['patients'];assert after['settings']['phone']=='053-000-0000'
  checks.append('hospital profile edit persists without changing patient records')
  # Ready time override, then running total edit and pause/remaining edit.
  await page.locator('[data-bed="bed-7"] [data-action="select-bed"]').last.click()
  await page.locator('#chartInput').fill('00999');await page.locator('#nameInput').fill('가상수정환자')
  await page.locator('#admitBody').fill('좌측 무릎');await page.locator('#admitForm button[type="submit"]').click()
  await page.locator('[data-action="add-selected-therapy"]').click()
  card=page.locator('[data-bed="bed-7"]')
  await page.locator('#detailPanel [data-action="timer"]').click()
  await expect(page.locator('#modalTitle')).to_contain_text('이번 환자')
  await page.locator('#timerMinutes').fill('10');await page.locator('#timerSeconds').fill('0')
  await page.locator('#timeReason').fill('환자 요청으로 단축');await page.locator('[data-action="save-time"]').click();await expect(page.locator('#modal')).not_to_be_visible()
  after=await saved();session=next(x for x in after['sessions'] if x['chart']=='00999');sid=session['id']
  assert session['plannedSec']==600 and after['therapies'][0]['seconds']==1200
  await card.locator('[data-action="start"]').click();await page.wait_for_timeout(1100)
  await page.locator('#detailPanel [data-action="timer"]').click()
  await page.locator('#timerBasis').select_option('total')
  await page.locator('#timerMinutes').fill('5');await page.locator('#timerSeconds').fill('0')
  await page.locator('#timeReason').fill('환자 일정으로 단축')
  await page.screenshot(path=str(ROOT/'docs/patient-time-settings.png'),full_page=True)
  await page.locator('[data-action="save-time"]').click();await expect(page.locator('#modal')).not_to_be_visible()
  after=await saved();session=next(x for x in after['sessions'] if x['id']==sid)
  assert session['status']=='running' and session['plannedSec']==300 and session['activeMs']>0
  checks.append('per-patient before-start and running total time edits preserve elapsed/catalog')
  await card.locator('[data-action="pause"]').click()
  await page.locator('#detailPanel [data-action="timer"]').click()
  await page.locator('#timerMinutes').fill('0');await page.locator('#timerSeconds').fill('3')
  await page.locator('#timeReason').fill('반복 알림 시험');await page.locator('[data-action="save-time"]').click();await expect(page.locator('#modal')).not_to_be_visible()
  after=await saved();session=next(x for x in after['sessions'] if x['id']==sid)
  assert session['status']=='paused' and session['remainingMs']==3000
  checks.append('paused timer remaining-time edit keeps paused status')
  # Patient correction with stable history and timings.
  old_deadline=session['deadlineAt'];old_started=session['startedAt']
  await page.locator('#detailPanel [data-action="edit-patient"]').click()
  await page.locator('#editChart').fill('000777');await page.locator('#editName').fill('가상정정환자')
  await page.locator('#patientEditReason').fill('차트번호 오기입 정정')
  await page.screenshot(path=str(ROOT/'docs/patient-edit.png'),full_page=True)
  await page.locator('#editPatientForm button[type="submit"]').click();await expect(page.locator('#modal')).not_to_be_visible()
  await expect(card.locator('.patient-name')).to_contain_text('가상정정환자')
  after=await saved();session=next(x for x in after['sessions'] if x['id']==sid)
  assert session['chart']=='000777' and session['originalIdentity']['chart']=='00999'
  assert session['deadlineAt']==old_deadline and session['startedAt']==old_started
  # Duplicate chart rejected in actual UI; expected errors are toast, not JS errors.
  await page.locator('#detailPanel [data-action="edit-patient"]').click()
  await page.locator('#editChart').fill('D001');await page.locator('#patientEditReason').fill('중복 시도 테스트')
  await page.locator('#editPatientForm button[type="submit"]').click()
  await expect(page.locator('.toast.error').last).to_contain_text('다른 환자')
  assert next(x for x in (await saved())['sessions'] if x['id']==sid)['chart']=='000777'
  await close();checks.append('patient chart/name corrections retain linkage; duplicate chart rejected')
  # Device-specific five-tone selector and gain slider.
  await page.locator('.top-actions [data-action="alarm-settings"]').click()
  await expect(page.locator('.sound-option')).to_have_count(5)
  await page.locator('[data-action="choose-sound"][data-id="dingdong"]').click()
  await page.locator('#alarmVolume').fill('40');await page.locator('#alarmVolume').dispatch_event('input')
  await expect(page.locator('#alarmVolumeValue')).to_have_text('40%')
  pref=await page.evaluate('JSON.parse(localStorage.getItem("pt-board-alarm-v2"))')
  assert pref=={'sound':'dingdong','volume':40}
  await page.screenshot(path=str(ROOT/'docs/alarm-settings.png'),full_page=True)
  await close();checks.append('five alarm tones and 0–100 gain setting, preferences stored per device (storage shim)')
  # Actual completion -> audio buffer loop persists past two cycles, close/escape != ack.
  await card.locator('[data-action="start"]').click()
  await expect(page.locator('#alarmModal')).to_be_visible(timeout=7000)
  assert await page.evaluate('window.__loops()')==1
  await page.wait_for_timeout(8100)
  assert await page.evaluate('window.__loops()')==1
  await page.locator('[data-action="hide-alarm"]').click()
  assert await page.evaluate('window.__loops()')==1
  await page.locator('.top-actions [data-action="alerts"]').click();await page.keyboard.press('Escape')
  await expect(page.locator('#alarmModal')).not_to_be_visible()
  assert await page.evaluate('window.__loops()')==1
  await page.locator('.top-actions [data-action="alerts"]').click()
  await page.locator('#alarmBody [data-action="ack"]').click()
  await expect(page.locator('#alarmModal')).not_to_be_visible();assert await page.evaluate('window.__loops()')==0
  checks.append('native audio loop continues across two 4-second cycles and X/Escape; acknowledgment stops it')
  # Standalone test follows same explicit acknowledgment behavior without recording patients.
  await page.locator('.top-actions [data-action="alarm-settings"]').click()
  before=await saved();await page.locator('[data-action="test-alarm"]').click()
  await expect(page.locator('#alarmModal')).to_be_visible(timeout=7000)
  await expect(page.locator('[data-action="ack-test"]')).to_be_visible();assert await page.evaluate('window.__loops()')==1
  await page.locator('[data-action="hide-alarm"]').click();assert await page.evaluate('window.__loops()')==1
  await page.locator('.top-actions [data-action="alerts"]').click();await page.locator('[data-action="ack-test"]').click();await expect(page.locator('#alarmModal')).not_to_be_visible()
  assert await page.evaluate('window.__loops()')==0
  assert len((await saved())['sessions'])==len(before['sessions'])
  checks.append('repeat-alarm test does not write fake patient/treatment records')
  # Existing bed controls and navigation remain available at narrow widths.
  await page.locator('[data-action="add-bed"]').click();await expect(page.locator('.bed-card')).to_have_count(9)
  await page.locator('[data-action="remove-bed"]').click();await expect(page.locator('.bed-card')).to_have_count(8)
  await page.set_viewport_size({'width':390,'height':844})
  await page.evaluate('document.querySelector("#detailPanel").classList.remove("mobile-open");document.querySelector("#panelOverlay").classList.remove("open")')
  await page.screenshot(path=str(ROOT/'docs/mobile-preview.png'),full_page=True)
  width=await page.evaluate('({doc:document.documentElement.scrollWidth,view:innerWidth})')
  assert width['doc']<=width['view'],width
  await page.locator('.top-actions [data-action="alarm-settings"]').click()
  await expect(page.locator('#alarmVolume')).to_be_visible()
  await page.screenshot(path=str(ROOT/'docs/mobile-alarm-settings.png'),full_page=True)
  checks.append('mobile main view has no horizontal overflow; settings accessible')
  await close();await page.set_viewport_size({'width':1920,'height':1160})
  await page.locator('.tool-right [data-action="report"]').click()
  await expect(page.locator('#fullReportTable')).to_contain_text('000777')
  await expect(page.locator('#fullReportTable')).to_contain_text('가상정정환자')
  checks.append('daily report shows corrected identity with treatment history intact')
  assert not errors,errors
  result={'passed':checks,'count':len(checks),'javascriptErrors':errors,'storage':'test-only IndexedDB/localStorage substitutes; not actual browser disk persistence','audio':'native Chromium AudioBufferSourceNode loop and gain API; physical speaker output not verified','cloudPush':'not configured, not end-to-end tested'}
  (ROOT/'docs/ui-test-results-v02.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
  print(json.dumps(result,ensure_ascii=False,indent=2));await browser.close()
asyncio.run(run())
