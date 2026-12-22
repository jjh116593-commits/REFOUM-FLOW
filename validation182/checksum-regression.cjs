'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const folder=path.resolve(process.argv[2]),manifest=require(path.join(folder,'manifest.json'));
const {migrate,inventoryNames}=require(path.join(folder,'checksum-list.cjs'));
const before=v=>manifest.baselines.find(b=>b.id==='1.9.'+v+'-approved').hashes;
const verified=v=>manifest.files.map(f=>({...f,before:before(v)[f.path]}));
const license='public/sage/LICENSE.txt',digest=before(180)[license];
const previous=fs.readFileSync(path.join(folder,'../FLOW_1.9.180/patch-server.cjs'),'utf8');
const legacy=vm.runInNewContext('('+previous.slice(previous.indexOf('function checksumUpdate('),previous.indexOf('const optionalDevelopmentFiles=')).trim()+')',{process:{platform:'win32'},Buffer});
const rows=v=>new Map(Object.entries(before(v)).filter(([,h])=>h));
test('Reproduce 173 then 180 on Windows using the published installer code, repair both inventories, then repeat',()=>{
  const first=legacy(Buffer.alloc(0),rows(173)),second=legacy(first,rows(180));
  assert.throws(()=>legacy(second,rows(181)),/중복 경로/);
  for(const name of inventoryNames) {
    const repaired=migrate(second,verified(180),name,true);
    assert.deepEqual(repaired.merged.map(x=>x.path),[license]);
    assert.equal(repaired.next.toString().split(license).length,2);
    assert.deepEqual(migrate(repaired.next,verified(180),name,true).next,repaired.next);
    for(const f of manifest.files)assert(repaired.next.toString().includes(f.after+'  '+f.path),f.path);
  }
});
test('Windows case, slash, dot prefix, BOM, CRLF and star, unrelated rows and Unicode',()=>{
 const other='3'.repeat(64)+'  한글.txt',input=Buffer.from('\uFEFF'+other+'\r\n'+digest.toUpperCase()+' *./PUBLIC\\SAGE\\license.txt\r\n'+digest+'  '+license+'\r\n');
 const {next,merged}=migrate(input,verified(180),'SHA256SUMS.txt',true);
 assert.equal(merged.length,1);
 assert(next.toString().startsWith('\uFEFF'+other+'\r\n'+digest+' *'+license+'\r\n'));
 assert(!next.toString().replace(/\r\n/g,'').includes('\n'));
 assert.equal(migrate(input,verified(180),'SHA256SUMS.txt',false).merged.length,0);
});
test('Reject contradictory, unknown, invalid or unverified rows',()=>{
 const row=digest+'  '+license,wrong='b'.repeat(64)+'  '+license,extra=digest+'  other.txt';
 for(const data of [row+'\n'+wrong,wrong+'\n'+wrong,extra+'\n'+extra,'bad line',Buffer.from([255])])
   assert.throws(()=>migrate(Buffer.from(data),verified(180),'APPLICATION_SHA256SUMS.txt',true),/APPLICATION_SHA256SUMS\.txt/);
 assert.throws(()=>migrate(Buffer.from(row+'\n'+row),[], 'list',true),/중복/);
 assert.throws(()=>migrate(Buffer.alloc(0),[{path:'a'},{path:'A'}],'list',true),/중복/);
});
test('No duplicate on clean list, even across versions and when optional files are omitted',()=>{
 const file=verified(180).find(f=>f.path===license);
 const omitted={path:'some-test.cjs',omittedDevelopmentFile:true};
 const first=migrate(Buffer.from(digest+'  '+license+'\n'),[file,omitted],'list',true);
 assert.equal(first.next.toString(),digest+'  '+license+'\n');
});

test('Actual plan and diagnostic on the released 180 runtime with two populated lists, no writes on check',t=>{
 const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
 const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'RF-서버-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true,maxRetries:5}));
 const source=path.join(folder,'../FLOW_1.9.180/files');
 for (const [file,h] of Object.entries({...manifest.prerequisites,...before(180)})) {
   if(!h || manifest.optionalDevelopmentFiles.includes(file))continue;
   const dest=path.join(root,file);
   const src=[path.join(source,file),path.join(__dirname,'..',file)].find(p=>fs.existsSync(p)&&hash(fs.readFileSync(p))===h);
   assert(src,file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);
 }
 const plan=require(path.join(folder,'patch-server.cjs')).plan;
 const diagnose=require(path.join(folder,'diagnose.cjs')).diagnose;
 const duplicate=legacy(legacy(Buffer.alloc(0),rows(173)),rows(180));
 for(const list of inventoryNames)fs.writeFileSync(path.join(root,list),duplicate);
 const diag=diagnose(root);
 assert.equal(diag.matchedBaseline,'1.9.180-approved');
 assert.deepEqual(diag.checksumInventories.map(x=>x.count),[1,1]);
 const planned=plan(root);
 for (const list of inventoryNames) {
   const item=planned.find(f=>f.path===list);
   assert.deepEqual(fs.readFileSync(path.join(root,list)),duplicate);
   assert.equal(item.next.toString().split(license).length,2);
   assert.equal(item.merged.length,1);
 }
 fs.writeFileSync(path.join(root,inventoryNames[1]),duplicate.toString().replace(digest,'a'.repeat(64)));
 assert.throws(()=>plan(root),/APPLICATION_SHA256SUMS\.txt.*LICENSE\.txt/);
 assert.equal(diagnose(root).checksumInventories[1].status,'blocked');
 fs.appendFileSync(path.join(root,license),'changed');
 assert.throws(()=>plan(root),/기준 파일/);
});

test('Only the 180 migration is eligible: reject a genuine 181 install before writing',t=>{
 const scratch=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'FLOW-181-deny-'));
 t.after(()=>fs.rmSync(scratch,{recursive:true,force:true,maxRetries:5}));
 const hash=data=>require('node:crypto').createHash('sha256').update(data).digest('hex');
 const source=path.resolve(folder,'../FLOW_1.9.181/files');
 for(const [file,h] of Object.entries({...manifest.prerequisites,...before(181)})){
  if(h===null||manifest.optionalDevelopmentFiles.includes(file))continue;
  const src=[path.join(source,file),path.join(__dirname,'..',file)].find(p=>fs.existsSync(p)&&hash(fs.readFileSync(p))===h);
  const target=path.join(scratch,file);assert(src,file);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(src,target);
 }
 const api=require(path.join(folder,'patch-server.cjs'));
 assert.equal(api.baselineId(scratch),'1.9.181-approved');
 assert.throws(()=>api.plan(scratch),/1\.9\.180 서버 전용/);
 assert.deepEqual(manifest.allowedSourceBaselines,['1.9.180-approved']);
});
