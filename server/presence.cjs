'use strict';
class Presence{
 constructor(now=Date.now){this.now=now;this.rows=new Map();}
 prune(){for(const[k,r]of this.rows)if(r.until<=this.now())this.rows.delete(k);}
 heartbeat(user,b,s,session){this.prune();if(typeof b.tabId!=='string'||!/^[a-f0-9-]{36}$/i.test(b.tabId))throw Error('화면 식별자 오류');if(!Array.isArray(b.resources)||b.resources.length>2)throw Error('작업 대상 오류');const resources=b.resources.map(r=>{if(typeof r!=='string')throw Error('작업 대상 오류');const [kind,id]=r.split(':');if(!(kind==='bed'&&s.beds.some(x=>x.id===id)||kind==='queue'&&s.queue.some(x=>x.id===id&&x.status==='waiting')||kind==='patient'&&s.patients.some(x=>x.id===id)))throw Error('환자 또는 베드 상태가 변경되었습니다.');return r;});const key=user.id+':'+b.tabId;if(!resources.length){this.rows.delete(key);return;}if(!this.rows.has(key)&&this.rows.size>=500)throw Error('작업 표시 연결 수를 초과했습니다.');this.rows.set(key,{userId:user.id,tabId:b.tabId,session,resources,name:String(user.username||user.name||'직원').slice(0,60),station:b.station==='frontdesk'?'안내데스크':'물리치료실',until:this.now()+20000});}
 list(session,tabId){this.prune();return [...this.rows.values()].filter(r=>!(r.session===session&&r.tabId===tabId)).map(({session,tabId,...r})=>r);}
 logout(session){for(const[k,r]of this.rows)if(r.session===session)this.rows.delete(k);}
}
module.exports={Presence};
