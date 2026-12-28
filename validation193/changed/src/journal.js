/* Clinic-shaped daily register. Views never replace treatment-level source records.
 * No EMR network/database access. No completed state inferred from a prescription.
 */
(function(root){'use strict';
const C=root.PTCore||(typeof require==='function'?require('./core.js'):null),E=root.PTExport;
const unique=a=>[...new Set(a.filter(x=>x!==undefined&&x!==null&&String(x).trim()).map(x=>String(x).trim()))];
function expandTemplate(source){const t=C.copy(source);t.noteMode??='concise';t.useAbbreviations??=true;t.abbreviations={...C.JOURNAL_ABBREVIATIONS,...(t.abbreviations||{})};return t;}
function template(state){return expandTemplate(state.settings.recordTemplate||C.defaultRecordTemplate());}
function shortName(id,full,tpl){return tpl.useAbbreviations&&Object.hasOwn(C.JOURNAL_ABBREVIATIONS,id)?tpl.abbreviations[id]:full;}
function shortHeader(c,tpl){if(!tpl.useAbbreviations||c.kind!=='therapy'||c.therapyIds.length!==1)return c.label;const id=c.therapyIds[0],names={manual:['도수치료'],shockwave:['체외충격파치료','체외충격파'],spray:['신장분사치료','신장분사']};return names[id]?.includes(c.label)?tpl.abbreviations[id]:c.label;}
function dates(from,to=from){
 if(!C.validDate(from)||!C.validDate(to))throw Error('조회 날짜를 확인하세요.');
 const a=Date.parse(from+'T00:00:00Z'),b=Date.parse(to+'T00:00:00Z');
 if(b<a||b-a>30*86400000)throw Error('조회 기간은 시작일 이후 최대 31일입니다.');
 return Array.from({length:Math.round((b-a)/86400000)+1},(_,i)=>new Date(a+i*86400000).toISOString().slice(0,10));
}
function title(from,to=from){dates(from,to);const text=d=>`${Number(d.slice(5,7))}월 ${Number(d.slice(8))}일`;return from===to?text(from):`${text(from)} ~ ${text(to)}`;}
function shortDate(d){return `${Number(d.slice(5,7))}-${Number(d.slice(8))}`;}
function clock(ms,date){if(!Number.isFinite(ms))return '';const iso=new Date(ms+32400000).toISOString();return (iso.slice(0,10)!==date?shortDate(iso.slice(0,10))+' ':'')+iso.slice(11,16);}
function confirmed(t,alerts){return C.checked(t)||(C.trackingMode(t)==='timer'&&t.status==='completed'&&alerts.some(a=>a.sessionId===t.id&&(a.cycle===undefined||a.cycle===t.cycle)&&Number.isFinite(a.ackAt)));}
function statusMark(rows,alerts,tpl){
 if(!rows.length)return '';
 // The daily sheet's O means a staff-entered start (timer) or explicit / check.
 // It is NOT an alarm acknowledgement, a measured device output or a billing claim.
 function single(t){
  if(C.trackingMode(t)==='timer'&&Number.isFinite(t.startedAt))return tpl.doneMark;
  if(confirmed(t,alerts))return tpl.doneMark;
  switch(t.status){
   case 'cancelled':return tpl.skipMark;
   case 'ready':return C.trackingMode(t)==='check'?'미체크':'대기';
   case 'running':return '진행'; // legacy/incomplete record lacking startedAt
   case 'paused':return '일시정지';
   case 'completed':return '확인필요';
   case 'stopped':return '중단'; // no start timestamp: never show "중도" in the daily sheet
   default:return '확인필요';
  }
 }
 // Repeated sessions of the SAME treatment need only one recorded start/check.
 // Different treatment types connected to a single print column stay distinguishable.
 const grouped=new Map();rows.forEach((t,i)=>{const k=t.therapyId||t.id||'item-'+i;if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(t);});
 const marks=[];
 for(const items of grouped.values()){
  const states=items.map(single);
  const mark=states.includes(tpl.doneMark)?tpl.doneMark:states.includes('확인필요')?'확인필요':states.includes('중단')?'중단':states.includes('진행')?'진행':states.includes('일시정지')?'일시정지':states.includes('대기')?'대기':states.includes('미체크')?'미체크':tpl.skipMark;
  if(!marks.includes(mark))marks.push(mark);
 }
 return marks.join('/');
}
function timeBasisDescription(basis){return ({visit:'입실 → 퇴실',therapy:'첫 치료 시작 → 마지막 치료 종료','therapy-discharge':'첫 치료 시작 → 퇴실','visit-therapy':'입실 → 마지막 치료 종료'})[basis]||'입실 → 퇴실';}
function visitTimes(visits,rows,basis){
 const admit=Math.min(...visits.map(v=>v.admittedAt));
 const discharge=visits.every(v=>Number.isFinite(v.dischargedAt))?Math.max(...visits.map(v=>v.dischargedAt)):null;
 // A manual check is not a measured start. Per clinic request the timestamp of a
 // checked NON-heat treatment may substitute for treatment-start in the register.
 const starts=rows.flatMap(t=>t.recordedTimes?[t.recordedTimes.start]:Number.isFinite(t.startedAt)?[t.startedAt]:C.checked(t)&&t.therapyId!=='heat'&&Number.isFinite(t.manualCompletedAt)?[t.manualCompletedAt]:[]);
 const therapyStart=starts.length?Math.min(...starts):null;
 const unfinished=rows.some(t=>['ready','running','paused'].includes(t.status));
 const relevant=rows.filter(t=>!['cancelled','removed'].includes(t.status));
 const ends=relevant.flatMap(t=>t.recordedTimes?[t.recordedTimes.end]:Number.isFinite(t.endedAt)?[t.endedAt]:C.checked(t)&&Number.isFinite(t.manualCompletedAt)?[t.manualCompletedAt]:[]);
 const therapyEnd=!unfinished&&relevant.length&&ends.length===relevant.length?Math.max(...ends):null;
 return {start:basis==='visit'||basis==='visit-therapy'?admit:therapyStart,end:basis==='visit'||basis==='therapy-discharge'?discharge:therapyEnd};
}

// A compact PRINT view, not deletion of the underlying notes or audit trail.
function cleanNote(value){return String(value??'').replace(/[\t\r\n ]+/g,' ').trim();}
function compactUnique(values){const seen=new Set(),result=[];for(const value of values){const text=cleanNote(value),key=text.normalize('NFKC');if(!text||seen.has(key))continue;seen.add(key);result.push(text);}return result;}
function noteDetails(g,state,privacy=false){
 if(privacy)return [];const out=[];
 const push=(category,label,value,visitId)=>{const raw=String(value??'').trim();if(raw)out.push({category,label,value:raw,visitId});};
 for(const v of g.visits){
  push('입실 메모','입실 메모',v.note,v.id);push('일지 메모','직접 작성한 일지 메모',v.recordNote,v.id);
  for(const change of v.freeChanges||[])push('Free 변경',E?E.timestamp(change.at):new Date(change.at).toISOString(),(change.after?'Free 설정: ':'Free 해제: ')+change.reason,v.id);
 }
 for(const t of g.sessions){
  push('치료 메모',t.label,t.note,t.visitId);
  push('미시행 사유',t.label,t.skipReason,t.visitId);
  if(!t.skipReason)push('치료 중단 사유',t.label,t.stopReason,t.visitId);
  if(t.serviceDetails)push('비용·타수·시간',t.label,C.services.description(t),t.visitId);
  for(const change of t.timeAdjustments||[])push('시간 변경 사유',t.label,change.reason,t.visitId);
  for(const change of t.serviceChanges||[])push('세부값 변경 사유',t.label,change.reason,t.visitId);
  for(const change of t.freeChanges||[])push('치료별 Free 변경',t.label,(change.after?'Free 설정: ':'Free 해제: ')+change.reason,t.visitId);
 }
 if(g.visits.length>1)push('방문 정보','당일 방문 횟수',g.visits.length+'회 방문',g.visits.at(-1).id);
 return out;
}
function noteText(g,state,tpl,activeIds,privacy=false){
 const flag=C.services.notePrefix(g);if(privacy)return flag;
 const mode=tpl.noteMode||'concise',parts=[];
 if(mode==='detailed'){
  parts.push(...compactUnique([...g.visits.map(v=>v.note),...g.visits.map(v=>v.recordNote),...g.sessions.map(t=>t.note)]));
  for(const t of g.sessions){if(t.skipReason)parts.push(shortName(t.therapyId,t.label,tpl)+' 미시행: '+t.skipReason);else if(t.stopReason)parts.push(shortName(t.therapyId,t.label,tpl)+' 중단 사유: '+t.stopReason);}
 }
 // Only non-Free visits are eligible for treatment notation. This never determines completion.
 if(mode!=='memo'&&tpl.includeUnmapped&&!g.isFree){
  const unseen=new Map();for(const t of C.services.outputSessions(g).filter(t=>!activeIds.has(t.therapyId))){if(!unseen.has(t.therapyId))unseen.set(t.therapyId,[]);unseen.get(t.therapyId).push(t);}
  if(unseen.size)parts.push([...unseen.values()].map(ts=>compactUnique(ts.map(t=>t.therapyId==='ifc'?'간섭파':shortName(t.therapyId,t.label,tpl))).join('/')+' '+statusMark(ts,state.alerts,tpl)+(mode==='detailed'&&ts.some(t=>t.serviceDetails)?' ['+compactUnique(ts.map(C.services.description)).join('; ')+']':'')).join(' · '));
 }
 if(mode!=='detailed'){
  // A deliberately authored journal memo takes precedence for that visit. All earlier notes remain available in detail.
  parts.push(...compactUnique(g.visits.map(v=>v.recordNoteAt!==undefined||String(v.recordNote||'').trim()?v.recordNote:v.note)));
 }else if(g.visits.length>1)parts.push('같은 날 '+g.visits.length+'회 방문 합산');
 let words=compactUnique(parts);if(flag)words=words.filter(x=>!/^free$/i.test(x));
 return [flag,...words].filter(Boolean).join(' · ');
}

function build(state,from,to=from,now=Date.now(),options={}){
 const days=new Set(dates(from,to)),tpl=options.template?expandTemplate(options.template):template(state);C.validateRecordTemplate(tpl,state.therapies);
 // Select by the visit's admission day, including treatments past midnight.
 const start=Date.parse(from+'T00:00:00+09:00'),end=Date.parse(to+'T00:00:00+09:00')+86400000;
 const visits=state.visits.filter(v=>v.admittedAt>=start&&v.admittedAt<end);
 const columns=tpl.columns.filter(c=>c.enabled),byVisit=new Map(visits.map(v=>[v.id,[]])),patients=new Map(),map=new Map();
 const selected=new Set(visits.map(v=>v.patientId));
 for(const p of state.patients)if(selected.has(p.id))patients.set(p.id,p);
 for(const t of state.sessions){if(t.status==='removed')continue;byVisit.get(t.visitId)?.push(t);}
 for(const v of visits){const date=C.day(v.admittedAt);if(!days.has(date))continue;const key=tpl.groupBy==='visit'?v.id:date+'|'+v.patientId;
  if(!map.has(key))map.set(key,{key,date,patientId:v.patientId,visits:[],sessions:[],first:v.admittedAt});
  const g=map.get(key);g.visits.push(v);g.sessions.push(...(byVisit.get(v.id)||[]));g.first=Math.min(g.first,v.admittedAt);
 }
 // Treat IFC (간섭파) like other unmapped treatments. The clinic may explicitly link
 // it to any print column (e.g. laser/deep) in the journal template editor.
 const activeIds=new Set(columns.filter(c=>c.kind==='therapy').flatMap(c=>c.therapyIds));
 const numbers=new Map();
 const groups=[...map.values()].filter(g=>!options.onlyDischarged||g.visits.every(v=>Number.isFinite(v.dischargedAt))).sort((a,b)=>a.first-b.first||a.key.localeCompare(b.key));
 const rows=groups.map(g=>{
  g.visits.sort((a,b)=>a.admittedAt-b.admittedAt);g.sessions.sort((a,b)=>a.createdAt-b.createdAt);const p=patients.get(g.patientId)||g.visits[0];
  const number=(numbers.get(g.date)||0)+1;numbers.set(g.date,number);g.number=number;g.chart=options.privacy?C.maskChart(p.chart):p.chart;g.name=options.privacy?C.maskName(p.name):p.name;
  C.services.rowPolicy(g);const printable=C.services.outputSessions(g);
  g.times=visitTimes(g.visits,g.sessions,tpl.timeBasis);g.lastVisitId=g.visits.at(-1).id;
  g.noteDetails=noteDetails(g,state,!!options.privacy);g.note=noteText(g,state,tpl,activeIds,!!options.privacy);g.body=unique(g.visits.map(v=>v.body)).join(' / ');g.staff=unique(g.visits.map(v=>v.staffName||C.staffName(state,v.staffId))).join(' / ');
  const open=g.visits.some(v=>!Number.isFinite(v.dischargedAt));g.status=open?'입실 중':'퇴실';
  g.values=columns.map(c=>{
   switch(c.kind){case'date':return shortDate(g.date);case'number':return number;case'chart':return g.chart;case'name':return g.name;case'start':return clock(g.times.start,g.date);case'end':return clock(g.times.end,g.date);case'body':return g.body;case'staff':return g.staff;case'status':return g.status;case'note':return g.note;case'therapy':{
    if(g.isFree)return '';
    const matching=printable.filter(t=>c.therapyIds.includes(t.therapyId));
    return statusMark(matching,state.alerts,tpl);
   }default:return '';}
  });return g;
 });
 const report={from,to,title:title(from,to),template:tpl,columns,headers:columns.map(c=>c.label),rows,privacy:!!options.privacy,clinic:state.settings.clinicName,now};
 const result=C.services.applyFreePolicy(options.ignoreEdits?report:C.workflow.applyCorrections(state,report,C));
 // A display/export-only transformation, after Free policy and output corrections.
 // Never alter stored therapy names, clinical source records, or a handwritten memo.
 if(tpl.useAbbreviations){
  result.columns=result.columns.map(c=>({...c,label:shortHeader(c,tpl)}));
  result.headers=result.columns.map(c=>c.label);
  for(const g of result.rows){
   if(!g.hasFree)continue;
   for(let i=0;i<result.columns.length;i++)if(result.columns[i].kind==='note'){
    const str=String(g.values[i]??'');
    if(/^Free(?=$|[ ·(])/.test(str))g.values[i]=tpl.abbreviations.free+str.slice(4);
    g.note=g.values[i];
   }
  }
 }
 return result;
}
function safeCell(v,kind){let s=String(v??'').replace(/[\t\r\n]+/g,' ');if((kind==='chart'&&s)||/^[\s]*[=+\-@]/.test(s))s="'"+s;return s;}
function tsv(report,{headers=true}={}){C.workflow.ensureExportable(report);return [...(headers?[report.headers.map(v=>safeCell(v,''))]:[]),...report.rows.map(r=>r.values.map((v,i)=>safeCell(v,report.columns[i].kind)))].map(row=>row.join('\t')).join('\r\n');}
function legend(report){const t=report.template;return `${t.doneMark}=타이머 시작 버튼 1회 이상 또는 수동 / 시행 체크 · ${t.skipMark}=시작 전 미시행 취소 · 빈칸=치료 미등록 · O는 일지 표시 기준이며 치료 종료·알림 확인·청구 확정을 뜻하지 않습니다`;}
function detailRows(state,report){const ids=new Set(report.rows.flatMap(g=>g.visits.map(v=>v.id))),sessions=state.sessions.filter(t=>ids.has(t.visitId));const days=unique(sessions.map(t=>C.day(t.startedAt??t.createdAt))).sort();return days.flatMap(date=>E.records({...state,sessions},date,report.now,{privacy:report.privacy}));}
function workbook(report,state){
 if(!E)throw Error('내보내기 모듈이 필요합니다.');C.workflow.ensureExportable(report);
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/package/2006/relationships',dr='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const visitIds=new Set(report.rows.flatMap(g=>g.visits.map(v=>v.id))),edits=(state.journalEdits||[]).filter(e=>e.visitIds.some(id=>visitIds.has(id)));
 const editRows=edits.flatMap(e=>{const p=state.patients.find(p=>p.id===e.patientId)||{},fields=e.fields.length?e.fields:[{label:'원본으로 복원',original:'',value:''}];return fields.map(f=>[e.date,report.privacy?C.maskChart(p.chart):p.chart||'',report.privacy?C.maskName(p.name):p.name||'',E.timestamp(e.at),E.actorName(state,e.actor),f.label,report.privacy?'[가림]':f.original,report.privacy?'[가림]':f.value,report.privacy?'[가림]':e.reason,e.groupBy==='visit'?'방문별':'환자·날짜별']);});
 const visitMap=new Map(state.visits.map(v=>[v.id,v])), patientMap=new Map(state.patients.map(p=>[p.id,p]));
 const svcSessions=state.sessions.filter(t=>visitIds.has(t.visitId)&&(t.serviceDetails||t.isFree||visitMap.get(t.visitId)?.isFree));
 const svcRows=svcSessions.map(t=>{const d=t.serviceDetails||{},v=visitMap.get(t.visitId),p=patientMap.get(t.patientId)||t;return [C.day(v.admittedAt),report.privacy?C.maskChart(p.chart):p.chart,report.privacy?C.maskName(p.name):p.name,t.label,d.feeWon??'',d.shots??'',d.durationMinutes??'',v.isFree?'전체 Free':t.isFree?'치료별 Free':'',E.sessionStatus(t),E.timestamp(t.manualCompletedAt||t.endedAt),E.actorName(state,t.manualCompletedBy||''),t.serviceChanges?.length||0,report.privacy?'':t.serviceChanges?.at(-1)?.reason||'',v.id,t.id];});
 const svcSheetIndex=4+(edits.length?1:0);
 const noteRows=report.rows.flatMap(g=>(g.noteDetails||[]).map(d=>[g.date,g.chart,g.name,d.category,d.label,d.value,d.visitId]));
 const noteSheetIndex=4+(edits.length?1:0)+(svcSessions.length?1:0);
 const sheetNames=['일일 물리치료 기록','치료별 상세','양식 안내',...(edits.length?['출력 수정 이력']:[]),...(svcSessions.length?['비용·타수·시간']:[]),...(noteRows.length?['기타 상세']:[])];
 const excelDate=ms=>(ms+32400000)/86400000+25569;
 function cell(ref,value,style=0,numeric=false){return numeric?`<c r="${ref}" s="${style}"><v>${value}</v></c>`:`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${E.xml(value)}</t></is></c>`;}
 const last=E.col(report.columns.length-1),end=report.rows.length+3,merges=[`A1:${last}2`];
 if(report.template.mergeDates){for(let c=0;c<report.columns.length;c++){if(report.columns[c].kind!=='date')continue;for(let i=0;i<report.rows.length;){let j=i+1;while(j<report.rows.length&&report.rows[j].date===report.rows[i].date)j++;if(j-i>1)merges.push(E.col(c)+(i+4)+':'+E.col(c)+(j+3));i=j;}}}
 const body=report.rows.map((g,i)=>{const row=i+4;const lines=Math.max(1,...report.columns.map((c,j)=>c.kind==='note'?Math.ceil([...String(g.values[j]||'')].reduce((n,ch)=>n+(ch.charCodeAt(0)>255?2:1),0)/Math.max(6,c.width-2)):1));return '<row r="'+row+'" ht="'+Math.min(409,Math.max(30,lines*16+8))+'" customHeight="1">'+g.values.map((value,j)=>{
  const c=report.columns[j],ref=E.col(j)+row;
  if(c.kind==='date'){if(report.template.mergeDates&&i>0&&report.rows[i-1].date===g.date)return cell(ref,'',0);return cell(ref,(Date.parse(g.date+'T00:00:00Z')/86400000)+25569,5,true);}
  if(['start','end'].includes(c.kind)){const ms=g.times[c.kind];return Number.isFinite(ms)?cell(ref,excelDate(ms),C.day(ms)===g.date?6:7,true):cell(ref,'');}
  return cell(ref,value,c.kind==='chart'?3:c.kind==='note'?4:0,typeof value==='number');
 }).join('')+'</row>';}).join('');
 const main=`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><dimension ref="A1:${last}${end}"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="30"/><cols>${report.columns.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.width}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1" ht="26" customHeight="1">${cell('A1',report.title,2)}</row><row r="2" ht="18" customHeight="1"/><row r="3" ht="29" customHeight="1">${report.headers.map((h,i)=>cell(E.col(i)+'3',h,1)).join('')}</row>${body}</sheetData><mergeCells count="${merges.length}">${merges.map(r=>`<mergeCell ref="${r}"/>`).join('')}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.35" bottom="0.35" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
 function generic(headers,rows,widths){const all=[headers,...rows];return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${all.map((r,i)=>'<row r="'+(i+1)+'" ht="'+(i?Math.max(32,Math.min(409,16*Math.max(...r.map((v,j)=>Math.ceil(String(v??'').length*1.8/(widths[j]||22))))+12)):29)+'" customHeight="1">'+r.map((v,j)=>cell(E.col(j)+(i+1),v,i?(headers[j]==='차트번호'?3:4):1,i>0&&typeof v==='number')).join('')+'</row>').join('')}</sheetData></worksheet>`;}
 const info=[['기타 표시 방식',({concise:'간단 요약: 표 밖 치료명·상태 + 일지 메모 (일지 메모가 없으면 입실 메모)',memo:'메모만: 일지 메모 (없으면 입실 메모)',detailed:'상세 표시: 방문·치료 메모, 변경·미시행 사유와 치료 세부값'})[report.template.noteMode||'concise']+' / Free는 항상 표시합니다. 원본 메모와 세부 사유는 기타 상세 및 원본 상세에 보존합니다.'],['출력 수정',`출력용 수정 ${report.editedRows||0}행. 임상 원본·타이머는 바뀌지 않습니다. 상세는 원본이고 수정 이력은 별도 시트입니다.`],['병원',report.clinic],['기간(KST)',report.from+' ~ '+report.to],['개인정보',report.privacy?'성함·차트번호 가림, 자유 메모 제외':'원본 환자정보 포함 · 접근 제한 보관'],['표시 기호',legend(report)],['기호 해석',`직원이 타이머 시작 버튼을 한 번이라도 눌렀으면 ${report.template.doneMark}로 표시합니다(진행·일시정지·중단에도 동일). 수동 / 체크도 ${report.template.doneMark}입니다. 치료 종료 및 알림 확인은 원본 기록에서 별도로 관리하며 이 O는 의료행위 완료·청구 확정이 아닙니다.`],['기록 묶음',report.template.groupBy==='visit'?'환자의 방문 1회마다 한 행':'환자 ID+입실일(KST)마다 한 행. 같은 날 재방문은 합산하며 종료는 모든 방문의 퇴실 이후 표시'],['시작·종료 기준',timeBasisDescription(report.template.timeBasis)+' · 수동 시행 체크(표층열 제외)는 시작 시각을 직접 측정한 것이 아니라 체크한 시각을 시작 대용으로 표시합니다. 미완료 치료가 있으면 치료 종료 칸은 비웁니다. EMR 접수·수납과 별개입니다.'],['자정 경계','방문의 입실일을 기준으로 행을 배치합니다. 날짜를 넘긴 종료는 월-일 시:분으로 표시합니다. 기존 치료별 원본 날짜는 상세에 보존됩니다.'],['기타','방문 전체 또는 치료별 Free 설정은 해당 치료칸을 비우고 기타에 Free 대상 치료를 표시합니다. 원본 시행·비용·타수·시간은 보존하며 보험·청구를 자동 처리하지 않습니다.'],['약어 표기',report.template.useAbbreviations?`도수치료=${report.template.abbreviations.manual}, 체외충격파치료=${report.template.abbreviations.shockwave}, 신장분사치료=${report.template.abbreviations.spray}, Free=${report.template.abbreviations.free} (일지·복사·Excel 출력용)`: '약어 사용 안 함 · 전체 치료명 표시'],['양식 적용','열 이름·순서·치료 연결·너비는 저장된 양식 기준입니다. 열을 숨기거나 연결을 바꿔도 원본 치료 데이터는 변경하지 않습니다.'],['복사와 Excel','TSV 복사는 날짜를 매 행 반복합니다. 웹 표와 이 Excel은 같은 날짜 셀을 병합합니다. Google Sheets에서도 병합을 유지하려면 이 Excel 파일을 가져오세요. 차트번호는 문자열입니다.'],['치료 세부값','도수치료 기준 비용 43,850원 / 설정 시간 30분은 사용자가 정한 병원 고정값입니다. 비용은 청구·수납 확정값이 아니며 타수·시간은 입력값입니다. Free도 원본 기준 비용과 시행 기록을 보존합니다.'],['보관','Excel은 암호화되지 않습니다. 전체 복구용 백업을 대신하지 않습니다.'],['이지스 연동','이 파일은 리포움 플로우 기록입니다. 이지스와 실시간 연결하거나 이지스 기록에 쓰지 않습니다.'],['도구','리포움 플로우 1.9.8 · 장비를 제어하지 않는 업무 보조 도구']];
 const styles=`<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${ns}"><numFmts count="3"><numFmt numFmtId="164" formatCode="m-d"/><numFmt numFmtId="165" formatCode="h:mm"/><numFmt numFmtId="166" formatCode="m-d h:mm"/></numFmts><fonts count="3"><font><sz val="11"/><color rgb="FF111827"/><name val="Malgun Gothic"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font><font><b/><sz val="24"/><color rgb="FF111111"/><name val="Malgun Gothic"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF39377C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(x=>`<${x} style="thin"><color rgb="FF252525"/></${x}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${Array.from({length:8},(_,i)=>`<xf numFmtId="${({3:49,5:164,6:165,7:166})[i]||0}" fontId="${i===1?1:i===2?2:0}" fillId="${i===1?2:0}" borderId="${i===2?0:1}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${i===4?'left':'center'}" vertical="center" wrapText="${i===4?'1':'0'}"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 const files={
  '[Content_Types].xml':`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetNames.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
  '_rels/.rels':`<?xml version="1.0"?><Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${dr}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml':`<?xml version="1.0"?><workbook xmlns="${ns}" xmlns:r="${dr}"><sheets>${sheetNames.map((s,i)=>`<sheet name="${E.xml(s)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':`<?xml version="1.0"?><Relationships xmlns="${rel}">${sheetNames.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${dr}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheetNames.length+1}" Type="${dr}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml':styles,'xl/worksheets/sheet1.xml':main,'xl/worksheets/sheet2.xml':generic(E.HEADERS,detailRows(state,report),E.HEADERS.map((_,i)=>i===12?38:i===1?16:22)),'xl/worksheets/sheet3.xml':generic(['구분','설명'],info,[24,70])
 };if(edits.length)files['xl/worksheets/sheet4.xml']=generic(['날짜','차트번호','성함','수정 시각','작성자','수정 열','원본 값','출력 수정값','사유','행 묶음'],editRows,[14,16,16,24,18,20,32,32,38,16]);if(svcSessions.length)files['xl/worksheets/sheet'+svcSheetIndex+'.xml']=generic(['날짜','차트번호','성함','치료명','기준 비용(원)','입력 타수(타)','설정 시간(분)','Free 여부','시행 상태','확인·종료 시각','수동 확인자','세부값 변경 횟수','최종 변경 사유','방문 ID','치료 ID'],svcRows,[14,16,16,24,18,18,18,12,22,24,18,18,32,22,22]);if(noteRows.length)files['xl/worksheets/sheet'+noteSheetIndex+'.xml']=generic(['날짜','차트번호','성함','구분','항목','원본 세부 내용','방문 ID'],noteRows,[14,16,16,22,26,54,24]);return E.zip(files);
}
function dateSpans(rows){const spans=new Map();for(let i=0;i<rows.length;){let j=i+1;while(j<rows.length&&rows[j].date===rows[i].date)j++;spans.set(i,j-i);i=j;}return spans;}
const api={cleanNote,compactUnique,noteDetails,noteText,dateSpans,template,dates,title,shortDate,clock,confirmed,statusMark,visitTimes,timeBasisDescription,build,tsv,legend,workbook};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTJournal=api;
})(typeof window!=='undefined'?window:globalThis);
