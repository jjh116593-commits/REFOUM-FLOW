'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
class StaffInbox{
 constructor(store){this.store=store;this.file=path.join(store.dir||'.','messages.enc');}
 async read(){try{const data=unseal(JSON.parse(await fs.readFile(this.file,'utf8')),this.store.key);if(!Array.isArray(data.messages))throw Error('메시지 형식 오류');return data;}catch(e){if(e.code==='ENOENT')return {messages:[]};throw e;}}
 async save(data){await atomicWrite(this.file,JSON.stringify(seal(data,this.store.key)));}
 async capacity(){try{const count=(await this.read()).messages.length;return {count,limit:20000,remaining:Math.max(0,20000-count),warning:count>=18000?count>=20000?'full':'near-limit':null};}catch{return {count:null,limit:20000,remaining:null,warning:'unavailable'};}}
 async send(user,input,recipients){const data=await this.read(),message=String(input.message||'').trim();if(!message||message.length>1000)throw Error('메시지는 1~1000자입니다.');if(!recipients.length)throw Error('수신 가능한 직원이 없습니다.');const requestId=input.requestId||crypto.randomUUID();if(!/^[a-f0-9-]{36}$/i.test(requestId))throw Error('요청 식별자 오류');const old=data.messages.find(x=>x.senderId===user.id&&x.requestId===requestId);if(old){if(old.message!==message||old.target!==input.target||old.patientId!==(input.patientId||null))throw Error('중복 요청 내용이 다릅니다.');return old;}if(data.messages.length>=20000)throw Error('메시지 보관 한도(20,000건)에 도달했습니다.');const m={id:crypto.randomUUID(),requestId,at:Date.now(),senderId:user.id,sender:user.username,message,target:input.target,patientId:input.patientId||null,recipients:recipients.map(u=>({id:u.id,name:u.username,readAt:null}))};data.messages.push(m);await this.save(data);return m;}
 async list(user,before){const data=await this.read(),rows=data.messages.filter(m=>m.senderId===user.id||m.recipients.some(r=>r.id===user.id)).reverse();let offset=0;if(before){const i=rows.findIndex(m=>m.id===before);if(i<0)throw Error('메시지 목록을 새로고침하세요.');offset=i+1;}const messages=rows.slice(offset,offset+100).map(m=>({...m,recipients:m.senderId===user.id?m.recipients:m.recipients.filter(r=>r.id===user.id)}));return {messages,next:rows.length>offset+100?messages.at(-1).id:null,unread:rows.filter(m=>m.recipients.some(r=>r.id===user.id&&!r.readAt)).length};}
 async receivedMany(user,ids){
  const wanted=new Set(ids),result=new Map();
  if(!wanted.size)return result;
  for(const row of (await this.read()).messages){
   if(!wanted.has(row.id))continue;
   const recipient=row.recipients.find(r=>r.id===user.id);
   if(recipient)result.set(row.id,{at:row.at,sender:row.sender,message:row.message,readAt:recipient.readAt});
  }
  return result;
 }
 async received(user,id){return (await this.receivedMany(user,[id])).get(id)||null;}
 async markRead(user,id){const data=await this.read(),m=data.messages.find(m=>m.id===id),r=m?.recipients.find(r=>r.id===user.id);if(!r)throw Object.assign(Error('수신자만 읽음 처리할 수 있습니다.'),{status:403});if(!r.readAt){r.readAt=Date.now();await this.save(data);}return r.readAt;}
}
module.exports={StaffInbox};
