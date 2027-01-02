
test('196 deduplicates interleaved calls and reminders across tabs, suppresses a reminder after staff confirmation',()=>{
 const storage=new Map([['rf196:remind','15']]);
 const tab=()=>client('frontdesk',async()=>{}, {storage,sound:()=>1,mask:()=>false});
 const a=tab(),b=tab();
 const calledAt=Date.now();
 const rows=['K1','K2'].map((id,i)=>({queueId:id,status:'sent',calledAt,changedAt:calledAt,receivedAt:calledAt,name:'가상',chart:'test',signalKey196:String(i).repeat(32)}));
 a.open();b.open();
 a.packet(snapshot(1,rows));b.packet(snapshot(1,rows));
 assert.equal(a.tones()+b.tones(),2);
 const packet=snapshot(2,[{...rows[0],confirmedAt:calledAt+1},rows[1]],{now:calledAt+16000});
 a.packet(packet);b.packet(packet);
 assert.equal(a.tones()+b.tones(),3);
 assert.equal(a.rf.label(a.rf.find('K1')),'직원 확인');
 assert.equal(b.rf.label(b.rf.find('K1')),'직원 확인');
 a.drop();a.open();a.packet(packet);assert.equal(a.tones()+b.tones(),3);
 assert(!JSON.stringify([...storage.values()]).includes('가상'));
 a.rf.stop();b.rf.stop();
});
test('196 reminder disabled still allows the first delivery',()=>{
 const storage=new Map([['rf196:remind','off']]);
 const c=client('frontdesk',async()=>{}, {storage,sound:()=>1,mask:()=>false});
 const calledAt=Date.now(),row={queueId:'a',status:'sent',calledAt,receivedAt:calledAt,signalKey196:'a'.repeat(32)};
 c.open();c.packet(snapshot(1,[row]));
 c.packet(snapshot(2,[{...row,playedAt:1}],{now:calledAt+180000}));
 assert.equal(c.tones(),1);c.rf.stop();
});
test('196 a delayed audio lock may update device evidence but cannot replay a desk action',async()=>{
 const queue=[],requests=[],calledAt=Date.now(),row={queueId:'x',calledAt,status:'sent',signalKey196:'e'.repeat(32)};
 const api=async (_route,req)=>{
  requests.push(req);
  return snapshot(2,[{...row,receivedAt:calledAt+2,audioAt:req.toneStarted?calledAt+12:0}]);
 };
 const c=client('frontdesk',api,{sound:()=>1,mask:()=>false});
 // The lock mock is installed on the synthetic browser window before open.
 const win=c.window196;
 win.navigator={locks:{request:(_key,fn)=>{queue.push(fn);return Promise.resolve()}}};
 c.open();c.packet(snapshot(1,[row]));
 await c.fire(0);
 assert.deepEqual(requests.map(r=>[r.action,r.toneStarted]),[['received',false]]);
 for(const task of queue.splice(0))task();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(c.tones(),1);
 assert.deepEqual(requests.map(r=>[r.action,r.toneStarted]),[['received',false],['received',true]]);
 assert.equal(c.rf.find('x').audioAt,calledAt+12);
 c.packet(snapshot(3,[{...row,calledAt:calledAt+100,signalKey196:'b'.repeat(32)}]));
 c.drop();for(const task of queue)task();
 assert.equal(c.tones(),1);
 assert.equal(requests.length,2);
 c.rf.stop();
});
