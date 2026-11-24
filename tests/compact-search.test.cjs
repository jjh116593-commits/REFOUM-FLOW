const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync(require('node:path').join(__dirname,'../src/work-nav.js'),'utf8'),ctx={};vm.createContext(ctx);vm.runInContext(s.slice(s.indexOf('function receptionSearchNormalize'),s.indexOf('function receptionTherapyPicker')),ctx);
const rows=[{id:'heat',name:'표층열치료',active:true},{id:'deep',name:'심층열치료',active:true},{id:'laser',name:'재활저출력레이저',active:true},{id:'ion',name:'이온치료',active:true},{id:'manual',name:'도수치료',active:true},{id:'unused',name:'표층열 구형',active:false}];const search=q=>Array.from(ctx.findReceptionTherapies(rows,q));
test('reception search combines shorthand, names and initials without adding disabled or invented treatments',()=>{assert.deepEqual(search('표심재이'),['heat','deep','laser','ion']);assert.deepEqual(search('도수'),['manual']);assert.deepEqual(search('ㄷㅅ'),['manual']);assert.deepEqual(search('표층열, 이온'),['heat','ion']);assert.deepEqual(search('표틀'),[]);assert.deepEqual(search('없는치료'),[]);assert.equal(search('').length,5);const before=JSON.stringify(rows);search('표심재이');assert.equal(JSON.stringify(rows),before);});

test('routine suffixes resolve to one treatment despite catalog initial collisions',()=>{
 const catalog=[...rows,
  {id:'paraffin',name:'파라핀',active:true},
  {id:'shockwave',name:'체외충격파치료',active:true},
  {id:'spray',name:'신장분사치료',active:true}];
 const base=['heat','deep','laser','ion'];
 for(const [query,expected] of [
  ['ㅍㅅㅈㅇㅊ','shockwave'],['ㅍㅅㅈㅇㅅ','spray'],['표심재이신','spray'],
  ['ㅍㅅ재ㅇ체','shockwave'],['ᄑᄉᄌᄋᄎ','shockwave'],['표ㅅㅈㅇㄷ','manual']
 ])assert.deepEqual(Array.from(ctx.findReceptionTherapies(catalog,query)),[...base,expected],query);
 assert.deepEqual(Array.from(ctx.findReceptionTherapies(catalog,'ㅍㅅㅈㅇㄱ')),[]);
 catalog.find(t=>t.id==='spray').active=false;
 assert.deepEqual(Array.from(ctx.findReceptionTherapies(catalog,'ㅍㅅㅈㅇㅅ')),base);
});
test('body suggestions accept initials, mixed text and side prefixes',()=>{
 const s=fs.readFileSync(require('node:path').join(__dirname,'../src/admission-search.js'),'utf8');
 ctx.document={addEventListener(){}};
 vm.runInContext(s,ctx);
 assert.deepEqual(Array.from(ctx.admissionBodyMatches('목, ㅇㅊ ㅇㄲ')),['우측 어깨']);
 assert.deepEqual(Array.from(ctx.admissionBodyMatches('팔ㄲㅊ')),['팔꿈치']);
});
