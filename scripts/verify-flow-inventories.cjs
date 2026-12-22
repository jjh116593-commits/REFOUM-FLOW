'use strict';

// A build-time integration check. It never points at a user's installation.
// The candidate supplies the planner, the preceding release supplies the real files.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createHash} = require('node:crypto');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const inventoryFiles = ['SHA256SUMS.txt','APPLICATION_SHA256SUMS.txt'];
const repo = path.resolve(__dirname,'..');

function canonical(key) {
  return key.replace(/\\/g,'/').replace(/^(?:\.\/)+/,'').normalize('NFC').toLowerCase();
}
function checkPath(name) {
  assert(typeof name === 'string' && !/[\\:\0]/.test(name) &&
    name.split('/').every(s=>s && !/[. ]$/.test(s)), 'Unsafe inventory path');
  return name;
}
function managedMap(files) {
  const map = new Map();
  for (const f of files) {
    const key = canonical(checkPath(f.path));
    assert(!map.has(key), 'Two Windows spellings for '+f.path);
    map.set(key, f);
  }
  return map;
}
function validateOutput(data, expected, extra) {
  const names=new Set();
  for (const row of data.toString('utf8').trim().split(/\r?\n/)) {
    const m=/^([a-f0-9]{64})[ \t]+\*?(.+)$/i.exec(row);
    assert(m,'Malformed migrated row');
    const key=canonical(m[2]);
    assert(!names.has(key),'Duplicate Windows path survived: '+key);
    names.add(key);
    if (row===extra) continue;
    const f=expected.get(key);
    assert(f, 'Unexpected migrated entry '+key);
    assert.equal(m[2],f.path,'Use the spelling in the manifest');
    assert.equal(m[1],f.after,'Stale checksum in '+key);
  }
  for(const key of expected.keys())assert(names.has(key),'Lost '+key);
  if(extra)assert(data.toString('utf8').split(/\r?\n/).some(row=>row.replace(/^\uFEFF/,'')===extra));
}

