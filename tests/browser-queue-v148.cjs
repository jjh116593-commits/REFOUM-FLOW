'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]);
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf147-'));
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),password='Synthetic146-Only!',version=require('../package.json').version;
 fs.mkdirSync(out,{recursive:true});let proc,browser;
 try{
  const vault=await A.createVault(dir,'owner',password),at=Date.now(),day=n=>C.day(at+n*86400000);
  let board=C.createState(at,false);
  board.patients=[
   {id:'p1',chart:'00101',name:'가상환자 가',createdAt:at},
   {id:'p2',chart:'00102',name:'가상동명이인',createdAt:at},
   {id:'p3',chart:'00103',name:'가상동명이인',createdAt:at}
  ];
  const therapyIds=board.therapies.filter(t=>t.active).slice(0,3).map(t=>t.id);
  board=C.reduce(board,{type:'SAVE_TEMPLATE',name:'가상 기본 치료',items:therapyIds.slice(0,2).map(therapyId=>({therapyId}))},at,'owner');
  board=C.reduce(board,{type:'SET_EQUIPMENT_COUNTS',counts:{deep:2,laser:0,ion:0},expectedRevision:board.revision},at,'owner');
  C.validate(board);
  fs.writeFileSync(path.join(dir,'board.enc'),JSON.stringify(A.seal(board,vault.key)));
  const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
  const origin='http://127.0.0.1:'+port;
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:'ignore'});
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/config')).ok)break;}catch{}await new Promise(r=>setTimeout(r,40));}
  browser=await chromium.launch({headless:true,executablePath:process.env.REFOUM_CHROMIUM,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  assert.equal((await context.request.post(origin+'/api/auth/login',{headers:{Origin:origin,'X-Care-Version':version},data:{email:'owner',password}})).status(),200);
  const a=await context.newPage(),errors=[];
  for(const page of [a]){page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');await page.locator('#board [data-bed]').first().waitFor();}
  const action=(page,action,fields={})=>page.evaluate(({action,fields})=>{const button=document.createElement('button');Object.assign(button.dataset,{action,...fields});document.body.append(button);button.click();button.remove();},{action,fields});
  const getState=async()=>{const r=await context.request.get(origin+'/api/state');assert.equal(r.status(),200);return (await r.json()).state;};
  await a.evaluate(()=>{const prefs=JSON.parse(localStorage.getItem('pt-board-work-v3')||'{}');prefs.privacy=false;localStorage.setItem('pt-board-work-v3',JSON.stringify(prefs));});
  await a.reload();await a.locator('#board [data-bed]').first().waitFor();
  await action(a,'batch-queue');
  const input=a.locator('#batchQueueText');
  await input.fill('  가상환자 가\n가상동명이인\n가상신규\n00110\t가상환자 라');
  await a.getByRole('button',{name:'등록 전 검토'}).click();
  const preview=a.locator('#batchQueuePreview');
  await preview.getByText('동명이인 선택 필요').waitFor();
  await preview.getByText('차트번호 입력 필요').waitFor();
  await a.locator('#modal').screenshot({path:path.join(out,'batch-queue.png')});
  const requestIds=[];
  await a.route('**/api/command',async route=>{
   const request=route.request().postDataJSON();
   if(request.command.type!=='QUEUE_ADD_BATCH')return route.continue();
   requestIds.push(request.requestId);
   const response=await route.fetch();
   if(requestIds.length<=2)return route.abort();
   await route.fulfill({response});
  });
  await preview.getByRole('button',{name:'등록 가능 2명 등록'}).click();
  await preview.getByRole('button',{name:'같은 요청으로 저장 결과 확인'}).click();
  assert.equal(requestIds.length,3);assert.equal(new Set(requestIds).size,1);
  await preview.getByText('등록 완료',{exact:true}).first().waitFor();
  await a.unrouteAll({behavior:'wait'});
  assert.equal(await input.inputValue(),'  가상환자 가\n가상동명이인\n가상신규\n00110\t가상환자 라');
  await preview.getByRole('combobox',{name:'2행 동명이인 차트번호'}).selectOption({label:'00103'});
  await preview.getByRole('textbox',{name:'3행 차트번호'}).fill('00007');
  await preview.getByRole('button',{name:'확인',exact:true}).click();
  await preview.getByRole('button',{name:'등록 가능 2명 등록'}).click();
  await a.locator('#queueForm').waitFor();
  const initial=await getState();
  assert.deepEqual(initial.queue.map(q=>q.chart),['00101','00110','00103','00007']);
  const kit=a.locator('#queueForm');
  await kit.locator('#queueChart').fill('00105');await kit.locator('#queueName').fill('가상프리셋');
  await kit.locator('#receptionTherapies input[value="'+therapyIds[2]+'"]').check();
  await kit.getByRole('button',{name:'가상 기본 치료'}).click();
  await kit.locator('#receptionTherapies input[value="'+therapyIds[1]+'"]').uncheck();
  assert(await kit.locator('#receptionTherapies input[value="'+therapyIds[2]+'"]').isChecked());
  assert(await kit.locator('#receptionTherapies input[value="'+therapyIds[0]+'"]').isChecked());
  await kit.locator('button[type=submit]').click();
  for(let i=0;i<30&&!(await getState()).queue.some(q=>q.chart==='00105');i++)await new Promise(r=>setTimeout(r,100));
  const next=await getState(),q=next.queue.find(q=>q.chart==='00105');
  assert.deepEqual(new Set(q.plannedTherapies),new Set([therapyIds[0],therapyIds[2]]));assert.equal(next.sessions.length,0);
  await a.locator('#modal [data-action=assign-queue][data-id="'+q.id+'"]').click();
  assert(await a.locator('#flowAdmitForm input[value="'+therapyIds[0]+'"]').isChecked());
  assert(await a.locator('#flowAdmitForm input[value="'+therapyIds[2]+'"]').isChecked());
  await a.keyboard.press('Escape');
  const toggle=a.getByRole('button',{name:/치료기기 대기공간/});
  await toggle.focus();await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert(!(await a.locator('#equipmentDockDetails').isVisible()));
  await a.reload();await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  const size=await a.locator('#equipmentDock strong').evaluate(e=>getComputedStyle(e).fontSize);
  assert.equal(size,await a.locator('#sidePanelList .side-panel-toolbar>strong').evaluate(e=>getComputedStyle(e).fontSize));
  await toggle.press('Space');assert(await a.locator('#equipmentDockDetails').isVisible());
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({passed:true,checks:['mixed rows, partial registration, retained input, duplicate-name selection, leading zeros','preset adjustments persisted to admission, with no running sessions','equipment disclosure keyboard, reload and heading typography'],fixture:'synthetic',lostResponseRetry:true},null,2));
 }finally{
  if(browser)await browser.close();if(proc)proc.kill('SIGTERM');fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
