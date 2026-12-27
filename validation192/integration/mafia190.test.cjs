'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createArcade}=require('../server/arcade.cjs');
const P=require('../public/fix67/mini/party-rules.js');
const people=Array.from({length:9},(_,i)=>({id:'id'+i,name:'직원'+i}));
const users=people.slice(0,8).map((_,i)=>i);
const day={channel:'day',round:1};
const night={channel:'team',round:1};
const last=n=>n-1;
function match(){
 const events=[];
 const svc=createArcade({notify:ids=>events.push(ids)});
 const read=i=>svc.view(people[i],people).room;
 function act(i,action,data={}){
  const r=read(i);
  svc.command(people[i],people,{action,room:r?.id,seq:r?.seq,...data});
 }
 act(0,'create',{kind:'mafia',level:3});
 for(const i of users.slice(1))act(i,'join',{code:read(0).code});
 act(0,'start');
 const roles=users.map(i=>read(i).state.seats[i].role);
 const team=users.filter(i=>roles[i]==='mafia');
 const citizen=roles.indexOf('citizen');
 function tie(){
  for(const i of users)act(i,'vote',{target:(i+1)%8});
  assert.equal(read(0).state.stage,'night');
  assert.equal(read(0).state.history.at(-1).out,-1);
 }
 return {read,act,roles,team,citizen,events,tie};
}
test('Mafia discussion is per room, seat-bound, bounded and independent of ballot sequences',()=>{
 const {read,act}=match();
 assert.equal(read(8),null);
 assert.throws(()=>act(8,'say',{...day,text:'outsider',room:read(0).id}));
 act(0,'say',{...day,text:' 한글 입력 ',nonce:'message1',from:2});
 act(0,'say',{...day,text:' 한글 입력 ',nonce:'message1'});
 assert.deepEqual(read(1).state.talk,[{from:0,round:1,text:'한글 입력'}]);
 assert.deepEqual(read(1).messages,[]);
 for(const text of ['  ','a'.repeat(161),'a\nb',123])assert.throws(()=>act(1,'say',{...day,text}));
 for(const args of [{...night,text:'no'},{...day,round:2,text:'no'},
   {...day,phrase:'ask',target:0},{...day,phrase:'trust',target:9},{...day,phrase:'plan',target:3}])
   assert.throws(()=>act(0,'say',args));
 act(0,'pause');
 assert.throws(()=>act(1,'say',{...day,text:'paused'}));
 act(0,'resume');
 for(let j=0;j<70;j++)act(0,'say',{...day,text:'대화 '+j});
 assert.equal(read(1).state.talk.length,64);
 assert.equal(read(1).state.talk.at(-1).text,'대화 69');
 assert.equal(read(0).seq,0);
 act(0,'vote',{target:1});
 const peer=read(1).state;
 assert.equal(peer.submitted,1);
 assert.equal(peer.chosen,undefined);
 assert.equal(peer.picks,undefined);
 assert.equal(read(0).state.chosen,1);
 assert.throws(()=>act(0,'vote',{target:2}));
});
test('Night whispers reach only the living pair, expire at dawn, and cannot be replayed publicly',()=>{
 const {read,act,tie,team,roles,events,citizen}=match();
 const [a,b]=team;
 tie();
 assert.throws(()=>act(a,'say',{...day,text:'old'}));
 assert.throws(()=>act(citizen,'say',{...night,text:'intruder'}));
 assert.throws(()=>act(a,'say',{...night,phrase:'plan',target:b}));
 act(a,'say',{...night,text:'목표를 정해요'});
 assert.deepEqual(events.at(-1),team.map(i=>people[i].id));
 assert.equal(read(b).state.teamTalk[0].text,'목표를 정해요');
 act(b,'say',{...night,phrase:'plan',target:citizen});
 assert.equal(read(a).state.teamTalk.length,2);
 for(const i of users.filter(i=>!team.includes(i))){
  assert.doesNotMatch(JSON.stringify(read(i)),/목표를 정해요|함께 지목/);
  assert.equal(read(i).state.whisper,false);
 }
 for(const i of users)act(i,'vote',{target:roles[i]==='citizen'?-1:roles[i]==='police'?a:citizen});
 for(const i of users){
  const s=read(i).state;
  assert.equal(s.round,2);
  assert.deepEqual(s.teamTalk,[]);
  assert(s.seats.every(p=>p.alive));
  assert.equal(s.reports.length,roles[i]==='police'?1:0);
 }
 assert.throws(()=>act(a,'say',{...night,text:'delayed'}));
 for(const i of users)act(i,'vote',{target:i===a?citizen:a});
 assert(!read(a).state.seats[a].alive);
 assert.throws(()=>act(a,'vote',{target:citizen}));
 assert.throws(()=>act(a,'say',{...night,round:2,text:'dead'}));
 assert.throws(()=>act(b,'say',{...night,round:2,text:'alone'}));
 act(citizen,'leave');
 assert.throws(()=>act(b,'say',{...night,round:2,text:'late secret'}));
 assert.equal(read(b).messages.length,0);
});
test('Exit during the night erases private conversations even on an unfinished board',()=>{
 const {act,read,tie,citizen,team}=match();
 tie();
 act(team[0],'say',{...night,text:'temporary team text'});
 act(citizen,'leave');
 assert.equal(read(team[1]).phase,'over');
 assert.doesNotMatch(JSON.stringify(read(team[1])),/temporary team text/);
});
test('Solo discussion survives legacy saves and a single spoken opinion replaces the previous one',()=>{
 const s=P.create('mafia',2,['나'],last);
 delete s.talk;delete s.teamTalk;delete s.asked;delete s.claims;
 assert(P.project(s,0).talk.length>0);
 assert(P.speak(s,0,{...day,phrase:'ask',target:1}));
 assert.equal(s.talk.at(-1).from,1);
 assert(!P.speak(s,0,{...day,phrase:'ask',target:1}));
 assert(P.speak(s,0,{...day,phrase:'doubt',target:1}));
 assert(P.speak(s,0,{...day,phrase:'trust',target:2}));
 assert.deepEqual(s.claims,{0:[2,-1]});
 assert.equal(s.steps,0);
 assert.equal(P.project(s,0).evidence,undefined);
 assert(P.speak(s,0,{...day,text:'단추 AI, 누가 가장 의심스러워요?'}));
 assert.equal(s.talk.at(-1).from,2);
 assert(P.speak(s,0,{...day,text:'단추 AI, 누가 의심스러워요?'}));
 assert.equal(s.talk.at(-1).from,0);
 assert(P.move(s,0,'vote',2,last));
});
test('Citizen bot choices are unchanged after exchanging hidden living identities',()=>{
 const original=P.create('mafia',0,['A','B','C','D'],last);
 const altered=structuredClone(original);
 [altered.seats[0].role,altered.seats[3].role]=[altered.seats[3].role,altered.seats[0].role];
 for(const s of [original,altered]){
  assert(P.speak(s,0,{...day,phrase:'doubt',target:2}));
  for(let i=0;i<4;i++)assert(P.move(s,i,'vote',(i+1)%5,last));
 }
 assert.equal(original.history[0].votes.at(-1)[1],2);
 assert.deepEqual(original.history[0].votes,altered.history[0].votes);
});
test('A bot mafia ally accepts a team proposal but cannot act against teammates',()=>{
 const s=P.create('mafia',2,['나'],last);
 const doctor=s.seats.findIndex(p=>p.role==='doctor');
 const partner=s.seats.findIndex((p,i)=>i!==0&&p.role==='mafia');
 s.stage='night';
 assert(!P.speak(s,0,{...night,phrase:'plan',target:partner}));
 assert(P.speak(s,0,{...night,phrase:'plan',target:doctor}));
 assert.equal(s.teamTalk.at(-1).from,partner);
 assert(P.move(s,0,'vote',doctor,last));
 assert.equal(s.history.at(-1).out,doctor);
 assert.equal(s.teamTalk.length,0);
});
test('Pending sends preserve newer drafts and a private draft cannot cross a phase boundary',async()=>{
 const js=readFileSync(require.resolve('../public/fix67/mini/mafia190.js'));
 const {mafiaComposer}=await import('data:text/javascript;base64,'+js.toString('base64'));
 let input={dataset:{audience:'room:1:team'}};
 const m={id:'room',kind:'mafia',phase:'play',seats:[{id:'me'}],state:{stage:'night',round:1,seats:[{alive:true}]}};
 let resolve;
 const calls=[];
 const c=mafiaComposer({id:'me',root:{querySelector:()=>input},room:()=>m,uid:()=> 'nonce0001',
  send:(_,args)=>{calls.push(args);return new Promise(r=>resolve=r)},live:()=>true});
 c.render(m,'team',v=>v,false);
 c.edit('first');
 const pending=c.submit();
 c.edit('second');
 resolve(true);
 await pending;
 assert.match(c.render(m,'team',v=>v,false),/second/);
 m.state.stage='day';m.state.round++;
 c.sync();
 await c.submit();
 assert.equal(calls.length,1);
 assert.equal(calls[0].channel,'team');
 assert.doesNotMatch(c.render(m,'day',v=>v,false),/second/);
});
test('Solo questions cannot be answered by the wrong AI when the named player is out',()=>{
 const s=P.create('mafia',2,['나'],last);
 s.seats[1].alive=false;
 s.evidence=s.evidence.filter(([j])=>j!==1);
 const before=s.talk.length;
 assert(P.speak(s,0,{...day,text:'도토리, 누가 의심돼?'}));
 assert.equal(s.talk.length,before+1);
 assert.match(P.project(s,0).discussionHint,/탈락/);
 assert(P.speak(s,0,{...day,text:'단추, 누가 의심돼?'}));
 assert.equal(s.talk.at(-1).from,2);
 assert(!P.project(s,0).discussionHint);
 assert(P.speak(s,0,{...day,text:'단추, 누구?'}));
 assert.match(P.project(s,0).discussionHint,/이미/);
 assert(P.speak(s,0,{...day,text:'누구를 고를까?'}));
 assert.equal(s.talk.at(-1).from,3);
});
const composerSource=()=>import('data:text/javascript;base64,'+readFileSync(require.resolve('../public/fix67/mini/mafia190.js')).toString('base64'));
test('A completed send while the game is hidden clears only the sent draft, without stealing focus',async()=>{
 const {mafiaComposer}=await composerSource();
 const input={dataset:{audience:'room:1:day'}};
 const m={id:'room',kind:'mafia',phase:'play',seats:[{id:'me'}],state:{stage:'day',round:1,seats:[{alive:true}]}};
 let active=true,resolve;
 const c=mafiaComposer({id:'me',root:{querySelector:()=>input},room:()=>m,uid:()=> 'nonce0003',
  send:()=>new Promise(r=>resolve=r),paint:()=>assert.fail('hidden form repainted'),live:()=>active});
 c.render(m,'day',v=>v,false);
 c.edit('sent while hidden');
 const pending=c.submit();
 active=false;
 resolve(true);
 await pending;
 assert.doesNotMatch(c.render(m,'day',v=>v,false),/sent while hidden/);
 c.edit('draft after send');
 m.phase='hold';c.sync();
 m.phase='play';c.sync();
 assert.match(c.render(m,'day',v=>v,false),/draft after send/);
 m.id='other-room';c.sync();
 assert.doesNotMatch(c.render(m,'day',v=>v,false),/draft after send/);
});
test('Solo save preserves votes and AI replies but no free text or private conversation',async()=>{
 const {soloMafiaSave}=await composerSource();
 const s=P.create('mafia',2,['나'],last);
 assert(P.speak(s,0,{...day,text:'단추, 누가? private free text'}));
 assert(P.speak(s,0,{...day,phrase:'trust',target:4}));
 s.stage='night';
 assert(P.speak(s,0,{...night,text:'private night'}));
 assert(P.speak(s,0,{...night,phrase:'plan',target:5}));
 const disk=JSON.parse(JSON.stringify(soloMafiaSave(s)));
 assert.equal(disk.talk.length,s.talk.length);
 assert.equal(disk.talk.at(-1).text,s.talk.at(-1).text);
 assert.doesNotMatch(JSON.stringify(disk),/private free text|private night|함께 지목/);
 assert.deepEqual(disk.claims,s.claims);
 assert.equal(disk.plan,5);
 assert.equal(s.teamTalk.length,3);
 assert.match(JSON.stringify(s.talk),/private free text/);
 assert(P.move(disk,0,'vote',5,last));
});
