'use strict';
module.exports=({patch,read,local})=>{
 const a='server/admission186.cjs',s='server/server.cjs',h='server/history191.cjs';
 const edit=(from,to)=>patch(a,from,to);
 // Confirmation is deliberate staff input. Never infer it from a sound, view, claim or reply.
 edit('receivedAt:a?.receivedAt||0','receivedAt:a?.receivedAt||0,confirmedAt:a?.confirmedAt||0');
 edit("playedAt:0,receivedAt:0,arrived:true","playedAt:0,receivedAt:0,confirmedAt:0,arrived:true");
 edit("   if(d.action==='reply'){",`   if(d.action==='confirm'){
    if(a.confirmedAt)fail(409,'이미 확인된 요청입니다.');
    record.confirmedAt=at;
   }else if(d.action==='reply'){`);
 edit("['call','cancel','release','reply','return','play','received']","['call','cancel','release','reply','return','play','received','confirm']");
 edit("['reply','return','play','received']","['reply','return','play','received','confirm']");
 edit("    if(d.action==='reply'||d.action==='play'){",`    if(d.action==='confirm'&&!match)fail(409,'현재 수신 화면에서 확인하세요.');
    if(d.action==='reply'||d.action==='play'||d.action==='confirm'){`);
 edit('   const {next,playText}=transition',`   if(d.action==='confirm'){
    const q=s.queue.find(r=>r.id===d.queueId&&r.status==='waiting');
    const a=q?.admission186;
    if(a?.calledAt===d.calledAt&&a.status==='sent'&&!q.away&&a.confirmedAt)return read(s,at);
   }
   const {next,playText}=transition`);
 edit('   broadcast();',`   if(d.action==='confirm'||d.action==='reply')require('./metrics189.cjs').phase(d.action==='confirm'?'staff196':'reply196',Math.max(0,at-d.calledAt));
   broadcast();`);
 // Count distinct signed-in desk sessions, not PC identities or windows.
 edit(' function multi(){',` function deskSessions(){
  const users=new Set();
  for(const c of live)if(c.station==='frontdesk'&&alive(c))users.add(c.token);
  return users.size;
 }
 function multi(){`);
 edit('data.multipleDesks=multi();','data.deskSessions=deskSessions();data.multipleDesks=multi();');
 edit('const prev=online(),multiBefore=multi();','const before=deskSessions();');
 edit('refresh(prev===online()&&multiBefore===multi()?c:null);','refresh(before===deskSessions()?c:null);');
 patch('server/metrics189.cjs',"'admitReceipt195','failed'","'admitReceipt195','staff196','reply196','failed'");
 const monitor=local('resources.js');
 patch(s,'const health188=',monitor+'\nconst health188=');
 patch(s,'live195:monitor195.snapshot(),','live195:monitor195.snapshot(),resources196:resourceReport196(),');
 patch(s,'monitor195?.trim(now);',`monitor195?.trim(now);
 if(localAuth){
  for(const [token,item] of localAuth.sessions)if(item.expires<=now)localAuth.sessions.delete(token);
  sampleResources196(now);
 }`);
 // A partial permission change must close an admission feed even if chat remains allowed.
 patch(s,'client.user=fresh;res.write',`if(client.closeAdmission&&!admission186.canUse(fresh)){detach();res.end();return;}client.user=fresh;res.write`);
 // Bounded transient lookup; preserve original first-match and actor checks.
 patch(s,'   const found=b.ids.filter(id=>{\n    const prior=snap.requests?.find(r=>r.id===id)||records193.get(id);',`   const byId=new Map(),wanted=new Set(b.ids);
   for(const r of snap.requests||[]){
    if(!wanted.size)break;
    if(wanted.delete(r.id))byId.set(r.id,r);
   }
   const found=b.ids.filter(id=>{
    const prior=byId.get(id)||records193.get(id);`);
 // Only committed, replacement-only local store snapshots participate.
 patch('server/store.cjs','this.state=frozen;const hour=',"this.state=frozen;if(this.secure&&split)require('./history191.cjs').committed196(frozen);const hour=");
 patch(h,'function bedRows(s){',`const committed196=new WeakMap();
function markCommitted(s){committed196.set(s,null)}
function bedRows(s){`);
 patch(h,'module.exports={bedRows,draft,','module.exports={committed196:markCommitted,bedRows,draft,');
 patch(h,' const v=new Set(),p=new Set();',` const cached=committed196.get(s);
 if(cached)return {...s,visits:cached.visits.slice(),patients:cached.patients.slice(),sessions:cached.sessions.slice()};
 const v=new Set(),p=new Set();`);
 patch(h,' return {...s,visits:s.visits.filter(x=>v.has(x.id)),patients:s.patients.filter(x=>p.has(x.id)),sessions:s.sessions.filter(x=>v.has(x.visitId))};',` const rows={visits:s.visits.filter(x=>v.has(x.id)),patients:s.patients.filter(x=>p.has(x.id)),sessions:s.sessions.filter(x=>v.has(x.visitId))};
 if(committed196.has(s))committed196.set(s,{visits:rows.visits.slice(),patients:rows.patients.slice(),sessions:rows.sessions.slice()});
 return {...s,...rows};`);
 patch('server/signal-team.cjs','const full=s;s=require("./history191.cjs").bedRows(s);','const full=s;if(!only||only.kind===\'bed\')s=require("./history191.cjs").bedRows(s);');
 // Shorter CPU slices during full backups. Keep the original envelope and atomic file path.
 patch(h,'let deadline=performance.now()+3,batch=0;', 'let deadline=performance.now()+2,batch=0;');
 patch(h,'batch>=256*1024','batch>=128*1024');
 patch(h,'deadline=performance.now()+3;batch=0;','deadline=performance.now()+2;batch=0;');
};
