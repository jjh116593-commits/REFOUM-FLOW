
(async()=>{
 assert.equal(process.platform,'win32');
 const cleanups=[],t={after:fn=>cleanups.push(fn)},f=await fixture(t),checks=[];
 let p,version,cookie;
 const record=x=>{checks.push(x);console.log('PASS '+x);};
 const controller=require(path.join(delivery,'controllers/current.cjs'));
 async function request(route,body){
  const r=await fetch(p.profile.origin+route,{method:body===undefined?'GET':'POST',headers:{Origin:p.profile.origin,'X-Care-Version':version,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  return {status:r.status,data:await r.json(),headers:r.headers};
 }
 async function login(){version=(await (await fetch(p.profile.origin+'/api/config')).json()).version;const r=await request('/api/auth/login',{email:'owner',password:f.password});assert.equal(r.status,200);cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ');}
 async function state(){return (await request('/api/state')).data.state;}
 async function command(command){const s=await state(),r=await request('/api/command',{command,revision:s.revision,requestId:crypto.randomUUID()});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.state;}
 try{
  f.invoke('Check');f.invoke('Apply');p=await start(f,controller);await login();
  let s=await command({type:'ADMIT',bedId:'bed-1',chart:'WIN144',name:'가상업무환자',body:'우측 어깨',therapies:[{therapyId:'heat',seconds:60}]});
  const patient=s.patients.find(x=>x.chart==='WIN144'),visit=s.visits.find(x=>x.patientId===patient.id),session=s.sessions.find(x=>x.visitId===visit.id);
  assert(patient&&visit&&session);record('actual installed Windows server: bed assignment and treatment record');
  s=await command({type:'START',sessionId:session.id});assert.equal(s.sessions.find(x=>x.id===session.id).status,'running');record('timer start');
  s=await command({type:'PAUSE',sessionId:session.id});assert.equal(s.sessions.find(x=>x.id===session.id).status,'paused');record('timer pause');
  s=await command({type:'START',sessionId:session.id});assert.equal(s.sessions.find(x=>x.id===session.id).status,'running');record('timer resume');
  s=await command({type:'STOP',sessionId:session.id,reason:'가상 검증 종료'});assert.equal(s.sessions.find(x=>x.id===session.id).status,'stopped');
  await command({type:'ACK_ALL'});s=await command({type:'DISCHARGE',bedId:'bed-1',reason:'가상 업무 시나리오 완료'});assert(s.visits.find(x=>x.id===visit.id).dischargedAt);assert.equal(s.beds.find(x=>x.id==='bed-1').patientId,null);record('treatment stop, end confirmation, discharge and retained history');
  s=await command({type:'QUEUE_ADD',chart:'WIN144',name:'가상업무환자'});const q=s.queue.find(x=>x.chart==='WIN144'&&x.status==='waiting');assert(q);
  s=await command({type:'QUEUE_CANCEL',queueId:q.id,reason:'가상 잘못된 호출 취소'});assert.equal(s.queue.find(x=>x.id===q.id).status,'cancelled');assert(s.patients.some(x=>x.id===patient.id));record('waiting cancellation preserves patient and prior treatment history');
  const verify=async()=>{const s=await state();assert(s.patients.some(x=>x.id===patient.id));assert(s.visits.find(x=>x.id===visit.id).dischargedAt);assert.equal(s.sessions.find(x=>x.id===session.id).status,'stopped');assert.equal(s.queue.find(x=>x.id===q.id).status,'cancelled');};
  await stop(p);p=null;p=await start(f,controller);await login();await verify();record('server restart preserves all real HTTP operations');
  await stop(p);p=null;f.invoke('Apply');f.invoke('Rollback');const before=require(path.join(process.env.REFOUM_V143_SOURCE,'flow143/controllers/current.cjs'));p=await start(f,before);await login();assert.equal(version,'1.9.142');await verify();record('rollback: original v143 repair engine142 reads preserved business records');
  await stop(p);p=null;f.invoke('Apply');p=await start(f,controller);await login();assert.equal(version,'1.9.144');await verify();record('same exact final ZIP reinstall preserves records after rollback');
  for(const [file,b]of f.preserved.filter(([file])=>!file.endsWith('board.enc')))assert.deepEqual(fs.readFileSync(file),b,file);
  const out=path.join(root,'reports/v144-business');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({passed:true,platform:process.platform,sourceCommit:'30b8608498a17e15eea25399da408850b6e1120b',packages:{flow:'bce7a728430c2a9dc1d18e6a3194867d290cf3b27e3ef1541e62e196b0911f59',staff:'c97039b64e8203b4d42065d9f73af567ca1fd5c60112f7608a9b1c05905c0b5b'},checks,runUrl:'https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/'+process.env.GITHUB_RUN_ID},null,2));
 }finally{await stop(p);for(const fn of cleanups.reverse())await fn();}
})().catch(e=>{console.error(e);process.exitCode=1;});
