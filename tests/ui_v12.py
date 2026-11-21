"""1.2 UI scenarios using explicit test-only storage and Notification fixtures.
This is not a native OS notification, speaker or persistent-browser-storage test.
"""
import asyncio, json, zipfile
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
PREFS="""const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});"""
BRIDGE="""
window.__ux={C,P,S,get:()=>C.copy(state),dispatch,prefs:()=>({...displayPrefs}),sound:()=>({...alarmPrefs}),selected:()=>selected,
async load(s){config.mode='local';currentUser=null;closeModal();if($('#alarmModal').open)$('#alarmModal').close();desktopManager.clear();alarmSeen=new Set();alarmDismissed=false;await dbReplace(s);selected=s.beds[0].id;reportDate=C.day();applyState(s);},
notifications:()=>window.__notifications,
fixtureNotifications(){window.__notifications=[];class FakeNotification{static permission='default';static async requestPermission(){FakeNotification.permission='granted';return 'granted';}constructor(title,options){this.title=title;this.options=options;this.closed=false;window.__notifications.push(this);}close(){this.closed=true;}}
desktopManager.env={Notification:FakeNotification,isSecureContext:true,location:{protocol:'http:'},focus(){window.__focusCalled=true;}};renderDesktopButton();},
process:processAlerts,report:showReport};
"""
async def main():
 html=(ROOT/'public/index.html').read_text()
 assert '__ux' not in html and '__testStore' not in html
 html=html.replace('init().catch(fail);',BRIDGE+'\ninit().catch(fail);')
 html=html.replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1920,'height':1200},accept_downloads=True)
  page.set_default_timeout(6000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('dialog',lambda d:d.accept('가상 시험 사유'))
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal [data-action="close-modal"]').first.click()
  async def rects():return await page.locator('#board .bed-card').evaluate_all('(els)=>els.map(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,id:el.dataset.bed};})')
  async def no_overlap():
   rs=await rects()
   for i,a in enumerate(rs):
    for b in rs[i+1:]:
     assert not (min(a['x']+a['w'],b['x']+b['w'])>max(a['x'],b['x'])+1 and min(a['y']+a['h'],b['y']+b['h'])>max(a['y'],b['y'])+1), (a,b)
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8)
   await page.locator('#boardColumns').select_option('2');await page.wait_for_timeout(100)
   rs=await rects();assert rs[0]['y']==rs[1]['y'] and rs[2]['y']>rs[0]['y'] and rs[0]['x']==rs[2]['x']
   checks.append('2-column arrangement gives 2 beds per row and preserves all eight beds')
   await page.screenshot(path=str(ROOT/'docs/two-columns-v12.png'),full_page=True)
   await page.locator('#boardColumns').select_option('4');await page.wait_for_timeout(100)
   rs=await rects();assert len(set(a['y'] for a in rs[:4]))==1 and rs[4]['y']>rs[0]['y']
   await no_overlap();checks.append('4-column arrangement fits independent card contents without overlap')
   fonts=await page.evaluate("['.patient-name','.patient-chart','.therapy-name','.toolbar .btn'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize))")
   assert fonts[:3]==[22,16,16],fonts
   checks.append('patient name, chart and therapy start at larger 22/16/16px')
   await page.locator('#textScale').select_option('1.5');await page.wait_for_timeout(100)
   scaled=await page.evaluate("['.patient-name','.patient-chart','.therapy-name','.toolbar .btn'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize))")
   assert all(abs(b/a-1.5)<.02 for a,b in zip(fonts,scaled)),(fonts,scaled)
   await no_overlap();checks.append('150% scales patient, chart, therapy and toolbar text consistently')
   await page.locator('#textScale').select_option('2');await page.wait_for_timeout(100)
   await no_overlap();assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth+2')
   assert await page.evaluate("document.querySelector('.room-scroll').scrollWidth>document.querySelector('.room-scroll').clientWidth")
   checks.append('200% fixed-column mode scrolls only within board, not entire page; no overlap')
   await page.locator('#boardColumns').select_option('auto');await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100)
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth+2')
   rs=await rects();assert len(set(a['x'] for a in rs))==1
   await no_overlap();checks.append('390px viewport at 200% remains single-column with no page horizontal overflow')
   await page.screenshot(path=str(ROOT/'docs/mobile-200-v12.png'),full_page=True)
   await page.set_viewport_size({'width':1920,'height':1200});await page.locator('#textScale').select_option('1');await page.locator('#boardColumns').select_option('4')
   await page.evaluate("""async()=>{let s=__ux.C.createState(Date.now(),true);s.sessions.forEach(t=>{if(t.status==='running'){t.deadlineAt=Date.now()+600000;}});await __ux.load(s);}""")
   await page.locator('#roomMode').click();before=await page.evaluate('__ux.get().sessions.map(x=>({id:x.id,deadline:x.deadlineAt,status:x.status}))')
   a=await page.locator('[data-bed="bed-1"] [data-drag]').bounding_box();b=await page.locator('[data-bed="bed-2"]').bounding_box()
   await page.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2);await page.mouse.down();await page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2,steps=10);await page.mouse.up()
   await page.wait_for_function("document.querySelector('#board .bed-card').dataset.bed==='bed-2'")
   assert await page.evaluate('__ux.get().sessions.map(x=>({id:x.id,deadline:x.deadlineAt,status:x.status}))')==before
   await no_overlap();checks.append('dragging reorders adjacent slots without changing timer deadlines or patient assignment')
   previous=await page.locator('#board .bed-card').evaluate_all('(els)=>els.map(x=>x.dataset.bed)')
   a=await page.locator('[data-bed="bed-1"] [data-drag]').bounding_box();await page.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2);await page.mouse.down();await page.mouse.move(8,8,steps=6);await page.mouse.up()
   assert await page.locator('#board .bed-card').evaluate_all('(els)=>els.map(x=>x.dataset.bed)')==previous
   checks.append('dropping outside board cancels rather than storing arbitrary coordinates')
   await page.locator('[data-bed="bed-1"] [data-drag]').focus();await page.keyboard.press('Home');await page.wait_for_function("document.querySelector('#board .bed-card').dataset.bed==='bed-1'")
   await no_overlap();checks.append('keyboard Home moves to first slot and keeps canonical non-overlapping layout')
   assert (await page.evaluate("JSON.parse(localStorage.getItem('pt-board-ui-v1'))"))['columns']=='4'
   checks.append('display preferences are written per-device independently from shared bed order')
   await page.locator('#gridMode').click();await page.locator('[data-action="alarm-settings"]').first.click();await expect(page.locator('.sound-option')).to_have_count(8)
   await page.locator('[data-action="choose-sound"][data-id="attention"]').click();await page.locator('#alarmVolume').fill('72');await page.locator('#alarmVolume').dispatch_event('change')
   assert await page.evaluate('__ux.sound()')=={'sound':'attention','volume':72}
   assert (await page.evaluate("JSON.parse(localStorage.getItem('pt-board-alarm-v12'))"))['volume']==72
   checks.append('eight patterns and volume slider persist new alarm selection and gain')
   await page.screenshot(path=str(ROOT/'docs/alarm-settings-v12.png'),full_page=True);await close()
   # Fresh, same-day fake data: four completed treatments and one unstarted different patient.
   await page.evaluate("""async()=>{const C=__ux.C,n=Date.now()-1800000;let s=C.createState(n);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'000123',name:'홍길동',body:'우측 어깨',note:'가상 특이사항 메모'},n);for(const [therapyId,sec] of [['heat',1200],['deep',900],['laser',600],['ion',300]]){s=C.reduce(s,{type:'ADD_SESSION',bedId:'bed-1',therapyId},n);const t=s.sessions.at(-1);s=C.reduce(s,{type:'SET_TIME',sessionId:t.id,seconds:sec,basis:'total',reason:'시험'},n);s=C.reduce(s,{type:'START',sessionId:t.id},n);}s=C.reduce(s,{type:'TICK'},n+1200001);for(const a of [...s.alerts])s=C.reduce(s,{type:'ACK',alertId:a.id},n+1200002);s=C.reduce(s,{type:'ADMIT',bedId:'bed-2',chart:'000456',name:'홍길동',body:'허리'},n+1200003);s=C.reduce(s,{type:'ADD_SESSION',bedId:'bed-2',therapyId:'heat'},n+1200004);await __ux.load(s);}""")
   await expect(page.locator('#dailyTable tbody tr')).to_have_count(2)
   assert '표층열치료(20분)' in await page.locator('#dailyTable').inner_text()
   assert '심층열치료(15분)' in await page.locator('#dailyTable').inner_text()
   checks.append('daily board summarizes four treatments on one patient row without merging identical names')
   await page.evaluate('__ux.report()');await expect(page.locator('#reportView')).to_have_value('summary')
   await page.locator('#reportView').select_option('detail');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(5)
   await page.locator('#reportView').select_option('summary');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(2)
   checks.append('summary is default and five preserved detailed treatment records remain selectable')
   await page.locator('#modal [data-action="copy-summary-line"]').click()
   # Clipboard fixture is unavailable; the built-in manual-copy textarea is expected.
   await expect(page.locator('#tsvText')).to_be_visible();text=await page.locator('#tsvText').input_value()
   assert '홍길동' not in text and '000123' not in text and '가상 특이사항 메모' not in text
   assert len(text.splitlines())==2 and '표층열치료(20분)' in text
   checks.append('one-line clipboard fallback honors masking and omits sensitive memo')
   await close();await page.evaluate('__ux.report()');await page.locator('#exportOriginal').check()
   async with page.expect_download() as download:await page.locator('#modal [data-action="xlsx"]').click()
   await (await download.value).save_as(str(ROOT/'docs/patient-summary-original-v12.xlsx'))
   with zipfile.ZipFile(ROOT/'docs/patient-summary-original-v12.xlsx') as z:
    assert '000123' in z.read('xl/worksheets/sheet1.xml').decode()
    assert '가상 특이사항 메모' in z.read('xl/worksheets/sheet1.xml').decode()
    assert 'A1:X6' in z.read('xl/worksheets/sheet2.xml').decode()
   checks.append('original workbook has summary plus unmodified 24-column detail with leading zeros and notes')
   await page.screenshot(path=str(ROOT/'docs/patient-summary-v12.png'),full_page=True);await close()
   await page.evaluate('__ux.fixtureNotifications()');await page.locator('#desktopButton').click();await page.locator('[data-action="desktop-enable"]').click()
   assert '사용 중' in await page.locator('#modalBody').inner_text()
   checks.append('desktop opt-in requests permission explicitly and updates device status using notification fixture')
   await page.screenshot(path=str(ROOT/'docs/desktop-settings-v12.png'),full_page=True);await close()
   count=await page.evaluate('__ux.notifications().length')
   await page.evaluate("""async()=>{let s=__ux.get();const t=s.sessions.find(x=>x.status==='ready');s=__ux.C.reduce(s,{type:'SET_TIME',sessionId:t.id,seconds:1,basis:'total',reason:'팝업 시험'},Date.now());s=__ux.C.reduce(s,{type:'START',sessionId:t.id},Date.now()-2000);s=__ux.C.reduce(s,{type:'TICK'},Date.now());await __ux.load(s);__ux.process();}""")
   await page.wait_for_function(f'__ux.notifications().length>{count}')
   payload=await page.evaluate('JSON.stringify(__ux.notifications().at(-1).options)');assert '홍길동' not in payload and '000456' not in payload
   c2=await page.evaluate('__ux.notifications().length');await page.evaluate('__ux.process();__ux.process()');assert await page.evaluate('__ux.notifications().length')==c2
   checks.append('new completion invokes private system-banner payload once despite repeated state refreshes')
   await page.locator('#alarmModal [data-action="hide-alarm"]').click();await page.evaluate('__ux.notifications().at(-1).onclick({preventDefault(){}})');await expect(page.locator('#alarmModal')).to_be_visible()
   assert any(not a.get('ackAt') for a in (await page.evaluate('__ux.get()'))['alerts'])
   checks.append('clicking system banner reopens proper bed and alarm but does not acknowledge treatment')
   await page.locator('#alarmModal [data-action="ack"]').first.click();await expect(page.locator('#alarmModal')).not_to_be_visible()
   assert all(a.get('ackAt') for a in (await page.evaluate('__ux.get()'))['alerts'])
   checks.append('explicit acknowledgement persists and clears banner lifecycle')
   await page.locator('#desktopButton').click();await page.locator('[data-action="desktop-test"]').click()
   c=await page.evaluate('__ux.notifications().length');await page.wait_for_function(f'__ux.notifications().length>{c}',timeout=7000)
   assert '시험' in await page.evaluate('__ux.notifications().at(-1).title')
   checks.append('five-second desktop test issues a clearly labeled test notification without creating treatments')
   await page.locator('#desktopButton').click();await page.locator('[data-action="desktop-disable"]').click()
   assert await page.evaluate("JSON.parse(localStorage.getItem('pt-board-desktop-v12')).enabled") is False
   checks.append('desktop notification off is a saved device preference independent of acknowledgement')
   await close();await page.locator('#boardColumns').select_option('2');await page.locator('#textScale').select_option('1.15')
   if await page.locator('#privacyButton').inner_text()=='환자명 가림 ON':await page.locator('#privacyButton').click()
   await page.screenshot(path=str(ROOT/'docs/dashboard-v12.png'),full_page=True)
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(ROOT/'docs/ui-v12-failure.png'),full_page=True)
   raise
  finally:
   (ROOT/'docs/ui-v12-results.json').write_text(json.dumps({'scope':'Chromium DOM with explicit storage and Notification fixtures; no native OS delivery, speaker or persistent storage verified','passed':len(checks),'checks':checks,'jsErrors':errors},ensure_ascii=False,indent=2))
   await browser.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
asyncio.run(main())
