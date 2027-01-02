'use strict';
module.exports=({patch})=>{
 const delivery='server/call-delivery.cjs', server='server/server.cjs',quick='public/fix67/quick.js';
 // Use one server clock for transmission and arrival. A reservation or a bare
 // transport ACK is not evidence that the user saw the call.
 patch(delivery,'at:prev?.at||at,...(prev?.notice', 'at:prev&&(prev.notice||prev.popup||prev.sound)?prev.at:at,...(prev?.notice');
 patch(delivery,'  let received=false,popup=false,audioDispatched=false;',`  let received=false,popup=false,audioDispatched=false,first=Infinity;`);
 patch(delivery,'   received ||= Boolean(item.notice||item.popup||item.sound);',`   if(item.notice||item.popup||item.sound)first=Math.min(first,item.at);
   received ||= Boolean(item.notice||item.popup||item.sound);`);
 patch(delivery,'displayStatus(id,station,at=Date.now()){','displayStatus(id,station,at=Date.now(),sentAt){');
 patch(delivery,'  return {received,popup,audioDispatched};',`  const result={received,popup,audioDispatched};
  if(received&&Number.isSafeInteger(first)&&Number.isSafeInteger(sentAt)&&first>=sentAt)result.deliveryMs=first-sentAt;
  return result;`);
 patch(server,'callDelivery.displayStatus(id,station);','callDelivery.displayStatus(id,station,Date.now(),row.at);');
 patch(server,'callDelivery.displayStatus(d.id,d.targetStation)','callDelivery.displayStatus(d.id,d.targetStation,Date.now(),d.at)');
 patch(server,'callDelivery.displayStatus(callId,station)','callDelivery.displayStatus(callId,station,Date.now(),row.at)');
 for(const file of ['src/interaction-r9.js','public/index.html','public/training-board.html']){
  patch(file,"status.title='기기 도착'+(receipt.popup?",`status.title='기기 도착'+(Number.isSafeInteger(receipt.deliveryMs)?' · '+receipt.deliveryMs+'ms':'')+(receipt.popup?`);
 }
 patch(quick,"'호출 저장 · 수신 PC 확인'+(row.audioDispatched?' · 재생 시작'",`'호출 저장 · 수신 PC 확인'+(Number.isSafeInteger(row.deliveryMs)?' · '+row.deliveryMs+'ms':'')+(row.audioDispatched?' · 재생 요청'`);
 patch(quick,"(r.sound?'재생 확인':'재생 미확인')",`(r.sound?'재생 요청':'재생 미확인')+(r.at>=row.calledAt&&(r.notice||r.popup||r.sound)?' · '+(r.at-row.calledAt)+'ms':'')`);
};
