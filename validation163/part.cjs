const assert=require('node:assert/strict'),p=require('node:path').resolve(process.argv[2]),fs=require('node:fs'),vm=require('node:vm');
const {responseRecipient}=require(p+'/server/call-responses.cjs');
const code=fs.readFileSync(p+'/src/queue-call-ui.js','utf8').match(/function receiveCallResponse\(data\)\{[\s\S]*?\n\}/)[0];
for(const beta of [false,true])for(const [id,station,expected] of [['sender','therapy',1],['peer','therapy',1],['sender','manual',0],['other','frontdesk',0]]){
 let hits=0;const data={status:'reply',id:'reply:case',targetStation:'therapy',sourceStation:'frontdesk',callerId:'sender'};
 assert.equal(+responseRecipient({user:{id},station,res:{}},data,()=>true),expected);
 vm.runInNewContext(code+';receiveCallResponse(data);receiveCallResponse(data)',{data,queueCallCanUse:()=>true,queueCallSeen:new Set(),localClosedCall:()=>false,currentUser:{id},queueCallStation:station,stationName:s=>s,workPrefs:{privacy:true},document:{documentElement:{classList:{contains:()=>beta}}},window:{PTCallReply:{noticeMessage:()=>''}},showQueueCallNotice:()=>{hits++;return true},confirmCallArrival:()=>{},queueCallSpeech:()=>{}});assert.equal(hits,expected)
}
