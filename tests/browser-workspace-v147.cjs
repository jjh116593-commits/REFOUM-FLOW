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
  for(const chart of ['14601','14602'])board=C.reduce(board,{type:'QUEUE_ADD',chart,name:'연습환자'+chart,body:'허리'},at,'owner');
  const booking=(id,date,time,status)=>({id,date,time,status,chart:id,name:'가상예약'+id,therapy:'도수치료',body:'',note:'',source:'manual',createdAt:at,updatedAt:at});
  board.appointments=[booking('14611',day(-new Date(Date.parse(day(0)+'T00:00:00Z')).getUTCDay()+1),'08:20','scheduled'),booking('14612',day(2),'16:00','cancelled')];C.validate(board);
  const [first,second]=board.queue;
  fs.writeFileSync(path.join(dir,'board.enc'),JSON.stringify(A.seal(board,vault.key)));
  const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
  const origin='http://127.0.0.1:'+port;
  proc=spawn(process.execPath,['server/server.cjs'],{cwd:root,env:{...process.env,APP_MODE:'local-secure',HOST:'127.0.0.1',PORT:String(port),PUBLIC_ORIGIN:origin,DATA_DIR:dir,LOCAL_AUTH_FILE:path.join(dir,'accounts.json'),PT_DATA_KEY:vault.key.toString('base64')},stdio:'ignore'});
  for(let i=0;i<100;i++){try{if((await fetch(origin+'/api/config')).ok)break;}catch{}await new Promise(r=>setTimeout(r,40));}
  browser=await chromium.launch({headless:true,executablePath:process.env.REFOUM_CHROMIUM,args:['--no-sandbox']});
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  assert.equal((await context.request.post(origin+'/api/auth/login',{headers:{Origin:origin,'X-Care-Version':version},data:{email:'owner',password}})).status(),200);
  const a=await context.newPage(),b=await context.newPage(),errors=[];
  for(const page of [a,b]){page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/');await page.locator('#board [data-bed]').first().waitFor();}
  const action=(page,action,fields={})=>page.evaluate(({action,fields})=>{const button=document.createElement('button');Object.assign(button.dataset,{action,...fields});document.body.append(button);button.click();button.remove();},{action,fields});
  const getState=async()=>{const r=await context.request.get(origin+'/api/state');assert.equal(r.status(),200);return (await r.json()).state;};
  const quick=a.locator('[data-action="split-tools-quick"]'),chat=a.locator('[data-action="split-tools-chat"]');
  const grip=a.locator('#flowToolGrip'),main=a.locator('#flowToolMain'),side=a.locator('#flowToolsSide');
  await a.evaluate(()=>window.__splitProof=Date.now());
  const marker=await a.evaluate(()=>window.__splitProof);
  await quick.click();
  const [mainRect,sideRect]=await Promise.all([main.boundingBox(),side.boundingBox()]);
  assert(mainRect.width>=630&&mainRect.x+mainRect.width<=sideRect.x,'wide split leaves FLOW visible beside the panel');
  await a.screenshot({path:path.join(out,'split-quick.png')});
  await grip.focus();const before=Number(await grip.getAttribute('aria-valuenow'));await a.keyboard.press('ArrowLeft');
  assert.equal(Number(await grip.getAttribute('aria-valuenow')),before+16);
  const splitter=await grip.boundingBox();
  await a.mouse.move(splitter.x+6,splitter.y+80);await a.mouse.down();await a.mouse.move(splitter.x+45,splitter.y+80,{steps:4});await a.mouse.up();
  assert(Number(await grip.getAttribute('aria-valuenow'))<before+16);
  const search=a.locator('#flowQuickSearch');await search.fill('가상 검색');
  await chat.click();
  const draft=a.locator('#flowChatSide [data-chat-page="chat"] textarea[name=message]');
  await draft.fill('가상 직원 채팅 초안');
  await quick.click();assert.equal(await search.inputValue(),'가상 검색');await chat.click();assert.equal(await draft.inputValue(),'가상 직원 채팅 초안');
  assert.equal(await a.locator('#staffChatWindow').count(),1);
  await a.screenshot({path:path.join(out,'split-chat.png')});
  for(const width of [1152,960,680]){
   await a.setViewportSize({width,height:720});
   if(width<=960){await main.waitFor({state:'hidden'});assert(await side.isVisible());}
   await a.locator('#flowToolsSide [data-action="split-tools-close"]').click();
   await main.waitFor();
   await chat.click();assert.equal(await draft.inputValue(),'가상 직원 채팅 초안');
  }
  assert.equal(await a.evaluate(()=>window.__splitProof),marker);
  await a.screenshot({path:path.join(out,'split-compact.png')});
  const chatSend=a.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/api/signal/chat'));
  await draft.locator('xpath=ancestor::form').locator('button[type=submit]').click();
  const sent=await chatSend;assert.equal(sent.status(),200,await sent.text());
  await a.locator('#flowToolsSide [data-action="split-tools-close"]').click();
  await action(a,'appointments');
  await a.locator('#appointmentDate').fill(board.appointments[0].date);
  await a.locator('#appointmentDate').dispatchEvent('change');
  const calendar=a.locator('.calendar-scroll'),card=calendar.locator('[data-calendar-drag="14611"]');
  await card.waitFor();
  const original=(await getState()).appointments.find(x=>x.id==='14611');
  await card.scrollIntoViewIfNeeded();
  const edge=await calendar.evaluate(el=>{
   const r=el.getBoundingClientRect(),outer=el.closest('.modal-body').getBoundingClientRect();
   return {x:r.left+el.clientLeft+el.clientWidth-12,y:Math.min(outer.bottom,r.top+el.clientTop+el.clientHeight,innerHeight)-14,height:el.clientHeight};
  });
  assert(edge.height>100);
  const bounds=await card.boundingBox();
  await a.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);await a.mouse.down();
  await a.mouse.move(bounds.x+25,bounds.y+10,{steps:5});await a.mouse.move(edge.x,edge.y,{steps:15});await a.mouse.move(edge.x-1,edge.y-1);
  await a.waitForFunction(min=>{const cal=document.querySelector('.calendar-scroll');return cal.scrollTop>=min&&cal.scrollLeft>100&&!!cal.querySelector('.calendar-drop-target');},Math.round(edge.height*1.7),{timeout:15000});
  const candidate=await calendar.locator('.calendar-drop-target').evaluate(el=>({date:el.dataset.calendarDate,time:el.dataset.calendarTime}));
  assert.notEqual(candidate.date,original.date);assert.notEqual(candidate.time,original.time);
  assert.deepEqual((await getState()).appointments.find(x=>x.id==='14611'),original,'autoscroll must not mutate the booking');
  await a.screenshot({path:path.join(out,'calendar-autoscroll.png')});
  await a.mouse.up();
  const confirm=a.locator('#calendarMoveForm');
  await confirm.waitFor({timeout:5000});
  const shown=await confirm.locator('strong').textContent();
  assert(shown.startsWith(candidate.date));
  assert.deepEqual((await getState()).appointments.find(x=>x.id==='14611'),original,'drop must wait for confirmation');
  await confirm.getByRole('button',{name:'이 시간으로 이동'}).click();
  await a.waitForFunction(()=>!document.querySelector('#calendarMoveForm'));
  const updated=(await getState()).appointments.find(x=>x.id==='14611');
  assert.equal(shown,`${updated.date} ${updated.time}`);
  assert.notEqual(updated.time,original.time);
  const beginDrag=async()=>{
   const anchor=card.locator('.calendar-card-open');await anchor.scrollIntoViewIfNeeded();
   const box=await anchor.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   await a.mouse.move(x,y);await a.mouse.down();await a.mouse.move(x+11,y,{steps:4});
   await a.locator('.calendar-drag-source').waitFor();
  };
  await beginDrag();await a.keyboard.press('Escape');await a.mouse.up();
  await a.locator('.calendar-drag-source').waitFor({state:'hidden'});assert.equal(await confirm.count(),0);
  assert.deepEqual((await getState()).appointments.find(x=>x.id==='14611'),updated,'Escape preserves booking');
  await beginDrag();await a.mouse.move(2,2);await a.mouse.up();
  assert.equal(await confirm.count(),0);assert.deepEqual((await getState()).appointments.find(x=>x.id==='14611'),updated,'invalid drop preserves booking');
  const touch=await browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:800},storageState:await context.storageState()});
  const phone=await touch.newPage();await phone.goto(origin+'/');await phone.locator('#board [data-bed]').first().waitFor();
  await action(phone,'calendar-edit',{id:'14611'});
  const mobileEdit=phone.locator('#calendarEditForm');
  assert.equal(await mobileEdit.locator('[name=date]').inputValue(),updated.date);
  assert.equal(await mobileEdit.locator('[name=time]').inputValue(),updated.time);
  await mobileEdit.locator('[name=time]').fill('14:10');
  const mobileSave=phone.waitForResponse(r=>r.url().endsWith('/api/command')&&r.request().method()==='POST');
  await mobileEdit.getByRole('button',{name:'예약 수정 저장'}).tap();
  assert.equal((await mobileSave).status(),200);
  assert.equal((await getState()).appointments.find(x=>x.id==='14611').time,'14:10');

  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({passed:true,checks:['split layout and separate tool surface','drag and keyboard resize','chat draft preservation and actual send','compact layouts','two-axis edge autoscroll','confirmation before mutation','Escape and outside drop preserve booking','touch viewport date and time edit']},null,2));
 }finally{if(browser)await browser.close();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
