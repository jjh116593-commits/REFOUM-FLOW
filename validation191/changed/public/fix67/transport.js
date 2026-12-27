const sections = ['frontdesk', 'therapy', 'manual', 'radiology'];
export const stations = {frontdesk:'안내데스크', therapy:'물리치료실', manual:'도수치료실', radiology:'방사선실'};
const storage = key => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const valid = text => typeof text === 'string' && text.includes('{name}') && text.length <= 120;

export function nonce() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64; bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

export function exactMatches(rows, query) {
  const all = [...(rows.matches || []).map(row => ({...row, queue:false})),
    ...(rows.queueMatches || []).map(row => ({...row, queue:true}))];
  // Keep ambiguity visible. Chart identity is resolved by the existing server.
  return all.filter(row => row.id).map(row => ({...row, name:row.name || rows.resolvedName || query}));
}

export function callBody(row, preset, station, requestId) {
  return {name:row.name, template:preset.template, targetStation:preset.targetStation, sourceMode:station,
    requestId, callKind:'patient', matchedOnly:true, ...(row.queue ?
      {queueId:row.id, queueChart:row.chart || ''} :
      row.unresolved ? {identityStatus:'unresolved',chart:row.chart} :
      {identityStatus:'confirmed', patientId:row.id, chart:row.chart})};
}

export const callOutcomeUnknown = error => !error.staleSession &&
  (error.callOutcomeUnknown===true || !error.status || [408,500,502,503,504].includes(error.status));

// Retry only known receipt-backed patient calls, with the original frozen body.
export async function sendPatientCall(send,readReceipt,body,current=()=>true) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body?.requestId||'') || body.callKind!=='patient') return send(body);
  const check=()=>{if(!current())throw Object.assign(Error('호출 화면이나 로그인 상태가 바뀌었습니다.'),{staleSession:true});};
  const possible=callOutcomeUnknown;
  const receipt=async()=>{
    check();
    let r;
    try { r=await readReceipt(body.requestId); } catch(error) { check();throw error; }
    check();
    if(r?.found===true)return {ok:true,replayed:true,stored:true,at:r.at,delivered:0};
    return null;
  };
  check();
  try {return await send(body);} catch(error) {
    if(!possible(error))throw error;
    // If the receipt service is unreachable, don't post again blindly.
    let stored;
    try { stored=await receipt(); } catch(e) { if(e.staleSession)throw e;throw error; }
    if(stored)return stored;
    check();
    try {return await send(body);} catch(retryError) {
      if(retryError.staleSession)throw retryError;
      // The first POST could have committed while its reply was lost. Only a
      // positive receipt resolves that ambiguity, even if the retry was rejected.
      retryError.callOutcomeUnknown=true;
      try { stored=await receipt(); } catch(e) { if(e.staleSession)throw e;throw retryError; }
      if(stored)return stored;
      throw retryError;
    }
  }
}

