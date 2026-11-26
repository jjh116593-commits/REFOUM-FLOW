'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const C=require('../src/core.js'), R=require('../server/call-registration.cjs'),{randomUUID}=require('node:crypto');
const file=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const w=vm.createContext({});
vm.runInContext(file('src/staff-tools.js'),w);
test('Enter distinguishes IME composition and Shift, preserves Ctrl+Enter',()=>{
 for(const event of [{isComposing:true},{keyCode:229},{shiftKey:true},{altKey:true},{metaKey:true},{key:'Escape'}])
  assert.equal(w.staffChatEnter({key:'Enter',...event},false),false);
 assert.equal(w.staffChatEnter({key:'Enter'},true),false);
 assert.equal(w.staffChatEnter({key:'Enter'},false),true);
 assert.equal(w.staffChatEnter({key:'Enter',ctrlKey:true},false),true);
});
test('inline candidates preserve exact chart lookup name and keep same-name records distinct',()=>{
 const candidates=w.staffChatCallCandidates({matches:[{id:'p1',chart:'17'},{id:'p2',chart:'18'}],queueMatches:[{id:'q',chart:'19'}]},'가상환자');
 assert.equal(candidates.length,3);
 assert.equal(w.staffChatCallBody(candidates[1],{template:'{name}님 호출입니다.',targetStation:'frontdesk'},'therapy',randomUUID()).patientId,'p2');
 assert.equal(w.staffChatCallBody(candidates[2],{},'therapy',randomUUID()).queueId,'q');
 assert.equal(w.staffChatCallCandidates({resolvedName:'가상환자',matches:[{id:'p',chart:'17'}]},'17')[0].name,'가상환자');
});
test('inline route guard accepts only a known identity and leaves queue intact',()=>{
 const at=Date.now(),user={id:'synthetic'};
 const state=C.createState(at);
 state.patients.push({id:'patient-17',name:'가상환자',chart:'17'});
 const row=R.chartIdentity(state,'１７');
 assert.equal(row.resolvedName,'가상환자');
 const body={name:row.resolvedName,identityStatus:'confirmed',patientId:'patient-17',chart:'17',targetStation:'frontdesk',sourceMode:'therapy',matchedOnly:true,requestId:randomUUID()};
 assert.equal(R.prepare(state,body,user,at,C).state,state);
 assert.throws(()=>R.prepare(state,{...body,chart:'18'},user,at,C),/변경/);
 assert.throws(()=>R.prepare(state,{...body,identityStatus:'unresolved'},user,at,C),/기존 환자/);
 assert.throws(()=>R.chartIdentity(state,'18'),/일치하는 차트번호가 없습니다/);
 const stored=R.remember(C.copy(state),body,user,{id:'synthetic-call'},at);
 assert.equal(R.replay(stored,body,user,at).replayed,true);
 assert.throws(()=>R.replay(stored,{...body,matchedOnly:false},user,at),/변경/);
});
