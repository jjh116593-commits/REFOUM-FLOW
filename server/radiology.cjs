'use strict';
const STATES=new Set(['available','busy','restroom','out']);
const LABELS={available:'근무 가능',busy:'사용 중',restroom:'화장실',out:'외출 중'};
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
function createPresence({now=()=>Date.now(),ttl=45000}={}){
 const devices=new Map();
 return {
 update(user,input){if(!user||!user.id)throw fail('로그인이 필요합니다.',401);if(!STATES.has(input.status)||typeof input.device!=='string'||!/^[a-f0-9-]{36}$/i.test(input.device))throw fail('상태·장치 설정을 확인하세요.');const key=user.id+':'+input.device,old=devices.get(key),at=now();const row={userId:user.id,device:input.device,status:input.status,changedAt:old&&old.status===input.status?old.changedAt:at,lastSeenAt:at};devices.set(key,row);return {...row};},
 view(){const at=now(),active=[];for(const [key,row] of devices){if(at-row.lastSeenAt>ttl){devices.delete(key);continue;}active.push({...row,label:LABELS[row.status]});}return {connected:active.length>0,devices:active,serverAt:at};}
 };
}
function call(input){if(!input||!['xray','carm','return'].includes(input.kind))throw fail('호출 종류를 확인하세요.');if(!['therapy','manual','frontdesk','radiology'].includes(input.targetStation))throw fail('수신 장소를 확인하세요.');const name=typeof input.name==='string'?input.name.normalize('NFC').trim():'';if(!name||name.length>40||/[<>\r\n\x00-\x1f]/.test(name))throw fail('환자 이름을 확인하세요.');const defaults={xray:'{name}님 X-RAY 촬영을 위해 보내주세요.',carm:'{name}님 C-ARM 치료를 위해 보내주세요.',return:'{name}님 촬영·치료가 완료되어 복귀합니다.'};const template=input.template||defaults[input.kind];if(typeof template!=='string'||template.length>120||template.split('{name}').length!==2||/[<>\r\n\x00-\x1f]/.test(template))throw fail('호출 문구를 확인하세요.');return {name,template,targetStation:input.targetStation,kind:input.kind};}
module.exports={createPresence,call,STATES,LABELS};
