'use strict';
// v1.9.10: ephemeral, staff-authenticated treatment-room -> front desk announcement.
// Personal identifiers and sentences are never written to board state, audits, or logs.
const crypto=require('node:crypto');
const DEFAULT_TEMPLATE='{name}님 물리치료실로 들어오세요.';
const TARGET_STATIONS=new Set(['therapy','frontdesk','manual','radiology']);
const invalid=(message,status=400)=>Object.assign(new Error(message),{status});
function createDeskAnnouncements({now=()=>Date.now(),cooldownMs=9000}={}){
 const recent=new Map();
 function announce(request,recentStatuses=[]){
  if(!request||typeof request!=='object'||Array.isArray(request))throw invalid('호출할 환자 이름을 입력하세요.');
  if(typeof request.name!=='string')throw invalid('환자 이름을 입력하세요.');
  const targetStation=request.targetStation===undefined?'frontdesk':request.targetStation;
  if(!TARGET_STATIONS.has(targetStation))throw invalid('수신 장소는 물리치료실 또는 안내데스크 중 하나여야 합니다.');
  const name=request.name.normalize('NFC').trim();
  // No newlines, controls, HTML, identifiers, telephone numbers or free-form injection.
  if(!name||name.length>40||!/^[\p{L}\p{N} .·'-]+$/u.test(name)||/[<>]/.test(name)||!/\p{L}|\p{N}/u.test(name))throw invalid('환자 이름은 40자 이내의 문자·숫자로 입력하세요.');
  const template=request.template===undefined?DEFAULT_TEMPLATE:request.template;
  if(typeof template!=='string'||template.length<9||template.length>120||/[\u0000-\u001f\u007f]/.test(template)||/[<>]/.test(template)||!template.includes('{name}')||template.split('{name}').length!==2)throw invalid('안내 문구는 {name}을 한 번 포함하며 120자 이내여야 합니다.');
  const text=template.replace('{name}',name);
  if(text.length>160)throw invalid('음성 안내가 너무 깁니다.');
  const at=now(),key=targetStation+'\x00'+name+'\x00'+template;
  const last=recent.get(key);
  if((last!==undefined&&at-last<cooldownMs)||recentStatuses.some(row=>
   row.targetStation===targetStation&&row.callName===name&&row.callText===text&&at>=row.at&&at-row.at<cooldownMs))throw invalid('같은 환자에게 방금 안내했습니다. 잠시 후 다시 호출하세요.',429);
  recent.set(key,at);
  if(recent.size>400)for(const [k,t] of recent)if(at-t>cooldownMs*2)recent.delete(k);
  return {id:crypto.randomUUID(),at,name,text,targetStation};
 }
 return {announce};
}
module.exports={createDeskAnnouncements,DEFAULT_TEMPLATE};
