const {test}=require('node:test'),assert=require('node:assert/strict');
const {chartIdentity}=require('../server/call-registration.cjs');
test('numeric call prioritizes an exact chart over a numeric patient name',()=>{
 const s={patients:[{id:'name',name:'123',chart:'999'},{id:'chart',name:'검증용',chart:'123'}]};
 assert.equal(chartIdentity(s,'123').resolvedName,'검증용');assert.equal(chartIdentity(s,'１２３').matches[0].id,'chart');
 assert.throws(()=>chartIdentity(s,'0123'),/오타.*환자 이름/);
 assert.equal(chartIdentity(s,'검증용'),null);
});
test('missing or duplicate charts never silently select a patient',()=>{
 assert.throws(()=>chartIdentity({patients:[{name:'123',chart:'999'}]},'123'),e=>e.status===404);
 assert.throws(()=>chartIdentity({patients:[{chart:'123'},{chart:'123'}]},'123'),e=>e.status===409);
});
