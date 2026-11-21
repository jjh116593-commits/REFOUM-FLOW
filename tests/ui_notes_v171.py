"""1.7.1 layout/notes tests on real Chromium DOM with explicit storage fixture.
No claims of physical devices, operating-system audio or production browser disk persistence.
"""
import asyncio,json,subprocess
from pathlib import Path
from playwright.async_api import async_playwright,expect
from ui_manual_check import PREFS,BRIDGE
R=Path(__file__).resolve().parents[1]
EXTRA='''window.__notes={run:code=>eval(code),state:()=>C.copy(state),report:()=>{reportMode='journal';exportOriginal=true;showReport();},settings:()=>showJournalSettings(),select:selectBed,privacy:v=>{workPrefs.privacy=v;exportOriginal=false;render();},close:closeModal,modal:()=>modalKind,guide:showFullGuide};'''
async def main():
 checks=[];errors=[];raw=(R/'public/index.html').read_text();assert '__notes' not in raw
 html=raw.replace('init().catch(fail);',BRIDGE+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 sample=json.loads(subprocess.check_output(['node',str(R/'tests/book-fixture.cjs')]))
 shots=R/'docs/manual-screens';shots.mkdir(exist_ok=True)
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await b.new_page(viewport={'width':1440,'height':1080},accept_downloads=True);page.set_default_timeout(10000)
  probe=await b.new_page()
  try:await probe.goto((R/'public/index.html').as_uri(),timeout=5000);native={'success':True,'scope':'navigation only'}
  except Exception as e:native={'success':False,'error':str(e)[:350],'scope':'no policy bypass, explicit fixtures used below'}
  (R/'docs/native-probe-v171.json').write_text(json.dumps(native,ensure_ascii=False,indent=2));await probe.close()
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal [data-action="close-modal"]').first.click()
  async def shot(name,locator='#modal'):
   await page.wait_for_timeout(120)
   if locator:await page.locator(locator).screenshot(path=str(shots/(name+'.png')))
   else:await page.screenshot(path=str(shots/(name+'.png')))
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8);await page.evaluate('(s)=>__manual.load(s)',sample);await shot('dashboard',None)
   await page.evaluate('__notes.report()');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(8)
   notes=await page.locator('#fullReportTable .journal-note').all_text_contents();assert notes[0].strip()=='도수치료 O · 체외충격파치료 O · 다음 방문 시 부위 재확인';assert notes[1].strip()=='Free';assert '50,000' not in notes[0];assert notes[4].strip()==''
   assert await page.locator('#fullReportTable td[rowspan]').count()==1;checks.append('concise notes / Free-only / real empty note / merged date visible')
   await shot('register-clean','#fullReportTable');await shot('register-modal')
   await page.locator('#fullReportTable tbody tr').first.locator('[data-action=journal-details]').click();await expect(page.locator('#modalBody')).to_contain_text('입실 메모: 이전 방문');await expect(page.locator('#modalBody')).to_contain_text('43,850원');await shot('note-details');checks.append('detail opens all original memo and service values without enlarging first sheet')
   await page.locator('#modal [data-action=report]').click();await page.locator('#modal [data-action=journal-settings]').click();await expect(page.locator('#journalNoteMode')).to_have_value('concise');await shot('note-settings');await page.locator('#journalNoteMode').select_option('memo');await page.locator('#journalTemplateForm button[type=submit]').click();await expect(page.locator('#fullReportTable .journal-note').first).to_have_text('다음 방문 시 부위 재확인');checks.append('memo-only setting is actually saved and changes the generated register')
   await page.locator('#fullReportTable tbody tr').first.locator('[data-action=journal-note]').click();await page.locator('#journalNote').fill('간단히 남길 메모');await page.locator('#journalNoteForm button[type=submit]').click();await expect(page.locator('#fullReportTable .journal-note').first).to_have_text('간단히 남길 메모');checks.append('editing journal memo replaces displayed admission text while source remains')
   assert (await page.evaluate('__notes.state().visits[0].note')).startswith('입실 메모')
   await page.locator('#modal [data-action=copy-report]').click();tsv=await page.evaluate('window.__copy');assert '간단히 남길 메모' in tsv and '입실 메모: 이전 방문' not in tsv;checks.append('copied TSV matches cleaned note and keeps tabs/rows')
   async with page.expect_download() as down:await page.locator('#modal [data-action=xlsx]').click()
   await (await down.value).save_as(str(R/'docs/register-clean-v171-ui.xlsx'));checks.append('real generated XLSX downloadable')
   await page.locator('#modal [data-action=journal-settings]').click();await page.locator('#journalNoteMode').select_option('detailed');await page.locator('#journalTemplateForm button[type=submit]').click();await expect(page.locator('#fullReportTable .journal-note').first).to_contain_text('43,850원');checks.append('optional detailed style retains previous visibility without deleting notes')
   await close();await page.evaluate('__notes.privacy(true)');await page.evaluate("__notes.run('showReport()')");await page.locator('#fullReportTable tbody tr').first.locator('[data-action=journal-details]').click();await expect(page.locator('#modalBody')).not_to_contain_text('입실 메모: 이전 방문');await expect(page.locator('#modalBody')).to_contain_text('가림 상태');checks.append('privacy also protects detail dialog')
   await close();await page.evaluate('(s)=>__manual.load(s)',sample);await page.set_viewport_size({'width':390,'height':844});await page.evaluate('__notes.report()');await expect(page.locator('#mobileRecordCards')).to_be_visible();assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');await page.locator('#mobileRecordCards [data-action=journal-details]').first.click();await expect(page.locator('#modalTitle')).to_have_text('기타 · 원본 상세');assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+1');await shot('mobile-note-details',None);checks.append('390px mobile notes and details reachable without horizontal page overflow')
   await close();await page.evaluate("__notes.run('showMobileMenu()')");await page.locator('#modal [data-action=user-guide]').click();await expect(page.locator('a[href="user-guide.pdf"]')).to_be_visible();await expect(page.locator('a[href="guide.html"]')).to_be_visible();checks.append('full guide links reachable on mobile and via main action')
   await close();await page.set_viewport_size({'width':1440,'height':1080});await page.evaluate('(s)=>__manual.load(s)',sample)
   # Actual menu screenshots for the comprehensive manual, using only synthetic patients.
   actions=[('patients','patients'),('therapies','therapies'),('templates','templates'),('queue','queue'),('clinic','clinic'),('alarm','alarm-settings'),('desktop','desktop-settings'),('team','team'),('closing','closing'),('appearance','appearance'),('display','display-settings'),('storage','storage')]
   for name,action in actions:
    await close();await page.evaluate('(a)=>document.querySelector(`[data-action="${a}"]`).click()',action);await shot(name)
   await close();await page.evaluate('__notes.select("bed-6")');await shot('bed-detail','#detailPanel')
   await page.locator('#detailPanel [data-action=close-panel]').click();await page.evaluate('(code)=>__notes.run(code)', 'showServiceDetails(state.sessions.find(t=>t.bedId==="bed-6"&&t.therapyId==="manual").id)');await shot('manual-fixed');await close()
   await page.evaluate('(code)=>__notes.run(code)', 'showVisitFree(state.beds.find(b=>b.id==="bed-6").visitId)');await shot('free');await close()
   await page.evaluate('__notes.report()');await page.locator('#fullReportTable tbody tr').first.locator('[data-action=register-edit]').click();await shot('register-editor');await close()
   await page.set_viewport_size({'width':390,'height':844});await page.evaluate('__notes.report()');await shot('mobile-records',None);await close();await shot('mobile-dashboard',None)
   assert not errors,errors
   (R/'docs/ui-notes-v171-results.json').write_text(json.dumps({'checks':checks,'count':len(checks),'jsErrors':errors,'nativeProbe':native,'scope':'Chromium DOM + explicit test storage, clipboard and API, not physical devices'},ensure_ascii=False,indent=2));print('PASS',len(checks))
  except Exception:
   await page.screenshot(path=str(R/'docs/ui-notes-v171-failure.png'));print('errors',errors);raise
  finally:await b.close()
if __name__=='__main__':asyncio.run(main())
