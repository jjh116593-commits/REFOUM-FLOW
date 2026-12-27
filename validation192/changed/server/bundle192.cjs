'use strict';
// Portable backups are already encrypted. Publish the manifest last. No path
// from a manifest is opened and a verified small .ptbackup stays compatible.
const fs=require('node:fs/promises'),crypto=require('node:crypto');
const {atomicWrite}=require('./durable-io.cjs');
const MiB=1024*1024,MAX=256*MiB,PART=16*MiB,FORMAT='RF-PARTS-192';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const part=(f,i)=>f+'.part'+String(i+1).padStart(3,'0');
function check(x){if(!x)throw Error('복구 묶음 크기, 분할 파일 또는 체크섬 오류. 원본 폴더를 보존하세요.')}
async function read(f,max){
 const stat=await fs.lstat(f);check(stat.isFile()&&stat.size>0&&stat.size<=max);
 const b=await fs.readFile(f);check(b.length===stat.size);return b;
}
async function write(file,raw,threshold=64*MiB){
 const b=Buffer.from(raw);check(b.length<=MAX);
 if(b.length<=threshold)return atomicWrite(file,b);
 const pieces=[];
 for(let i=0;i<b.length;i+=PART){
  const p=b.subarray(i,i+PART),f=part(file,pieces.length);
  await atomicWrite(f,p);const got=await read(f,PART);check(p.equals(got));pieces.push(hash(p));
 }
 await atomicWrite(file,JSON.stringify({format:FORMAT,size:b.length,checksum:hash(b),pieces}));
}
async function load(file){
 const b=await read(file,64*MiB);
 if(b.length>4096)return b.toString('utf8');
 const obj=JSON.parse(b);
 if(obj.format!==FORMAT)return b.toString('utf8');
 const {size,checksum,pieces}=obj;
 check(Number.isSafeInteger(size)&&size>0&&size<=MAX&&Array.isArray(pieces)&&pieces.length===Math.ceil(size/PART));
 const bytes=Buffer.alloc(size);
 for(let i=0;i<pieces.length;i++){
  const p=await read(part(file,i),PART);
  check(p.length===Math.min(PART,size-i*PART)&&hash(p)===pieces[i]);p.copy(bytes,i*PART);
 }
 check(hash(bytes)===checksum);return bytes.toString('utf8');
}
async function expire(file){
 const b=await read(file,64*MiB);
 let count=0;
 if(b.length<=4096&&JSON.parse(b).format===FORMAT){await load(file);count=JSON.parse(b).pieces.length}
 await fs.unlink(file);
 for(let i=0;i<count;i++)await fs.unlink(part(file,i));
}
module.exports={write,load,expire};
