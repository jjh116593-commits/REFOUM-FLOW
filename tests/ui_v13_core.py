"""1.4 legacy-timer core-layout regression checks using EXPLICIT in-memory storage fixtures.
No native IndexedDB persistence, OS notifications, physical audio or Windows/Mac claims.
Run: python tests/ui_v13_core.py
"""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
R=Path(__file__).resolve().parents[1]
PREFS="""const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});"""
BRIDGE="""
window.__layout={C,P,S,get:()=>C.copy(state),prefs:()=>({...displayPrefs}),dispatch,selected:()=>selected,
async load(s){closePanel();closeModal();if($('#alarmModal').open)$('#alarmModal').close();desktopManager.clear();alarmSeen=new Set();alarmDismissed=false;await dbReplace(s);selected=s.beds[0].id;reportDate=C.day();workPrefs.privacy=false;applyState(s);},
select:(id)=>selectBed(id,false),closePanel,showDischarge,process:processAlerts,
fixture(){const n=Date.now();let s=C.createState(n);for(let i=1;i<=8;i++){s=C.reduce(s,{type:'ADMIT',bedId:'bed-'+i,chart:'00000'+i,name:['김민수','이서연','박지훈','최유진','정현호','한지민','오준석','이은정'][i-1],body:'우측 어깨',note:'가상 기록 보존 시험',therapies:[{therapyId:'heat',seconds:1200,trackingMode:'timer'},{therapyId:'deep',seconds:900,trackingMode:'timer'},{therapyId:'laser',seconds:600,trackingMode:'timer'},{therapyId:'ion',seconds:900,trackingMode:'timer'}]},n);for(const t of s.sessions.filter(x=>x.bedNumber===i))s=C.reduce(s,{type:'START',sessionId:t.id},n);}return s;},
emptyFixture(){const n=Date.now();let s=C.createState(n);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'0001',name:'가상갑'},n);s=C.reduce(s,{type:'ADMIT',bedId:'bed-2',chart:'0002',name:'가상을',therapies:[{therapyId:'heat',seconds:60}]},n);return s;}
};
"""
async def main():
 html=(R/'public/index.html').read_text();assert '__layout' not in html and '__testStore' not in html
 html=html.replace('init().catch(fail);',BRIDGE+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[];geometry=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(5000)
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept('가상 시험'))
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal [data-action="close-modal"]').first.click()
  async def menu(a):
   # Explicitly open the new additional-tools menu when the action lives there.
   loc=page.locator('#toolsTray [data-action="'+a+'"]')
   if await loc.count():
    if not await page.locator('#toolsTray').evaluate('(e)=>e.open'):await page.locator('#toolsTray summary').click()
    await loc.first.click()
   else:await page.locator('[data-action="'+a+'"]:visible').first.click()
  async def no_overflow():
   d=await page.evaluate('({w:innerWidth,scroll:document.documentElement.scrollWidth,board:document.querySelector("#board").getBoundingClientRect().right})')
   assert d['scroll']<=d['w']+2,d;assert d['board']<=d['w']+2,d
  async def rects():return await page.locator('#board .bed-card').evaluate_all('(es)=>es.map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.bed,x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}})')
  async def no_overlap():
   rs=await rects()
   for i,a in enumerate(rs):
    for b in rs[i+1:]:assert not(min(a['right'],b['right'])>max(a['x'],b['x'])+1 and min(a['bottom'],b['bottom'])>max(a['y'],b['y'])+1),(a,b)
  async def single_lines():
   bad=await page.locator('#board .patient-name-text,#board .patient-chart,#board .therapy-name').evaluate_all("(es)=>es.map(e=>({t:e.textContent,h:e.getBoundingClientRect().height,line:parseFloat(getComputedStyle(e).lineHeight),space:getComputedStyle(e).whiteSpace})).filter(x=>x.h>x.line+2||x.space!=='nowrap')")
   assert not bad,bad
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8);await page.wait_for_timeout(100)
   await expect(page.locator('#boardColumns')).to_have_value('4');await expect(page.locator('#textScale')).to_have_value('1');assert not await page.locator('#detailPanel').is_visible()
   checks.append('default four columns, 100 percent, no permanently open side panel')
   assert (await page.evaluate("JSON.parse(localStorage.getItem('pt-board-ui-v1'))"))['displayVersion']==2
   checks.append('one-time display migration persisted separately from patient records')
   await page.evaluate('__layout.load(__layout.fixture())');await page.wait_for_timeout(100)
   for w,h in [(1920,1080),(1440,900),(1366,768),(1280,800),(1024,900)]:
    await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(100);rs=await rects();await no_overflow();await no_overlap();await single_lines()
    assert len(set(round(x['x']) for x in rs))==4 and len(set(round(x['y']) for x in rs))==2,rs
    assert all(x['right']<=w for x in rs),rs
    if w>=1280:assert max(x['bottom'] for x in rs)<=h,(w,h,rs)
    clipped=await page.locator('#board .therapy-name').evaluate_all('(es)=>es.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)')
    assert not clipped,(w,clipped)
    geometry.append({'width':w,'height':h,'boardTop':rs[0]['y'],'boardBottom':max(x['bottom'] for x in rs),'fourColumns':True,'oneLineLabels':True})
    checks.append(f'{w}x{h}: all four columns visible without horizontal scrolling; four treatment names per bed remain one line')
   print('GEOMETRY',json.dumps(geometry,ensure_ascii=False),flush=True)
   await page.set_viewport_size({'width':1440,'height':900});await page.wait_for_timeout(100)
   await page.screenshot(path=str(R/'docs/dashboard-v13.png'),full_page=False)
   # The detail drawer must not squeeze the four-column canvas.
   before=await rects();await page.locator('[data-bed="bed-3"] .bed-number').click();await expect(page.locator('#detailPanel')).to_be_visible();assert await rects()==before
   await page.locator('#detailPanel [data-action="close-panel"]').click();await expect(page.locator('#detailPanel')).not_to_be_visible();checks.append('detail drawer opens and closes without changing four-column geometry')
   await page.locator('[data-bed="bed-3"] .bed-number').click();await page.keyboard.press('Escape');await expect(page.locator('#detailPanel')).not_to_be_visible();checks.append('Escape closes the non-destructive detail drawer')
   # Fit and title fallback never alter source text or leak a masked name in title.
   await page.evaluate("""async()=>{let s=__layout.get();s=__layout.C.reduce(s,{type:'UPDATE_PATIENT',patientId:s.patients[0].id,name:'아주긴이름을가진가상환자입니다',chart:'0000000000000000000000000000000000000001',reason:'가독성시험'},Date.now());s.sessions[0].label='아주 길고 긴 병원 사용자 정의 치료 항목 이름입니다';await __layout.load(s);} """)
   await page.wait_for_timeout(100);await single_lines()
   name=page.locator('[data-bed="bed-1"] .patient-name-text');assert await name.get_attribute('title')=='아주긴이름을가진가상환자입니다';assert (await page.evaluate('__layout.get().patients[0].name'))=='아주긴이름을가진가상환자입니다';checks.append('exceptionally long names retain full original/title text with one-line minimum-size ellipsis fallback')
   await menu('toggle-privacy');assert '아주긴이름을가진가상환자입니다' not in await page.locator('#board').inner_html();checks.append('one-line titles and chart tooltip honor patient identity masking')
   # All supported font sizes retain fitted grid. User can explicitly choose a two-column layout.
   await page.evaluate('__layout.load(__layout.fixture())')
   for scale in ['1.15','1.3','1.5','1.75','2']:
    await page.locator('#textScale').select_option(scale);await page.wait_for_timeout(100);await no_overflow();await no_overlap();await single_lines()
   checks.append('115–200 percent text settings do not introduce page/board horizontal overflow or broken label lines')
   await page.locator('#boardColumns').select_option('2');await page.wait_for_timeout(100);assert len(set(round(x['x']) for x in await rects()))==2;checks.append('two-column choice retained for enlarged text')
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100);await no_overflow();await single_lines();assert len(set(round(x['x']) for x in await rects()))==1
   await page.screenshot(path=str(R/'docs/mobile-v13.png'),full_page=False);checks.append('390px phone viewport uses one column with large text and no horizontal overflow')
   await page.set_viewport_size({'width':1440,'height':900});await page.locator('[data-action="reset-display"]').click();await expect(page.locator('#boardColumns')).to_have_value('4');await expect(page.locator('#textScale')).to_have_value('1');assert len((await page.evaluate('__layout.get()'))['sessions'])==32;checks.append('basic-screen button resets only four-column/font preferences, preserving all 32 treatments')
   # Drag reordering retains independent deadlines.
   await page.locator('#roomMode').click();before=await page.evaluate('__layout.get().sessions.map(t=>({id:t.id,deadline:t.deadlineAt,status:t.status}))')
   a=await page.locator('[data-bed="bed-1"] [data-drag]').bounding_box();b=await page.locator('[data-bed="bed-2"]').bounding_box()
   await page.mouse.move(a['x']+8,a['y']+9);await page.mouse.down();await page.mouse.move(b['x']+b['width']/2,b['y']+25,steps=6);await page.mouse.up()
   await page.wait_for_function("document.querySelector('#board .bed-card').dataset.bed==='bed-2'");assert await page.evaluate('__layout.get().sessions.map(t=>({id:t.id,deadline:t.deadlineAt,status:t.status}))')==before;await no_overlap();checks.append('snapped drag insertion preserves patient IDs and all exact timer deadlines')
   await page.locator('[data-drag="bed-1"]').focus();await page.keyboard.press('Home');await page.wait_for_function("document.querySelector('#board .bed-card').dataset.bed==='bed-1'");checks.append('keyboard drag ordering remains functional')
   await page.locator('#gridMode').click()
   # Bedside discharge: target must NOT depend on selected bed (initially bed 1).
   await page.evaluate('__layout.load(__layout.emptyFixture())');await page.wait_for_timeout(100)
   assert await page.evaluate('__layout.selected()')=='bed-1';await expect(page.locator('#board .discharge-bed')).to_have_count(2)
   await page.locator('[data-bed="bed-2"] .discharge-bed').click(no_wait_after=True);assert '2번' in await page.locator('#modalTitle').inner_text();assert '0002' in await page.locator('.discharge-identity').inner_text();await expect(page.locator('#dischargeReason')).to_have_attribute('required','');checks.append('bedside discharge uses clicked bed and shows correct patient/chart regardless of selected drawer')
   await page.locator('#dischargeForm .discharge-cancel').click();assert (await page.evaluate('__layout.get().beds[1].visitId'));checks.append('cancel leaves patient and treatment state unchanged')
   await page.locator('[data-bed="bed-2"] .discharge-bed').click(no_wait_after=True);await page.locator('#dischargeForm input[type="checkbox"]').check();await page.locator('#dischargeForm button[type="submit"]').click();assert await page.locator('#modal').is_visible();assert (await page.evaluate('__layout.get().beds[1].visitId'));checks.append('ready treatment cannot be skipped without non-performed reason')
   await page.locator('#dischargeReason').fill('시험 당일 치료 지시 변경');await page.locator('#dischargeForm button[type="submit"]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await page.evaluate('__layout.get()');assert s['beds'][1]['visitId'] is None and s['beds'][1]['readiness']=='cleaning' and s['beds'][0]['visitId'];assert s['sessions'][0]['skipReason']=='시험 당일 치료 지시 변경';assert len(s['patients'])==2 and len(s['visits'])==2
   await expect(page.locator('[data-bed="bed-2"] [data-action="ready-bed"]')).to_be_visible();checks.append('confirmed discharge preserves daily history, changes only target bed to cleanup, removes its discharge button')
   await page.locator('[data-bed="bed-2"] [data-action="ready-bed"]').click();await page.wait_for_function('__layout.get().beds[1].readiness==="ready"');checks.append('separate cleanup confirmation enables next patient registration')
   # Active and completed-unacknowledged blocks, then happy path acknowledgement/discharge.
   await page.evaluate("""async()=>{let s=__layout.emptyFixture();s=__layout.C.reduce(s,{type:'START',sessionId:s.sessions[0].id},Date.now());await __layout.load(s);} """)
   await page.locator('[data-bed="bed-2"] .discharge-bed').click(no_wait_after=True);await expect(page.locator('#dischargeForm button[type="submit"]')).to_be_disabled();checks.append('running treatment blocks bedside discharge')
   await page.screenshot(path=str(R/'docs/discharge-block-v121.png'),full_page=False)
   await page.locator('[data-action="discharge-review"]').click();await expect(page.locator('#detailPanel')).to_be_visible();assert '2번' in await page.locator('#detailPanel h2').inner_text();await page.locator('#detailPanel [data-action="close-panel"]').click();checks.append('blocked discharge has direct link to correct bed treatment controls')
   await page.evaluate("""async()=>{let s=__layout.get();s=__layout.C.reduce(s,{type:'TICK'},Date.now()+61000);await __layout.load(s);} """)
   if await page.locator('#alarmModal').is_visible():await page.locator('#alarmModal [data-action="hide-alarm"]').click()
   await page.locator('[data-bed="bed-2"] .discharge-bed').click(no_wait_after=True);await expect(page.locator('#dischargeForm button[type="submit"]')).to_be_disabled();checks.append('time elapsed without explicit alarm acknowledgement still blocks discharge')
   await close();await page.evaluate("""async()=>{let s=__layout.get();for(const a of s.alerts)s=__layout.C.reduce(s,{type:'ACK',alertId:a.id},Date.now()+62000);await __layout.load(s);} """)
   await page.locator('[data-bed="bed-2"] .discharge-bed').click(no_wait_after=True);await expect(page.locator('#dischargeForm button[type="submit"]')).to_be_enabled();await expect(page.locator('#dischargeReason')).not_to_have_attribute('required','');await page.locator('#dischargeForm input[type="checkbox"]').check();await page.locator('#dischargeForm button[type="submit"]').click();await expect(page.locator('#modal')).not_to_be_visible();assert (await page.evaluate('__layout.get().sessions[0].status'))=='completed';checks.append('completed acknowledged treatment can discharge without rewriting its completed record')
   # A concurrently modified patient is guarded by the modal snapshot revision.
   await page.evaluate('__layout.load(__layout.emptyFixture())');await page.locator('[data-bed="bed-1"] .discharge-bed').click(no_wait_after=True);await page.locator('#dischargeForm input[type="checkbox"]').check();await page.evaluate("__layout.dispatch({type:'ADD_BED'})");await page.locator('#dischargeForm button[type="submit"]').click();assert await page.evaluate('!!__layout.get().beds[0].visitId');await expect(page.locator('#modal')).to_be_visible();checks.append('concurrent revision change rejects stale discharge rather than silently changing a patient')
   await close();await page.evaluate('__layout.load(__layout.fixture())');await menu('large-view');await expect(page.locator('#largeViewExit')).to_be_visible();await page.locator('#largeViewExit').click();await expect(page.locator('#largeViewExit')).not_to_be_visible();checks.append('large-view mode has a visible direct exit independent of settings menu')
   # Full regression scopes unchanged: summary view, alarm UI and patient record.
   await menu('alarm-settings');await expect(page.locator('.sound-option')).to_have_count(8);await close();checks.append('all eight existing alarm sound choices remain available')
   await page.locator('.display-toolbar [data-action="report"]').click();await expect(page.locator('#reportView')).to_have_value('journal');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(8);await page.locator('#reportView').select_option('summary');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(8);await page.locator('#reportView').select_option('detail');await expect(page.locator('#fullReportTable tbody tr')).to_have_count(32);await close();checks.append('daily summary still has one row per patient; all individual therapy records remain selectable')
   await page.screenshot(path=str(R/'docs/regression-state-v121.png'),full_page=False)
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(R/'docs/ui-v13-core-failure.png'),full_page=True);raise
  finally:
   (R/'docs/ui-v13-core-results.json').write_text(json.dumps({'scope':'Chromium DOM with explicit storage fixtures, not OS or native browser persistence','passed':len(checks),'checks':checks,'geometry':geometry,'jsErrors':errors},ensure_ascii=False,indent=2))
   await browser.close()
 print(json.dumps({'passed':len(checks),'jsErrors':errors},ensure_ascii=False))
asyncio.run(main())
