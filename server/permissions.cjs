'use strict';
const ALL=['view','edit','call','message'];
const DEFAULT={owner:ALL,staff:ALL,viewer:['view'],caller:['view','call'],radiology:['view','call']};
function normalize(role,scopes){if(!Object.hasOwn(DEFAULT,role))throw Error('계정 역할을 확인하세요.');if(role==='owner')return [...ALL];if(role==='radiology')return ['view','call'];if(scopes===undefined||scopes===null)return [...DEFAULT[role]];if(!Array.isArray(scopes)||scopes.some(x=>!ALL.includes(x)))throw Error('알 수 없는 권한입니다.');return [...new Set(scopes)];}
function has(user,permission){return user?.role==='owner'||normalize(user?.role,user?.permissions).includes(permission);}
module.exports={ALL,DEFAULT,normalize,has};
