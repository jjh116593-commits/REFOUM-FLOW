'use strict';
const {types}=require('./mobile-push-links.cjs');
const {has}=require('./permissions.cjs');

function normalizeProfile(input,user){
 const {scope,from,to,workOnly,enabled}=input||{};
 const time=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
 if(!['station','mine','all'].includes(scope)||typeof workOnly!=='boolean'||typeof from!=='string'||typeof to!=='string'||!time.test(from)||!time.test(to)||workOnly&&from===to||
  !enabled||Object.keys(types).some(k=>typeof enabled[k]!=='boolean'))throw Object.assign(Error('수신 범위와 근무시간, 알림 종류를 확인하세요.'),{status:400});
 if((enabled.waiting||enabled.staff)&&!has(user,'call')||(enabled.message||enabled.urgent)&&!has(user,'message'))
  throw Object.assign(Error('계정에 해당 알림의 권한이 없습니다.'),{status:403});
 return {scope,from,to,workOnly,enabled:Object.fromEntries(Object.keys(types).map(k=>[k,enabled[k]]))};
}
function onDuty(profile,now){
 if(!profile?.workOnly)return true;
 const clock=new Date(now+9*3600000).toISOString().slice(11,16);
 return profile.from<profile.to?clock>=profile.from&&clock<profile.to:clock>=profile.from||clock<profile.to;
}
module.exports={normalizeProfile,onDuty};
