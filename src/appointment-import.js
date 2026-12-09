/* RE:FOUM appointment sheet reader. Client-only: no raw spreadsheet is uploaded.
   CSV/TSV and OOXML .xlsx, including sharedStrings, inline strings and merged dates.
   The ZIP reader deliberately has strict limits (compressed/decompressed). */
(function(root){'use strict';
const MAX_FILE=8*1024*1024,MAX_UNPACK=20*1024*1024,MAX_XML=6*1024*1024,MAX_ROWS=1200;
const aliases={chart:['차트번호','환자번호','등록번호','환자코드','chart','차트','등록id','환자id','고객번호'],name:['환자명','이름','성명','성함','환자이름','고객명','성명(환자)'],date:['예약일','예약날짜','예약일자','진료일','내원일','날짜','일자','방문일'],time:['예약시간','예약시각','예약시','시간','시각','방문시간','시작시간','접수시간'],therapy:['치료명','치료항목','예약내용','예약항목','처방내용','치료종류','시술명','예약종류','치료','예정치료'],body:['치료부위','부위','진료부위','적용부위','병변부위'],note:['비고','메모','특이사항','기타','참고','상세내용']};
const HEADER_FIELDS=['date','time','chart','name','therapy','body','note'];
const text=v=>String(v??'').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
const norm=v=>text(v).toLowerCase().replace(/[\s._()\[\]<>/:-]/g,'');
function xmlDecode(v){return String(v??'').replace(/&(?:#x([0-9a-f]+)|#([0-9]+)|amp|lt|gt|quot|apos);/gi,(m,hex,dec)=>{if(hex||dec){const n=parseInt(hex||dec,hex?16:10);return n>=0&&n<=0x10ffff?String.fromCodePoint(n):'';}return {"&amp;":"&","&lt;":"<","&gt;":">","&quot;":"\"","&apos;":"'"}[m.toLowerCase()]||m;});}
function csvRows(input,delimiter){const s=String(input||'').replace(/^\uFEFF/,'');const out=[];let row=[],v='',quoted=false;for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){v+='"';i++;}else if(c==='"')quoted=false;else v+=c;}else if(c==='"'&&!v){quoted=true;}else if(c===delimiter){row.push(text(v));v='';}else if(c==='\r'||c==='\n'){row.push(text(v));v='';if(row.some(x=>x!==''))out.push(row);row=[];if(c==='\r'&&s[i+1]==='\n')i++;if(out.length>MAX_ROWS+30)throw Error('예약표는 최대 1,200행까지 불러올 수 있습니다.');}else v+=c;}
 if(quoted)throw Error('CSV 따옴표가 닫히지 않았습니다. 파일 형식을 확인하세요.');row.push(text(v));if(row.some(x=>x!==''))out.push(row);return out;}
function sepFor(t){const line=t.split(/\r?\n/).find(x=>x.trim())||'';return (line.match(/\t/g)||[]).length>(line.match(/,/g)||[]).length?'\t':',';}
function attr(tag,key){const r=new RegExp('(?:\\s|^)'+key+'\\s*=\\s*["\']([^"\']*)["\']','i').exec(tag);return r?xmlDecode(r[1]):'';}
function colNum(str){let n=0;for(const c of String(str).toUpperCase()){if(c<'A'||c>'Z')break;n=n*26+c.charCodeAt(0)-64;}return n-1;}
function parseSheet(xml,shared){const rows=[];let m;const re=/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/gi;while((m=re.exec(xml))&&rows.length<=MAX_ROWS+25){const row=[];const body=m[2];let c;const cells=/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/gi;while((c=cells.exec(body))){const attrs=c[1],inn=c[2]||'',kind=attr(attrs,'t'),ref=attr(attrs,'r');const index=colNum(ref);if(index<0||index>=100)continue;let value='';if(kind==='inlineStr'){value=[...inn.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/gi)].map(x=>xmlDecode(x[1])).join('');}
 else{const vm=/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/i.exec(inn);if(vm)value=xmlDecode(vm[1]);if(kind==='s')value=shared[Number(value)]||'';if(kind==='b')value=value==='1'?'예':'아니요';}
 row[index]=text(value);}
 const ri=Number(attr(m[1],'r'))||rows.length+1;
 if(ri>MAX_ROWS+30)throw Error('예약표는 최대 1,200행까지 불러올 수 있습니다.');
 if(row.some(x=>x))rows[ri-1]=Array.from(row,x=>x||'');
 }
 const merges=[...xml.matchAll(/<(?:\w+:)?mergeCell\b([^>]*?)\/?\s*>/gi)].map(m=>attr(m[1],'ref'));
 return {rows:Array.from(rows,r=>r||[]),merges};}
async function unzipXlsx(buffer){const b=new Uint8Array(buffer),view=new DataView(buffer);if(b.length>MAX_FILE)throw Error('예약표 파일은 8MB 이내여야 합니다.');let eocd=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(view.getUint32(i,true)===0x06054b50){eocd=i;break;}if(eocd<0)throw Error('XLSX 압축 구조를 읽을 수 없습니다. Excel에서 다시 저장해 주세요.');
 const count=view.getUint16(eocd+10,true),offset=view.getUint32(eocd+16,true);if(count>200||offset>b.length)throw Error('예약표 내부 파일 수 또는 크기 제한을 넘었습니다.');let p=offset,total=0;const found=Object.create(null);for(let i=0;i<count;i++){if(p+46>b.length||view.getUint32(p,true)!==0x02014b50)throw Error('XLSX 중앙 디렉터리가 손상되었습니다.');const compression=view.getUint16(p+10,true),compressed=view.getUint32(p+20,true),uncompressed=view.getUint32(p+24,true),namelen=view.getUint16(p+28,true),extra=view.getUint16(p+30,true),comment=view.getUint16(p+32,true),local=view.getUint32(p+42,true);const filename=new TextDecoder().decode(b.slice(p+46,p+46+namelen));p+=46+namelen+extra+comment;if(!/^(xl\/(?:worksheets\/[^/]+\.xml|sharedStrings\.xml|workbook\.xml|_rels\/workbook\.xml\.rels))$/i.test(filename))continue;total+=uncompressed;if(uncompressed>MAX_XML||total>MAX_UNPACK||compressed>b.length)throw Error('압축 해제 시 파일이 너무 큽니다. 다른 XLSX로 저장해 주세요.');if(local+30>b.length||view.getUint32(local,true)!==0x04034b50)throw Error('XLSX 내부 항목이 손상되었습니다.');const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);if(start+compressed>b.length)throw Error('XLSX 내부 데이터 길이가 잘못되었습니다.');let bytes=b.slice(start,start+compressed);if(compression===8){if(typeof DecompressionStream==='undefined')throw Error('이 브라우저는 XLSX 압축 해제를 지원하지 않습니다. CSV로 내보내 주세요.');let stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));const chunks=[],reader=stream.getReader();let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>uncompressed||size>MAX_XML){await reader.cancel();throw Error('XLSX 내부 파일이 제한 크기를 넘었습니다.');}chunks.push(value);}}finally{reader.releaseLock();}bytes=new Uint8Array(size);let n=0;for(const chunk of chunks){bytes.set(chunk,n);n+=chunk.byteLength;}}
 else if(compression!==0)throw Error('지원하지 않는 XLSX 압축 방식입니다. CSV로 저장해 주세요.');if(bytes.length!==uncompressed)throw Error('XLSX 내부 크기가 일치하지 않습니다.');found[filename]=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 return found;}
