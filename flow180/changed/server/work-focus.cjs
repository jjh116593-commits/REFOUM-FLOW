'use strict';
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {unseal}=require('./local-auth.cjs');

// A browser on the server may connect to its own LAN address. Never authorize
// based on Host, browser hints or a proxy-supplied client address.
function directOwner(req,user){
 if(user?.role!=='owner')return false;
 if(['forwarded','x-forwarded-for','x-real-ip','via'].some(k=>req.headers[k]!=null))return false;
 const ip=s=>String(s||'').toLowerCase().replace(/^::ffff:/,'').split('%')[0];
 const peer=ip(req.socket?.remoteAddress);
 if(!peer)return false;
 if(peer==='127.0.0.1'||peer==='::1')return true;
 try{return Object.values(os.networkInterfaces()).flat().some(a=>ip(a?.address)===peer);}
 catch{return false;}
}

function validSchedule(s){
 return s===null||!!s&&Array.isArray(s.days)&&s.days.length>0&&s.days.length<=7&&
  s.days.every(n=>Number.isInteger(n)&&n>=0&&n<=6)&&s.start!==s.end&&
  [s.start,s.end].every(n=>Number.isInteger(n)&&n>=0&&n<1440);
}
function scheduled(s,at=Date.now()){
 if(!s)return false;
 const d=new Date(at+9*3600000),minute=d.getUTCHours()*60+d.getUTCMinutes(),day=d.getUTCDay();
 if(s.start<s.end)return s.days.includes(day)&&minute>=s.start&&minute<s.end;
 return minute>=s.start?s.days.includes(day):minute<s.end&&s.days.includes((day+6)%7);
}
async function openFocus(store){
 const file=path.join(store.dir,'work-focus.enc');
 // Revisions are monotone for a running server only. A restore can rewind them.
 const instance=require('node:crypto').randomUUID();
 let state={enabled:false,revision:0};
 try{
  const saved=unseal(JSON.parse(await fs.readFile(file,'utf8')),store.key);
  if(typeof saved?.enabled!=='boolean'||!Number.isSafeInteger(saved.revision)||saved.revision<1)throw Error('invalid');
  if(!validSchedule(saved.schedule??null))throw Error('invalid time');
  state={enabled:saved.enabled,revision:saved.revision,schedule:saved.schedule??null};
 }catch(e){
  if(e.code!=='ENOENT'){
   // A bad preferences file must never interrupt care, calls or ordinary chat.
   console.error('업무집중모드 설정을 읽지 못해 미니게임을 잠갔습니다.');
   state={enabled:true,revision:0,recovery:true};
  }
 }
 function snapshot(){
  const timed=scheduled(state.schedule);
  return {instance,revision:state.revision,manual:state.enabled,scheduled:timed,enabled:state.enabled||timed,...(state.recovery?{recovery:true}:{})};
 }
 function view(req,user){const canManage=directOwner(req,user);return {...snapshot(),canManage,...(canManage?{schedule:state.schedule??null}:{})};}
 function packet(){return 'event: work-focus\ndata: '+JSON.stringify(snapshot())+'\n\n';}
 // Called inside the same serialized section as chat games.
 async function change(req,user,input,error){
  if(!directOwner(req,user))throw error(403,'서버 PC의 관리 계정만 변경할 수 있습니다.');
  if((typeof input?.enabled!=='boolean'&&input?.schedule===undefined)||!Number.isSafeInteger(input.revision)||input.schedule!==undefined&&!validSchedule(input.schedule))throw error(400,'업무집중모드 설정을 확인하세요.');
  if((input.instance!==undefined&&input.instance!==instance)||input.revision!==state.revision)throw error(409,'다른 창에서 변경했습니다. 현재 상태를 확인하세요.');
  const enabled=input.schedule!==undefined?state.enabled:input.enabled;
  const schedule=input.schedule===undefined?(state.schedule??null):input.schedule&&{days:[...new Set(input.schedule.days)],start:input.schedule.start,end:input.schedule.end};
  if(enabled!==state.enabled||state.recovery||JSON.stringify(schedule)!==JSON.stringify(state.schedule??null)){
   const next={enabled,revision:state.revision+1,schedule};
   await store.atomic(file,next);
   state=next;
  }
  return view(req,user);
 }
 function requireGames(error){
  if(snapshot().enabled)throw error(423,'업무집중모드 중에는 미니게임을 사용할 수 없습니다.');
 }
 return {view,packet,change,requireGames};
}
module.exports={openFocus,directOwner,scheduled,validSchedule};
