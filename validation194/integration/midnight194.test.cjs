'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const H=require('../server/history191.cjs');
const {journal}=require('../server/concurrency187.cjs');

const midnight=Date.parse('2026-12-30T00:00:00+09:00');
function fixture(){
 const at=midnight-60000;
 let s=C.createState(at,false);
 for(let i=0;i<4;i++){
  s=C.reduce(s,{type:'ADMIT',bedId:s.beds[i].id,chart:'T'+(1000+i),name:'가상'+i,
   therapies:[{therapyId:'heat',trackingMode:'timer',seconds:1200}]},at,'fixture');
 }
 s=C.reduce(s,{type:'QUEUE_ADD',name:'가상대기',chart:'Q1000'},at,'fixture');
 for(let i=0;i<4;i++){
  const sessionId=s.sessions[i].id;
  s=H.reduce(s,{type:'START',sessionId},at+1000,'fixture');
  if(i<2)s=H.reduce(s,{type:'PAUSE',sessionId},at+2000,'fixture');
 }
 assert.deepEqual(s.settings.publicTicketSeq,{date:'2026-12-29',next:2});
 const cmds=s.sessions.map((t,i)=>({type:i<2?'START':'PAUSE',sessionId:t.id,visitId:t.visitId}));
 return {s,cmds};
}

for(const first of [0,2])test('194 KST midnight: '+(first===0?'START':'PAUSE')+' resets tickets, preserving other beds and blocking collisions',()=>{
 const {s,cmds}=fixture(),j=journal(()=>midnight);
 let current=s;
 for(const i of [first,...[0,1,2,3].filter(i=>i!==first)]){
  if(current!==s)assert.equal(j.permits(current,s.revision,cmds[i]),true,'unrelated bed '+i);
  const next=H.reduce(current,cmds[i],midnight,'staff'+i);
  assert.deepEqual(next.settings.publicTicketSeq,{date:'2026-12-30',next:1});
  assert.deepEqual(next.queue,s.queue,'previous-day tickets must stay unchanged');
  j.commit(next,current,cmds[i].type);
  assert.equal(j.permits(next,s.revision,cmds[i]),false,'same session');
  current=next;
 }
 assert.equal(current.revision,s.revision+4);
 assert.deepEqual(current.sessions.map(t=>t.status),['running','running','paused','paused']);
 C.validate(current);
});

test('194 a prior desk write can precede the first ticket reset after midnight',()=>{
 const {s,cmds}=fixture(),j=journal(()=>midnight+1000);
 s.updatedAt=midnight;
 const next=H.reduce(s,cmds[0],midnight+1000,'staff0');
 j.commit(next,s,'START');
 assert.equal(j.permits(next,s.revision,cmds[1]),true);
 assert.equal(j.permits(next,s.revision,cmds[0]),false);
});

test('194 ticket rollover never masks a genuine settings change, invalid reset or same-day counter change',()=>{
 const {s,cmds}=fixture();
 function blocked(at,mutate){
  const j=journal(()=>at),next=H.reduce(s,cmds[0],at,'staff0');
  mutate(next.settings);
  j.commit(next,s,'START');
  assert.equal(j.permits(next,s.revision,cmds[1]),false);
  assert.equal(j.permits(next,s.revision,cmds[2]),false);
 }
 blocked(midnight,settings=>{settings.numberCalls=!settings.numberCalls});
 blocked(midnight,settings=>{settings.publicTicketSeq.next=3});
 blocked(midnight,settings=>{settings.publicTicketSeq.date='2026-12-31'});
 blocked(midnight-1,settings=>{settings.publicTicketSeq.next=1});
});
