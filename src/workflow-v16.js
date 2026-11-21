/* CARE BOARD 1.6: safe logo data, patient directory, output-only corrections.
 * Fingerprints below detect stale source rows, not cryptographic authenticity.
 * Authentication and compare-and-swap remain the server's responsibility. */
(function(root){'use strict';
const fail=(ok,msg)=>{if(!ok)throw Error(msg);};
function stable(x){if(Array.isArray(x))return '['+x.map(stable).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';return JSON.stringify(x);}
function fingerprint(x){const s=stable(x);let a=2166136261,b=2246822507;for(let i=0;i<s.length;i++){const n=s.charCodeAt(i);a=Math.imul(a^n,16777619);b=Math.imul(b^n,3266489909);}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0')+':'+s.length;}
function crc32(b){let c=0xffffffff;for(const v of b){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function logoInfo(value){
 if(value===''||value===undefined||value===null)return null;
 fail(typeof value==='string'&&value.length<=132000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value),'로고는 크기를 줄인 PNG 이미지여야 합니다. SVG·외부 URL은 허용하지 않습니다.');
 const text=value.slice(22);let raw;try{raw=Uint8Array.from(atob(text),x=>x.charCodeAt(0));}catch{throw Error('로고 이미지의 인코딩을 확인하세요.');}
 fail(raw.length<=98304&&raw.length>=45,'저장 로고는 96KB 이하의 PNG여야 합니다.');
 fail([137,80,78,71,13,10,26,10].every((v,i)=>raw[i]===v),'PNG 이미지가 아닙니다.');
 const d=new DataView(raw.buffer);let at=8,width=0,height=0,ended=false,hasData=false,ihdr=false;
 const allowed=new Set(['IHDR','IDAT','IEND','PLTE','tRNS','sRGB','gAMA','cHRM','pHYs']);
 while(at+12<=raw.length){const n=d.getUint32(at),kind=String.fromCharCode(...raw.slice(at+4,at+8));fail(n<=98304&&at+n+12<=raw.length&&allowed.has(kind),'지원하지 않거나 손상된 PNG 로고입니다.');fail(crc32(raw.slice(at+4,at+8+n))===d.getUint32(at+8+n),'로고 이미지가 손상되었습니다.');
  if(!ihdr)fail(kind==='IHDR'&&n===13,'PNG 헤더가 올바르지 않습니다.');
  if(kind==='IHDR'){fail(!ihdr,'PNG 헤더 중복 오류');ihdr=true;width=d.getUint32(at+8);height=d.getUint32(at+12);fail(width>0&&height>0&&width<=640&&height<=240,'로고 크기는 최대 640×240입니다.');}
  if(kind==='IDAT')hasData=true;at+=n+12;if(kind==='IEND'){fail(n===0,'PNG 종료 형식 오류');ended=true;break;}
 }
 fail(ended&&hasData&&at===raw.length,'완전한 PNG 로고가 아닙니다.');return {width,height,bytes:raw.length,fingerprint:fingerprint(value)};
}
function templateKey(tpl){return fingerprint({groupBy:tpl.groupBy,timeBasis:tpl.timeBasis,includeUnmapped:tpl.includeUnmapped,noteMode:tpl.noteMode||'concise',noteFormat:2,doneMark:tpl.doneMark,skipMark:tpl.skipMark,columns:tpl.columns.map(c=>({id:c.id,kind:c.kind,therapyIds:c.therapyIds,enabled:c.enabled}))});}
function sourceToken(state,g,tpl){const visits=g.visits.map(v=>({...v})),ids=new Set(visits.map(v=>v.id)),sessions=state.sessions.filter(t=>ids.has(t.visitId)),sids=new Set(sessions.map(t=>t.id));return fingerprint({patient:state.patients.find(p=>p.id===g.patientId),visits,sessions,alerts:state.alerts.filter(a=>sids.has(a.sessionId)),template:templateKey(tpl)});}
function latestEdits(state){const m=new Map();for(const e of state.journalEdits||[])m.set(e.groupBy+'|'+e.key,e);return m;}
function editable(c){return !['date','number'].includes(c.kind);}
function parseTime(value,date){if(!value)return null;const m=/^(?:(\d{4}-\d{2}-\d{2})[ T])?([01]?\d|2[0-3]):([0-5]\d)$/.exec(value);fail(m,'시각은 09:30 또는 2026-10-10 09:30 형식으로 입력하세요.');const day=m[1]||date,ms=Date.parse(day+'T'+m[2].padStart(2,'0')+':'+m[3]+':00+09:00');fail(Number.isFinite(ms)&&new Date(ms+32400000).toISOString().slice(0,10)===day,'올바른 날짜와 시각을 입력하세요.');return ms;}
function cleanValue(value,c,tpl,date){fail(typeof value==='string','수정 값은 문자열로 입력하세요.');const max=({chart:40,name:50,start:25,end:25,note:500,body:150,staff:80,status:20,therapy:30})[c.kind]||100;fail(value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),'수정 값의 길이 또는 문자를 확인하세요.');value=value.trim();if(['name','chart'].includes(c.kind))fail(!!value,'이름·차트번호는 비워둘 수 없습니다.');if(['start','end'].includes(c.kind))parseTime(value,date);if(c.kind==='therapy')fail(['',tpl.doneMark,tpl.skipMark,tpl.doneMark+'/'+tpl.skipMark,'O','X','/','진행','일시정지','확인필요','미체크','대기','중도','보류'].includes(value),'치료 표시는 목록에서 선택하세요.');if(c.kind==='status')fail(['','입실 중','퇴실','보류'].includes(value),'입퇴실 표시는 목록에서 선택하세요.');return value;}
function correctionStatus(state,g,tpl,latest=latestEdits(state)){
 const e=latest.get(tpl.groupBy+'|'+g.key);if(!e||!e.fields.length)return {entry:e||null,stale:false,edited:false};
 return {entry:e,edited:true,stale:e.templateKey!==templateKey(tpl)||e.sourceToken!==sourceToken(state,g,tpl)};
}
function applyCorrections(state,report,C){
 const latest=latestEdits(state);report.staleEdits=0;report.editedRows=0;
 for(const g of report.rows){g.baseValues=[...g.values];g.baseTimes={...g.times};const cs=correctionStatus(state,g,report.template,latest);g.outputEdit=cs.entry;g.editStale=cs.stale;g.editedFields=[];
  if(cs.stale){report.staleEdits++;continue;}if(!cs.edited)continue;report.editedRows++;
  for(const f of cs.entry.fields){const j=report.columns.findIndex(c=>c.id===f.columnId);if(j<0)continue;const col=report.columns[j];let value=f.value;
   if(report.privacy){if(col.kind==='name')value=C.maskName(value);if(col.kind==='chart')value=C.maskChart(value);if(['note','body','staff'].includes(col.kind))value='';}
   if(['start','end'].includes(col.kind)){g.times[col.kind]=parseTime(value,g.date);const ms=g.times[col.kind];value=ms===null?'':(C.day(ms)!==g.date?`${Number(C.day(ms).slice(5,7))}-${Number(C.day(ms).slice(8))} `:'')+new Date(ms+32400000).toISOString().slice(11,16);}
   g.values[j]=value;g.editedFields.push(col.id);if(col.kind==='chart')g.chart=value;if(col.kind==='name')g.name=value;if(col.kind==='note')g.note=value;if(col.kind==='body')g.body=value;if(col.kind==='staff')g.staff=value;if(col.kind==='status')g.status=value;
  }
 }
 return report;
}
function ensureExportable(r){fail(!r.staleEdits,'원본 기록 또는 양식이 변경된 출력 수정이 있습니다. 해당 행의 내용 수정을 다시 확인·저장하거나 원본으로 복원하세요.');}
function saveCorrection(state,c,now,actor,report){
 const g=report.rows.find(r=>r.key===c.key&&r.patientId===c.patientId);fail(g,'수정할 환자·날짜의 원본 행을 다시 확인하세요.');
 fail(c.sourceToken===sourceToken(state,g,report.template),'치료·환자 원본이 변경되었습니다. 수정 창을 다시 여세요.');
 const latest=latestEdits(state).get(report.template.groupBy+'|'+g.key);fail((latest?.id||null)===(c.expectedEditId||null),'다른 기기에서 출력 내용을 수정했습니다. 다시 여세요.');
 fail(typeof c.reason==='string'&&c.reason.trim()&&c.reason.length<=200,'출력 수정·복원 사유를 입력하세요 (200자 이하).');
 fail(Array.isArray(c.values)&&c.values.length<=30,'수정 항목 형식 오류입니다.');const seen=new Set(),fields=[];
 for(const x of c.values){fail(x&&typeof x.columnId==='string'&&!seen.has(x.columnId),'중복 수정 항목입니다.');seen.add(x.columnId);const col=report.columns.find(a=>a.id===x.columnId);fail(col&&editable(col),'날짜·번호는 자동 생성하며, 수정 가능한 열만 선택하세요.');const idx=report.columns.indexOf(col),base=String(g.values[idx]??'');if(x.value===base)continue;const value=cleanValue(x.value,col,report.template,g.date);if(g.isFree&&col.kind==='therapy')fail(value==='','Free 방문은 치료 표시를 공란으로 유지합니다.');
  let equal=value===base;if(['start','end'].includes(col.kind))equal=parseTime(value,g.date)===g.times[col.kind]||(parseTime(value,g.date)!==null&&Math.floor(parseTime(value,g.date)/60000)===Math.floor(g.times[col.kind]/60000));
  if(!equal)fields.push({columnId:col.id,kind:col.kind,label:col.label,value,original:base});
 }
 const times={...g.times};for(const f of fields)if(['start','end'].includes(f.kind))times[f.kind]=parseTime(f.value,g.date);
 fail(!(times.start!==null&&times.end!==null&&times.end<times.start),'종료 시각이 시작보다 빠릅니다. 다음 날 종료라면 날짜도 입력하세요.');
 fail((state.journalEdits||[]).length<200000,'출력 수정 이력이 너무 많습니다. 관리자에게 문의하세요.');
 return {id:(globalThis.crypto?.randomUUID?.()||'edit-'+now+'-'+Math.random().toString(36).slice(2)),key:g.key,patientId:g.patientId,date:g.date,groupBy:report.template.groupBy,timeBasis:report.template.timeBasis,visitIds:g.visits.map(v=>v.id),templateKey:templateKey(report.template),sourceToken:sourceToken(state,g,report.template),fields,previousId:latest?.id||null,at:now,actor,reason:c.reason.trim()};
}
function validateEdits(s){const entries=s.journalEdits;if(entries===undefined)return;fail(Array.isArray(entries)&&entries.length<=200000,'출력 수정 이력 형식 오류');const ids=new Set(),earlier=new Map(),pids=new Set(s.patients.map(p=>p.id)),visits=new Map(s.visits.map(v=>[v.id,v]));for(const e of entries){fail(e&&typeof e.id==='string'&&!ids.has(e.id)&&pids.has(e.patientId)&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.date)&&['patient-day','visit'].includes(e.groupBy)&&['visit','therapy','therapy-discharge','visit-therapy'].includes(e.timeBasis)&&typeof e.sourceToken==='string'&&e.sourceToken.length<100&&typeof e.templateKey==='string'&&e.templateKey.length<100&&Number.isFinite(e.at)&&typeof e.actor==='string'&&e.actor&&typeof e.reason==='string'&&e.reason.trim()&&e.reason.length<=200,'출력 수정 이력의 식별·시각·사유 오류');if(e.previousId){const prev=earlier.get(e.previousId);fail(prev&&prev.key===e.key&&prev.groupBy===e.groupBy&&prev.patientId===e.patientId,'출력 수정 이전 이력 연결 오류');}ids.add(e.id);earlier.set(e.id,e);fail(Array.isArray(e.visitIds)&&e.visitIds.length&&e.visitIds.every(id=>visits.get(id)?.patientId===e.patientId),'출력 수정 방문 연결 오류');fail(typeof e.key==='string'&&(e.groupBy==='visit'?e.key===e.visitIds[0]:e.key===e.date+'|'+e.patientId),'출력 수정 행 연결 오류');fail(Array.isArray(e.fields)&&e.fields.length<=30,'출력 수정 값 오류');const cols=new Set();for(const f of e.fields){fail(f&&typeof f.columnId==='string'&&/^[\w-]{1,80}$/.test(f.columnId)&&!cols.has(f.columnId)&&['chart','name','start','end','note','body','staff','status','therapy'].includes(f.kind)&&typeof f.value==='string'&&f.value.length<=500&&typeof f.original==='string'&&f.original.length<=50000&&typeof f.label==='string'&&f.label.length<=30,'출력 수정 필드 오류');cols.add(f.columnId);if(['start','end'].includes(f.kind))parseTime(f.value,e.date);}}}
function directory(state,{query='',page=0,pageSize=25,sort='recent'}={}){
 const norm=x=>String(x??'').normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');const q=norm(query),visits=new Map(),beds=new Map(state.beds.filter(b=>b.patientId).map(b=>[b.patientId,b])),queue=new Map((state.queue||[]).filter(x=>x.status==='waiting').map(x=>[x.chart,x]));
 for(const v of state.visits){const x=visits.get(v.patientId)||{count:0,last:0,visit:null};x.count++;if(v.admittedAt>=x.last){x.last=v.admittedAt;x.visit=v;}visits.set(v.patientId,x);}
 const all=state.patients.filter(p=>!q||norm(p.name).includes(q)||norm(p.chart).includes(q)).map(p=>({patient:p,history:visits.get(p.id)||{count:0,last:p.createdAt||0,visit:null},bed:beds.get(p.id)||null,queue:queue.get(p.chart)||null}));
 all.sort((a,b)=>sort==='name'?a.patient.name.localeCompare(b.patient.name,'ko')||a.patient.chart.localeCompare(b.patient.chart):sort==='chart'?a.patient.chart.localeCompare(b.patient.chart,'ko',{numeric:true}):b.history.last-a.history.last||a.patient.id.localeCompare(b.patient.id));
 pageSize=Math.max(1,Math.min(100,Math.floor(Number(pageSize)||25)));const pages=Math.max(1,Math.ceil(all.length/pageSize));page=Math.max(0,Math.min(pages-1,Math.floor(Number(page)||0)));return {rows:all.slice(page*pageSize,(page+1)*pageSize),total:all.length,registered:state.patients.length,pages,page,pageSize};
}
const api={stable,fingerprint,logoInfo,templateKey,sourceToken,latestEdits,editable,parseTime,cleanValue,correctionStatus,applyCorrections,ensureExportable,saveCorrection,validateEdits,directory};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTWorkflow=api;
})(typeof window!=='undefined'?window:globalThis);
