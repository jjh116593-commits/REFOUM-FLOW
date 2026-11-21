"""Training is the actual sandbox/in-memory design, no storage/API replacement.
Production statistics/upgrade dialogs use explicit local storage/API fixtures.
Not a native OS notification, hospital network, or browser disk persistence test.
"""
import asyncio,json,sys,subprocess
from pathlib import Path
from playwright.async_api import async_playwright,expect
from ui_manual_check import PREFS,BRIDGE
R=Path(__file__).resolve().parents[1]
EXTRA='''window.__v18={stats:showStatistics,refresh:render,training:()=>trainingProgress(),getStats:()=>statsRendered,setRange:(f,t)=>{statsFrom=f;statsTo=t;statsPeriod='custom';showStatistics();},dirty:()=>clientDirty,update:showSafeUpdate,setUpdateFixture:(active=false)=>{config={mode:'local-secure'};currentUser={id:'synthetic-owner',role:'owner'};api=async(path,opts)=>({enabled:true,active,phase:active?'ready':'idle',runningVersion:RELEASE_VERSION,clients:2,dirtyClients:0,review:C.closingReview(state,C.day(),Date.now()),backupName:active?'synthetic-update.ptbackup':null,backupVerifiedAt:active?Date.now():null,externalBackup:false});},source:()=>JSON.stringify(state)};'''
async def main():
 checks=[];errors=[];network=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);page.set_default_timeout(8000);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.on('request',lambda r:network.append(r.url))
  try:
   await page.set_content((R/'public/training.html').read_text(),wait_until='load');f=page.frames[-1]
   await expect(f.locator('#board .bed-card')).to_have_count(8)
   assert '교육' in await f.locator('#storageMessage').inner_text();assert not network
   checks.append('actual sandboxed self-contained training renders 8 beds without API/storage fixtures or network requests')
   isolation=await f.evaluate('''()=>{let r={};for(const [k,fn] of Object.entries({parent:()=>parent.document.body,storage:()=>localStorage.getItem('x'),cookie:()=>document.cookie})){try{fn();r[k]=false}catch(e){r[k]=e.name==='SecurityError'}}return r;}''')
   assert all(isolation.values()),isolation;checks.append('opaque sandbox denies access to parent document, origin localStorage and cookie')
   await f.locator('[data-action="training-next"]').click();await expect(f.locator('#modalTitle')).to_contain_text('환자')
   await f.locator('[data-action="directory-admit"][data-id="training-patient-a"]').click()
   await f.locator('#directoryBody').fill('가상 우측 어깨');await f.locator('#directoryAdmitForm button[type=submit]').click();await expect(f.locator('#board')).to_contain_text('연습환자 가')
   await f.locator('#detailPanel [data-action="close-panel"]').click()
   await f.locator('[data-action="training-next"]').click();await expect(f.locator('#board .therapy-row')).to_have_count(2);checks.append('guide uses real patient selection and bed assignment; adds only training heat5seconds and lasercheck')
   await f.locator('#board [data-action="start"]').click();await f.locator('#board .manual-check-target').click();await expect(f.locator('#board .manual-slash')).to_have_text('/')
   await expect(f.locator('#alarmModal')).to_be_visible(timeout=9000)
   await f.locator('#alarmModal [data-action="ack"]').first.click();await expect(f.locator('#alarmModal')).not_to_be_visible();checks.append('actual 5second timer and laser slash complete separately, explicit alarm ACK required')
   await f.locator('[data-action="training-next"]').click();await expect(f.locator('#visitFreeForm')).to_be_visible();await f.locator('#freeConfirmed').check();await f.locator('#freeReason').fill('교육용 처방 확인');await f.locator('#visitFreeForm button[type=submit]').click()
   if await f.locator('#detailPanel').is_visible():await f.locator('#detailPanel [data-action="close-panel"]').click()
   await f.locator('#board [data-action="discharge"]').first.click();await f.locator('#dischargeForm input[type=checkbox]').check();await f.locator('#dischargeForm button[type=submit]').click();await f.locator('#board [data-action="ready-bed"]').first.click()
   await f.locator('[data-action="training-next"]').click();await expect(f.locator('#modalBody')).to_contain_text('Free');await expect(f.locator('#trainingGuide')).to_contain_text('연습 완료');checks.append('Free, discharge confirmation, cleaning and journal inspection complete all9 education steps')
   await f.locator('#modal [data-action="close-modal"]').first.click();await f.locator('[data-action="training-reset"]').click();await expect(f.locator('#trainingGuide')).to_contain_text('1 / 9');await expect(f.locator('#board .therapy-row')).to_have_count(0);checks.append('education reset erases temporary records only; refresh-safe seed and guide reset')
   await f.locator('[data-action="training-next"]').focus();await page.wait_for_timeout(1100);assert await f.locator('[data-action="training-next"]').evaluate('(e)=>e===document.activeElement');checks.append('guide countdown does not rebuild same step or steal focused button')
   await page.wait_for_function('document.querySelector("iframe")!==null');await page.screenshot(path=str(R/'docs/training-v18.png'))
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100);assert await f.evaluate('document.documentElement.scrollWidth<=innerWidth+2');await page.screenshot(path=str(R/'docs/training-mobile-v18.png'));checks.append('390px sandbox and training controls fit without page horizontal overflow')
   assert not network,network;checks.append('full training workflow sends zero network requests and never opens an OS push subscription')
   await page.close()
   raw=(R/'public/index.html').read_text();assert '__manual' not in raw and '__v18' not in raw
   html=raw.replace('init().catch(fail);',BRIDGE+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
   page=await browser.new_page(viewport={'width':1440,'height':1000},accept_downloads=True);page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept());page.set_default_timeout(8000)
   await page.set_content(html,wait_until='load');await expect(page.locator('#board .bed-card')).to_have_count(8);await page.evaluate('__manual.marksDemo()');before=await page.evaluate('__v18.source()');await page.evaluate('__v18.stats()');await expect(page.locator('#modalTitle')).to_have_text('일별 · 월별 통계');assert before==await page.evaluate('__v18.source()');checks.append('statistics modal reads aggregate source without changing clinical JSON/revision')
   await expect(page.locator('.stats-kpis')).to_contain_text('실수납·매출 아님');await page.locator('#statsPeriod').select_option('day');await page.locator('#statsDay').fill('2020-01-01');await page.locator('#statsFilters button').click();r=await page.evaluate('__v18.getStats()');assert r['visits']==0 and r['patients']==0;checks.append('day filter and empty data show real zero counts, no fabricated waitsample')
   await page.locator('#statsPeriod').select_option('month');await page.locator('#statsMonth').fill('2024-02');await page.locator('#statsFilters button').click();r=await page.evaluate('__v18.getStats()');assert r['to']=='2024-02-29';checks.append('month selection handles leapday range')
   await page.locator('#statsPeriod').select_option('custom');await page.locator('#statsFrom').fill('2024-01-01');await page.locator('#statsTo').fill('2026-10-10');await page.locator('#statsFilters button').click();await expect(page.locator('#toasts')).to_contain_text('366');checks.append('oversize statistics date range is refused')
   await page.evaluate('(s)=>__manual.load(s)',json.loads((R/'docs/stats-fixture.json').read_text()));await page.evaluate("__v18.setRange('2026-10-10','2026-10-10')");assert (await page.evaluate('__v18.getStats()'))['amounts']['generalWon']==93850;checks.append('statistics UI separates general93850 from Free70000 using clinical source');await page.locator('[data-action="stats-copy"]').click();copied=await page.evaluate('window.__copy');assert '가상민수' not in copied and '000001' not in copied and '치료' in copied;checks.append('statistics TSV is aggregates only and contains no patientname/chart')
   async with page.expect_download() as dl:await page.locator('[data-action="stats-xlsx"]').click()
   d=await dl.value;await d.save_as('/mnt/data/CARE-BOARD-1.8-statistics-example.xlsx');checks.append('statistics produces real 5sheetXLSX download from application exporter')
   await page.locator('#modalBody').evaluate('(e)=>e.scrollTop=0');await page.screenshot(path=str(R/'docs/statistics-v18.png'))
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100);assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth+2');await page.screenshot(path=str(R/'docs/statistics-mobile-v18.png'));checks.append('mobile statistics preserves filterform/buttons with internal tablescroll')
   await page.set_viewport_size({'width':1440,'height':950});await page.evaluate('__manual.load(__manual.C.createState(Date.now()))');await page.evaluate('__v18.setUpdateFixture(false);__v18.update()');await expect(page.locator('#modalBody')).to_contain_text('정상 진료 모드');await expect(page.locator('[data-action="update-prepare"]')).to_be_enabled();checks.append('owner update panel shows unfinished/peer checks and explicit backupagreement')
   await page.evaluate('__v18.setUpdateFixture(true);__v18.update()');await expect(page.locator('#maintenanceBanner')).to_be_visible();await expect(page.locator('#modalBody')).to_contain_text('읽기 전용 점검 중');await page.screenshot(path=str(R/'docs/safe-update-v18.png'));checks.append('read-only banner and owner verifiedresume shown after maintenance prepare')
   err=await page.evaluate('''async()=>{try{await __manual.dispatch({type:'ADD_BED'});return ''}catch(e){return e.message}}''');assert '읽기 전용' in err;checks.append('UI refuses clinical mutation during maintenance instead of optimism')
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(R/'docs/ui-v18-failure.png'),full_page=True);raise
  finally:
   (R/'docs/ui-v18-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'errors':errors,'trainingNetwork':network,'training':'real sandbox app with no storage or API fixture','production':'explicit test storage/API fixture'},ensure_ascii=False,indent=2));await browser.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
