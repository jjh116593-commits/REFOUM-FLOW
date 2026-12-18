'use strict';
// The build embeds only the expected before/after digests from both 173 launchers.
const release=/*RELEASE*/null;
const fs=require('node:fs'),path=require('node:path'),{createHash,randomUUID}=require('node:crypto');
const {parseEnv}=require('node:util');
const hash=b=>b===null?null:createHash('sha256').update(b).digest('hex');
const json=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
const encode=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const check=(value,msg)=>{if(!value)throw Error(msg);};
const stat=p=>fs.lstatSync(p,{throwIfNoEntry:false});
const ctl='server-start.cjs',exe='REFOUM-Flow-Unified.exe';
const receipts=['fix67-staff-r10.json','cumulative-verified-fix66-r5.json'];
const lists=['SHA256SUMS.txt','APPLICATION_SHA256SUMS.txt'];
const same=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;
function at(root,name){
 let dest=root;
 for(const part of name.split('/')){
  check(!!part&&!['.','..'].includes(part)&&!/[\\:]/.test(part),'잘못된 패치 경로입니다.');
  dest=path.join(dest,part);
  check(!stat(dest)?.isSymbolicLink(),'연결된 파일은 변경하지 않습니다. '+name);
 }
 return dest;
}
function read(file){
 const s=stat(file);
 if(!s)return null;
 check(s.isFile()&&!s.isSymbolicLink(),'일반 파일이 필요합니다. '+path.basename(file));
 return fs.readFileSync(file);
}
function write(file,bytes){
 if(bytes===null){fs.unlinkSync(file);return;}
 const temp=file+'.'+randomUUID()+'.tmp';
 try{
  fs.writeFileSync(temp,bytes,{flag:'wx',flush:true,mode:0o600});
  fs.renameSync(temp,file);
 }finally{if(stat(temp))fs.unlinkSync(temp);}
}
function updateList(bytes,files){
 const text=bytes.toString('utf8'),bom=text.startsWith('\uFEFF')?'\uFEFF':'',newline=text.includes('\r\n')?'\r\n':'\n';
 const left=new Map(Object.entries(files)),rows=text.slice(bom.length).trimEnd().split(/\r?\n/);
 const result=rows.map(line=>{
  const m=/^([a-f0-9]{64})([ \t]+\*?)(.+)$/i.exec(line);
  check(m,'기존 파일 검사 목록의 형식을 확인하세요.');
  const key=m[3].replace(/\\/g,'/').replace(/^\.\//,'').toLowerCase();
  if(!Object.hasOwn(files,key))return line;
  const item=left.get(key);
  check(item&&item[0]===m[1].toLowerCase(),'검사 목록과 설치 파일이 다릅니다. '+key);
  left.delete(key);
  return item[1]+m[2]+m[3];
 });
 for(const [file,hashes] of left)result.push(hashes[1]+'  '+file);
 return Buffer.from(bom+result.join(newline)+newline);
}
function layout(folder,base){
 const root=fs.realpathSync.native(folder);
 const pkg=json(read(at(root,'package.json')));
 check(pkg.name==='physio-board'&&pkg.version==='1.9.173','FLOW 서버 1.9.173 전용입니다.');
 const env=parseEnv(read(at(root,'.env')).toString('utf8').replace(/^\uFEFF/,''));
 check((env.APP_MODE||'local-secure')==='local-secure','내부망 암호화 서버용 패치입니다.');
 const data=fs.realpathSync.native(path.resolve(root,env.DATA_DIR||'data-secure'));
 let app=null;
 if(base){
  const launcher=fs.realpathSync.native(base);
  const profile=read(at(launcher,'OneClick/server-profile.json'));
  if(profile){
   const known=json(profile);
   check(same(root,fs.realpathSync.native(known.folder)),'등록한 서버 폴더와 다릅니다.');
   if(known.dataDir)check(same(data,fs.realpathSync.native(known.dataDir)),'등록한 자료 위치와 다릅니다.');
  }
  app=at(launcher,'App');
  check(stat(app)?.isDirectory(),'통합 앱 설치 위치를 확인하세요.');
 }
 const backup=at(root,'REFOUM_before_1.8.0');
 return {root,data,app,backup};
}
function plan(loc){
 const {root,app,backup}=loc;
 const saved=!!stat(backup);
 let inventory;
 if(saved){
  inventory=json(read(at(backup,'restore.json')));
  check(inventory.patch==='1.8.0'&&inventory.launcher===!!app,'백업과 설치 구성이 다릅니다.');
 }
 const items=[];
 function original(area,name){
  const key=area+'/'+name;
  if(!saved)return read(at(area==='app'?app:root,name));
  const bytes=read(at(backup,key));
  check(hash(bytes)===inventory.before[key],'백업이 변경되었습니다. '+name);
  return bytes;
 }
 function add(area,name,old,next){
  const dest=at(area==='app'?app:root,name),before=hash(old),after=hash(next);
  const current=hash(read(dest));
  check(current===before||(saved&&current===after),'다른 변경이 있어 중단했습니다. '+name);
  items.push({key:area+'/'+name,dest,old,next,before,after,current});
 }
 // Select one complete baseline, including the controller, before writing.
 const page='public/index.html';
 const installedPage=hash(original('server',page));
 const prior=release.bases.find(p=>p.files[page]===installedPage);
 const files=Object.fromEntries(Object.entries(release.files).map(([key,[base,next]])=>
  [key,[prior?.files[key]??base,next]]));
 for(const [name,[before,after]] of Object.entries(files)){
  const optional=name.startsWith('tests/');
  if(optional&&saved&&!Object.hasOwn(inventory.before,'server/'+name)){
   check(!stat(at(root,name)),'백업 후 테스트 파일이 추가됐습니다. '+name);delete files[name];continue;
  }
  const old=original('server',name),next=read(at(__dirname,'files/'+name));
  if(optional&&!saved&&!old){delete files[name];continue;}
  check(hash(old)===before,'원본이 v1.9.173, v1.9.173.2 또는 v1.9.173.3과 일치하지 않습니다. '+name);
  check(hash(next)===after,'패치 압축을 다시 풀어 주세요. '+name);
  add('server',name,old,next);
 }
 for(const name of lists){
  if(saved&&!Object.hasOwn(inventory.before,'server/'+name)){
   check(read(at(root,name))===null,'백업 이후 검사 목록이 추가되었습니다. '+name);
   continue;
  }
  const old=original('server',name);
  if(old)add('server',name,old,updateList(old,files));
 }
 if(app){
  const old=original('app',ctl),id=hash(old);
  const family=prior?Object.keys(prior.controllers).find(key=>prior.controllers[key]===id):id;
  check(Object.hasOwn(release.controllers,family),'등록된 실행기가 지원하는 1.9.173 버전과 다릅니다.');
  const next=read(at(__dirname,'pins/'+family+'.cjs'));
  check(hash(next)===release.controllers[family],'실행기 패치가 손상되었습니다.');
  // Keep every original integrity check, including the optional test files.
  const pins=JSON.parse(old.toString('utf8').match(/const RELEASE_173_FILES=(\{[^\r\n]+\});/)[1]);
  for(const [name,digest] of Object.entries(pins)){
   if(Object.hasOwn(release.files,name))continue;
   const bytes=read(at(root,name));
   if(bytes===null&&/^tests\/[^/]+\.test\.cjs$/.test(name))continue;
   check(hash(bytes)===digest,'설치된 원본 파일의 버전이 다릅니다. '+name);
  }
  add('app',ctl,old,next);
  const exeHash=hash(read(at(app,exe)));
  let count=0;
  for(const name of receipts){
   if(saved&&!Object.hasOwn(inventory.before,'app/'+name))continue;
   const prior=original('app',name);
   if(!prior)continue;
   const receipt=json(prior);
   if(receipt.controller?.toLowerCase()!==id)continue;
   check(exeHash&&receipt.exe?.toLowerCase()===exeHash&&receipt.release==='1.9.173','설치 확인 정보가 현재 앱과 다릅니다.');
   add('app',name,prior,encode({...receipt,controller:hash(next)}));
   count++;
  }
  check(count>0,'일치하는 1.9.173 설치 확인 파일이 없습니다.');
 }
 return {items,saved};
}
function prepare(loc,items){
 const stage=loc.backup+'.stage-'+randomUUID();
 fs.mkdirSync(stage,{mode:0o700});
 const before={};
 for(const row of items){
  before[row.key]=row.before;
  if(row.old===null)continue;
  const copy=at(stage,row.key);
  fs.mkdirSync(path.dirname(copy),{recursive:true,mode:0o700});
  write(copy,row.old);
  check(hash(read(copy))===row.before,'백업 확인 실패');
 }
 write(at(stage,'restore.json'),encode({patch:'1.8.0',launcher:!!loc.app,before}));
 fs.renameSync(stage,loc.backup);
}
function run(mode,folder,base){
 check(['check','apply','rollback'].includes(mode),'작업 종류를 확인하세요.');
 const [major,minor]=process.versions.node.split('.').map(Number);
 check(major>22||major===22&&minor>=16,'서버의 Node.js 22.16 이상이 필요합니다.');
 const loc=layout(folder,base),lock=at(loc.data,'server.lock');
 if(mode==='check'){
  const {items}=plan(loc);
  const mark=items.every(i=>i.current===i.after)?'적용됨':items.every(i=>i.current===i.before)?'적용 전':'부분 적용 · 다시 적용하거나 복원하세요';
  return mark+(stat(lock)?' · 서버 실행 또는 잠금 상태':' · 서버 잠금 없음');
 }
 let handle;
 try{
  try{handle=fs.openSync(lock,'wx',0o600);}
  catch(e){if(e.code==='EEXIST')throw Error('서버를 정상 종료한 후 다시 실행하세요. 기존 잠금은 보존했습니다.');throw e;}
  fs.writeFileSync(handle,String(process.pid));
  const {items,saved}=plan(loc);
  const restore=mode==='rollback';
  if(restore)check(saved,'이 패치로 만든 백업이 없습니다.');
  if(!saved)prepare(loc,items);
  const target=restore?'before':'after',pending=items.filter(row=>row.current!==row[target]);
  const applied=[];
  try{
   for(const row of pending){
    check(hash(read(row.dest))===row.current,'작업 중 파일이 변경되었습니다. '+row.key);
    write(row.dest,restore?row.old:row.next);
    applied.push(row);
   }
   for(const row of items)check(hash(read(row.dest))===row[target],'설치 확인 실패. '+row.key);
   if(!restore){
    if(loc.app){
     const controller=at(loc.app,ctl);
     delete require.cache[require.resolve(controller)];
     const validated=require(controller).assertQuickWork(loc.root);
     check(validated.sha256===release.files['public/index.html'][1],'실행기 점검 실패');
    }
    for(const row of items.filter(i=>i.key.startsWith('server/server/')||i.key==='server/public/flow180.js')){
     const result=require('node:child_process').spawnSync(process.execPath,['--check',row.dest],{windowsHide:true,timeout:30000});
     check(result.status===0,'설치 후 문법 점검 실패. '+row.key);
    }
   }
  }catch(e){
   for(const row of applied.reverse()){
    check(hash(read(row.dest))===row[target],'작업 중 추가 변경이 있습니다. 백업을 확인하세요.');
    write(row.dest,restore?row.next:row.old);
   }
   for(const row of applied)check(hash(read(row.dest))===row.current,'자동 복구 검증 실패. '+row.key);
   throw Error('변경 파일 자동 복구 완료 · '+(e.code||e.message));
  }
  // Retain the historical backup but allow a later installation after a
  // separate native update has legitimately changed the receipt and EXE.
  if(restore)fs.renameSync(loc.backup,loc.backup+'.restored-'+randomUUID());
  return restore?'복원 완료 · 패치 전 프로그램 파일로 돌아왔습니다.':'적용 완료 · RE:FOUM FLOW v1.8.0';
 }finally{
  if(handle!==undefined){
   fs.closeSync(handle);
   if(read(lock)?.toString()===String(process.pid))fs.unlinkSync(lock);
  }
 }
}
if(require.main===module){
 try{console.log(run(...process.argv.slice(2)));}
 catch(e){console.error('패치 중단 · '+(e.code||e.message));process.exitCode=1;}
}
module.exports={run};
