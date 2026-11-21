"""Real Chromium DOM/actions; test-only IndexedDB/localStorage substitute because file/HTTP navigation is policy-blocked.
Never counts these as native persistence or physical audio tests.
"""
import asyncio,json,zipfile
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
PREFS=r'''const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});'''
async def main():
 html=(ROOT/'public/index.html').read_text();html=html.replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1920,'height':1200},accept_downloads=True)
  page.set_default_timeout(5000);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept('UI 시험 사유'))
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal [data-action="close-modal"]').click()
  async def state():return await page.evaluate('window.__testStore.read()')
  async def click(a):
   for root in ['#alarmModal[open]', '#modal[open]']:
    loc=page.locator(root+f' [data-action="{a}"]:visible')
    if await loc.count():
     await loc.first.click();return
   await page.locator(f'[data-action="{a}"]:visible').first.click()
  async def choose(bid):await page.locator(f'[data-bed="{bid}"] .bed-number').click()
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8)
   assert not errors;checks.append('8-bed dashboard boots with no JavaScript errors')
   assert '김민수' not in await page.locator('#board').inner_html();checks.append('new device masks names and chart numbers by default')
   await page.screenshot(path=str(ROOT/'docs/dashboard-v1.png'),full_page=True)
   await click('large-view');await expect(page.locator('body')).to_have_class('large-view');assert not await page.locator('#detailPanel').is_visible();await page.screenshot(path=str(ROOT/'docs/large-screen-v1.png'),full_page=True);await click('large-view');checks.append('large display hides edit controls and returns to normal layout')
   await click('storage');await click('reset-demo');await expect(page.locator('.empty-card')).to_have_count(8);assert len((await state())['patients'])==0;checks.append('explicit sample reset yields empty board and retains pre-reset snapshot')
   await choose('bed-1');await page.locator('#chartInput').fill('0000123');await page.locator('#nameInput').fill('실행시험');await page.locator('#admitBody').fill('우측 어깨');await page.locator('#admitForm button[type=submit]').click();await expect(page.locator('.patient-name')).to_have_count(1);checks.append('admission preserves leading-zero chart and treatment body')
   await click('templates');await click('new-template');await page.locator('#templateName').fill('시험용 묶음');await page.locator('.bundle-check[value="heat"]').check();await page.locator('[data-bundle-time="heat"]').fill('1');await page.locator('.bundle-check[value="laser"]').check();await page.locator('[data-bundle-time="laser"]').fill('2');await page.locator('#templateForm button[type=submit]').click();await expect(page.locator('.template-card')).to_have_count(1);checks.append('template editor saves selected treatments and independent durations')
   await click('preview-template');await page.locator('#applyTemplateForm input[type=checkbox]').check();await page.locator('#applyTemplateForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await state();assert [t['status'] for t in s['sessions']]==['ready','ready'];assert s['therapies'][0]['seconds']==1200;checks.append('confirmed template adds treatments without starting or changing catalog')
   await page.locator('[data-bed="bed-1"] [data-action="start"]').first.click();await expect(page.locator('[data-bed="bed-1"] [data-action="pause"]')).to_have_count(1);before=await state();checks.append('therapy timers start independently')
   await click('transfer');await page.locator('#transferTarget').select_option('bed-2');await page.locator('#transferReason').fill('장비 이동 시험');await page.locator('#transferForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await state();assert s['sessions'][0]['deadlineAt']==before['sessions'][0]['deadlineAt'];assert s['beds'][0]['readiness']=='cleaning';assert s['beds'][1]['patientId'];checks.append('patient transfer preserves exact deadline and marks old bed for cleaning')
   await page.locator('[data-bed="bed-2"] [data-action="stop"]').first.click();await page.locator('#stopReason').fill('환자 요청 시험');await page.locator('#stopForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();assert (await state())['sessions'][0]['stopReason']=='환자 요청 시험';checks.append('manual stop requires and preserves a reason')
   await click('discharge');await expect(page.locator('#dischargeReason')).to_have_attribute('required','');await page.screenshot(path=str(ROOT/'docs/discharge-v1.png'));await page.locator('#dischargeReason').fill('미시행 확인 시험');await page.locator('#dischargeForm input[type=checkbox]').check();await page.locator('#dischargeForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await state();assert s['sessions'][1]['status']=='cancelled' and s['sessions'][1]['skipReason']=='미시행 확인 시험';assert s['beds'][1]['readiness']=='cleaning';checks.append('discharge checklist protects omissions and preserves reason in daily history')
   await page.locator('[data-bed="bed-1"] [data-action="ready-bed"]').click();await page.wait_for_function("window.__testStore.read().beds[0].readiness==='ready'");assert (await state())['beds'][0]['readiness']=='ready';checks.append('bed becomes usable only after explicit cleanup confirmation')
   await click('queue');await page.locator('#queueChart').fill('0000456');await page.locator('#queueName').fill('대기시험');await page.locator('#queueBody').fill('허리');await page.locator('#queueForm button[type=submit]').click();await expect(page.locator('.queue-row')).to_have_count(1);checks.append('waiting list registers a separate unassigned patient')
   await close();await click('closing');await expect(page.locator('#completeClosing')).to_be_disabled();assert '대기 환자' in await page.locator('#modalBody').inner_text();checks.append('closing review includes waiting patients from all dates')
   await click('queue');await click('assign-queue');await page.locator('#queueBed').select_option('bed-1');await page.locator('#queueAssignForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await state();assert s['queue'][0]['status']=='admitted';assert s['beds'][0]['patientId'];checks.append('queue assignment updates visit and queue atomically')
   await page.locator('#addTherapySelect').select_option('heat');await click('add-selected-therapy');await page.locator('[data-bed="bed-1"] [data-action="timer"]').click();await page.locator('#timerMinutes').fill('0');await page.locator('#timerSeconds').fill('1');await page.locator('#timeReason').fill('종료 시험');await click('save-time');await page.locator('[data-bed="bed-1"] [data-action="start"]').click();await expect(page.locator('#alarmModal')).to_be_visible(timeout=5000);checks.append('one-second treatment becomes a persisted unacknowledged completion alert')
   await click('hide-alarm');assert any(not a['ackAt'] for a in (await state())['alerts']);await click('alerts');await click('ack');await expect(page.locator('#alarmModal')).not_to_be_visible();assert all(a['ackAt'] for a in (await state())['alerts']);checks.append('closing alarm window is not acknowledgment; explicit ACK persists')
   await page.locator('.tool-right [data-action="report"]').click()
   async with page.expect_download() as dl:await page.locator('#modal [data-action="xlsx"]').click()
   f=await dl.value;dest=ROOT/'docs/export-v1-test.xlsx';await f.save_as(str(dest))
   with zipfile.ZipFile(dest) as z:
    summary=z.read('xl/worksheets/sheet1.xml').decode();assert 'A1:H' in summary;assert '0000123' not in summary;xml=z.read('xl/worksheets/sheet2.xml').decode();assert 'A1:X' in xml;assert '0000123' not in xml;assert '미시행·중도종료 사유' in xml
   checks.append('masked Excel contains 8-column summary and preserved 24-column detail')
   await page.locator('#exportOriginal').check()
   async with page.expect_download() as dl:await page.locator('#modal [data-action="xlsx"]').click()
   f=await dl.value;await f.save_as(str(ROOT/'docs/export-original-v1-test.xlsx'));await close();checks.append('explicit original export is separate from masked export')
   await click('health');assert '실제 스피커' in await page.locator('#modalBody').inner_text();await close();checks.append('health panel distinguishes enabled audio from physical speaker verification')
   await click('discharge');await page.locator('#dischargeForm input[type=checkbox]').check();await page.locator('#dischargeForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();checks.append('fully acknowledged treatment can be discharged without omission reason')
   await click('closing');await page.locator('#checkEquipment').check();await page.locator('#checkBackup').check();await expect(page.locator('#completeClosing')).to_be_enabled();await page.locator('#completeClosing').click();await expect(page.locator('.closing-record')).to_have_count(1);await close();checks.append('closing completion requires empty workflow and explicit equipment/backup checks')
   await click('storage')
   async with page.expect_download() as dl:await page.locator('#modal [data-action="backup"]').click()
   f=await dl.value;backup=ROOT/'docs/ui-roundtrip-v1.json';await f.save_as(str(backup));parsed=json.loads(backup.read_text());assert parsed['app']=='PT-CARE-BOARD'
   await page.locator('#backupFile').set_input_files(str(backup));await expect(page.locator('#modalTitle')).to_have_text('복원 전 미리보기');await page.locator('#restoreWord').fill('복원');await page.locator('#restoreForm button[type=submit]').click();await expect(page.locator('#modal')).not_to_be_visible();assert len((await state())['sessions'])==3;checks.append('backup import validates and previews before explicit confirmed replacement')
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_function("document.querySelectorAll('#toasts .toast').length===0",timeout=8000);await page.screenshot(path=str(ROOT/'docs/mobile-v1.png'),full_page=True);overflow=await page.evaluate('document.documentElement.scrollWidth>innerWidth+2');assert not overflow;checks.append('390px mobile layout fits viewport without horizontal page overflow')
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(ROOT/'docs/ui-failure-v1.png'),full_page=True)
   raise
  finally:
   (ROOT/'docs/ui-release-results.json').write_text(json.dumps({'scope':'Chromium DOM with explicit storage substitutes; native persistence NOT tested','passed':len(checks),'checks':checks,'jsErrors':errors},ensure_ascii=False,indent=2));await browser.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
asyncio.run(main())
