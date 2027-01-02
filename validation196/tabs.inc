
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
