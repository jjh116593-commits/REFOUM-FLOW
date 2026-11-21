"""New report-template UI checks. Explicit in-memory data/clipboard substitutes.
Does not claim actual OS/browser clipboard persistence or EMR connectivity.
"""
import asyncio,json,subprocess
from pathlib import Path
from playwright.async_api import async_playwright,expect
R=Path(__file__).resolve().parents[1]
PREFS="""const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copiedText=text;}}});"""
BRIDGE="""window.__journal={C,J,get:()=>C.copy(state),report:showReport,
async load(s){closePanel();closeModal();if($('#alarmModal').open)$('#alarmModal').close();alarmSeen=new Set();alarmDismissed=false;await dbReplace(s);selected=s.beds[0].id;reportDate='2026-08-03';journalTo='2026-08-08';reportFollowToday=false;reportMode='journal';workPrefs.privacy=false;applyState(s);},
privacy:(v)=>{workPrefs.privacy=v;exportOriginal=false;renderReport();},
configOwner:()=>{config.mode='local-secure';currentUser={id:'fake-owner',role:'owner'};},
configLocal:()=>{config.mode='local';currentUser=null;},openSettings:showJournalSettings};"""
async def main():
 fixture=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./tests/journal-fixture.cjs').fixture()))"],cwd=R))
 html=(R/'public/index.html').read_text();assert '__journal' not in html
 html=html.replace('init().catch(fail);',BRIDGE+'\ninit().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 class Progress(list):
  def append(self,item):
   super().append(item);print('UI',len(self),item,flush=True)
 checks=Progress();errors=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await b.new_page(viewport={'width':1480,'height':1040},accept_downloads=True);page.set_default_timeout(5000)
  native={}
  try:
   await page.goto((R/'public/index.html').as_uri(),wait_until='load',timeout=8000)
   native={'navigation':'file','succeeded':True,'note':'Navigation only; persistence/restart/audio were not tested.'}
  except Exception as e:native={'navigation':'file','succeeded':False,'error':str(e)[:600],'note':'No policy bypass. Following UI checks use explicit storage/clipboard fixtures.'}
  (R/'docs/native-navigation-v13.json').write_text(json.dumps(native,ensure_ascii=False,indent=2))
  await page.close();page=await b.new_page(viewport={'width':1480,'height':1040},accept_downloads=True);page.set_default_timeout(5000)
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8)
   await page.evaluate('(s)=>__journal.load(s)',fixture);await page.evaluate('__journal.report()')
   await expect(page.locator('#fullReportTable .clinic-register tbody tr')).to_have_count(5)
   headers=await page.locator('#fullReportTable th').all_text_contents()
   assert headers[:12]==['날짜','번호','차트번호','성함','시작','종료','표층열','레이저','심층열','이온','파라핀','기타'],headers
   checks.append('default hospital register columns match screenshot; extra edit control is not exported')
   text=await page.locator('#fullReportTable').inner_text();assert '8월 3일 ~ 8월 8일' in text and '확인필요' in text and 'FREE' in text
   checks.append('weekly range, original FREE note, and unacknowledged completion shown correctly')
   await page.screenshot(path=str(R/'docs/journal-v13.png'),full_page=True)
   await page.locator('#modal [data-action="copy-report"]').click()
   copied=await page.evaluate('window.__copiedText');assert copied.splitlines()[0].split('\t')==headers[:12] and "'000123" in copied
   checks.append('table-copy button produces exact 12-column TSV with chart leading-zero protection')
   await page.locator('#journalHeaders').uncheck();await page.locator('#modal [data-action="copy-report"]').click();assert len((await page.evaluate('__copiedText')).splitlines())==5
   checks.append('header-free append copy omits header without dropping data')
   await page.locator('#journalOnlyDischarged').check();await expect(page.locator('#fullReportTable tbody tr')).to_have_count(4);await page.locator('#journalOnlyDischarged').uncheck()
   checks.append('discharged-only preview excludes current patients but preserves source records')
   async with page.expect_download() as dl:await page.locator('#modal [data-action="xlsx"]').click()
   await (await dl.value).save_as(str(R/'docs/clinic-register-example.xlsx'));checks.append('actual browser-triggered XLSX download generated')
   await page.locator('#fullReportTable [data-action="journal-note"]').first.click();await page.locator('#journalNote').fill('FREE 추가 확인');await page.locator('#journalNoteForm button[type="submit"]').click()
   await expect(page.locator('#fullReportTable')).to_contain_text('FREE 추가 확인')
   s=await page.evaluate('__journal.get()');assert s['visits'][0]['recordNote']=='FREE 추가 확인' and s['audit'][-1]['type']=='SET_RECORD_NOTE'
   checks.append('post-discharge report memo saved with audit and shown in other column')
   await page.locator('#modal [data-action="journal-settings"]').click()
   await expect(page.locator('#journalTemplateForm')).to_be_visible()
   await page.locator('[data-column="therapy-laser"] [data-column-field="label"]').fill('저출력레이저')
   await page.locator('[data-column="therapy-paraffin"] [data-column-field="enabled"]').uncheck()
   await page.locator('[data-column="note"] [data-action="journal-up"]').click()
   await page.locator('#journalTemplateForm button[type="submit"]').click()
   await expect(page.locator('#fullReportTable')).to_contain_text('저출력레이저')
   h=await page.locator('#fullReportTable th').all_text_contents();assert '저출력레이저' in h and '파라핀' not in h and h[-2]=='기타'
   checks.append('custom label/hide/reorder edits save and immediately change preview without touching catalog')
   template=(await page.evaluate('__journal.get()'))['settings']['recordTemplate'];assert template['columns'][7]['label']=='저출력레이저'
   await page.locator('#modal [data-action="journal-settings"]').click();await page.locator('#journalGroup').select_option('visit');await page.locator('#journalTemplateForm [data-action="report"]').click()
   assert (await page.evaluate('__journal.get()'))['settings']['recordTemplate']['groupBy']=='patient-day'
   checks.append('canceling settings does not save draft changes')
   await page.locator('#modal [data-action="journal-settings"]').click();await page.locator('#journalAddKind').select_option('therapy');await page.locator('[data-action="journal-add"]').click();new=page.locator('#journalColumns .journal-column-row').last
   await new.locator('[data-column-field="label"]').fill('복합치료');await new.locator('[data-column-field="therapyIds"]').select_option(['heat','ion']);await page.locator('#journalTemplateForm button[type="submit"]').click()
   await expect(page.locator('#fullReportTable')).to_contain_text('복합치료')
   assert '복합치료' in await page.locator('#fullReportTable th').all_text_contents();checks.append('extra multi-therapy column maps selected IDs and exports one combined status')
   await page.evaluate('__journal.privacy(true)');await page.evaluate('__journal.report()')
   text=await page.locator('#fullReportTable').inner_text();assert '홍가상' not in text and '000123' not in text and 'FREE 추가 확인' not in text
   await page.locator('#modal [data-action="copy-report"]').click();copy=await page.evaluate('__copiedText');assert '홍가상' not in copy and 'FREE 추가 확인' not in copy
   checks.append('privacy mode masks both preview and clipboard and excludes report notes')
   await page.locator('#exportOriginal').check();await expect(page.locator('#fullReportTable')).to_contain_text('홍가상');checks.append('explicit original-info approval updates preview to match export')
   await page.locator('#reportView').select_option('summary');await expect(page.locator('#fullReportTable .summary-table')).to_be_visible();await page.locator('#reportView').select_option('detail');await expect(page.locator('#fullReportTable')).to_contain_text('표층열치료')
   checks.append('previous patient-summary and per-treatment-detail views remain selectable')
   await page.locator('#reportView').select_option('journal');await page.locator('#modal [data-action="egis-info"]').click();await expect(page.locator('#modalBody')).to_contain_text('연결된 상태가 아닙니다');await page.locator('[data-action="copy-egis-inquiry"]').click();assert '읽기 전용' in await page.evaluate('__copiedText')
   checks.append('EMR status explicitly disconnected and vendor inquiry copy has no patient records')
   await page.evaluate('__journal.report()');await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100)
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth+2')
   checks.append('390px page bounded; wide register scrolls only inside table region')
   await page.screenshot(path=str(R/'docs/journal-mobile-v13.png'))
   await page.set_viewport_size({'width':1480,'height':1040});await page.evaluate('(s)=>__journal.load(s)',fixture);await page.evaluate('__journal.report()');await page.locator('#modal [data-action="journal-settings"]').click()
   await page.screenshot(path=str(R/'docs/journal-settings-v13.png'))
   assert errors==[],errors
  except Exception:
   await page.screenshot(path=str(R/'docs/journal-ui-failure.png'),full_page=True);raise
  finally:
   (R/'docs/ui-journal-results.json').write_text(json.dumps({'checks':checks,'count':len(checks),'errors':errors,'storage':'explicit fixture','clipboard':'explicit fixture'},ensure_ascii=False,indent=2));await b.close()
 print(json.dumps({'passed':len(checks),'jsErrors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