function verify(folder, previous) {
  const manifest=require(path.join(folder,'manifest.json'));
  const baseline=manifest.baselines.find(b=>b.id===previous+'-approved');
  assert(baseline,'Missing pinned baseline '+previous);
  const before=baseline.hashes, optional=new Set(manifest.optionalDevelopmentFiles||[]);
  const managed=managedMap(manifest.files);
  const files=[...managed.values()].map(f=>({path:f.path,before:before[f.path],after:f.after,omittedDevelopmentFile:optional.has(f.path)}));
  const intended=managedMap(files.filter(f=>!f.omittedDevelopmentFile));
  const mixed=files.find(f=>/[A-Z]/.test(f.path) && f.before && !f.omittedDevelopmentFile)
    || files.find(f=>f.before && !f.omittedDevelopmentFile && /[a-z]/.test(f.path));
  assert(mixed,'No verified prior file to exercise');
  const {migrate}=require(path.join(folder,'checksum-list.cjs'));
  const {plan}=require(path.join(folder,'patch-server.cjs'));
  const {diagnose}=require(path.join(folder,'diagnose.cjs'));
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'FLOW-누적-'));
  const at=rel=>path.join(scratch,checkPath(rel));
  const read=rel=>fs.readFileSync(at(rel));
  const write=(rel,buf)=>{
    fs.mkdirSync(path.dirname(at(rel)),{recursive:true});
    fs.writeFileSync(at(rel),buf);
  };
  try {
    for(const [key,sha] of Object.entries({...manifest.prerequisites,...before})) {
      if(sha===null || optional.has(key))continue;
      checkPath(key);
      const candidates=[path.join(folder,'..','FLOW_'+previous,'files',key),path.join(repo,key)];
      const p=candidates.find(file=>fs.existsSync(file)&&digest(fs.readFileSync(file))===sha);
      assert(p,'Cannot reproduce prior source '+previous+' for '+key);
      write(key,fs.readFileSync(p));
    }
    assert.equal(diagnose(scratch).matchedBaseline,baseline.id);
    const clean=plan(scratch);
    assert(!clean.some(f=>inventoryFiles.includes(f.path)), 'Invented a missing inventory');
    const extra=digest(Buffer.from('unchanged'))+'  local/별도-파일.txt';
    const standard=mixed.before+'  '+mixed.path, alias=mixed.before.toUpperCase()+' *./'+mixed.path.toUpperCase().replace(/\//g,'\\');
    const conflict=(mixed.before[0]==='0'?'1':'0')+mixed.before.slice(1)+'  '+mixed.path;
    // Even on Linux, test Windows semantics on every case-sensitive managed path.
    for(const name of inventoryFiles) {
      const legacy=Buffer.from('\uFEFF'+[extra,standard,alias,standard].join('\r\n')+'\r\n');
      const migrated=migrate(legacy,files,name,true);
      assert.equal(migrated.merged.length,2);
      validateOutput(migrated.next,intended,extra);
      const installed=files.map(f=>({...f,before:f.after}));
      assert.deepEqual(migrate(migrated.next,installed,name,true).next,migrated.next,
        'Second Windows update changed inventory');
      const future=installed.map(f=>({...f,after:digest(Buffer.from('test:'+f.path))}));
      const next=migrate(migrated.next,future,name,true);
      validateOutput(next.next,managedMap(future.filter(f=>!f.omittedDevelopmentFile)),extra);
      assert.deepEqual(migrate(next.next,future,name,true).next,next.next);
      for(const bad of [[standard,conflict],[conflict,conflict],[extra,extra],['malformed']])
        assert.throws(()=>migrate(Buffer.from(bad.join('\n')),files,name,true),err=>err.message.includes(name));
    }
    const originals=inventoryFiles.map((name,index)=>{
      const nl=index?'\n':'\r\n';
      const duplicate=index && process.platform==='win32'?alias:standard;
      const rows=[extra,standard,duplicate,standard];
      const bytes=Buffer.from((index?'':'\uFEFF')+rows.join(nl)+nl);
      write(name,bytes);
      return [name,bytes];
    });
    const report=diagnose(scratch);
    assert.deepEqual(report.checksumInventories.map(d=>[d.name,d.count]),inventoryFiles.map(n=>[n,2]));
    const updates=plan(scratch);
    for(const [name,bytes] of originals) {
      const changed=updates.find(row=>row.path===name);
      assert(changed && changed.merged.length===2,'Planner did not repair '+name);
      assert.deepEqual(changed.original,bytes);
      assert.deepEqual(read(name),bytes,'Check must not change server files');
      validateOutput(changed.next,intended,extra);
      write(name,Buffer.from(standard+'\n'+conflict+'\n'));
      assert.throws(()=>plan(scratch),e=>e.message.includes(name),'Conflicting '+name+' accepted');
      const blocked=diagnose(scratch).checksumInventories.find(row=>row.name===name);
      assert.equal(blocked.status,'blocked');
      write(name,bytes);
    }
    for (const f of updates) {
      assert.equal(digest(f.next),f.after);
      write(f.path,f.next);
    }
    assert.deepEqual(plan(scratch),[],'An unchanged reapply must be empty');
    for (const [name] of originals)validateOutput(read(name),intended,extra);
    for (const f of updates.reverse()) {
      if (f.original===null) fs.unlinkSync(at(f.path)); else write(f.path,f.original);
    }
    assert.equal(diagnose(scratch).matchedBaseline,baseline.id);
    for (const [name,bytes] of originals)assert.deepEqual(read(name),bytes);
    console.log('PASS production planner, two legacy lists, case aliases, sequential updates, conflicts and restored bytes',previous,manifest.installerBuild);
  } finally {
    fs.rmSync(scratch,{recursive:true,force:true,maxRetries:5});
  }
}
module.exports={verify};
if(require.main===module) {
  const [folder,old]=process.argv.slice(2);
  assert(folder && /^\d+\.\d+\.\d+$/.test(old),'Usage: node verify-flow-inventories.cjs FLOW_directory previous_version');
  verify(path.resolve(folder),old);
}
