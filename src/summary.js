/* A report view, not a replacement for the immutable per-treatment history.
 * Group by patient ID + KST day (never by patient name). */
(function(root){'use strict';
const C=PTCore,E=PTExport;
const HEADERS=['날짜(KST)','차트번호','환자명','치료내역(앱 진행시간)','치료 부위','특이사항 메모','진행·확인 상태','방문 횟수'];
const unique=a=>[...new Set(a.filter(x=>x!==undefined&&x!==null&&String(x).trim()).map(x=>String(x).trim()))];
function duration(ms){const total=Math.max(0,Math.round(ms/1000)),m=Math.floor(total/60),s=total%60;return s?`${m}분 ${s}초`:`${m}분`;}
function status(sessions,alerts){
 const ids=new Set(sessions.map(t=>t.id)),pending=alerts.filter(a=>ids.has(a.sessionId)&&!a.ackAt).length;
 const labels=[];if(pending)labels.push('종료 미확인 '+pending+'건');
 for(const [key,name]of [['running','진행 중'],['paused','일시정지'],['ready','대기·미체크'],['stopped','중도종료'],['cancelled','미시행']]){const n=sessions.filter(t=>t.status===key).length;if(n)labels.push(name+' '+n+'건');}
 return labels.join(' · ')||(sessions.length?(sessions.some(t=>C.trackingMode(t)==='check')?'시행 확인 완료':'시간 종료 · 확인 완료'):'선택일 치료 기록 없음');
}
function treatments(sessions,now,alerts=[]){
 const groups=new Map();
 for(const t of sessions){const key=t.therapyId+'\u0000'+t.label;let g=groups.get(key);if(!g){g={label:t.label,rows:[],elapsed:0};groups.set(key,g);}g.rows.push(t);g.elapsed+=C.elapsed(t,now);}
 return [...groups.values()].map(g=>{
  const flags=[];if(g.rows.length>1)flags.push(g.rows.length+'건 합계');
  for(const [key,name]of [['running','진행 중'],['paused','일시정지'],['ready','대기·미체크'],['stopped','중도종료'],['cancelled','미시행']])if(g.rows.some(t=>t.status===key))flags.push(name);
  if(alerts.some(a=>!a.ackAt&&g.rows.some(t=>t.id===a.sessionId)))flags.push('종료 미확인');
  const timerRows=g.rows.filter(t=>C.trackingMode(t)==='timer'),manualRows=g.rows.filter(t=>C.trackingMode(t)==='check'),done=manualRows.filter(t=>C.checked(t)).length;
  const parts=[];if(timerRows.length)parts.push(duration(g.elapsed));if(manualRows.length)parts.push(done?(manualRows.length===1&&timerRows.length===0?'시행 /':'수동 시행 '+done+'건'):manualRows.some(t=>t.status==='ready')?'미체크':'미시행');
  return g.label+'('+parts.join(' + ')+')'+(flags.length?' ['+flags.join('·')+']':'');
 }).join(', ')||'선택일 치료 기록 없음';
}
function groups(state,date,now,options={}){
 const patients=new Map(state.patients.map(p=>[p.id,p])),visits=new Map(state.visits.map(v=>[v.id,v])),out=new Map();
 function ensure(id){if(!out.has(id))out.set(id,{patientId:id,rows:[],visits:new Map(),first:Infinity});return out.get(id);}
 for(const t of state.sessions){if(t.status==='removed')continue;if(C.day(t.startedAt??t.createdAt)!==date)continue;const g=ensure(t.patientId);g.rows.push(t);g.first=Math.min(g.first,t.startedAt??t.createdAt);if(visits.has(t.visitId))g.visits.set(t.visitId,visits.get(t.visitId));}
 // Also show admissions with no selected-day treatment record, never invent a treatment.
 for(const v of state.visits){if(C.day(v.admittedAt)!==date)continue;const g=ensure(v.patientId);g.visits.set(v.id,v);g.first=Math.min(g.first,v.admittedAt);}
 return [...out.values()].sort((a,b)=>a.first-b.first||a.patientId.localeCompare(b.patientId)).map(g=>{
  g.rows.sort((a,b)=>(a.startedAt??a.createdAt)-(b.startedAt??b.createdAt));const p=patients.get(g.patientId)||g.rows[0]||[...g.visits.values()][0]||{};
  const notes=unique([...g.visits.values()].map(v=>v.note));
  // Preserve notes entered at the time of treatment as well as later visit notes.
  for(const n of unique(g.rows.map(t=>t.note)))if(!notes.includes(n))notes.push(n);
  for(const t of g.rows){if(t.skipReason)notes.push(t.label+' 미시행: '+t.skipReason);else if(t.stopReason)notes.push(t.label+' 중도종료: '+t.stopReason);}
  return {patientId:g.patientId,date,chart:options.privacy?C.maskChart(p.chart):p.chart||'',name:options.privacy?C.maskName(p.name):p.name||'',summary:treatments(g.rows,now,state.alerts),body:unique([...g.rows.map(t=>t.body),...[...g.visits.values()].map(v=>v.body)]).join(' / '),note:options.privacy?'':unique(notes).join(' / '),status:status(g.rows,state.alerts),visits:g.visits.size,count:g.rows.length};
 });
}
function records(state,date,now,options={}){return groups(state,date,now,options).map(g=>[g.date,g.chart,g.name,g.summary,g.body,g.note,g.status,g.visits]);}
function tsv(rows){return [HEADERS,...rows].map((r,i)=>r.map((v,j)=>E.safeTSV(v,i?j:-1)).join('\t')).join('\r\n');}
function lines(state,date,now,options={}){return groups(state,date,now,options).map(g=>E.safeTSV(`${g.chart} ${g.name} : ${g.summary}${g.body?' | 부위: '+g.body:''}${g.note?' | 특이사항: '+g.note:''} | ${g.status}`,-1)).join('\r\n');}
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
function sheetXml(headers,rows,widths){
 const all=[headers,...rows],end=E.col(headers.length-1)+all.length;
 const cell=(v,i,j)=>{const style=i?(headers[j]==='차트번호'?(i%2?4:5):(i%2?1:2)):3,ref=E.col(j)+(i+1);return i&&typeof v==='number'&&Number.isFinite(v)?`<c r="${ref}" s="${style}"><v>${v}</v></c>`:`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${E.xml(v)}</t></is></c>`;};
 const estimated=(r,i)=>i?Math.max(44,Math.min(409,18*Math.max(...r.map((v,j)=>Math.ceil(String(v??'').length*1.7/(widths[j]||18))))+12)):34;
 return `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${ns}"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="44"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${all.map((r,i)=>`<row r="${i+1}" ht="${estimated(r,i)}" customHeight="1">${r.map((v,j)=>cell(v,i,j)).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`;
}
function xlsx(state,date,now,options={}){
 const sheets=[
  {name:'환자별 일일 요약',headers:HEADERS,rows:records(state,date,now,options),widths:[15,16,14,40,22,36,28,12]},
  {name:'치료별 상세 기록',headers:E.HEADERS,rows:E.records(state,date,now,options),widths:[15,16,14,8,20,24,17,17,17,24,24,17,30,38,38,18,16,32,18,18,24,32,14,16]},
  {name:'읽어주세요',headers:['구분','안내'],rows:[
   ['병원',state.settings.clinicName],['조회 날짜',date],['표시 범위',options.privacy?'환자명·차트번호 가림 / 자유 메모·사유 제외':'원본 환자정보 포함 · 접근 제한 보관 필요'],
   ['요약 기준','동일한 환자 ID의 같은 한국시간 날짜 기록을 한 행으로 묶습니다. 동명이인이나 다른 날짜는 합치지 않습니다.'],
   ['괄호 안 시간','일시정지를 제외한 앱 타이머 누적 진행시간입니다. 장비 출력이나 실제 치료 시행을 측정한 값은 아닙니다. 시행 체크(/)는 시간 미측정이며 상세의 시간 칸을 비우고 확인자·확인 시각을 남깁니다. 타이머 설정 시간은 상세 기록에 보존합니다.'],
   ['동일 치료 여러 번','치료 ID와 당시 명칭이 같은 기록은 시간을 합산하고 건수를 표시합니다. 연장도 별도 원본 기록으로 유지되며 요약에만 합산합니다.'],
   ['치료 상태','타이머 미시작은 0분 [대기], 수동 미체크는 [미체크], 취소는 [미시행], 타이머 중도종료는 진행한 시간 [중도종료]로 구분합니다. 시간 종료와 직원 확인은 서로 다릅니다.'],
   ['날짜 기준','치료 시작일(KST), 미시작 치료는 등록일 기준. 자정을 넘겨 종료해도 시작일에 남습니다. 치료가 없는 당일 입실도 표시합니다.'],
   ['수정·복구','요약은 표시·내보내기 방식만 바꿉니다. 기존 개별 치료, 시간 변경 이력, 부위, 메모는 원본 데이터와 전체 백업에 그대로 있습니다.'],
   ['개인정보','Excel 파일은 암호화되지 않습니다. 가림 기능은 완전한 익명화나 접근 제어를 대신하지 않습니다.'],
   ['백업','이 Excel은 전체 복원용 백업이 아닙니다. 전체 암호화 백업을 별도로 보관하세요.'],
   ['도구','물리치료실 업무 현황판 1.9.4 · 치료 장비를 제어하지 않는 업무 보조 도구']
  ],widths:[25,40]}
 ];
 const styles=`<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><color rgb="FF203956"/><name val="Malgun Gothic"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Malgun Gothic"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F6FD"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF204B78"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">${[0,1,2,3,4,5].map(i=>`<xf numFmtId="${i>=4?49:0}" fontId="${i===3?1:0}" fillId="${i===5?2:i===4?0:i>1?i:0}" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1" applyFill="1" applyFont="1"><alignment vertical="center" ${i>=4?'horizontal="left"':''} wrapText="1"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
 const rel='http://schemas.openxmlformats.org/package/2006/relationships',docrel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const files={
  '[Content_Types].xml':`<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
  '_rels/.rels':`<?xml version="1.0"?><Relationships xmlns="${rel}"><Relationship Id="rId1" Type="${docrel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml':`<?xml version="1.0"?><workbook xmlns="${ns}" xmlns:r="${docrel}"><sheets>${sheets.map((s,i)=>`<sheet name="${E.xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,
  'xl/_rels/workbook.xml.rels':`<?xml version="1.0"?><Relationships xmlns="${rel}">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${docrel}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId4" Type="${docrel}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml':styles
 };
 sheets.forEach((s,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheetXml(s.headers,s.rows,s.widths));return E.zip(files);
}
root.PTSummary={HEADERS,duration,status,treatments,groups,records,tsv,lines,xlsx};
})(typeof window!=='undefined'?window:globalThis);
