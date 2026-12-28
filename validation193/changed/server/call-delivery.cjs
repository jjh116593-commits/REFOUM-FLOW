'use strict';
const {responseNotice,responseDestination,hasOrigin}=require('./call-responses.cjs');
const WINDOW=10*60000;
function recoveryEvents(s,user,station,at=Date.now(),originRoute){
 const events=[];const recent=t=>Number.isFinite(t)&&t<=at+5000&&at-t<=WINDOW;
 for(const q of s.queue||[]){const id='queue:'+q.id+':'+q.lastCalledAt;
 if(recent(q.lastCalledAt)&&q.status==='waiting'&&!q.away&&!q.callResponse&&(q.callStation||'therapy')===station)events.push({type:'queue-call',data:{id,queueId:q.id,name:q.lastCallTicket?'대기번호 '+q.lastCallTicket+'번':q.name,...(q.lastCallTicket?{ticket:q.lastCallTicket}:{}),at:q.lastCalledAt,...(hasOrigin(q,q.lastCalledAt)?{canReplySender:true}:{}),sourceStation:q.lastCallSourceStation||undefined,targetStation:q.callStation||'therapy'}});
 if(q.callResponse&&recent(q.workReply?.at||q.callResponse.at)){const data=responseNotice({...s,queue:[]},s,{queueId:q.id});if(data&&responseDestination(user.id,station,data,originRoute))events.push({type:'call-response',data});}
 }
 for(const row of s.deskCallStatuses||[]){if(recent(row.at)&&row.status==='pending'&&row.targetStation===station)events.push({type:'desk-call',data:{id:row.id,at:row.at,text:row.callText||'대기 환자가 있습니다. 확인해 주세요.',name:row.callName||'대기 환자',...(hasOrigin(row,row.at)?{canReplySender:true}:{}),sourceStation:row.sourceStation||undefined,targetStation:row.targetStation}});
 if(row.responseAt&&recent(row.workReply?.at||row.responseAt)){const data=responseNotice({...s,deskCallStatuses:[]},s,{callId:row.id});if(data&&responseDestination(user.id,station,data,originRoute))events.push({type:'call-response',data});}
 }
 return events.sort((a,b)=>a.data.at-b.data.at);
}
const {ReceiptLog,DAY}=require('./receipt193.cjs');
class CallDelivery extends ReceiptLog{
 // Reservations are separate from successful playback receipts. A browser can take
 // responsibility for sound only for the paired account, receiver and call.
 audio189=new Map();
 reserve189(user,device,station,id,owner,at=Date.now()){
  const key=JSON.stringify([user.id,device.toLowerCase(),station,id]);
  const current=this.audio189.get(key);
  if(this.replay193(user,device,station,id,at))return false;
  if(current&&current.until>at)return current.owner===owner;
  if(this.handled(user,device,station,id,at))return false;
  if(this.audio189.size>=10000){
   for(const [k,v] of this.audio189)if(v.until<=at)this.audio189.delete(k);
   if(this.audio189.size>=10000)this.audio189.delete(this.audio189.keys().next().value);
  }
  this.audio189.set(key,{owner,until:at+(owner.startsWith('web:')?86400000:90000)});
  return true;
 }
 release189(user,device,station,id,owner){
  const key=JSON.stringify([user.id,device.toLowerCase(),station,id]);
  if(this.audio189.get(key)?.owner===owner)this.audio189.delete(key);
 }
 constructor(){super();this.evidence=new Map();this.native=new Map();this.receipts=new Map();this.announced=new Map();}
 prune(at){for(const [k,v] of this.native)if(at-v>WINDOW)this.native.delete(k);while(this.native.size>10000)this.native.delete(this.native.keys().next().value);for(const [key,value] of this.receipts)if(at-value>WINDOW)this.receipts.delete(key);for(const [key,value] of this.announced)if(at-value>WINDOW)this.announced.delete(key);while(this.announced.size>10000)this.announced.delete(this.announced.keys().next().value);while(this.receipts.size>10000)this.receipts.delete(this.receipts.keys().next().value);}
 handled(user,device,station,id,at=Date.now(),lease=WINDOW){this.prune(at);const stamp=this.native.get(JSON.stringify([user.id,device,station,id]));return stamp!==undefined&&at-stamp<lease;}
 remaining(user,device,station,id,at=Date.now()){const stamp=this.native.get(JSON.stringify([user.id,device,station,id]));return stamp===undefined?0:Math.max(0,9000-(at-stamp));}
 nativeAck(events,ids,user,device,station,at=Date.now()){this.prune(at);for(const e of events)if(ids.includes(e.data.id)){this.native.set(JSON.stringify([user.id,device,station,e.data.id]),at);this.remember193(user,device,station,e.data.id,at);}}
 recordDisplay(events,ids,device,station,popup,sound,at=Date.now(),notice=false){
  this.trimDisplays(at);
  const accepted=new Set(ids);
  for(const event of events){
   const id=event.data.id;
   if(!accepted.has(id))continue;
   const key=JSON.stringify([id,device,station]);
   const prev=this.evidence.get(key);
   this.evidence.set(key,{id,device,station,popup:Boolean(prev?.popup||popup),sound:Boolean(prev?.sound||sound),at:prev?.at||at,...(prev?.notice||notice?{notice:true}:{})});
  }
  this.trimDisplays(at);
 }
 trimDisplays(at){
  for(const [k,v] of this.evidence)if(at-v.at>DAY)this.evidence.delete(k);
  while(this.evidence.size>10000)this.evidence.delete(this.evidence.keys().next().value);
 }
 displaysFor(sent,at=Date.now()){
  this.trimDisplays(at);
  const allowed=new Set(sent.map(r=>r.callId||('queue:'+r.queueId+':'+r.calledAt)));
  return [...this.evidence.values()].filter(r=>allowed.has(r.id));
 }
 displayStatus(id,station,at=Date.now()){
  this.trimDisplays(at);
  let received=false,popup=false,audioDispatched=false;
  for(const item of this.evidence.values()){
   if(item.id!==id||item.station!==station)continue;
   received ||= Boolean(item.notice||item.popup||item.sound);
   popup ||= item.popup;
   audioDispatched ||= item.sound;
  }
  return {received,popup,audioDispatched};
 }
 key(user,client,id){return JSON.stringify([user.id,client,id]);}
 pending(events,user,client,at=Date.now()){this.prune(at);return events.filter(e=>!this.receipts.has(this.key(user,client,e.data.id)));}
 ack(events,ids,user,client,at=Date.now()){this.prune(at);const first=[];for(const e of events)if(ids.includes(e.data.id)){const k=this.key(user,client,e.data.id);if(!this.receipts.has(k))this.receipts.set(k,at);if(!this.announced.has(e.data.id)){this.announced.set(e.data.id,at);first.push(e);}}return first;}
}
module.exports={CallDelivery,recoveryEvents,WINDOW};
