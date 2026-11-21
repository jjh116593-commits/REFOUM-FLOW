'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const C=require('../src/core.js');global.PTCore=C;global.window=global;require('../src/export.js');const J=require('../src/journal.js');
const N=Date.parse('2026-10-12T01:00:00Z'),D=C.day(N);
function admit(ids=['heat'],when=N){let s=C.createState(N);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'000-A',name:'가상환자',therapies:ids.map(therapyId=>({therapyId}))},when,'unit-test');return s;}
function action(s,type,ts,extra={}){return C.reduce(s,{type,...extra},ts,'unit-test');}
function show(s,opts={}){return J.build(s,D,D,N+7200000,opts);}
function mark(s,id){const r=show(s),i=r.columns.findIndex(c=>c.kind==='therapy'&&c.therapyIds.includes(id));a.ok(i>=0);return r.rows[0].values[i];}

test('v1.9.7: timer START alone marks O without timer completion or ACK',()=>{
 let s=admit(),sid=s.sessions[0].id;s=action(s,'START',N+1000,{sessionId:sid});a.equal(s.sessions[0].status,'running');a.equal(s.alerts.length,0);a.equal(mark(s,'heat'),'O');a.equal(C.validate(s),true);
});
test('v1.9.7: started timer paused then stopped retains O, never displays 중도',()=>{
 let s=admit(),sid=s.sessions[0].id;s=action(s,'START',N+1000,{sessionId:sid});s=action(s,'PAUSE',N+5000,{sessionId:sid});a.equal(mark(s,'heat'),'O');s=action(s,'STOP',N+6000,{sessionId:sid,reason:'실제 치료 중단 사유(가상)'});a.equal(s.sessions[0].status,'stopped');const r=show(s);a.equal(mark(s,'heat'),'O');a.equal(r.rows[0].values[6],'O');a.doesNotMatch(r.rows[0].note,/중도/);a.equal(C.validate(s),true);
});
test('v1.9.7: unstarted cancellation stays X and original reason is retained',()=>{
 let s=admit(),sid=s.sessions[0].id;s=action(s,'STOP',N+1000,{sessionId:sid,reason:'미시행'});a.equal(mark(s,'heat'),'X');a.equal(s.sessions[0].skipReason,'미시행');
});
test('v1.9.7: ready and manual-check treatment are not silently marked O',()=>{
 let s=admit(['heat','laser']);a.equal(mark(s,'heat'),'대기');a.equal(mark(s,'laser'),'미체크');const id=s.sessions.find(t=>t.therapyId==='laser').id;s=action(s,'MARK_PERFORMED',N+1000,{sessionId:id,visitId:s.visits[0].id});a.equal(mark(s,'laser'),'O');a.equal(mark(s,'heat'),'대기');
});
test('v1.9.7: one timer start in repeated identical modality is enough O',()=>{
 let s=admit(),sid=s.sessions[0].id;s=action(s,'START',N+1000,{sessionId:sid});s=action(s,'ADD_SESSION',N+1500,{bedId:'bed-1',therapyId:'heat'});a.equal(mark(s,'heat'),'O');
});
test('v1.9.7: multiple different modalities in one column keep distinct marks',()=>{
 let s=admit(['heat','laser']),sid=s.sessions.find(t=>t.therapyId==='heat').id;
 s=action(s,'START',N+1000,{sessionId:sid});let tpl=J.template(s);tpl.columns.find(c=>c.id==='therapy-heat').therapyIds=['heat','laser'];
 const r=show(s,{template:tpl}),i=r.columns.findIndex(c=>c.id==='therapy-heat');a.equal(r.rows[0].values[i],'O/미체크');
});
test('v1.9.7: auto abbreviations appear in unmapped treatment notes, never changing session labels',()=>{
 let s=admit(['manual','shockwave','spray']),before=JSON.stringify(s.sessions);
 const r=show(s);a.match(r.rows[0].note,/도수 대기/);a.match(r.rows[0].note,/ESWT 미체크/);a.match(r.rows[0].note,/신분 미체크/);a.doesNotMatch(r.rows[0].note,/도수치료 대기/);a.equal(JSON.stringify(s.sessions),before);
});
test('v1.9.7: Free becomes F in register only, blanking therapy columns and keeping source Free',()=>{
 let s=admit(['laser']);s=action(s,'SET_VISIT_FREE',N+1000,{visitId:s.visits[0].id,patientId:s.visits[0].patientId,isFree:true,reason:'시험 처방 확인'});
 const r=show(s),g=r.rows[0];a.equal(g.note,'F');a.equal(g.values.find((v,i)=>r.columns[i].kind==='note'),'F');a.equal(g.values.find((v,i)=>r.columns[i].id==='therapy-laser'),'');a.equal(s.visits[0].isFree,true);a.equal(s.visits[0].freeChanges[0].reason,'시험 처방 확인');
});
test('v1.9.7: custom aliases work for headers, Free and copied TSV including legacy saved template',()=>{
 let s=admit(['manual','shockwave','spray']);let tpl=J.template(s);for(const [id,label]of [['manual','도수치료'],['shockwave','체외충격파치료'],['spray','신장분사치료']])tpl.columns.splice(-1,0,{id:'therapy-'+id,kind:'therapy',label,width:14,enabled:true,therapyIds:[id]});
 tpl.abbreviations={manual:'MT',shockwave:'SW',spray:'SS',free:'FR'};
 s=action(s,'SET_RECORD_TEMPLATE',N+1000,{template:tpl,expectedUpdatedAt:0});const r=show(s);for(const v of ['MT','SW','SS'])a.ok(r.headers.includes(v));a.ok(J.tsv(r).startsWith('날짜\t번호'));
 s=action(s,'SET_VISIT_FREE',N+2000,{visitId:s.visits[0].id,patientId:s.visits[0].patientId,isFree:true,reason:'시행 제어 가상'});a.equal(show(s).rows[0].note,'FR');
});
test('v1.9.7: abbreviations can be disabled without mutating stored clinical treatment names',()=>{
 let s=admit(['manual','shockwave','spray']);let tpl=J.template(s);tpl.useAbbreviations=false;s=action(s,'SET_RECORD_TEMPLATE',N+1000,{template:tpl,expectedUpdatedAt:0});const r=show(s);a.match(r.rows[0].note,/도수치료 대기/);a.match(r.rows[0].note,/체외충격파치료 미체크/);a.match(r.rows[0].note,/신장분사치료 미체크/);
});
test('v1.9.7: former template without new keys is normalized for display but not modified on disk',()=>{
 let s=admit(['manual']);const old=C.defaultRecordTemplate();delete old.abbreviations;delete old.useAbbreviations;s.settings.recordTemplate=old;
 const source=JSON.stringify(s),r=show(s);a.equal(J.template(s).abbreviations.manual,'도수');a.match(r.rows[0].note,/도수 대기/);a.equal(JSON.stringify(s),source);
});
test('v1.9.7: customized aliases reject empty or control characters on shared record settings',()=>{
 const base=C.defaultRecordTemplate();for(const bad of ['', 'a\nb', '가'.repeat(13)]){const t=C.copy(base);t.abbreviations.manual=bad;a.throws(()=>C.validateRecordTemplate(t,C.DEFAULT_THERAPIES),/약어/);}
});
test('v1.9.7: privacy Free note is F and does not expose original chart/name',()=>{
 let s=admit(['manual']);s=action(s,'SET_VISIT_FREE',N+1000,{visitId:s.visits[0].id,patientId:s.visits[0].patientId,isFree:true,reason:'시험'});const r=show(s,{privacy:true});a.equal(r.rows[0].note,'F');a.doesNotMatch(J.tsv(r),/000-A|가상환자/);
});
test('v1.9.7: journal legend explains O as timer started and not clinical completion',()=>{const r=show(admit());a.match(J.legend(r),/타이머 시작 버튼/);a.match(J.legend(r),/청구 확정/);a.doesNotMatch(J.legend(r),/중도/);});
