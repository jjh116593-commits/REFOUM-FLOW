'use strict';
const crypto=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');
const {atomicWrite}=require('./durable-io.cjs');
const {normalize}=require('./permissions.cjs');
const deriveAsync=(p,s)=>new Promise((resolve,reject)=>crypto.scrypt(p,Buffer.from(s,'base64'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024},(e,k)=>e?reject(e):resolve(k)));
const derive=(p,s)=>crypto.scryptSync(p,Buffer.from(s,'base64'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
function seal(value,key){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return {format:'PT-AES256-GCM-1',iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')};}
function unseal(e,key){if(e?.format!=='PT-AES256-GCM-1')throw Error('암호화 파일 형식 오류');const d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(e.iv,'base64'));d.setAuthTag(Buffer.from(e.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(e.data,'base64')),d.final()]).toString('utf8'));}
function passwordRecord(password){if(typeof password!=='string'||password.length<12||password.length>256)throw Error('비밀번호는 12~256자로 설정하세요.');const salt=crypto.randomBytes(16).toString('base64');return {salt,hash:derive(password,salt).toString('base64')};}
function verify(password,record){try{return crypto.timingSafeEqual(derive(password,record.salt),Buffer.from(record.hash,'base64'));}catch{return false;}}
async function createVault(dir,username,password){await fs.mkdir(dir,{recursive:true,mode:0o700});const names=await fs.readdir(dir);if(names.includes('board.enc')||names.includes('board.json')||names.includes('backups'))throw Error('기존 데이터가 있는 폴더에 새 암호화 키를 만들 수 없습니다. 원래 accounts.json을 복구하거나 새 빈 폴더를 사용하세요.');const file=path.join(dir,'accounts.json'),rec=passwordRecord(password),dataKey=crypto.randomBytes(32),wrapSalt=crypto.randomBytes(16).toString('base64');const cfg={version:1,wrapSalt,wrappedKey:seal(dataKey.toString('base64'),derive(password,wrapSalt)),users:[{id:crypto.randomUUID(),username,role:'owner',...rec}]};await fs.writeFile(file,JSON.stringify(cfg),{mode:0o600,flag:'wx'});return {cfg,key:dataKey};}
function unlockVault(cfg,password){const owner=cfg.users.find(u=>u.role==='owner');if(!owner||!verify(password,owner))throw Error('관리자 비밀번호가 올바르지 않습니다.');return Buffer.from(unseal(cfg.wrappedKey,derive(password,cfg.wrapSalt)),'base64');}
class LocalAuth{
 constructor(file){this.file=file;this.sessions=new Map();}
 async init(){this.cfg=JSON.parse(await fs.readFile(this.file,'utf8'));if(this.cfg.version!==1||!Array.isArray(this.cfg.users))throw Error('계정 파일 형식 오류');}
 login(username,password){const u=this.cfg.users.find(u=>u.username===username&&u.active!==false);if(!u||typeof password!=='string'||password.length>256||!verify(password,u))return null;const token=crypto.randomBytes(32).toString('hex');this.sessions.set(token,{id:u.id,role:u.role,username:u.username,expires:Date.now()+12*3600000});return {access_token:token,expires_in:12*3600};}
 async loginAsync(username,password){
  if(typeof username!=='string'||typeof password!=='string'||username.length>60||password.length>256)return null;
  const u=this.cfg.users.find(x=>x.username===username&&x.active!==false);
  // A dummy check avoids the fast-path username enumeration of a missing user.
  const record=u||this.cfg.users[0];let ok=false;
  try{const derived=await deriveAsync(password,record.salt);ok=crypto.timingSafeEqual(derived,Buffer.from(record.hash,'base64'));derived.fill(0);}catch{}
  if(!u||!ok)return null;
  const token=crypto.randomBytes(32).toString('hex');this.sessions.set(token,{id:u.id,role:u.role,username:u.username,expires:Date.now()+12*3600000});
  return {access_token:token,expires_in:12*3600};
 }
 get(token){const t=this.sessions.get(token);if(!t||t.expires<Date.now()){this.sessions.delete(token);return null;}const u=this.cfg.users.find(x=>x.id===t.id&&x.active!==false);if(!u){this.sessions.delete(token);return null;}return {id:u.id,role:u.role,username:u.username,nickname:u.nickname||'',permissions:normalize(u.role,u.permissions)};}
 logout(token){this.sessions.delete(token);}
 member(id){const x=this.cfg.users.find(u=>u.id===id);return x&&x.active!==false?{role:x.role,permissions:normalize(x.role,x.permissions)}:null;}
 listAccounts(){return this.cfg.users.map(x=>({id:x.id,username:x.username,role:x.role,permissions:normalize(x.role,x.permissions),active:x.active!==false}));}
 async setNickname(id,value){
  if(typeof value!=='string')throw Error('닉네임을 입력하세요.');
  const nickname=value.normalize('NFC').trim();
  if([...nickname].length>24||/[\p{C}\p{Zl}\p{Zp}]/u.test(nickname))throw Error('닉네임은 줄바꿈 없이 24자까지 입력하세요.');
  const next=structuredClone(this.cfg),u=next.users.find(x=>x.id===id&&x.active!==false);
  if(!u)throw Error('활성 계정을 확인하세요.');
  if(nickname)u.nickname=nickname;else delete u.nickname;
  await atomicWrite(this.file,Buffer.from(JSON.stringify(next),'utf8'));
  this.cfg=next;
  return {ok:true,nickname,username:u.username};
 }
 async manageAccount(input){
  const action=input?.action;
  if(!['create','update'].includes(action))throw Error('계정 작업을 확인하세요.');
  const cfg=this.cfg;let next=structuredClone(cfg);const username=String(input.username||'').trim();
  if(action==='create'){
   if(!/^[a-zA-Z0-9_.-]{3,40}$/.test(username))throw Error('아이디는 영문·숫자·점·밑줄로 3~40자입니다.');
   if(next.users.some(u=>u.username.toLowerCase()===username.toLowerCase()))throw Error('이미 존재하는 계정입니다.');
   if(!['staff','viewer','caller','radiology'].includes(input.role))throw Error('신규 계정 역할을 확인하세요.');
   const record=passwordRecord(input.password);next.users.push({id:crypto.randomUUID(),username,role:input.role,permissions:normalize(input.role,input.permissions),active:true,...record});
  }else{
   const u=next.users.find(x=>x.id===input.id);if(!u)throw Error('계정이 없습니다.');
   if(u.role==='owner')throw Error('현재 관리자 계정은 이 화면에서 변경할 수 없습니다.');
   if(!['staff','viewer','caller','radiology'].includes(input.role))throw Error('계정 역할을 확인하세요.');
   u.role=input.role;u.permissions=normalize(u.role,input.permissions);
   if(typeof input.active==='boolean')u.active=input.active;
   if(input.password)Object.assign(u,passwordRecord(input.password));
  }
  await atomicWrite(this.file,Buffer.from(JSON.stringify(next),'utf8'));
  this.cfg=next;
  this.sessions.clear(); // invalidate old sessions after changes
  return this.listAccounts();
 }
}
module.exports={derive,seal,unseal,passwordRecord,verify,createVault,unlockVault,LocalAuth};
