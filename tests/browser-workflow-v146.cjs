'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.argv[2]);
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'rf146-'));
 const A=require('../server/local-auth.cjs'),C=require('../src/core.js'),password='Synthetic146-Only!',version=require('../package.json').version;
 fs.mkdirSync(out,{recursive:true});let proc,browser;
 try{
  const vault=await A.createVault(dir,'owner',password),at=Date.now(),day=n=>C.day(at+n*86400000);
  let board=C.createState(at,false);
  for(const chart of ['14601','14602'])board=C.reduce(board,{type:'QUEUE_ADD',chart,name:'연습환자'+chart,body:'허리'},at,'owner');
  const booking=(id,date,time,status)=>({id,date,time,status,chart:id,name:'가상예약'+id,therapy:'도수치료',body:'',note:'',source:'manual',createdAt:at,updatedAt:at});
  board.appointments=[booking('14611',day(5),'17:00','scheduled'),booking('14612',day(2),'16:00','cancelled')];C.validate(board);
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
  for(const p of [a,b]){p.on('pageerror',e=>errors.push(e.message));await p.goto(origin);await p.waitForFunction(()=>booted&&Boolean(currentUser));}
  const target=await a.evaluate(()=>state.beds.find(b=>!b.visitId&&(b.readiness||'ready')==='ready').id);
  for(const [p,row] of [[a,first],[b,second]])await p.evaluate(({id,target})=>showFlowAdmission(id,target),{id:row.id,target});
  const form=b.locator('#flowAdmitForm');
  await form.locator('[data-therapy-search]').fill('저레');await form.locator('input[value="laser"]').check();
  await form.locator('input[name=note]').fill('작성하던 가상 메모');await form.locator('input[name=body]').fill('오른쪽 어깨');
  await a.evaluate(({target,id})=>{const q=state.queue.find(q=>q.id===id);return dispatch({type:'ADMIT',expectedRevision:state.revision,queueId:id,bedId:target,chart:q.chart,name:q.name,body:'허리'});},{target,id:first.id});
  await form.locator('input[type=checkbox][required]').check();await form.getByRole('button',{name:'배정 · 선택 치료 등록'}).click();
  await form.getByRole('status').filter({hasText:'작성한 내용을 유지했습니다'}).waitFor();
  assert.equal(await form.locator('input[name=note]').inputValue(),'작성하던 가상 메모');assert.equal(await form.locator('input[name=body]').inputValue(),'오른쪽 어깨');assert(await form.locator('input[value="laser"]').isChecked());
  assert.equal(await form.locator('select[name=bedId]').inputValue(),'');await b.screenshot({path:path.join(out,'admission-conflict.png')});
  await a.evaluate(()=>showCalendarWaitForm('14611'));await a.locator('#calendarWaitForm [name=from]').fill(day(2));await a.getByRole('button',{name:'예약대기 저장'}).click();
  await a.locator('[data-action="calendar-wait-slot"]').filter({hasText:day(2)}).click();await a.getByRole('button',{name:'연락 시작'}).click();await a.getByRole('button',{name:'통화 완료 · 이동 확인'}).waitFor();await a.screenshot({path:path.join(out,'booking-wait.png')});
  a.once('dialog',d=>d.accept());await a.getByRole('button',{name:'통화 완료 · 이동 확인'}).click();
  await a.waitForFunction(date=>state.appointments.find(a=>a.id==='14611').date===date,day(2));
  await a.evaluate(date=>{calendarMode='day';showAppointments(date);},day(2));
  await a.locator('[data-calendar-drag="14611"]').dragTo(a.locator('[data-calendar-time="16:20"]'));
  await a.getByRole('button',{name:'이 시간으로 이동'}).click();
  await a.waitForFunction(()=>state.appointments.find(a=>a.id==='14611').time==='16:20');
  assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({passed:true,checks:['bed conflict with two sessions and draft preservation','Korean treatment alias','booking wait to existing appointment','calendar drag move']},null,2));
 }finally{if(browser)await browser.close();if(proc&&proc.exitCode===null)await new Promise(r=>{proc.once('exit',r);proc.kill();});fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
