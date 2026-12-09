'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
test('fresh exact ZIP verifies all payloads, both startup guards and retained v143 workflow source',t=>{
 const repo=path.resolve(__dirname,'..'),root=require('../package.json').version==='1.9.144'?repo:require('./helpers/source144.cjs').materialize(repo),dir=fs.mkdtempSync(path.join(os.tmpdir(),'final144-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100}));const commit=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).stdout.trim(),py=process.platform==='win32'?'python':'python3';
 const p=spawnSync(py,['scripts/package-v1.9.144.py','--commit',commit,'--output',path.join(dir,'out')],{cwd:root,encoding:'utf8',timeout:120000});assert.equal(p.status,0,p.stdout+p.stderr);
 const x=spawnSync(py,['-c','import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',path.join(dir,'out/REFOUM_FLOW_v1.9.144_Update.zip'),path.join(dir,'extracted')],{encoding:'utf8'});assert.equal(x.status,0,x.stderr);
 const pack=path.join(dir,'extracted/FLOW_1.9.144');for(const args of [[path.join(pack,'VERIFY_PACKAGE.cjs')],['--test',path.join(pack,'release-v144-candidate.test.cjs')]]){const r=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:120000});assert.equal(r.status,0,r.stdout+r.stderr);}
 assert.equal(require(path.join(pack,'release-gate.cjs')).check(pack,dir).status,'unapproved');
});
