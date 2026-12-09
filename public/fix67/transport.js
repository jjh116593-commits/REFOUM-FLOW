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
      row.unresolved ? {identityStatus:'unresolved'} :
      {identityStatus:'confirmed', patientId:row.id, chart:row.chart})};
}

export function connect() {
  const host = window.__REFOUM_UNIFIED_CONTEXT__;
  let savedStation;
  try { savedStation = localStorage.getItem('pt-board-station-v1910'); } catch {}
  const station = sections.includes(host?.station) ? host.station : sections.includes(savedStation) ? savedStation : 'therapy';
  let release, mode;
  let refreshing;
  async function json(path, body, retried=false) {
    const response = await fetch(path, {
      cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(12000),
      ...(body && {method:'POST', headers:{'Content-Type':'application/json', 'X-Care-Version':release}, body:JSON.stringify(body)})
    });
    if (response.status===401 && mode==='cloud' && !retried) {
      refreshing ||= fetch('/api/auth/refresh', {method:'POST', credentials:'same-origin',
        headers:{'Content-Type':'application/json'}, body:'{}', signal:AbortSignal.timeout(10000)}).finally(()=>{refreshing=null;});
      try { if ((await refreshing).ok) return json(path,body,true); } catch {}
    }
    if (response.status===401) window.dispatchEvent(new Event('fix67-auth-required'));
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || data.message || '서버 요청을 완료하지 못했습니다.'), {status:response.status});
    return data;
  }
  return {
    host, station,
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
    quickRoutes: () => json('/api/fix67/quick-routes'),
    quickBoard: () => json('/api/fix67/quick-board'),
    quickAction: input => json('/api/fix67/quick-action', input),
    quickCall: (row, preset, source, requestId) => json('/api/desk/chat-call', {...callBody(row,preset,source,requestId),fix67Quick:true}),
    match: query => json('/api/desk/patient-match', {name:query,chat:true,quick:true}).then(result => exactMatches(result,query)),
    call: (row,preset,requestId) => json('/api/desk/chat-call',callBody(row,preset,station,requestId)),
    board() {
      if (mode !== 'local-secure') throw Error('이 서버에서 간편업무 베드·대기 API를 제공하지 않습니다.');
      return json('/api/signal/sync');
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
