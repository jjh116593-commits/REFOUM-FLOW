'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const C=require('../src/core.js');
const {snapshot}=require('../server/signal-team.cjs');
test('compact waiting projection preserves row order, timing and treatments without changing the board',()=>{
 const at=Date.parse('2026-11-12T02:00:00Z');
 const s=C.createState(at);s.settings.waitWarningMinutes=27;
 const therapy=s.therapies.find(t=>t.active);
 s.queue=[
  {id:'later',name:'가상 이',chart:'T2',createdAt:at-60_000,status:'waiting',plannedTherapies:[therapy.id],away:{since:at-20_000},callResponse:{status:'hold'}},
  {id:'earlier',name:'가상 일',chart:'T1',createdAt:at-180_000,status:'waiting',plannedTherapies:['missing']}
 ];
 const before=JSON.stringify(s),out=snapshot(s,at);
 assert.deepEqual(out.queues.map(x=>x.id),['later','earlier']);
 assert.equal(out.queues[0].createdAt,at-60_000);
 assert.equal(out.queues[0].plannedTreatmentLabel,therapy.name);
 assert.equal(out.queues[1].plannedTreatmentLabel,'');
 assert.equal(out.queues[0].waitWarningMinutes,27);
 assert.equal(out.queues[0].away.since,at-20_000);
 assert.equal(out.queues[0].response,'hold');
 assert.equal(JSON.stringify(s),before);
});
