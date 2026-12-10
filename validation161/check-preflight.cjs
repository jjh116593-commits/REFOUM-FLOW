'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const previous=path.resolve(process.argv[2]),candidate=path.resolve(process.argv[3]),staff=path.resolve(process.argv[4]);
const testRoot=fs.mkdtempSync(path.join(os.tmpdir(),'flow161-v160-synthetic-'));
const data=path.join(testRoot,'data-secure');
const baselineRuntime=path.resolve(process.argv[5]);
const A=require(baselineRuntime+'/server/local-auth.cjs'),C=require(baselineRuntime+'/src/core.js');
const sources=['inspect.cjs','controllers/current.cjs','NativeHost/WindowsApp/server-start.cjs'].map(x=>path.join(candidate,x)).concat(path.join(staff,'WindowsApp/server-start.cjs'));
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
(async()=>{
 let socket;
 try {
  fs.symlinkSync(path.join(baselineRuntime,'server'),path.join(testRoot,'server'),'junction');
  const raw=fs.readFileSync(path.join(previous,'package.json'));assert.equal(JSON.parse(raw).version,'1.9.160');
  fs.writeFileSync(path.join(testRoot,'package.json'),raw);
  const vault=await A.createVault(data,'synthetic.owner','Synthetic-Preflight-158!');
  const original=JSON.stringify(A.seal(C.createState(Date.now(),false),vault.key));vault.key.fill(0);
  fs.writeFileSync(path.join(data,'board.enc'),original);
  const before=hash(fs.readFileSync(path.join(data,'accounts.json')));
  socket=require('node:net').createServer();
  await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;
  await new Promise(r=>socket.close(r));socket=null;
  fs.writeFileSync(path.join(testRoot,'.env'),`APP_MODE=local-secure\nHOST=127.0.0.1\nPORT=${port}\nPUBLIC_ORIGIN=http://127.0.0.1:${port}\nDATA_DIR=data-secure\n`);
  for(const source of sources){
   const inspect=require(source).inspect;
   const sourceText=fs.readFileSync(source,'utf8');
   assert.match(sourceText,/\$ProgressPreference='SilentlyContinue'/);
   assert.match(sourceText,/stdio:\['ignore','pipe','pipe'\]/);
    const status=await inspect(testRoot);
    assert.equal(status.version,'1.9.160');assert.equal(status.running,false);
    console.log('PASS exact v1.9.160 preflight accepted by',path.relative(candidate,source));
  }
  fs.writeFileSync(path.join(testRoot,'package.json'),JSON.stringify({...JSON.parse(raw),version:'1.9.999'}));
  for(const source of sources)await assert.rejects(require(source).inspect(testRoot),/기존 FLOW/);
  assert.equal(fs.readFileSync(path.join(data,'board.enc'),'utf8'),original);
  assert.equal(hash(fs.readFileSync(path.join(data,'accounts.json'))),before);
  console.log('PASS unrecognized v1.9.999 blocked, vault/accounts byte-preserved');
 }finally{socket?.close();fs.rmSync(testRoot,{recursive:true,force:true});}
})().catch(e=>{console.error(e.message);process.exitCode=1});
