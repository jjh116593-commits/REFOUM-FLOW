"""Release UI tests with explicit storage/API fixtures. Not an OS/browser disk or speaker test."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).resolve().parents[1]
PREFS='''const prefs=new Map();Object.defineProperty(window,'localStorage',{configurable:true,value:{getItem:k=>prefs.get(k)||null,setItem:(k,v)=>prefs.set(k,String(v)),removeItem:k=>prefs.delete(k)}});'''
BRIDGE='''window.__final={C,get:()=>C.copy(state),health:showHealth,dispatch,api,expire:clearSessionView,local:()=>{config.mode='local';currentUser=null;closeModal();applyState(C.createState(Date.now(),true));},auth:()=>{config.mode='local-secure';currentUser={id:'synthetic-owner',role:'owner'};closeModal();applyState(C.createState());},showReadiness};'''
async def main():
 html=(ROOT/'public/index.html').read_text().replace('init().catch(fail);',BRIDGE+'\ninit().catch(fail);')
 html=html.replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 errors=[];checks=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await b.new_page(viewport={'width':1600,'height':1050});page.set_default_timeout(5000)
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.set_content(html,wait_until='load');await expect(page.locator('.bed-card')).to_have_count(8)
   await page.evaluate('__final.local()');await page.screenshot(path=str(ROOT/'docs/dashboard-final.png'))
   await page.evaluate('''() => {__final.auth();window.fetch=async()=>new Response(JSON.stringify({workerLastSeen:Date.now(),encrypted:true,lastBackupAt:Date.now(),externalBackup:{enabled:false,lastAt:null,error:null}}),{status:200});return __final.health();}''')
   assert '미설정 · SETUP' in await page.locator('#modalBody').inner_text()
   assert await page.locator('[data-action="external-backup-now"]').count()==0
   checks.append('unconfigured external backup is not presented as completed')
   await page.evaluate('''() => {window._backupCalls=0;window.fetch=async(url)=>{if(url==='/api/backup-now')window._backupCalls++;return new Response(JSON.stringify({workerLastSeen:Date.now(),encrypted:true,lastBackupAt:Date.now(),externalBackup:{enabled:true,lastAt:Date.now(),error:null,retain:30,intervalMinutes:15}}),{status:200});};return __final.health();}''')
   await page.locator('[data-action="external-backup-now"]').click()
   await page.wait_for_function('window._backupCalls===1');await expect(page.locator('[data-action="external-backup-now"]')).to_be_visible()
   checks.append('administrator can request external backup; success status is refreshed')
   await page.screenshot(path=str(ROOT/'docs/backup-status-final.png'))
   await page.evaluate('''async() => {__final.auth();window._writes=[];window._saved=null;window.fetch=async(url,opt)=>{if(url==='/api/command'){const body=JSON.parse(opt.body);window._writes.push(body);if(window._writes.length===1){window._saved=__final.C.reduce(__final.get(),body.command,Date.now(),'synthetic-owner');throw new TypeError('synthetic response lost');}return new Response(JSON.stringify({state:window._saved,serverTime:Date.now(),replayed:true}),{status:200});}return new Response('{}',{status:200});};await __final.dispatch({type:'ADMIT',bedId:'bed-1',chart:'RETRY-UI',name:'재전송가상'});}''')
   writes=await page.evaluate('_writes');assert len(writes)==2 and writes[0]['requestId']==writes[1]['requestId'] and writes[0]==writes[1]
   assert len((await page.evaluate('__final.get()'))['patients'])==1
   checks.append('lost response is retried once with identical durable request ID and payload')
   await page.evaluate('''async() => {window._denied=0;window.fetch=async()=>{window._denied++;return new Response(JSON.stringify({error:'test permission denied'}),{status:403});};try{await __final.dispatch({type:'ADD_BED'});}catch{};}''')
   assert await page.evaluate('_denied')==1
   checks.append('authorization errors are not retried as if they were transport failures')
   await page.evaluate('''async() => {window._release=null;window.fetch=()=>new Promise(r=>window._release=r);window._h=__final.health();__final.expire();window._release(new Response(JSON.stringify({accounts:[{username:'LEAK-NOT-ALLOWED'}]}),{status:200}));await window._h;}''')
   assert 'LEAK-NOT-ALLOWED' not in await page.locator('body').inner_text()
   checks.append('late diagnostics do not reopen a sensitive modal after logout')
   await page.evaluate('__final.local()');await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(100)
   assert not await page.evaluate('document.documentElement.scrollWidth>innerWidth+2')
   await page.screenshot(path=str(ROOT/'docs/mobile-final.png'))
   checks.append('final dashboard fits a 390px viewport')
   assert not errors,errors
  finally:
   (ROOT/'docs/ui-final-results.json').write_text(json.dumps({'scope':'Chromium DOM with explicit storage/API fixtures; not actual persistent storage or push delivery','passed':len(checks),'checks':checks,'jsErrors':errors},ensure_ascii=False,indent=2))
   await b.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
asyncio.run(main())
