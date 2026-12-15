'use strict';
// Only for an empty TempDirectory owned by the test process.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const dir=fs.realpathSync(process.env.TEST_TRAVEL_DIR),pass=process.env.TEST_TRAVEL_PASSWORD;
if(path.dirname(dir)!==fs.realpathSync(os.tmpdir())||!path.basename(dir).startsWith('test-rf-travel-')||!pass)throw Error('Isolated test directory required');
const app=path.resolve(__dirname,'..');
process.chdir(app);
for(const key of Object.keys(process.env)){
 if(!/^(SystemRoot|WINDIR|TEMP|TMP|TMPDIR|PATH|LANG|TZ|HOME|USERPROFILE)$/i.test(key))delete process.env[key];
}
async function main(){
 const auth=require('../server/local-auth.cjs'),port=await new Promise((resolve,reject)=>{
  const s=require('node:net').createServer().on('error',reject).listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>resolve(n));});
 });
 const origin='http://127.0.0.1:'+port;
 const stored=path.join(dir,'accounts.json');
 if(!fs.existsSync(stored)){
  const vault=await auth.createVault(dir,'owner',pass);
  const accounts=new auth.LocalAuth(stored);
  await accounts.init();
  await accounts.manageAccount({action:'create',username:'staff2',role:'staff',password:pass});
  const state=require('../src/core.js').createState(Date.now(),false);
  fs.writeFileSync(path.join(dir,'board.enc'),JSON.stringify(auth.seal(state,vault.key)));
  vault.key.fill(0);
 }
 const key=auth.unlockVault(JSON.parse(fs.readFileSync(stored,'utf8')),pass);
 Object.assign(process.env,{HOST:'127.0.0.1',APP_MODE:'local-secure',PORT:String(port),PUBLIC_ORIGIN:origin,DATA_DIR:dir,PT_DATA_KEY:key.toString('base64'),FLOW_LUNCH_ENABLED:'0'});
 key.fill(0);
 await require('../server/server.cjs').main();
 console.log('READY '+origin);
}
main().catch(e=>{console.error(e.message);process.exit(1);});
