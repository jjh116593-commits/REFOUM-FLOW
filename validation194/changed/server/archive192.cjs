'use strict';
// Single-writer, encrypted copy-on-write snapshots. board.enc is the only commit
// point. Its decrypted split root deliberately is NOT a valid legacy board.
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {seal,unseal}=require('./local-auth.cjs'),{atomicWrite}=require('./durable-io.cjs');
const H=require('./history191.cjs'),C=require('../src/core.js');
const fields=['patients','visits','sessions'],FORMAT='RF-HISTORY-192',PAGE=512;
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function ensure(ok){if(!ok)throw Error('과거 기록 검증 실패. 원본과 백업을 보존하고 복구 검사를 진행하세요.')}
function token(key,k,rows){
 return crypto.createHmac('sha256',key).update(FORMAT+'|'+k+'|').update(JSON.stringify(rows)).digest('hex');
}
async function readBlock(dir,key,k,id){
 ensure(/^[0-9a-f]{64}$/.test(id));
 const data=await fs.readFile(path.join(dir,id+'.enc'),'utf8');
 const block=unseal(JSON.parse(data),key);
 ensure(block.field===k&&Array.isArray(block.rows)&&block.rows.length<=PAGE&&token(key,k,block.rows)===id);
 return block.rows;
}
async function decode(dir,raw,key){
 const root=unseal(raw,key);
 if(root?.format!==FORMAT)return root;
 ensure(root.board?.revision===root.revision);
 const board=root.board;
 for(const k of fields){
  const out=[],live=board[k],p=root.pages[k];let j=0;
  ensure(Array.isArray(live)&&Array.isArray(p));
  for(const [i,n,id] of p){
   ensure(Number.isSafeInteger(i)&&i>=out.length&&i-out.length<=live.length-j);
   while(out.length<i)out.push(live[j++]);
   const rows=await readBlock(path.join(dir,'history192'),key,k,id);
   ensure(rows.length===n&&n>0);out.push(...rows);
  }
  while(j<live.length)out.push(live[j++]);
  ensure(out.length===root.lengths[k]);board[k]=out;
 }
 C.validate(board);return board;
}
async function readCurrent(dir,key){
 return decode(dir,JSON.parse(await fs.readFile(path.join(dir,'board.enc'),'utf8')),key);
}
function same(a,b){ensure(JSON.stringify(a)===JSON.stringify(b))}
// A cached block contains only recursively frozen rows. Verify each reference,
// including the order and length, before skipping the page scan and allocation.
// The containing arrays are mutable, so their identity or revision alone is unsafe.
function samePage(block,src,start,end){
 if(!block||block.rows.length!==end-start)return false;
 for(let i=start;i<end;i++)if(src[i]!==block.rows[i-start])return false;
 return true;
}
async function writeChecked(file,bytes,key,state){
 await atomicWrite(file,bytes);
 const saved=await fs.readFile(file,'utf8');
 ensure(saved===bytes);
 const restored=unseal(JSON.parse(saved),key);C.validate(restored);same(restored,state);
}
class History {
 constructor(dir,key,authFile){
  this.authFile=authFile||path.join(dir,"accounts.json");
  this.dir=dir;this.key=key;this.root=path.join(dir,'history192');this.file=path.join(dir,'board.enc');
  this.cache=new Map();this.info={mode:'single',pages:0,bytes:0,verified:0};
 }
 async open(raw){
  // Never treat a missing page as a new installation.
  let s;
  try{s=await decode(this.dir,raw,this.key)}catch{throw Error('암호화 자료 또는 연결된 이력 파일을 읽을 수 없습니다. 원본을 보존하고 복구하세요.')}
  const input=C.normalizeState(s);
  if(input.visits.length<128)return input;
  const old=unseal(raw,this.key).format===FORMAT;
  this.split=old;
  if(old)this.info.mode='split';
  const full=H.draft(input);
  try{
   const size=Buffer.byteLength(JSON.stringify(raw)),space=await fs.statfs(this.dir);
   ensure(space.bavail*space.bsize>size*4+8*1024*1024);
   await fs.mkdir(this.root,{recursive:true,mode:0o700});
   const first=path.join(this.dir,'backups','before-split192.enc');
   // Tested under the exclusive store lock before accepting any requests.
   if(!old){
    let present=true;
    try{await fs.access(first)}catch(e){if(e.code!=='ENOENT')throw e;present=false}
    if(!present){
     // Save companion files without ever copying plaintext deployment secrets.
     const extras=[];
     for(const name of ['messages.enc','dock-work.enc','accounts.json']){
      const file=name==='accounts.json'?this.authFile:path.join(this.dir,name);
      let bytes;try{bytes=await fs.readFile(file,'utf8')}catch(e){if(e.code==='ENOENT')continue;throw e}
      const resource=JSON.parse(bytes);
      if(name==='accounts.json')ensure(resource.wrappedKey&&Array.isArray(resource.users));
      else if(name==='messages.enc')ensure(Array.isArray(unseal(resource,this.key).messages));
      else ensure(unseal(resource,this.key).version===1);
      extras.push([name,bytes]);
     }
     ensure(space.bavail*space.bsize>size*4+extras.reduce((v,[,b])=>v+Buffer.byteLength(b),0)+8*1024*1024);
     const copy=await fs.mkdtemp(path.join(this.dir,'backups','before-split192-'));
     for(const [name,bytes] of extras){
      const dest=path.join(copy,name);
      await atomicWrite(dest,bytes);ensure(await fs.readFile(dest,'utf8')===bytes);
     }
     await writeChecked(first,JSON.stringify(raw),this.key,s);
    }else {
     const previous=unseal(JSON.parse(await fs.readFile(first,'utf8')),this.key);C.validate(previous);
    }
   }
   this.fullSize193=old?Buffer.byteLength(H.stringify(full))*1.35:size;
   const trial=await this.pack(full);
   const restored=await decode(this.dir,JSON.parse(trial.bytes),this.key);
   same(restored,full);
   this.ready=true;this.accept(trial,false);
   this.info.verified=Date.now();
  }catch(e){
   if(old)throw e;
   this.info.mode='deferred';this.ready=false;
   console.error('이력 분리 사전 검사 실패. 전체 저장 방식 유지. 디스크와 백업을 확인하세요.');
  }
  return full;
 }
 async block(field,offset,rows){
  const prev=this.cache.get(field+':'+offset);
  if(prev&&prev.rows.length===rows.length&&rows.every((r,i)=>r===prev.rows[i]))return prev;
  const id=token(this.key,field,rows);
  const file=path.join(this.root,id+'.enc');
  let exists=true;
  try{await fs.access(file)}catch(e){if(e.code!=='ENOENT')throw e;exists=false}
  if(!exists)await atomicWrite(file,JSON.stringify(seal({field,rows},this.key)));
  const saved=await readBlock(this.root,this.key,field,id);
  same(saved,rows);
  return {id,rows};
 }
 async pack(state){
  const pages={},lengths={},board={...state},cache=new Map();
  for(const k of fields){
   const src=state[k],refs=pages[k]=[],live=board[k]=[];lengths[k]=src.length;
   for(let i=0;i<src.length;i+=PAGE){
    const end=Math.min(src.length,i+PAGE);
    const key=k+':'+i,prev=this.cache.get(key);
    if(samePage(prev,src,i,end)){
     cache.set(key,prev);refs.push([i,end-i,prev.id]);continue;
    }
    let start=i;
    while(start<end){
     if(!H.archived(src[start])){live.push(src[start++]);continue}
     let pos=start+1;while(pos<end&&H.archived(src[pos]))pos++;
     // Small interleaved groups stay live, avoiding many tiny files.
     if(pos-start<32){for(let j=start;j<pos;j++)live.push(src[j]);}
     else{
      const part=await this.block(k,start,src.slice(start,pos));
      cache.set(k+':'+start,part);refs.push([start,pos-start,part.id]);
     }
     start=pos;
    }
   }
  }
  const root={format:FORMAT,revision:state.revision,pages,lengths,board};
  const bytes=JSON.stringify(seal(root,this.key));
  return {bytes,cache};
 }
 accept(p,active){
  this.cache=p.cache;this.info.pages=p.cache.size;this.info.bytes=Buffer.byteLength(p.bytes);
  if(active)this.split=true;
  this.info.mode=this.split?'split':p.cache.size?'ready':'single';
 }
 async save(state,metrics){
  const start=performance.now();
  const candidate=await this.pack(state);
  metrics.phase('prepare',performance.now()-start);
  const at=performance.now();
  await atomicWrite(this.file,candidate.bytes);
  this.accept(candidate,true);metrics.phase('write',performance.now()-at);
 }
 async materialize(state){
  if(!this.split)return;
  const latest=await readCurrent(this.dir,this.key);
  same(latest,state);
  const bytes=H.encodeBoard(latest,this.key);
  const verified=unseal(JSON.parse(bytes),this.key);C.validate(verified);same(verified,latest);
  // A verified standalone fallback, including every acknowledged post-upgrade write.
  await writeChecked(path.join(this.dir,'backups','latest-compatible192.enc'),bytes,this.key,latest);
  await atomicWrite(this.file,bytes);
  this.split=false;this.info.mode='single';
 }
}
module.exports={History,readCurrent,decode,FORMAT,digest};
