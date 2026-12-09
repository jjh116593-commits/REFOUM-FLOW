'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net'),{spawn}=require('node:child_process'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),version=require('../package.json').version;
(async()=>{
 const vaultDir=await fs.mkdtemp(path.join(os.tmpdir(),'refoum-quick-browser-'));let proc,browser;const results={version,browser:'Chromium headless on Linux',windowsUIVerified:false,cases:[]};
 try{
  const vault=await require('../server/local-auth.cjs').createVault(vaultDir,'admin','Synthetic-Quick-Only!');
  const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));const origin='http://127.0.0.1:'+port;
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,DATA_DIR:vaultDir,LOCAL_AUTH_FILE:path.join(vaultDir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:'ignore'});
  for(let n=0;n<100;n++){try{if((await fetch(origin+'/api/config')).ok)break;}catch{}await new Promise(r=>setTimeout(r,30));}
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});const context=await browser.newContext({viewport:{width:1200,height:760},locale:'ko-KR'});
  const login=await context.request.post(origin+'/api/auth/login',{headers:{Origin:origin,'X-Care-Version':version},data:{email:'admin',password:'Synthetic-Quick-Only!'}});assert.equal(login.status(),200);
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const old=await fs.readFile(path.resolve(__dirname,'fixtures/quick-work-transport-v1935.js'),'utf8');
  await page.route('**/fix67/transport.js',route=>route.fulfill({status:200,contentType:'text/javascript; charset=utf-8',body:old}));
  await page.goto(origin+'/fix67/index.html?mode=all');await page.getByText('이 업무창은 FLOW 1.9.132 서버에서만 검증할 수 있습니다.').waitFor();
  await fs.mkdir(path.resolve(__dirname,'../reports/quick-work'),{recursive:true});await page.screenshot({path:path.resolve(__dirname,'../reports/quick-work/before.png')});results.cases.push('previous transport + current server reproduces exact 1.9.132 rejection');
  await page.unroute('**/fix67/transport.js');
  for(const [w,h] of [[1200,760],[480,720]]){
   await page.setViewportSize({width:w,height:h});await page.goto(origin+'/fix67/index.html?mode=all');
   await page.locator('.quick-green .query input').waitFor();await page.locator('.connection[data-up="true"]').waitFor();await page.waitForTimeout(350);
   assert.equal(await page.locator('.notice-window').count(),0);assert(await page.locator('.map').isVisible());
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.screenshot({path:path.resolve(__dirname,`../reports/quick-work/after-${w}.png`)});results.cases.push(`quick-work initialized, authenticated board loaded, search present, no fallback or horizontal overflow at ${w}x${h}`);
  }
  await page.goto(origin+'/fix67/index.html?view=chat');await page.getByText('실시간 채팅',{exact:true}).first().waitFor();await page.waitForTimeout(350);
  assert(await page.getByRole('tab',{name:'실시간 채팅'}).count()||await page.getByText('실시간 채팅',{exact:true}).count());results.cases.push('staff chat uses shared initialization and no version fallback');
  const concept=await context.newPage();const conceptErrors=[];concept.on('pageerror',e=>conceptErrors.push(e.message));
  await concept.setContent(await fs.readFile(path.resolve(__dirname,'../docs/FLOW_UIUX_Concept.html'),'utf8'));
  for(const [width,height] of [[1280,720],[1440,900],[1920,1080],[480,720]]){await concept.setViewportSize({width,height});assert.equal(await concept.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await concept.setViewportSize({width:1440,height:900});await concept.getByRole('button',{name:'예약',exact:true}).click();assert.equal(await concept.locator('#heading').textContent(),'오늘의 예약');await concept.getByRole('button',{name:'현장',exact:true}).click();await concept.locator('[data-person="B"]').press('Enter');assert.equal(await concept.locator('#patientName').textContent(),'가상환자 B');
  await concept.getByRole('button',{name:'직원채팅',exact:true}).click();await concept.locator('#chatDraft').fill('합성 초안');await concept.getByRole('button',{name:'웹 보기',exact:true}).click();await concept.getByRole('button',{name:'직원채팅',exact:true}).click();assert.equal(await concept.locator('#chatDraft').inputValue(),'합성 초안');await concept.locator('[data-person="A"] .check').click();assert.equal(await concept.locator('[data-person="A"] .check').textContent(),'☑ 완료');assert.deepEqual(conceptErrors,[]);await concept.close();results.cases.push('separate synthetic redesign concept: 4 viewports, navigation, keyboard selection, retained chat draft, local-only check; not production UI');
  assert.deepEqual(errors,[]);results.pageErrors=errors;results.ok=true;await fs.writeFile(path.resolve(__dirname,'../reports/quick-work/browser-results.json'),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results));
 }finally{if(browser)await browser.close();if(proc?.exitCode===null&&proc.signalCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});await fs.rm(vaultDir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
