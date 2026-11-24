const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),{readFileSync}=require('node:fs'),{randomUUID}=require('node:crypto');
const {chatWrite}=require('../server/signal-team.cjs');

test('game paths lead to the server destinations and retries never draw again',()=>{
 const input={requestId:randomUUID(),game:{kind:'ladder',entries:['가','나','다','라'],prizes:['A','B','C','D']}};
 const user={id:'staff'},first=chatWrite({revision:0},input,user),r=first.message.gameResult;
 assert.equal(r.bridges.length,8);
 const follow=start=>r.bridges.reduce((col,left)=>col===left?left+1:col===left+1?left:col,start);
 assert.deepEqual(r.destinations,[0,1,2,3].map(follow));
 assert.equal(new Set(r.destinations).size,4);
 assert.deepEqual(chatWrite(first.state,input,user).message,first.message);
 const draw=chatWrite(first.state,{requestId:randomUUID(),game:{kind:'draw',entries:['후보 가','후보 나']}},user).message;
 assert.match(draw.text,new RegExp(draw.game.entries[draw.gameResult.winner]+' 당첨'));
});

test('the active workplace selects the phrase independently of the receiving station',()=>{
 const s=readFileSync(require.resolve('../src/queue-call-ui.js'),'utf8');
 const ctx={frontdeskMode:false,manualWorkMode:false,queueCallStation:'frontdesk',QUICK_CALL_KEY:'calls',deviceStorage:{getItem:()=>JSON.stringify({manual:{template:'{name}님 도수 대기실로 와주세요.'}})},validDeskTemplate:s=>typeof s==='string'&&s.includes('{name}'),ANNOUNCEMENT_PRESETS:{admission:'{name}님 물리치료실로 들어오세요.',therapy:'{name}님 물리치료 대기 중입니다.'}};
 vm.runInNewContext(s.slice(s.indexOf('function callWorkplace'),s.indexOf('function callVisibilitySettings')),ctx);
 assert.match(ctx.quickCallDefaults().template,/들어오세요/);assert.notEqual(ctx.quickCallDefaults().targetStation,'frontdesk');
 ctx.manualWorkMode=true;assert.match(ctx.quickCallDefaults().template,/도수 대기실/);
 ctx.frontdeskMode=true;assert.match(ctx.quickCallDefaults().template,/물리치료 대기/);
 assert.match(ctx.quickCallDefaults('radiology').template,/방사선실/);
});
