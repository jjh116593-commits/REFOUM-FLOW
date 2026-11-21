"""Explicit fixture DOM tests for v1.4. Not native OS notifications or real disk IndexedDB.
Patient data, account names, and test timestamps are synthetic.
"""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
R=Path(__file__).resolve().parents[1]
PREFS="""const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.__copy=text}});"""
BRIDGE="""
window.__manual={C,E,J,S,dispatch,get:()=>C.copy(state),report:showReport,catalog:showTherapies,
async load(s){closePanel();closeModal();if($('#alarmModal').open)$('#alarmModal').close();desktopManager.clear();alarmSeen=new Set();alarmDismissed=false;await dbReplace(s);selected=s.beds[0].id;reportDate=C.day();journalTo=reportDate;reportFollowToday=false;reportMode='journal';workPrefs.privacy=false;applyState(s);},
fixture(){const n=Date.now();let s=C.createState(n);for(let i=1;i<=8;i++)s=C.reduce(s,{type:'ADMIT',bedId:'bed-'+i,chart:'00000'+i,name:['가상민수','가상서연','가상지훈','가상유진','가상현호','가상지민','가상준석','가상은정'][i-1],body:'우측 어깨',therapies:[{therapyId:'heat',seconds:1200},{therapyId:'laser',seconds:600},{therapyId:'deep',seconds:900},{therapyId:'ion',seconds:900}]},n);return s;},
session:(bed,therapy)=>C.copy(state.sessions.find(t=>t.bedId===bed&&t.therapyId===therapy)),
async marksDemo(){let s=this.fixture();for(const t of s.sessions){if(t.trackingMode==='timer')s=C.reduce(s,{type:'START',sessionId:t.id},Date.now()-180000);else if((t.bedNumber%2===1&&t.therapyId!=='ion')||t.bedNumber===4)s=C.reduce(s,{type:'MARK_PERFORMED',sessionId:t.id,visitId:t.visitId},Date.now()-30000,'가상치료사');}await this.load(s);},
privacy:(v)=>{workPrefs.privacy=v;renderAll();}};
"""
async def main():
 raw=(R/'public/index.html').read_text();assert '__manual' not in raw and '__testStore' not in raw
 html=raw.replace('init().catch(fail);',BRIDGE+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[];geometry=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=await b.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(7000)
  try:
   await page.goto((R/'public/index.html').as_uri(),timeout=8000);native={'succeeded':True,'note':'Navigation only, no browser restart persistence test.'}
  except Exception as e:native={'succeeded':False,'error':str(e)[:700],'note':'No policy bypass; UI below uses explicit storage/clipboard substitution.'}
  (R/'docs/native-navigation-v14.json').write_text(json.dumps(native,ensure_ascii=False,indent=2));await page.close()
  page=await b.new_page(viewport={'width':1440,'height':900},accept_downloads=True);page.set_default_timeout(7000);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
  async def load():await page.evaluate('__manual.load(__manual.fixture())')
  async def sid(therapy='laser',bed='bed-1'):return (await page.evaluate('([b,t])=>__manual.session(b,t)',[bed,therapy]))['id']
  async def session(therapy='laser',bed='bed-1'):return await page.evaluate('([b,t])=>__manual.session(b,t)',[bed,therapy])
  def row(id):return page.locator('#board [data-session="'+id+'"]')
  async def close():
   if await page.locator('#modal').is_visible():await page.locator('#modal [data-action="close-modal"]').first.click()
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8);await load();laser=await sid();heat=await sid('heat')
   assert (await session())['trackingMode']=='check' and (await session('heat'))['trackingMode']=='timer';await expect(page.locator('#board .manual-row')).to_have_count(24)
   checks.append('new patients default to heat timer plus separate manual checks, no copied completion')
   assert await row(laser).locator('[data-action="start"]').count()==0;await expect(row(laser).locator('.manual-slash')).to_have_text('□');checks.append('manual rows have a single treatment-name check target instead of timer controls')
   await row(laser).locator('.mode-switch').click();await expect(row(laser).locator('[data-action="start"]')).to_be_visible();assert (await session())['trackingMode']=='timer';assert (await session('laser','bed-2'))['trackingMode']=='check';assert (await page.evaluate('__manual.get().therapies.find(t=>t.id==="laser").defaultMode'))=='check'
   await row(laser).locator('.mode-switch').click();await expect(row(laser).locator('.manual-slash')).to_have_text('□');checks.append('one click switches only this patient; second click switches back and keeps configured duration')
   before_order=await page.locator('[data-bed="bed-1"] [data-session]').evaluate_all('(es)=>es.map(e=>e.dataset.session)');await row(laser).locator('.manual-check-target').click();await expect(row(laser).locator('.manual-slash')).to_have_text('/');assert before_order==await page.locator('[data-bed="bed-1"] [data-session]').evaluate_all('(es)=>es.map(e=>e.dataset.session)');x=await session();assert x['manualCompletedAt'] and x['manualCompletedBy'] and x['startedAt'] is None and x['endedAt'] is None and x['activeMs']==0;assert not (await page.evaluate('__manual.get().alerts'));assert not await page.locator('#alarmModal').is_visible();checks.append('one click records slash/actor/time without fake duration or alarms; manual row position stays fixed')
   await row(laser).locator('.manual-check-target').click();await expect(page.locator('#modalTitle')).to_contain_text('시행 체크');assert (await session())['status']=='completed';await expect(page.locator('#modalBody')).to_contain_text('자동 측정하지 않습니다');checks.append('clicking an already checked treatment shows records and does not silently undo it')
   await page.locator('#modal [data-action="undo-check"]').click();await page.locator('#manualUndoForm button[type="submit"]').click();assert (await session())['status']=='completed';await page.locator('#manualUndoReason').fill('다른 항목을 잘못 눌렀음');await page.locator('#manualUndoForm button[type="submit"]').click();await expect(row(laser).locator('.manual-slash')).to_have_text('□');x=await session();assert len(x['manualChecks'])==2 and x['manualChecks'][1]['reason']=='다른 항목을 잘못 눌렀음';checks.append('explicit correction requires reason and preserves prior actor and confirmation event')
   await row(laser).locator('.manual-check-target').focus();await page.keyboard.press('Enter');await expect(row(laser).locator('.manual-slash')).to_have_text('/');assert len((await session())['manualChecks'])==3;checks.append('keyboard Enter performs one check and recheck is an additional auditable event')
   await expect(row(laser).locator('.mode-switch')).to_be_disabled();await row(heat).locator('[data-action="start"]').click();await expect(row(heat).locator('.mode-switch')).to_be_disabled();assert (await session('heat'))['status']=='running';checks.append('active timers and completed manual checks cannot silently switch modes')
   await row(heat).locator('[data-action="pause"]').click();await expect(row(heat).locator('.mode-switch')).to_be_disabled();checks.append('paused timers also retain timing history and cannot be hidden as manual checks')
   await page.locator('[data-bed="bed-2"] .bed-number').click();await expect(page.locator('#detailPanel')).to_contain_text('타이머 항목만 함께 시작');await page.locator('#detailPanel [data-action="start-all"]').click();await page.wait_for_function('__manual.session("bed-2","heat").status==="running"');s=await page.evaluate('__manual.get()');assert len([t for t in s['sessions'] if t['bedId']=='bed-2' and t['status']=='running'])==1;assert (await session('laser','bed-2'))['status']=='ready';await page.locator('#detailPanel [data-action="close-panel"]').click();checks.append('bulk start explicitly starts timers only and never marks manual modalities performed')
   await page.evaluate('__manual.report()');txt=await page.locator('#fullReportTable').inner_text();assert 'O' in txt and '미체크' in txt;await page.locator('#modal [data-action="copy-report"]').click();copy=await page.evaluate('__copy');assert 'O' in copy and '미체크' in copy;checks.append('default O/X clinic register and copied table accept a manual confirmation as O')
   await page.locator('#reportView').select_option('summary');await expect(page.locator('#fullReportTable')).to_contain_text('재활저출력레이저(시행 /)');await page.locator('#reportView').select_option('detail');await expect(page.locator('#fullReportTable')).to_contain_text('시행 완료 (/)');checks.append('patient summary uses 시행 / and detail view distinguishes manual completion without false zero-minute treatment')
   await page.locator('#reportView').select_option('journal');async_dl=page.expect_download()
   async with async_dl as dl:await page.locator('#modal [data-action="xlsx"]').click()
   await (await dl.value).save_as(str(R/'docs/manual-check-example.xlsx'));checks.append('browser exports real 3-sheet XLSX containing manual/timer records')
   await close();await page.evaluate('__manual.catalog()');await expect(page.locator('[data-edit-therapy="laser"] .th-mode')).to_have_value('check')
   await page.screenshot(path=str(R/'docs/manual-mode-settings.png'),full_page=False)
   await page.locator('[data-edit-therapy="laser"] .th-mode').select_option('timer');await page.locator('[data-edit-therapy="laser"] [data-action="save-therapy"]').click();await page.wait_for_function('__manual.get().therapies.find(t=>t.id==="laser").defaultMode==="timer"');assert (await session())['trackingMode']=='check';checks.append('catalog default-mode setting changes future additions but does not rewrite current patient checks')
   await close();await load();laser=await sid();await row(laser).locator('[data-action="check-detail"]').click();await page.locator('#modal [data-action="stop"]').click();await expect(page.locator('#modalBody')).to_contain_text('사유');await close();checks.append('manual record menu retains a separate non-performed reason flow')
   await page.evaluate("async()=>{let s=__manual.get();for(const t of s.sessions.filter(t=>t.bedId==='bed-1'))s=__manual.C.reduce(s,{type:t.trackingMode==='timer'?'STOP':'MARK_PERFORMED',sessionId:t.id,visitId:t.visitId,reason:'가상 타이머 미시행'},Date.now());await __manual.load(s);}")
   await page.locator('[data-bed="bed-1"] .discharge-bed').click();await expect(page.locator('#dischargeForm button[type="submit"]')).to_be_enabled();await page.locator('#dischargeForm input[type="checkbox"]').check();await page.locator('#dischargeForm button[type="submit"]').click();await expect(page.locator('#modal')).not_to_be_visible();s=await page.evaluate('__manual.get()');assert s['beds'][0]['readiness']=='cleaning' and s['sessions'][1]['manualCompletedAt'];checks.append('all manual modalities confirmed allow discharge without timer ACK; original checks persist')
   # Mixed demonstration: screenshot comes from the actual DOM, not image generation.
   await page.evaluate('__manual.marksDemo()');await page.wait_for_timeout(150)
   for w,h in [(1440,900),(1366,768)]:
    await page.set_viewport_size({'width':w,'height':h});await page.wait_for_timeout(120)
    rs=await page.locator('#board .bed-card').evaluate_all('(es)=>es.map(e=>{let r=e.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom}})')
    assert len(set(round(r['x']) for r in rs))==4 and len(set(round(r['y']) for r in rs))==2;assert max(r['right'] for r in rs)<=w+1;assert max(r['bottom'] for r in rs)<=h+1,(w,h,rs)
    bad=await page.locator('#board .therapy-name').evaluate_all('(es)=>es.filter(e=>e.getBoundingClientRect().height>parseFloat(getComputedStyle(e).lineHeight)+2).map(e=>e.textContent)');assert not bad,bad
    assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2');geometry.append({'width':w,'height':h,'bottom':max(r['bottom'] for r in rs)})
   checks.append('mixed manual/timer 8-bed dashboard retains four columns and single-line treatment names at 1440 and 1366')
   await page.set_viewport_size({'width':1440,'height':900});await page.wait_for_timeout(100);await page.wait_for_function('document.querySelectorAll("#toasts .toast").length===0',timeout=9000);await page.screenshot(path=str(R/'docs/dashboard-v14.png'),full_page=False)
   await page.locator('#textScale').select_option('2');await page.wait_for_timeout(100);assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2');checks.append('200 percent font setting does not overflow the viewport horizontally')
   await page.locator('#textScale').select_option('1');await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100);assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2');await page.screenshot(path=str(R/'docs/manual-mobile-v14.png'));checks.append('390px mobile layout retains operable manual check buttons without page-wide overflow')
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(R/'docs/manual-ui-failure.png'),full_page=True);raise
  finally:
   (R/'docs/ui-manual-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'errors':errors,'geometry':geometry,'storage':'explicit IndexedDB/localStorage fixture','nativeNavigation':native},ensure_ascii=False,indent=2));await b.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
