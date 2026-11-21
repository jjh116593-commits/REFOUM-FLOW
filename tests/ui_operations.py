"""Additional Chromium DOM regression tests. Storage/API fixtures are explicit
substitutes; no claim of real browser persistence or real speaker output."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
PREFS='''const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});'''
BRIDGE='''window.__audit={
 get:()=>C.copy(state),showReadiness,api,
 expire:()=>{config.mode='local-secure';clearSessionView();showLogin();},
 authenticate:()=>{config.mode='local-secure';currentUser={id:'synthetic-owner',role:'owner'};closeModal();applyState(C.createState(Date.now(),true));},
 local:()=>{config.mode='local';currentUser=null;closeModal();applyState(C.createState(Date.now(),true));},
 emptyWithCleaning:()=>{const s=C.createState();s.beds[0].readiness='cleaning';s.beds[1].readiness='maintenance';applyState(s);},
 apply:applyState,action,readAcceptance,resetReadiness:()=>{readinessDraft=null;localStorage.removeItem(readinessKey);}
};'''
async def main():
 html=(ROOT/'public/index.html').read_text().replace('init().catch(fail);',BRIDGE+'\ninit().catch(fail);')
 html=html.replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await b.new_page(viewport={'width':1600,'height':1050},accept_downloads=True);page.set_default_timeout(5000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8)
   await page.evaluate('window.__audit.emptyWithCleaning()')
   text=' '.join((await page.locator('#kpis').inner_text()).split());assert '사용 가능 6' in text and '정리/점검 2' in text,text
   checks.append('available bed count excludes cleaning and maintenance beds')
   await page.evaluate('window.__audit.local()');await page.locator('[data-bed="bed-1"] .bed-number').click()
   await page.locator('#bodyInput').fill('노출금지 입력 중 치료부위');await page.locator('#bodyInput').focus()
   await page.evaluate('window.__audit.expire()')
   assert not await page.locator('#bodyInput').count()
   assert not await page.evaluate("[...document.querySelectorAll('input,textarea')].some(x=>x.value.includes('노출금지'))")
   assert len((await page.evaluate('__audit.get()'))['patients'])==0
   assert '김민수' not in await page.locator('body').inner_text()
   checks.append('session expiry forcibly clears focused patient fields, cached board, and dialogs')
   await page.keyboard.press('Escape');await expect(page.locator('#modal')).to_be_visible()
   await expect(page.locator('#modal [data-action="close-modal"]')).not_to_be_visible()
   await page.evaluate("__audit.action('history',{dataset:{}})");assert await page.locator('#loginForm').count()==1
   checks.append('unauthenticated login dialog cannot be dismissed by Escape or menu actions')
   await page.evaluate('''() => {__audit.authenticate();window._origFetch=window.fetch;const old=__audit.get();window.fetch=()=>new Promise(resolve=>window._releaseFetch=resolve);window._staleDone=false;window._staleApplied=false;__audit.api('/api/state').then(r=>{window._staleApplied=true;__audit.apply(r.state)}).catch(e=>{window._staleDone=!!e.staleSession});__audit.expire();window._releaseFetch(new Response(JSON.stringify({state:old,serverTime:Date.now()}),{status:200,headers:{'Content-Type':'application/json'}}));}''')
   await page.wait_for_function('window._staleDone===true');assert not await page.evaluate('window._staleApplied');assert len((await page.evaluate('__audit.get()'))['patients'])==0
   await page.evaluate('() => {window.fetch=window._origFetch;}')
   checks.append('a late successful state response cannot repopulate data after session invalidation')
   await page.evaluate('''() => {__audit.authenticate();window._origFetch=window.fetch;window.fetch=()=>Promise.reject(new Error('offline test'));return __audit.action('logout',{dataset:{}}).then(()=>{window.fetch=window._origFetch});}''')
   await expect(page.locator('#loginForm')).to_be_visible();assert len((await page.evaluate('__audit.get()'))['patients'])==0
   assert '서버 로그아웃은 확인되지' in await page.locator('#toasts').inner_text()
   checks.append('offline logout clears the local view but explicitly does not claim remote revocation')
   await page.evaluate('window.__audit.local(); window.__audit.showReadiness()');await expect(page.locator('#readinessForm')).to_be_visible()
   assert await page.locator('#readinessForm input:checked').count()==0
   await page.locator('#readinessScope').select_option('multi')
   for key in ['workflow','speaker','restart','backup','power','approval']:await page.locator('#ready-'+key).check()
   async with page.expect_download() as dl:await page.locator('#readinessForm button[type=submit]').click()
   f=await dl.value;dest=ROOT/'docs/readiness-fixture-result.json';await f.save_as(str(dest));report=json.loads(dest.read_text())
   assert report['confirmed']==6 and report['required']==7 and report['manual']['checks']['second-device']==False
   assert '김민수' not in dest.read_text();assert any(not x['ok'] for x in report['automatic'])
   checks.append('partial readiness report retains unverified second-PC status and excludes patient identities')
   await page.locator('#modal [data-action="close-modal"]').click();await page.evaluate('window.__audit.showReadiness()')
   assert '6/7개 직접 확인' in await page.locator('#modalBody').inner_text()
   checks.append('same-device readiness history is shown without changing incomplete checks into completed tests')
   await page.evaluate('__audit.resetReadiness();__audit.showReadiness()');await page.screenshot(path=str(ROOT/'docs/operations-v101.png'))
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(150)
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth+2')
   await page.screenshot(path=str(ROOT/'docs/operations-mobile-v101.png'))
   checks.append('readiness screen fits a 390px mobile viewport')
   assert not errors,errors
  except Exception:
   await page.screenshot(path=str(ROOT/'docs/ui-operations-failure.png'),full_page=True);raise
  finally:
   (ROOT/'docs/ui-operations-results.json').write_text(json.dumps({'scope':'Chromium DOM with test storage/API fixtures; not native persistence or audio','passed':len(checks),'checks':checks,'jsErrors':errors},ensure_ascii=False,indent=2))
   await b.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
asyncio.run(main())
