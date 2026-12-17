'use strict';
// Local development preview. Use a fresh, temporary workspace every time.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const net = require('node:net');
const loopback = '127.0.0.1';
async function freePort() {
  const server = net.createServer();
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, loopback, () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}
async function preview() {
  const app = path.resolve(__dirname, '..');
  if (require(path.join(app,'package.json')).version !== '1.9.173') throw Error('Use the included v1.9.173 preview workspace.');
  process.chdir(app);
  const port = await freePort();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-ui-test-'));
  process.on('exit', () => {
    try { fs.rmSync(dir, {recursive:true,force:true,maxRetries:2}); }
    catch { console.warn('임시 예시 데이터가 남아 있습니다.', dir); }
  });
  for (const key of Object.keys(process.env)) {
    if (!/^(SystemRoot|WINDIR|TEMP|TMP|TMPDIR|PATH|LANG|TZ|HOME|USERPROFILE)$/i.test(key)) delete process.env[key];
  }
  const origin = 'http://' + loopback + ':' + port;
  Object.assign(process.env,  {APP_MODE:'local-secure',HOST:loopback,PORT:String(port),
    PUBLIC_ORIGIN:origin,DATA_DIR:dir,FLOW_LUNCH_ENABLED:'0'});
  const auth = require('../server/local-auth.cjs');
  const core = require('../src/core.js');
  const password = 'Ui!' + crypto.randomBytes(12).toString('hex');
  const vault = await auth.createVault(dir, 'owner', password);
  const accounts = new auth.LocalAuth(path.join(dir,'accounts.json'));
  await accounts.init();
  for(const [username,role,name] of [['owner','owner','서윤'],['staff2','staff','민준'],['staff3','staff','지우'],['staff4','staff','수진'],['viewer','viewer','참관']]){
    if(role!=='owner')await accounts.manageAccount({action:'create',username,role,password});
    await accounts.setNickname(accounts.cfg.users.find(u=>u.username===username).id,name);
  }
  const time = Date.now()-1210000;
  let state = core.createState(time, false);
  const act = event => { state = core.reduce(state, event, time, 'owner'); };
  for (let i=state.beds.length; i<10; i++) act({type:'ADD_BED',areaId:'therapy'});
  for (const [index,name,chart,body,therapyId] of [[0,'예시가','00042','우측 어깨','heat'],[1,'예시다','00056','경추','heat'],[2,'예시나','00085','허리','ifc']]) {
    act({type:'ADMIT',bedId:state.beds[index].id,name,chart,body,therapies:[['heat','ifc','deep','traction','electric','paraffin'],['heat','ion','ifc'],['ifc','heat','electric']][index].map(therapyId=>therapyId==="ifc"?{therapyId,trackingMode:"timer"}:{therapyId})});
  }
  for(const [index,b] of state.beds.slice(0,2).entries()){const sessionId=state.sessions.find(t=>t.visitId===b.visitId&&t.therapyId==='heat').id;act({type:'START',sessionId}); if(index)act({type:'PAUSE',sessionId});}
  for (const [name,chart,body] of [['연습가','00115','좌측 어깨'],['연습나','00128','경추']]) {
    act({type:'QUEUE_ADD',chart,name,body,plannedTherapies:['heat']});
  }
  act({type:'FIX34_WAIT_REASON',queueId:state.queue[0].id,reason:'처방 확인 중'});
  act({type:'SET_EQUIPMENT_COUNTS',counts:{deep:2,laser:1,ion:1},expectedRevision:state.revision});
  state=core.reduce(state,{type:"TICK"},Date.now(),"owner");
  fs.writeFileSync(path.join(dir,'board.enc'),JSON.stringify(auth.seal(state,vault.key)));
  process.env.PT_DATA_KEY = vault.key.toString('base64');
  vault.key.fill(0);
  await require('../server/server.cjs').main();
  console.log('주소  '+origin+'\n암호  '+password);
  process.once('SIGTERM',()=>process.exit(0));
}
preview().catch(err=>{console.error(err.message);process.exit(1);});
