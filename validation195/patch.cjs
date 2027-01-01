'use strict';
const fs=require('node:fs'),path=require('node:path');
function patch(root){
 const edit=(name,changes)=>{
  const file=path.join(root,name);
  let s=fs.readFileSync(file,'utf8');
  for(const [a,b] of changes){
   if(s.split(a).length!==2)throw Error(name+' unexpected base: '+a);
   s=s.replace(a,()=>b);
  }
  fs.writeFileSync(file,s);
 };
 for(const name of ['package.json','release.json','package-lock.json']){
  const file=path.join(root,name),o=JSON.parse(fs.readFileSync(file));
  if(o.version!=='1.9.194')throw Error(name);
  o.version='1.9.195';
  if(o.build==='1.9.194')o.build=o.version;
  if(o.packages?.[''])o.packages[''].version=o.version;
  fs.writeFileSync(file,JSON.stringify(o,null,2)+'\n');
 }
 edit('server/server.cjs',[
 ["patch:'1.9.194',uiRevision:'v1.9.194'","patch:RELEASE,uiRevision:'v'+RELEASE"],
 ["req.on('close',()=>{client.closeDiagnostics?.();client.closeAdmission?.();listeners.delete(client);if(client.duelReady)signalDuelRoster();clearInterval(heartbeat);});",`let closed=false;
   const detach=()=>{
    if(closed)return;
    closed=true;clearInterval(heartbeat);listeners.delete(client);
    for(const test of fix34CallTests.values())test.targets.delete(client);
    client.closeDiagnostics?.();client.closeAdmission?.();
    if(client.duelReady)signalDuelRoster();
   };
   res.once('close',detach);req.once('close',detach);
   if(res.destroyed||res.writableEnded)detach();`],
 ["const fresh=await authorize(req);if(chatOnly","const fresh=await authorize(req);if(closed||res.destroyed||res.writableEnded)return;if(chatOnly"],
 ["const cleanup=setInterval(()=>{for(const[k,v]of rate)","const cleanup=setInterval(()=>{const now=Date.now();for(const [key,test] of fix34CallTests)if(test.until<now)fix34CallTests.delete(key);records193.sweep();for(const[k,v]of rate)"]
 ]);
 edit('server/clinical193.cjs',[
 [' async retain(state){',` sweep(){
  const cutoff=Date.now()-period;
  for(const [id,r] of this.rows)if(r.at<=cutoff)this.rows.delete(id);
 }
 async retain(state){`]
 ]);
 edit('server/history191.cjs',[
 ['const rows=[];\n    for(let j=i;j<Math.min(v.length,i+256);j++)rows.push(rowJSON(v[j]));',`const end=Math.min(v.length,i+256);
    // Dense, plain JSON request rows are mutable. Serialize a batch in one pass.
    if(k==='requests'){
     yield (i?',':'')+JSON.stringify(v.slice(i,end)).slice(1,-1);
     continue;
    }
    const rows=new Array(end-i);
    for(let j=i;j<end;j++)rows[j-i]=rowJSON(v[j]);`],
 ["for(const part of boardJSON(value)){",`function* grouped(){
  let buffer='';
  for(const piece of boardJSON(value)){
   if(buffer.length+piece.length>32768&&buffer){yield buffer;buffer=''}
   buffer+=piece;
  }
  if(buffer)yield buffer;
 }
 for(const part of grouped()){`]
 ]);
}
module.exports=patch;
if(require.main===module)patch(process.argv[2]);