export function connect() {
  const host = window.__REFOUM_UNIFIED_CONTEXT__;
  let savedStation;
  try { savedStation = localStorage.getItem('pt-board-station-v1910'); } catch {}
  const params = new URLSearchParams(globalThis.location?.search||'');
  const launchSource = params.get('view')==='quick' && sections.includes(params.get('source')) ? params.get('source') : '';
  const callStation = sections.includes(host?.station) ? host.station : launchSource;
  const station = callStation || (sections.includes(savedStation) ? savedStation : 'therapy');
  const launchTarget = launchSource===station && sections.includes(params.get('target')) && params.get('target')!==station ? params.get('target') : '';
  let release, mode;
  let refreshing;
  async function json(path, body, retried=false) {
    const response = await fetch(path, {
      cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(12000),
      ...(body && {method:'POST', headers:{'Content-Type':'application/json', 'X-Care-Version':release,...(path==='/api/fix67/quick-action'?{'X-RF-Target':'187'}:{})}, body:JSON.stringify(body)})
    });
    if (response.status===401 && mode==='cloud' && !retried) {
      refreshing ||= fetch('/api/auth/refresh', {method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json'}, body:'{}', signal:AbortSignal.timeout(10000)}).finally(()=>{refreshing=null;});
      try { if ((await refreshing).ok) return json(path,body,true); } catch {}
    }
    if (response.status===401) window.dispatchEvent(new Event('fix67-auth-required'));
    let data;
    try { data = await response.json(); }
    catch {
      throw Object.assign(Error('서버 응답을 읽을 수 없습니다.'),{status:response.ok?502:response.status});
    }
    if (!response.ok) throw Object.assign(new Error(data.error || data.message || '서버 요청을 완료하지 못했습니다.'), {status:response.status,fieldConflict:data.fieldConflict,conflictReason:data.conflictReason});
    return data;
  }
  return {
    host, station, callStation, launchTarget, admission186:json,
    async init() {
      const config = await json('/api/config');
      // Product releases may change without changing the quick-work API contract.
      // Older servers predate the explicit protocol field; only known legacy releases qualify.
      const legacy = ['1.9.132','1.9.133','1.9.134','1.9.135'];
      const versionValid = typeof config.version === 'string' && /^\d+\.\d+\.\d+$/.test(config.version);
      const compatible = config.fix67QuickProtocol === 1 ||
        (config.fix67QuickProtocol === undefined && legacy.includes(config.version));
      if (!versionValid || !compatible) throw Error('간편업무 API 호환성을 확인할 수 없습니다. 서버와 앱 업데이트 상태를 확인하세요.');
      release = config.version;
      mode = config.mode;
      this.serverBuild=release;this.secure188=mode==='local-secure';
      if(mode==='local-secure')this.staffDraft=input=>json('/api/staff/draft',input);
      if(mode==='local-secure')this.gameRequest=cmd=>json('/api/staff/gomoku',cmd||undefined);
      this.lunch = config.lunch===true&&mode==='local-secure';
      if (mode === 'shared-demo') throw Error('교육용 독립 미리보기를 사용하세요.');
      return json('/api/me');
    },
    presets(station = this.station) {
      const saved = storage('refoum-quick-call-v120')?.[station];
      const configured = valid(saved?.template) ? saved : station===this.station && valid(host?.template) ? {template:host.template,targetStation:host.target} : null;
      const fallbackTarget = station === 'frontdesk' ? 'therapy' : 'frontdesk';
      const target = row => sections.includes(row?.targetStation) && row.targetStation !== station ? row.targetStation : fallbackTarget;
      const defaults = {therapy:'{name}님 물리치료실로 들어오세요.',manual:'{name}님 도수치료실로 들어오세요.',
        frontdesk:'{name}님 물리치료 대기 중입니다.',radiology:'{name}님 방사선실로 들어오세요.'};
      const primary = {template:valid(configured?.template) ? configured.template : defaults[station], targetStation:target(configured)};
      const defaultsCustom = [
        {id:'iv',label:'수액 + 물리치료',template:'{name}님 수액과 물리치료 있습니다.'},
        {id:'eswt',label:'체외충격파 대기',template:'{name}님 체외충격파 대기 중입니다.'},
        {id:'mt',label:'도수 + 물리치료',template:'{name}님 도수치료랑 물리치료 있습니다.'},
        {id:'changing',label:'환복 중',template:'{name}님 옷 갈아입으러 갔습니다.'}
      ];
      const rows = host?.chatHost && station===this.station ? host.phrases : storage('refoum-call-presets-v119')?.[station];
      const custom = (Array.isArray(rows) ? rows : defaultsCustom).filter(row => row && (row.label || row.display==='icon') && valid(row.template))
        .slice(0,20).map(row => ({...row, targetStation:sections.includes(row.targetStation) ? row.targetStation : ''}));
      return {primary, custom};
    },
    display191: id => json('/api/desk/call-receipt?status=signal&id='+encodeURIComponent(id)),
    callReceipt: id => json('/api/desk/call-receipt?id='+encodeURIComponent(id)),
    cancelSent: input => json('/api/signal/team',input),
    quickRoutes: () => json('/api/fix67/quick-routes'),
    quickBoard: () => json('/api/fix67/quick-board'),
    quickAction: input => json('/api/fix67/quick-action', input),
    quickCall: (row, preset, source, requestId, current) => sendPatientCall(body=>json('/api/desk/chat-call',body),
      id=>json('/api/desk/call-receipt?id='+encodeURIComponent(id)),
      {...callBody(row,preset,source,requestId),fix67Quick:true},current),
    match: query => json('/api/desk/patient-match', {name:query,chat:true,quick:true}).then(result => exactMatches(result,query)),
    call: (row,preset,requestId) => json('/api/desk/chat-call',callBody(row,preset,station,requestId)),
    board(delivery=false) {
      if (mode !== 'local-secure') throw Error('이 서버에서 간편업무 베드·대기 API를 제공하지 않습니다.');
      return json('/api/signal/sync'+(delivery?'?delivery=1':''));
    },
    chat: () => json('/api/signal/chat'),
    notes: before => json('/api/staff/messages'+(before?'?before='+encodeURIComponent(before):'')),
    directory: () => json('/api/staff/directory').then(data => data.accounts || []),
    send: (kind,body) => json(kind==='notes'?'/api/staff/message':'/api/signal/chat',body),
    read: id => json('/api/staff/message/read',{id}),
    nickname: nickname => json('/api/profile/nickname',{nickname}),
    events(handlers) {
      if (mode !== 'local-secure') return () => {};
      const events = new EventSource('/api/events?chatOnly=1');
      for (const [name, fn] of Object.entries(handlers)) events.addEventListener(name, event => {
        if (name === 'error' || name === 'open') fn();
        else { let data; try { data = JSON.parse(event.data); } catch { return; } fn(data); }
      });
      return () => events.close();
    }
  };
}

// A chart number is a string: leading zeroes are part of the patient's identity.
export function chooseCallChart(name, rows, options={}) {
  const charts = [...new Set(rows.map(row => row.chart).filter(Boolean))];
  if(options.signal?.aborted)return Promise.resolve(null);
  const explicit=Boolean(options.route);
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const form = document.createElement('form');
    const title = document.createElement('h3');
    const actions = document.createElement('div');
    dialog.setAttribute('aria-label', '환자 차트번호 확인');
    dialog.className='chart-choice';
    dialog.style.maxWidth = 'min(28rem, 90vw)';
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem';
    let result = null;
    function finish(value) { result = value; dialog.close(); }
    const abort=()=>finish(null);
    function button(label, click) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.textContent = label;
      b.addEventListener('click', click); actions.append(b);
      return b;
    }
    function manual() {
      title.textContent = name + '님의 차트번호를 확인해 입력해 주세요.';
      actions.replaceChildren();
      const field = document.createElement('input');
      field.type = 'text'; field.required = true; field.maxLength = 40;
      field.setAttribute('aria-label', '차트번호'); form.insertBefore(field, actions);
      button(explicit?'확인 후 호출':'확인', () => form.requestSubmit());
      button('취소', () => finish(null));
      form.onsubmit = event => { event.preventDefault(); if (field.value.trim()) finish(field.value.trim()); };
      field.focus();
    }
    form.onsubmit = event => event.preventDefault();
    const heading=document.createElement('strong'); heading.className='chart-choice-heading';heading.innerHTML='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="7" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2 20v-2a7 7 0 0 1 14 0v2zm15 0v-2a9 9 0 0 0-2-5 5 5 0 0 1 7 5v2z"/></svg>';heading.append(charts.length>1?'동명이인 선택':'차트번호 확인');
    form.append(heading,title, actions); dialog.append(form); document.body.append(dialog);
    if(explicit){
      const routing=document.createElement('p');
      routing.className='chart-choice-route';routing.textContent=options.route;
      form.insertBefore(routing,actions);
      if(typeof options.template==='string'&&options.template.includes('{name}')){
        const phrase=document.createElement('p');
        phrase.className='rf180preview';
        phrase.textContent='호출 문구 · '+options.template.replaceAll('{name}',()=>name);
        form.insertBefore(phrase,actions);
      }
    }
    dialog.addEventListener('close', () => { options.signal?.removeEventListener('abort',abort);dialog.remove(); resolve(result); }, {once:true});
    options.signal?.addEventListener('abort',abort,{once:true});
    if (charts.length === 1) {
      title.textContent = name + '님의 차트번호가 ' + charts[0] + '이 맞습니까?';
      button(explicit?'확인 후 호출':'네, 맞습니다', () => finish(charts[0]));
      button(explicit?'번호 수정':'아니오', manual); button('취소', () => finish(null));
    } else if (charts.length) {
      title.textContent = name + '님의 차트번호를 선택해 주세요.';
      for (const chart of charts) button(chart, () => finish(chart)).classList.add('chart-number');
      button('다른 번호 입력', manual); button('취소', () => finish(null));
    } else manual();
    title.tabIndex = -1;
    dialog.showModal();
    if (charts.length) title.focus();
    else form.querySelector('input').focus();
  });
}

export async function selectCallPatient(query, result) {
  const name = result.resolvedName || query;
  const rows = exactMatches(result, name);
  const chart = await chooseCallChart(name, rows);
  if (!chart) return null;
  const row = rows.find(row => row.chart === chart);
  if (row?.queue) return {resolvedName:name, queueId:row.id, queueChart:chart, identityStatus:'unresolved'};
  if (row) return {resolvedName:name, patientId:row.id, chart, identityStatus:'confirmed'};
  return {resolvedName:name, chart, identityStatus:'unresolved'};
}

// Returns the same chart row shape quick work uses without inferring an exact single match.
export async function selectCallRow(query,result,options){
 const name=result.resolvedName||query;
 const rows=exactMatches(result,name);
 const chart=await chooseCallChart(name,rows,options);
 if(!chart)return null;
 return rows.find(row=>row.chart===chart)||{name,chart,unresolved:true};
}
