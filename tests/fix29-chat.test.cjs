const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

test('a new remote chat opens the hidden web window once, without overriding an open notes tab',()=>{
 const source=readFileSync(require.resolve('../src/staff-tools.js'),'utf8');
 const start=source.indexOf('function receiveLiveStaffChat(');
 const w={el:{hidden:true},tab:'chat',status:{}};
 let opens=0,paints=0;
 const seen=new Set();
 const ctx={staffChatCanTalk:()=>true,work19Away:false,window:{},currentUser:{id:'me'},staffChatWindow:null,
  makeStaffChat:()=>w,staffChatPaint:()=>paints++,
  staffChatRemember:(_w,row)=>!seen.has(row.id)&&(seen.add(row.id),true),
  openStaffChat:()=>{opens++;w.el.hidden=false;}};
 const receive=vm.runInNewContext(source.slice(start)+'\nreceiveLiveStaffChat',ctx);
 const input=(id,senderId)=>({data:JSON.stringify({id,senderId,text:'가상'})});
 receive(input('own','me'));assert.equal(opens,0);
 receive(input('new','other'));assert.equal(opens,1);
 receive(input('new','other'));assert.equal(paints,1);
 w.tab='notes';receive(input('another','other'));assert.equal(opens,1);assert.match(w.status.textContent,/채팅/);
 w.el.hidden=true;ctx.work19Away=true;receive(input('away','other'));assert.equal(opens,1);
 ctx.work19Away=false;ctx.window.__REFOUM_UNIFIED_CONTEXT__={};receive(input('native','other'));assert.equal(opens,1);
});
