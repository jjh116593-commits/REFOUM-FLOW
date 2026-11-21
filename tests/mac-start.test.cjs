'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const { parseEnv } = require('node:util');
const M = require('../scripts/mac-start.cjs');
async function temp(fn) { const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'care-mac-한글 space-')); try { return await fn(dir); } finally { await fs.rm(dir, { recursive:true, force:true }); } }
test('Mac data location is stable and independent of downloaded program folder', () => {
 const c=M.defaultConfiguration('/Users/가상 사용자');
 assert.equal(c.DATA_DIR,'/Users/가상 사용자/Library/Application Support/CARE-BOARD-MAC/data-secure');
 assert.equal(c.HOST,'127.0.0.1'); assert.equal(c.APP_MODE,'local-secure');
 assert.equal(c.PUBLIC_ORIGIN,'http://localhost:8787'); assert.equal(c.EXTERNAL_BACKUP_DIR,undefined);
});
test('Mac first-run cancellation creates neither config nor patient data', () => temp(async root=>{
 const home=path.join(root,'home'); assert.equal(await M.prepareConfiguration(root,home,async()=>''),null);
 assert.equal(await M.readConfiguration(root),null); assert.equal(await fs.stat(home).catch(()=>null),null);
}));
test('Mac confirmed setup handles spaces and Korean paths; no credentials in config', () => temp(async root=>{
 const home=path.join(root,'가상 계정'); const cfg=await M.prepareConfiguration(root,home,async()=>'시작');
 const raw=await fs.readFile(path.join(root,'.env'),'utf8'); const read=parseEnv(raw);
 assert.equal(read.DATA_DIR,cfg.DATA_DIR); assert.equal(read.PORT,'8787');
 assert.equal(await fs.stat(cfg.DATA_DIR).catch(()=>null),null);
 assert.ok(!raw.includes('PT_DATA_KEY')&&!raw.includes('PASSWORD'));
 assert.equal((await fs.stat(path.join(root,'.env'))).mode&0o777,0o600);
}));
test('Mac existing .env is reused without prompts or overwrites', () => temp(async root=>{
 const raw="APP_MODE=local-secure\nDATA_DIR='/previous/mac data'\nPORT=8888\n";
 await fs.writeFile(path.join(root,'.env'),raw);
 const cfg=await M.prepareConfiguration(root,'/irrelevant',async()=>{throw Error('must not ask');});
 assert.equal(cfg.DATA_DIR,'/previous/mac data'); assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),raw);
}));
test('Mac launcher refuses to silently abandon a legacy data folder', () => temp(async root=>{
 await fs.mkdir(path.join(root,'data-secure'));
 await assert.rejects(()=>M.prepareConfiguration(root,'/unused',async()=>'시작'),/기존 data-secure/);
 assert.equal(await M.readConfiguration(root),null);
}));
test('Mac a fresh program folder can point back to the same existing Mac records', () => temp(async root=>{
 const data=M.defaultConfiguration(path.join(root,'home')).DATA_DIR;
 await fs.mkdir(data,{recursive:true}); await fs.writeFile(path.join(data,'accounts.json'),'existing bytes');
 const cfg=await M.prepareConfiguration(root,path.join(root,'home'),async()=>'시작');
 assert.equal(cfg.DATA_DIR,data); assert.equal(await fs.readFile(path.join(data,'accounts.json'),'utf8'),'existing bytes');
}));
test('Mac chosen local config overrides unrelated inherited app paths',()=>{
 const c=M.childEnvironment({APP_MODE:'local-secure',PORT:'8787',DATA_DIR:'/correct'}, {APP_MODE:'cloud',DATA_DIR:'/wrong',TLS_CERT:'/wrong.pem',EXTERNAL_BACKUP_DIR:'/wrong',PATH:'/usr/bin',PT_DATA_KEY:'unsafe',NODE_TLS_REJECT_UNAUTHORIZED:'0'});
 assert.equal(c.DATA_DIR,'/correct'); assert.equal(c.APP_MODE,'local-secure');
 assert.equal(c.TLS_CERT,undefined); assert.equal(c.EXTERNAL_BACKUP_DIR,undefined);
 assert.equal(c.PT_DATA_KEY,'unsafe'); assert.equal(c.NODE_TLS_REJECT_UNAUTHORIZED,'0'); // preflight rejects, never hides these
});
test('Mac port conflict is reported without terminating or replacing the listener',async()=>{
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try { await assert.rejects(()=>M.assertPortAvailable({PORT:String(server.address().port),HOST:'127.0.0.1'}),/사용 중/);assert.ok(server.listening); }
 finally { await new Promise(r=>server.close(r)); }
});
test('Mac port probe releases a free port after checking it',async()=>{
 const reserve=net.createServer();await new Promise(r=>reserve.listen(0,'127.0.0.1',r)); const port=reserve.address().port; await new Promise(r=>reserve.close(r));
 await M.assertPortAvailable({PORT:String(port),HOST:'127.0.0.1'});
 const server=net.createServer();await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});await new Promise(r=>server.close(r));
});
