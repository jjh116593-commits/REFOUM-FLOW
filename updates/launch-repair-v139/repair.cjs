'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=p=>fs.readFileSync(p);
const json=p=>JSON.parse(read(p).toString('utf8').replace(/^\uFEFF/,''));
function regular(p){const s=fs.lstatSync(p);if(!s.isFile()||s.isSymbolicLink())throw Error('Not a regular file: '+path.basename(p));return read(p);}
function atomic(p,bytes){const tmp=p+'.launch139-'+crypto.randomBytes(6).toString('hex');try{fs.writeFileSync(tmp,bytes,{flag:'wx'});fs.renameSync(tmp,p);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
function plan(server,app){
 const manifest=json(path.join(__dirname,'repair-manifest.json'));
 const pkg=json(path.join(server,'package.json'));
 if(pkg.name!=='physio-board'||pkg.version!=='1.9.139')throw Error('This repair requires the installed FLOW 1.9.139 release.');
 const controller=path.join(app,'server-start.cjs'),before=regular(controller),current=hash(before);
 const variant=manifest.controllers.find(x=>x.before===current||x.after===current);
 if(!variant)throw Error('Unknown launcher checksum. No files changed.');
 const next=regular(path.join(__dirname,variant.payload));if(hash(next)!==variant.after)throw Error('Repair payload checksum mismatch.');
 const receipt=path.join(app,variant.receipt),receiptBytes=regular(receipt),saved=json(receipt);
 const exe=regular(path.join(app,'REFOUM-Flow-Unified.exe'));
 if(saved.release!==variant.release||saved.controller!==current||saved.exe!==hash(exe))throw Error('Installed launcher receipt/EXE mismatch.');
 const result=require(path.join(__dirname,variant.payload)).assertQuickWork(server);
 if(result.patch!=='1.9.139')throw Error('Release validation failed.');
 return {controller,receipt,before,receiptBytes,next,after:variant.after,alreadyApplied:current===variant.after};
}
function run(mode,server,app){
 server=fs.realpathSync(server);app=fs.realpathSync(app);
 if(mode==='rollback'){
  const backups=path.join(app,'launch-repair-backups');
  const dirs=fs.readdirSync(backups).sort().reverse();let dir,j;
  for(const name of dirs){const d=path.join(backups,name);const candidate=json(path.join(d,'journal.json'));if(candidate.complete&&!candidate.rolledBack){dir=d;j=candidate;break;}}
  if(!j)throw Error('No completed repair backup.');
  const known=json(path.join(__dirname,'repair-manifest.json')).controllers.some(v=>v.before===j.before&&v.after===j.after&&v.receipt===j.receipt);
  if(!known||path.resolve(j.server)!==server)throw Error('Unknown rollback journal or different server.');
  const c=path.join(app,'server-start.cjs'),r=path.join(app,j.receipt);
  const prior=regular(path.join(dir,'controller.before.cjs')),receipt=regular(path.join(dir,'receipt.before.json'));
  if(hash(prior)!==j.before||hash(receipt)!==j.receiptBefore||hash(regular(c))!==j.after||hash(regular(r))!==j.receiptAfter)throw Error('Rollback checksum mismatch.');
  const now=read(c),nowReceipt=read(r);
  try{atomic(c,prior);atomic(r,receipt);}catch(e){atomic(c,now);atomic(r,nowReceipt);throw e;}
  j.rolledBack=true;atomic(path.join(dir,'journal.json'),Buffer.from(JSON.stringify(j,null,2)));
  return {ok:true,mode,restored:true};
 }
 const p=plan(server,app);
 if(mode==='check'||mode==='verify'||p.alreadyApplied)return {ok:true,mode,alreadyApplied:p.alreadyApplied,runtimeFiles:85};
 if(mode!=='apply')throw Error('Unsupported mode.');
 const nextReceipt=Buffer.from(JSON.stringify({...JSON.parse(p.receiptBytes.toString('utf8').replace(/^\uFEFF/,'')),controller:p.after},null,2));
 const dir=path.join(app,'launch-repair-backups',new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(4).toString('hex'));
 fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'controller.before.cjs'),p.before,{flag:'wx'});fs.writeFileSync(path.join(dir,'receipt.before.json'),p.receiptBytes,{flag:'wx'});
 const j={complete:false,server,before:hash(p.before),after:p.after,receipt:path.basename(p.receipt),receiptBefore:hash(p.receiptBytes),receiptAfter:hash(nextReceipt)};
 fs.writeFileSync(path.join(dir,'journal.json'),JSON.stringify(j,null,2));
 try{atomic(p.controller,p.next);atomic(p.receipt,nextReceipt);plan(server,app);j.complete=true;atomic(path.join(dir,'journal.json'),Buffer.from(JSON.stringify(j,null,2)));}
 catch(e){atomic(p.controller,p.before);atomic(p.receipt,p.receiptBytes);throw e;}
 return {ok:true,mode,repaired:true,backup:dir};
}
module.exports={run,plan};
if(require.main===module){try{console.log(JSON.stringify(run(process.argv[2],process.argv[3],process.argv[4])));}catch(e){console.error(e.message);process.exitCode=1;}}