function fromXlsxTexts(parts){const shared=[...String(parts['xl/sharedStrings.xml']||'').matchAll(/<(?:\w+:)?si\b[^>]*>([\s\S]*?)<\/(?:\w+:)?si>/gi)].map(m=>[...m[1].matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/gi)].map(t=>xmlDecode(t[1])).join(''));
 const wb=parts['xl/workbook.xml']||'',rels=parts['xl/_rels/workbook.xml.rels']||'',mapping=new Map();for(const r of rels.matchAll(/<Relationship\b([^>]*?)\/?\s*>/gi)){const id=attr(r[1],'Id'),target=attr(r[1],'Target').replace(/^\//,'');if(id&&target&&/^\/?(?:xl\/)?worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(target)){mapping.set(id,target.startsWith('xl/')?target:'xl/'+target);}}
 const sheets=[];for(const m of wb.matchAll(/<sheet\b([^>]*?)\/?\s*>/gi)){const id=attr(m[1],'r:id'),name=attr(m[1],'name')||'시트'+(sheets.length+1),path=mapping.get(id);if(path&&parts[path])sheets.push({name,...parseSheet(parts[path],shared)});if(sheets.length>=12)break;}
 if(!sheets.length)for(const [path,xml] of Object.entries(parts).filter(([k])=>/^xl\/worksheets\/[^/]+\.xml$/.test(k)).slice(0,12))sheets.push({name:path.split('/').at(-1).replace(/\.xml$/,''),...parseSheet(xml,shared)});
 if(!sheets.length)throw Error('XLSX에서 읽을 수 있는 시트가 없습니다.');return sheets;}
async function fromFile(file){if(!file||file.size>MAX_FILE)throw Error('예약표 파일은 8MB 이내여야 합니다.');const ext=String(file.name||'').toLowerCase().split('.').at(-1);if(ext==='xlsx')return fromXlsxTexts(await unzipXlsx(await file.arrayBuffer()));if(!['csv','tsv','txt'].includes(ext))throw Error('Excel .xlsx 또는 CSV/TSV 예약표를 선택하세요.');let raw=new Uint8Array(await file.arrayBuffer()),content=new TextDecoder('utf-8').decode(raw);if(content.includes('\ufffd')){try{const alt=new TextDecoder('euc-kr').decode(raw);if(!alt.includes('\ufffd'))content=alt;}catch{}}
 return [{name:ext.toUpperCase(),rows:readText(content,ext==='tsv'?'\t':ext==='csv'?',':undefined)}];}
function detectHeaders(rows){let best={rowIndex:0,mapping:{},headers:[],score:-1};for(let ri=0;ri<Math.min(rows.length,30);ri++){const cells=rows[ri]||[],mapping={};let score=0;for(const [key,values]of Object.entries(aliases)){const col=cells.findIndex(v=>values.some(alias=>norm(v)===norm(alias)));if(col>=0){mapping[key]=col;score+=key==='chart'||key==='name'?4:1;}}if(score>best.score){best={rowIndex:ri,mapping,headers:cells.map((c,i)=>text(c)||'열 '+(i+1)),score};}}
 const maxCols=Math.min(40,Math.max(0,...rows.slice(0,35).map(r=>r.length)));for(let i=best.headers.length;i<maxCols;i++)best.headers[i]='열 '+(i+1);return best;}
function dayValid(d){return /^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(new Date(d+'T00:00:00Z').getTime())&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;}
function dateText(v,year=new Date().getFullYear()){let str=text(v);if(!str)return '';if(/^\d{4,5}(\.\d+)?$/.test(str)&&Number(str)>20000&&Number(str)<80000){const d=new Date(Date.UTC(1899,11,30)+Math.floor(Number(str))*864e5);return d.toISOString().slice(0,10);}
 let m=/^(\d{4})[./\-년]\s*(\d{1,2})[./\-월]\s*(\d{1,2})/.exec(str);if(!m){m=/^(\d{1,2})[./\-월]\s*(\d{1,2})/.exec(str);if(m)m=[m[0],String(year),m[1],m[2]];}if(!m)return '';if(!/^\d{4}$/.test(m[1]))return '';const d=[m[1],m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-');return dayValid(d)?d:'';}
function timeText(v){const s=text(v);if(!s)return '';if(/^\d{4,5}\.\d+$/.test(s)&&Number(s)>20000&&Number(s)<80000)return timeText(String(Number(s)%1));if(/^0\.\d+$/.test(s)){const n=Math.round(Number(s)*1440),h=Math.floor(n/60)%24,m=n%60;return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;}
 const digit=s.match(/^\s*(오전|오후|AM|PM)?\s*(\d{1,2})[:시]\s*(\d{1,2})?/i);if(digit){let h=Number(digit[2]),min=Number(digit[3]||0);if(min>59||h>23)return '';if(digit[1]&&/오후|PM/i.test(digit[1]))h=(h%12)+12;else if(digit[1]&&/오전|AM/i.test(digit[1]))h=h%12;return String(h).padStart(2,'0')+':'+String(min).padStart(2,'0');}if(/^\d{3,4}$/.test(s)){const h=Number(s.slice(0,-2)),m=Number(s.slice(-2));if(h<24&&m<60)return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;}return '';}
function mapRows(sheet,header,mapping,defaultDate){const out=[],data=sheet.rows||[];let inheritedDate='';for(let i=header.rowIndex+1;i<data.length&&out.length<MAX_ROWS;i++){const row=data[i];if(!row?.some(x=>text(x)))continue;const get=k=>Number.isInteger(mapping[k])&&mapping[k]>=0?text(row[mapping[k]]):'';const rawDate=get('date');if(rawDate)inheritedDate=dateText(rawDate,Number(defaultDate.slice(0,4)))||'';const d=rawDate?dateText(rawDate,Number(defaultDate.slice(0,4))):mapping.date===undefined?defaultDate:inheritedDate;const entry={rowNumber:i+1,date:d||'',time:timeText(get('time')),chart:get('chart'),name:get('name'),therapy:get('therapy').slice(0,120),body:get('body').slice(0,150),note:get('note').slice(0,160)};if(!entry.chart&&!entry.name&&!entry.time)continue;out.push(entry);}return out;}
function evaluate(rows,state,date){const seen=new Set();return rows.map(r=>{let issue='';const key=r.date+'|'+r.chart+'|'+r.time;if(!r.chart||!r.name)issue='차트번호·이름 필요';else if(!dayValid(r.date))issue='예약일 확인 필요';else if(seen.has(key))issue='파일 내 동일 예약 중복';else if((state.patients||[]).some(p=>p.chart===r.chart&&p.name!==r.name))issue='기존 환자의 차트·이름 불일치';else if((state.appointments||[]).some(a=>a.status!=='cancelled'&&a.date===r.date&&a.chart===r.chart&&a.time===r.time))issue='이미 가져온 예약';if(!issue&&r.time&&!/^\d{2}:\d{2}$/.test(r.time))issue='예약시간 확인 필요';seen.add(key);return {...r,issue};});}
const therapyAliases=new Map([
 ['물리치료',['reservation-physio','물리치료']],
 ['도수',['manual','도수치료']],['도수치료',['manual','도수치료']],
 ['신장분사',['spray','신장분사']],['신장분사치료',['spray','신장분사']],
 ['체충',['shockwave','체외충격파']],['체외충격파',['shockwave','체외충격파']],['체외충격파치료',['shockwave','체외충격파']],
 ...[[20,6000],[15,4000],[10,2500],[8,2000]].map(([size,shots])=>['체충'+size,['shockwave','체외충격파 '+shots.toLocaleString('en-US')+'타',shots]])
]);
const knownFree=new Set(['1/2','2/2','2/3','3/3']);
function treatment(raw,catalog=[]){
 const original=String(raw??'').trim(), normalized=text(original);
 if(!original||original.length>120)return null;
 const configured=catalog.find(t=>t.active!==false&&t.name===normalized);
 if(configured&&!therapyAliases.has(normalized))return {original,therapyId:configured.id,label:configured.name,shots:null,sourceCount:null,freeMark:'',freeState:'none'};
 const m=/^(.+?)(?:\s*\(\s*(\d+)\s*\))?(?:\s*(\d+\s*\/\s*\d+))?$/.exec(normalized);
 if(!m||original.length>120)return null;
 const [_,label,rawCount,rawFree]=m;
 if(/[()\/]/.test(label))return null;
 const value=label.trim(), found=therapyAliases.get(value), entry=catalog.find(t=>t.active!==false&&t.name===value);
 if(!found&&!entry)return null;
 const count=rawCount===undefined?null:Number(rawCount), freeMark=rawFree?rawFree.replace(/\s/g,''):'';
 if(count!==null&&(!Number.isSafeInteger(count)||count>9999)||freeMark.length>15)return null;
 return {original,therapyId:entry?.id||found[0],label:found?.[1]||entry.name,shots:found?.[2]??null,sourceCount:count,freeMark,freeState:knownFree.has(freeMark)?'pending':freeMark?'unclassified':'none'};
}
function readText(value,delimiter){
 if(String(value).length>MAX_FILE)throw Error('예약표는 8MB 이내여야 합니다.');
 value=value.replace(/^\uFEFF/,'');
 const lines=value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 const first=lines[0]||'';
 if(!delimiter&&first.startsWith('|')&&lines.every(line=>line.startsWith('|'))){
  const cells=line=>line.slice(1).replace(/\|$/,'').split('|').map(cell=>text(cell).replace(/^\*\*(.*?)\*\*$/,'$1').trim());
  return lines.map(cells).filter(row=>!row.every(cell=>/^:?-{3,}:?$/.test(cell)));
 }
 if(delimiter||first.includes('\t')||/^["\d가-힣. /:-]*,/.test(first))return csvRows(value,delimiter||sepFor(value));
 return lines.map(line=>line.split(/\s+\/\s+|\s+/));
}
function identity(raw){
 const m=/^([A-Za-z0-9_-]*\d[A-Za-z0-9_-]*)[\s|]+([^\s|]+)(?:[\s|]+(.+))?$/.exec(raw);
 return m?{chart:m[1],name:m[2],rawTherapy:m[3]||''}:{chart:'',name:'',rawTherapy:'',inputIssue:'차트번호·이름 경계를 확인하세요.'};
}
function parseHospital(sheet,{baseDate='',year=''}={}){
 const rows=sheet.rows||[],out=[];let blank=0,headerDate='';
 year=year||baseDate.slice(0,4);
 if(rows.length>MAX_ROWS+30)throw Error('예약표는 최대 1,200행까지 불러올 수 있습니다.');
 const hdr=detectHeaders(rows);
 const clock=value=>/^(?:0(?:\.\d+)?|(?:(?:오전|오후|AM|PM)\s*)?\d{1,2}[:시]\s*\d{1,2}(?::00)?(?:분)?|\d{3,4})$/i.test(value||'')?(value==='0'?'00:00':timeText(value)):'';
 const date=(value,y=year)=>dateText(value,/^\d{4}$/.test(y)?Number(y):NaN);
 const dateCell=value=>/^\d{4}[.년/-]|^\d{1,2}[.월/-]\s*\d/.test(value||'')||Number(value)>20000&&Number(value)<80000;
 const monthCell=value=>/^(?:(\d{4})[.년/ -]+)?(\d{1,2})\s*월$/.exec(value||'');
 const endHeader=rows.findIndex(r=>r&&clock(r[0]));
 const matrix=hdr.score<8&&endHeader>=1&&endHeader<=3&&rows.slice(0,endHeader).some(r=>r.slice(1).some(v=>monthCell(v)||/^\d{1,2}일$/.test(v)||dateCell(v)))&&rows.slice(0,endHeader).some(r=>r.slice(1).filter(v=>/^\d{1,2}일?$/.test(v)||dateCell(v)).length>=1);
 function add(date,time,rowNumber,fields,sourceCell='',dateSource='row',rawDate=''){
  if(out.length>=MAX_ROWS)throw Error('한 번에 최대 1,200건을 분석할 수 있습니다.');
  out.push({date,time,rowNumber,sourceCell,dateSource,rawDate,body:'',note:'',...fields});
 }
 if(matrix){
  const headers=rows.slice(0,endHeader).map(r=>r.slice()), columns=Math.max(...rows.map(r=>r.length));
  for(const range of sheet.merges||[]){
   const m=/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(range);
   if(!m||Number(m[2])>endHeader)continue;
   const start=colNum(m[1]),end=Math.min(columns-1,colNum(m[3])),value=headers[Number(m[2])-1]?.[start];
   if(!monthCell(value))continue;
   for(let c=start+1;c<=end;c++)headers[Number(m[2])-1][c]||=value;
  }
  let month='', activeYear=year;
  const dates=Array.from({length:columns},(_,c)=>{
   let full='',dom='';
   for(const r of headers){
    const v=r[c]||'',m=monthCell(v);
    if(m){if(m[1])activeYear=m[1];month=m[2];}
    else if(dateCell(v)){full=date(v,activeYear);if(full){activeYear=full.slice(0,4);month=full.slice(5,7);}}
    else if(/^\d{1,2}일?$/.test(v))dom=v.replace('일','');
   }
   return full||(month&&dom?date(month+'/'+dom,activeYear):'');
  });
  rows.slice(endHeader).forEach((r,i)=>{
   if(!r.some(Boolean))return;
   const time=clock(r[0]);
   for(let c=1;c<columns;c++){
    const raw=r[c];
    if(!raw){if(time&&dates[c])blank++;continue;}
    add(dates[c],time,endHeader+i+1,identity(raw),(sheet.name||'시트')+' '+(endHeader+i+1)+'행 '+(c+1)+'열');
   }
  });
 }else for(let i=hdr.score>=8?hdr.rowIndex+1:0;i<rows.length;i++){
  const r=rows[i];if(!r?.some(Boolean))continue;
  if(i===0&&(/^(시간|예약시간|time)$/i.test(r[0])&&r.length===2||
   /^(날짜|예약일|일자|date)$/i.test(r[0])&&/^(시간|예약시간|time)$/i.test(r[1])))continue;
  const columns=hdr.score>=8?hdr.mapping:null;
  let rawDate,rawTime,fields;
  if(columns){
   const get=key=>r[columns[key]]||'';
   rawDate=get('date');rawTime=get('time');fields={chart:get('chart'),name:get('name'),rawTherapy:get('therapy'),body:get('body'),note:get('note')};
  }else{
   const hasDate=!r[0]&&r.length>=2||dateCell(r[0]);
   const start=hasDate?1:0;
   rawDate=hasDate?r[0]:'';rawTime=r[start]||'';
   fields={chart:r[start+1]||'',name:r[start+2]||'',rawTherapy:r.slice(start+3).filter(Boolean).join(' ')};
   if(!fields.name&&/\s/.test(fields.chart))fields={...fields,...identity(fields.chart)};
  }
  const explicitDate=rawDate?date(rawDate):'';
  let mergedDate='';
  if(!rawDate&&columns&&columns.date!==undefined){for(const range of sheet.merges||[]){const m=/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(range);if(m&&colNum(m[1])===columns.date&&colNum(m[3])===columns.date&&i+1>Number(m[2])&&i+1<=Number(m[4]))mergedDate=date(rows[Number(m[2])-1]?.[columns.date]||'');}}
  if(clock(rawTime)&&!fields.chart&&!fields.name&&!fields.rawTherapy&&!fields.note&&!fields.body&&!fields.inputIssue){blank++;continue;}
  if(rawDate&&r.filter(Boolean).length===1){headerDate=explicitDate;continue;}
  const applied=rawDate?explicitDate:mergedDate||baseDate||headerDate;
  const source=rawDate?(explicitDate?'row':'invalid'):mergedDate?'merged':baseDate?'registration':headerDate?'header':'missing';
  add(applied||'',clock(rawTime),i+1,fields,'',source,rawDate||'');
 }
 return {rows:out,blank};
}
const api={treatment,parseHospital,readText,dayValid,MAX_FILE,HEADER_FIELDS,aliases,csvRows,dateText,timeText,detectHeaders,mapRows,evaluate,fromFile,fromXlsxTexts,xmlDecode};if(typeof module!=='undefined'&&module.exports)module.exports=api;root.PTAppointments=api;
})(typeof globalThis!=='undefined'?globalThis:this);
