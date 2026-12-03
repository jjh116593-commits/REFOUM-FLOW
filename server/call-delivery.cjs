'use strict';
const {responseNotice,responseDestination}=require('./call-responses.cjs');
const WINDOW=10*60000;
function recoveryEvents(s,user,station,at=Date.now()){
 const events=[];const recent=t=>Number.isFinite(t)&&t<=at+5000&&at-t<=WINDOW;
 for(const q of s.queue||[]){if(!recent(q.lastCalledAt))continue;const id='queue:'+q.id+':'+q.lastCalledAt;
 if(q.status==='waiting'&&!q.away&&!q.callResponse&&(q.callStation||'therapy')===station)events.push({type:'queue-call',data:{id,queueId:q.id,name:q.lastCallTicket?'대기번호 '+q.lastCallTicket+'번':q.name,...(q.lastCallTicket?{ticket:q.lastCallTicket}:{}),at:q.lastCalledAt,sourceStation:q.lastCallSourceStation||undefined,targetStation:q.callStation||'therapy'}});
 if(q.callResponse&&recent(q.workReply?.at||q.callResponse.at)){const data=responseNotice({...s,queue:[]},s,{queueId:q.id});if(data&&responseDestination(user.id,station,data))events.push({type:'call-response',data});}
 }
 for(const row of s.deskCallStatuses||[]){if(!recent(row.at))continue;if(row.status==='pending'&&row.targetStation===station)events.push({type:'desk-call',data:{id:row.id,at:row.at,text:row.callText||'대기 환자가 있습니다. 확인해 주세요.',name:row.callName||'대기 환자',sourceStation:row.sourceStation||undefined,targetStation:row.targetStation}});
 if(row.responseAt&&recent(row.workReply?.at||row.responseAt)){const data=responseNotice({...s,deskCallStatuses:[]},s,{callId:row.id});if(data&&responseDestination(user.id,station,data))events.push({type:'call-response',data});}
 }
 return events.sort((a,b)=>a.data.at-b.data.at);
}
class CallDelivery{
 constructor(){this.native=new Map();this.receipts=new Map();this.announced=new Map();}
 prune(at){for(const [k,v] of this.native)if(at-v>WINDOW)this.native.delete(k);while(this.native.size>10000)this.native.delete(this.native.keys().next().value);for(const [key,value] of this.receipts)if(at-value>WINDOW)this.receipts.delete(key);for(const [key,value] of this.announced)if(at-value>WINDOW)this.announced.delete(key);while(this.receipts.size>10000)this.receipts.delete(this.receipts.keys().next().value);}
 handled(user,device,station,id,at=Date.now(),lease=WINDOW){this.prune(at);const stamp=this.native.get(JSON.stringify([user.id,device,station,id]));return stamp!==undefined&&at-stamp<lease;}
 remaining(user,device,station,id,at=Date.now()){const stamp=this.native.get(JSON.stringify([user.id,device,station,id]));return stamp===undefined?0:Math.max(0,9000-(at-stamp));}
 nativeAck(events,ids,user,device,station,at=Date.now()){this.prune(at);for(const e of events)if(ids.includes(e.data.id))this.native.set(JSON.stringify([user.id,device,station,e.data.id]),at);}
 key(user,client,id){return JSON.stringify([user.id,client,id]);}
 pending(events,user,client,at=Date.now()){this.prune(at);return events.filter(e=>!this.receipts.has(this.key(user,client,e.data.id)));}
 ack(events,ids,user,client,at=Date.now()){this.prune(at);const first=[];for(const e of events)if(ids.includes(e.data.id)){this.receipts.set(this.key(user,client,e.data.id),at);if(!this.announced.has(e.data.id)){this.announced.set(e.data.id,at);first.push(e);}}return first;}
}
module.exports={CallDelivery,recoveryEvents,WINDOW};
