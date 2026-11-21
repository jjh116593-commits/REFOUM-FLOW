'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
const {passwordRecord,unlockVault,seal,derive}=require('./local-auth.cjs'),{atomicWrite,assertServerStopped}=require('./durable-io.cjs');
async function changeAccount(dir,adminPassword,action){
 await assertServerStopped(dir);const file=path.join(dir,'accounts.json'),cfg=JSON.parse(await fs.readFile(file,'utf8'));
 const key=unlockVault(cfg,adminPassword);
 try{
  const owner=cfg.users.find(x=>x.role==='owner');
  if(action.type==='add'){
   if(!/^[A-Za-z0-9_.@-]{3,60}$/.test(action.username||'')||cfg.users.some(x=>x.username===action.username))throw Error('아이디 형식·중복을 확인하세요.');
   if(cfg.users.length>=100)throw Error('계정은 최대 100개입니다.');
   cfg.users.push({id:crypto.randomUUID(),username:action.username,role:'staff',active:true,...passwordRecord(action.password)});
  }else if(action.type==='admin-password'){
   Object.assign(owner,passwordRecord(action.password));cfg.wrapSalt=crypto.randomBytes(16).toString('base64');
   const wrap=derive(action.password,cfg.wrapSalt);try{cfg.wrappedKey=seal(key.toString('base64'),wrap);}finally{wrap.fill(0);}
  }else{
   const target=cfg.users.find(x=>x.username===action.username&&x.role==='staff');if(!target)throw Error('직원 계정만 변경할 수 있습니다.');
   if(action.type==='password')Object.assign(target,passwordRecord(action.password));
   else if(action.type==='disable')target.active=false;
   else if(action.type==='enable')target.active=true;
   else throw Error('지원하지 않는 계정 작업입니다.');
  }
  const checkedKey=unlockVault(cfg,action.type==='admin-password'?action.password:adminPassword);
  try{if(!checkedKey.equals(key))throw Error('암호화 키 유지 검사 실패');}finally{checkedKey.fill(0);}
  await atomicWrite(file,JSON.stringify(cfg));return cfg.users.map(({id,username,role,active})=>({id,username,role,active:active!==false}));
 }finally{key.fill(0);}
}
module.exports={changeAccount};
