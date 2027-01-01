'use strict';
// Added to the existing local-only, permission-checked health response.
// No logins, addresses, charts, names, URLs or stable device identifiers retained.
function connectionCounters195(){
 const recent=new Map(),salt=crypto.randomBytes(32),limit=512,windowMs=120000;
 let reconnects=0;
 const key=c=>crypto.createHmac('sha256',salt).update(c.token).digest('hex')+':'+c.station;
 function trim(now){
  for(const [k,t] of recent)if(t>now||now-t>windowMs)recent.delete(k);
 }
 function attach(client,listeners){
  if(!client.token)return ()=>{};
  const group=listeners===clients?'board':listeners===chatClients?'chat':'admit';
  const id=group+':'+key(client);
  const another=()=>{for(const c of listeners)if(c!==client&&c.station===client.station&&c.token===client.token&&!c.res.destroyed&&!c.res.writableEnded)return true;return false;};
  trim(Date.now());
  if(recent.delete(id)&&!another())reconnects++;
  return ()=>{
   if(another())return;
   recent.delete(id);recent.set(id,Date.now());
   if(recent.size>limit)recent.delete(recent.keys().next().value);
  };
 }
 function snapshot(){
  const sessions=new Set();let streams=0;
  for(const group of [clients,chatClients,admission186.exclusive])for(const c of group){
   if(c.res.destroyed||c.res.writableEnded)continue;
   streams++;if(c.token)sessions.add(c.token);
  }
  const m=process.memoryUsage();
  return {sessions:sessions.size,streams,reconnects,heapMiB:Math.round(m.heapUsed/1048576),
   rssMiB:Math.round(m.rss/1048576),confirmations:records193.rows.size,callChecks:fix34CallTests.size,
   uptimeSeconds:Math.floor(process.uptime()),backupBusy:!!(store.backupJobs189||externalBackups?.running)};
 }
 return {attach,trim,snapshot};
}
