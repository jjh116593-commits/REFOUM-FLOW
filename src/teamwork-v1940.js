(function(root){'use strict';
function parse(raw){
 const lines=String(raw).split(/\r?\n/).filter(x=>x.trim());
 if(!lines.length||lines.length>50)throw Error('1~50줄을 입력하세요.');
 return lines.map((line,i)=>{
  const input=line.trim(),tabbed=input.includes('\t');
  const fields=tabbed?input.split('\t').map(x=>x.trim()):input.split(/\s+/);
  if(!tabbed&&fields.length===1&&input.length<=50)return {chart:'',name:input};
  if(!tabbed&&!/\p{N}/u.test(fields[0])&&input.length<=50){
   return {chart:'',name:input,...(fields.length===2?{legacyChart:fields[0],legacyName:fields[1]}:{})};
  }
  if(fields.length!==2||!fields[0]||!fields[1]||fields[0].length>40||fields[1].length>50)throw Error((i+1)+'번째 줄: 이름 또는 차트번호와 이름을 입력하세요.');
  return {chart:fields[0],name:fields[1]};
 });
}
function review(s,rows,choices={},completed=new Set()){
 const byChart=new Map(s.patients.map(p=>[p.chart,p]));
 const waiting=new Set(s.queue.filter(q=>q.status==='waiting').map(q=>q.chart));
 const occupied=new Set(s.beds.map(b=>b.patientId));
 const byName=new Map();
 for(const p of s.patients){
  const key=p.name.normalize('NFC');
  if(!byName.has(key))byName.set(key,[]);
  byName.get(key).push(p);
 }
 const seen=new Set();let valid=0;
 return rows.map((r,i)=>{
  if(completed.has(i))return {...r,status:'등록 완료'};
  const exactName=byName.get(r.name.normalize('NFC'))||[];
  const legacy=r.legacyChart&&!exactName.length&&byChart.get(r.legacyChart)?.name===r.legacyName;
  if(legacy)r={chart:r.legacyChart,name:r.legacyName};
  const candidates=r.chart?[]:exactName;
  const chart=r.chart||(candidates.length===1?candidates[0].chart:String(choices[i]||'').trim());
  const patient=byChart.get(chart);
  const name=patient&&candidates.includes(patient)?patient.name:r.name;
  let error='',status='등록 가능';
  if(!r.chart&&candidates.length>1&&(!chart||!candidates.includes(patient)))status=error='동명이인 선택 필요';
  else if(!chart)status=error='차트번호 입력 필요';
  else {
   if(chart.length>40)error='차트번호는 40자까지 입력할 수 있습니다.';
   else if(seen.has(chart))error='붙여넣기 내 중복 차트번호';
   else if(patient&&(patient.name!==name||(!r.chart&&!candidates.includes(patient))))error='기존 차트번호의 환자와 다릅니다.';
   else if(waiting.has(chart))error='이미 대기 중';
   else if(patient&&occupied.has(patient.id))error='이미 입실 중';
   else if(waiting.size+valid>=200)error='대기 목록 200명 초과';
   if(error)status='중복·불일치';else {valid++;seen.add(chart);}
  }
  return {chart,name,status,error,candidates,explicitChart:Boolean(r.chart),patientId:patient?.id};
 });
}
function forecast(s,at,minutes=3){const end=at+minutes*60000,events=[],unknown=[],allDone=[];for(const b of s.beds.filter(b=>b.visitId)){const rows=s.sessions.filter(t=>t.visitId===b.visitId&&!['completed','stopped','cancelled','removed'].includes(t.status));let last=0,uncertain=false;for(const t of rows){const finish=t.trackingMode==='check'?t.estimatedEndAt:t.status==='running'?t.deadlineAt:null;if(!Number.isFinite(finish)||finish<=at){uncertain=true;unknown.push({bedId:b.id,number:b.number,label:t.label,reason:finish&&finish<=at?'예상 시각 지남':'시간 미정'});continue;}last=Math.max(last,finish);if(finish<=end)events.push({bedId:b.id,number:b.number,label:t.label,at:finish,estimated:t.trackingMode==='check'});}if(rows.length&&!uncertain&&last<=end)allDone.push(b.number);}
events.sort((a,b)=>a.at-b.at||a.number-b.number);return {events,beds:[...new Set(events.map(x=>x.number))],unknown,allDone};}
const api={parse,review,forecast};if(typeof module==='object'&&module.exports)module.exports=api;else root.PTTeamwork=api;
})(typeof globalThis!=='undefined'?globalThis:this);
