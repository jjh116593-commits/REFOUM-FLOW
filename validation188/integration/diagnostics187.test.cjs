'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {create}=require('../server/diagnostics187.cjs');
const {randomUUID}=require('node:crypto');
function fixture(){
 let time=1000000;
 const maintenance={active:false};
 const service=create({body:async r=>r.data,limit(){},json:(_,status,d)=>d,RELEASE:'1.9.187',canUse:u=>u?.role==='staff',clock:()=>time,maintenance});
 async function screen(station='frontdesk',device=randomUUID(),health='ready',foreground=true){
  const res=new EventEmitter(),events=[];
  res.write=raw=>{assert.match(raw,/^event: diag187\ndata: /);events.push(JSON.parse(raw.split('\n')[1].slice(6)))};
  const client={station,token:randomUUID(),user:{role:'staff',id:randomUUID()},res};
  const close=service.connect(client);assert.equal(events[0].kind,'hello');
  const channel=events[0].channel;
  const act=(action,d={},changes={})=>service.handle({req:{method:'POST',headers:{'x-care-version':'1.9.187'},data:{channel,action,...d}},res:{},user:client.user,token:client.token,...changes});
  const status=await act('health',{device,health,foreground});
  return {events,unit:status.unit,device,close,channel,client,act,test:p=>act('test',{target:p.unit,station:p.client.station})};
 }
 return {screen,maintenance,advance:n=>time+=n};
}
test('diagnostics187: opt-in ticket is per authenticated channel, not an announcement or medical record',async()=>{
 const {screen,advance}=fixture();
 const a=await screen('therapy'),d=await screen(),elsewhere=await screen();
 const list=await a.act('list');
 assert.equal(list.devices.length,3);assert(!JSON.stringify(list).includes(d.device));
 const t=await a.test(d);assert(!t.reply);
 assert.equal(d.events[1].kind,'prompt'); assert.equal(elsewhere.events.length,1);
 await assert.rejects(a.test(d),{status:409});
 await assert.rejects(elsewhere.act('answer',{id:t.id,reply:'heard'}),{status:409});
 await assert.rejects(elsewhere.act('list',{channel:d.channel}),{status:403});
 await assert.rejects(a.act('list',{}, {user:{id:a.client.user.id,role:'viewer'}}),{status:403});
 advance(45);await d.act('display',{id:t.id,tone:'started',chart:'do-not-keep'});
 const reply=a.events.at(-1);
 assert.equal(reply.displayMs,45);assert.equal(reply.tone,'started');assert.equal(reply.reply,'');
 await d.act('display',{id:t.id,tone:'muted'});
 assert.equal(a.events.at(-1).tone,'started');
 assert(!JSON.stringify(a.events).includes('do-not-keep'));
 await d.act('answer',{id:t.id,reply:'heard'});
 assert.equal(a.events.at(-1).reply,'heard');
 await assert.rejects(d.act('answer',{id:t.id,reply:'silent'}),{status:409});
 advance(6000);const reverse=await d.test(a);
 await a.act('answer',{id:reverse.id,reply:'silent'});
 assert.equal(d.events.at(-1).reply,'silent');
});
test('diagnostics187: single target per profile, mute, conflict, same station, unavailable and disconnected',async()=>{
 const {screen,advance,maintenance}=fixture();
 const a=await screen('therapy'),d=await screen('frontdesk',randomUUID(),'muted',false),b=await screen('frontdesk',d.device);
 const first=await a.test(d);
 assert.equal(b.events.at(-1).id,first.id);assert.equal(d.events.length,1);
 b.close();assert.equal(a.events.at(-1).closed,'disconnected');
 advance(6000);
 const second=await a.test(d);
 await d.act('display',{id:second.id,tone:'muted'});
 assert.equal(a.events.at(-1).tone,'muted');
 await a.act('cancel',{id:second.id});assert.equal(d.events.at(-1).kind,'clear');
 const other=await screen('therapy',d.device);
 advance(6000);await assert.rejects(a.test(d),{status:409});
 assert((await a.act('list')).devices.find(x=>x.unit===d.unit).conflict);
 other.close();
 await assert.rejects(a.test(await screen('therapy')),{status:409});
 await assert.rejects(a.test(await screen('frontdesk',randomUUID(),'locked')),{status:409});
 maintenance.active=true;await assert.rejects(a.test(d),{status:423});
 maintenance.active=false;d.close();await assert.rejects(a.test(d),{status:409});
 assert.equal((await a.act('list')).devices.find(x=>x.unit===d.unit).health,'offline');
 advance(14400001);assert(!(await a.act('list')).devices.some(x=>x.unit===d.unit));
});
test('diagnostics187: timeout, stale reply and disconnect never create a positive receipt',async()=>{
 const {screen,advance}=fixture();
 const a=await screen('therapy'),b=await screen();
 const t=await a.test(b);
 advance(45100);
 await assert.rejects(b.act('answer',{id:t.id,reply:'heard'}),{status:409});
 assert.equal(a.events.at(-1).closed,'expired');assert.equal(a.events.at(-1).reply,'');
 const next=await a.test(b);
 a.close();assert.equal(b.events.at(-1).kind,'clear');
 await assert.rejects(b.act('display',{id:next.id,tone:'started'}),{status:409});
});
