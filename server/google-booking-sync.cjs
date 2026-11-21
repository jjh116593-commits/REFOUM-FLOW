'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash,createSign,randomBytes} = require('node:crypto');
const {unseal} = require('./local-auth.cjs');
const C = require('../src/core.js');
const Grid = require('./google-booking-grid.cjs');
const Sync = require('./google-booking-reconcile.cjs');

const SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';
const CALLBACK = '/api/appointment-sheets/oauth-callback';
const TOKEN = 'https://oauth2.googleapis.com/token';
const PROPOSED_URL = 'https://docs.google.com/spreadsheets/d/1kvOuKtpvSsSeXD5tw0gtuNAwlBFiuQ4qNORUbdR5QT0/edit?gid=1847664300';
const TTL = 10 * 60_000;
const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');

function googleError(response, type) {
  if ([401,403].includes(response.status)) return Grid.err('구글 계정 공유 권한과 인증을 확인하세요.',403);
  if (response.status===404) return Grid.err('구글 시트 또는 지정 탭에 접근할 수 없습니다.',404);
  if (response.status===429) return Grid.err('구글 API 요청 한도에 도달했습니다. 자동 재시도합니다.',429);
  if (type==='oauth' && response.status===400) return Grid.err('구글 인증이 만료되었거나 취소되었습니다. 다시 연결하세요.',401);
  return Grid.err('구글 API에서 예약 정보를 받지 못했습니다.',502);
}
function authURL(origin, configured) {
  if (!configured) return '';
  let url;
  try {url=new URL(configured);} catch {return '';}
  if (url.origin!==origin || url.pathname!==CALLBACK || url.search || url.hash ||
      url.username || url.password || (url.protocol!=='https:' && url.hostname!=='localhost' && url.hostname!=='127.0.0.1')) return '';
  return url.href;
}
function serviceAssertion(key, now) {
  const b64 = object=>Buffer.from(JSON.stringify(object)).toString('base64url');
  const iat=Math.floor(now/1000);
  const value=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:key.client_email,scope:SCOPE,aud:TOKEN,iat,exp:iat+3300});
  return value+'.'+createSign('RSA-SHA256').update(value).sign(key.private_key,'base64url');
}

class BookingSheets {
  constructor({store,env,origin,serialize,broadcast,blocked,fetcher=fetch,clock=Date.now}) {
    this.store=store;
    this.env=env;
    this.origin=origin;
    this.serialize=serialize;
    this.broadcast=broadcast;
    this.blocked=blocked;
    this.fetch=fetcher;
    this.clock=clock;
    this.file=path.join(store.dir,'google-appointments.enc');
    this.state={version:1,config:null,enabled:false,refresh:null};
    this.result=null;
    this.error='';
    this.nextAt=0;
    this.failures=0;
    this.pending=null;
    this.review=null;
    this.operation=null;
    this.access=null;
    this.stopping=false;
    this.readError=false;
    this.oauthRedirect=authURL(origin,env.GOOGLE_SHEETS_REDIRECT_URI);
  }
  get oauth() {return !!(this.oauthRedirect&&this.env.GOOGLE_SHEETS_CLIENT_ID&&this.env.GOOGLE_SHEETS_CLIENT_SECRET);}
  get service() {return !!this.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE;}
  get linked() {return !!(this.service || (this.oauth && this.state.refresh));}
  async init() {
    try {
      const saved=unseal(JSON.parse(await fs.readFile(this.file,'utf8')),this.store.key);
      if (saved.version!==1 || typeof saved.enabled!=='boolean') throw Error('format');
      if(saved.config) saved.config=Grid.configuration({url:saved.config.url,timeColumn:saved.config.timeLabel,range:saved.config.range});
      this.state=saved;
    } catch (error) {
      if (error.code==='ENOENT') return;
      this.error='저장된 구글 연동 설정을 읽을 수 없습니다. 복원 또는 설정 확인이 필요합니다.';
      this.readError=true;
    }
  }
  async save(settings) {
    if (this.readError) throw Grid.err(this.error,409);
    await this.store.atomic(this.file,settings);
    this.state=settings;
  }
  status(user) {
    const config=this.state.config;
    return {
      oauthAvailable:this.oauth && !this.service,serviceConfigured:this.service,linked:this.linked,
      oauthIncomplete:!this.oauth&&!this.service&&Boolean(this.env.GOOGLE_SHEETS_CLIENT_ID||this.env.GOOGLE_SHEETS_CLIENT_SECRET||this.env.GOOGLE_SHEETS_REDIRECT_URI),
      connected:!!this.result&&!this.error,enabled:this.state.enabled,disabled:this.readError,
      source:{url:config?.url??PROPOSED_URL,timeColumn:config?.timeLabel??'A',range:config?.range??'B5:NB120'},
      intervalSeconds:60,lastSuccess:this.state.lastSuccess??null,result:this.result,error:this.error,
      authorizeReady:!!(this.pending?.actor===user.id&&this.pending.code&&this.pending.until>this.clock()),
      verified:!!this.state.approved
    };
  }
  startAuth(user) {
    if (!this.oauth || this.service) throw Grid.err('서버의 구글 OAuth 설정을 확인하세요.',409);
    if (this.state.enabled) throw Grid.err('자동 동기화를 중지한 뒤 구글 계정을 변경하세요.',409);
    const state=randomBytes(32).toString('base64url');
    const verifier=randomBytes(48).toString('base64url');
    this.pending={state,verifier,actor:user.id,until:this.clock()+TTL};
    const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.search=new URLSearchParams({client_id:this.env.GOOGLE_SHEETS_CLIENT_ID,redirect_uri:this.oauthRedirect,
      scope:SCOPE,response_type:'code',access_type:'offline',prompt:'consent',state,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}).toString();
    return {url:url.href};
  }
  receiveAuth(url) {
    const pending=this.pending, state=url.searchParams.get('state'), code=url.searchParams.get('code');
    if (!pending || pending.until<=this.clock() || pending.state!==state || pending.code) return false;
    if (url.searchParams.get('error') || !code || code.length>4096) {
      this.pending=null;
      return false;
    }
    pending.code=code;
    return true;
  }
  async completeAuth(user) {
    const pending=this.pending;
    if (!this.oauth || this.service || !pending?.code || pending.actor!==user.id || pending.until<=this.clock()) {
      throw Grid.err('관리자 계정으로 구글 인증을 다시 시작하세요.',409);
    }
    this.pending=null;
    const token=await this.tokenRequest({grant_type:'authorization_code',code:pending.code,code_verifier:pending.verifier,
      redirect_uri:this.oauthRedirect,client_id:this.env.GOOGLE_SHEETS_CLIENT_ID,client_secret:this.env.GOOGLE_SHEETS_CLIENT_SECRET});
    if (!token.refresh_token || (typeof token.scope==='string' && !token.scope.split(/\s+/).includes(SCOPE))) {
      throw Grid.err('읽기 전용 백그라운드 연결을 승인해 주세요.',409);
    }
    await this.save({...this.state,refresh:token.refresh_token,enabled:false,approved:false});
    this.access=null;
    this.review=null;
    this.result=null;
    this.error='';
  }
  async tokenRequest(values) {
    let res;
    try {res=await this.fetch(TOKEN,{method:'POST',redirect:'error',body:new URLSearchParams(values),signal:AbortSignal.timeout(12_000)});}
    catch {throw Grid.err('구글 인증 서버와 연결할 수 없습니다.',502);}
    if (!res.ok) throw googleError(res,'oauth');
    const data=await res.json().catch(()=>null);
    if (!data?.access_token) throw Grid.err('구글 인증 응답을 확인할 수 없습니다.',502);
    return data;
  }
  async accessToken() {
    if (this.access && this.access.until>this.clock()) return this.access.token;
    let token;
    if (this.service) {
      let assertion;
      try {
        const filename=this.env.GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE;
        if ((await fs.stat(filename)).size>32_768) throw Error('size');
        const key=JSON.parse(await fs.readFile(filename,'utf8'));
        if (key.type!=='service_account'||typeof key.client_email!=='string') throw Error('type');
        assertion=serviceAssertion(key,this.clock());
      } catch {throw Grid.err('서버의 구글 서비스 계정 파일을 확인하세요.',409);}
      token=await this.tokenRequest({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion});
    } else {
      if (!this.linked) throw Grid.err('먼저 구글 계정을 연결하세요.',409);
      token=await this.tokenRequest({grant_type:'refresh_token',refresh_token:this.state.refresh,
        client_id:this.env.GOOGLE_SHEETS_CLIENT_ID,client_secret:this.env.GOOGLE_SHEETS_CLIENT_SECRET});
    }
    this.access={token:token.access_token,until:this.clock()+Math.max(0,Number(token.expires_in||3600)-60)*1000};
    return this.access.token;
  }
  async readGoogle(config, ranges, retried=false) {
    const token=await this.accessToken();
    const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+config.id+':getByDataFilter');
    url.searchParams.set('fields','spreadsheetId,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),merges,data(startRow,startColumn,rowData(values(effectiveValue,formattedValue))) )'.replaceAll(' ',''));
    let res;
    try {
      res=await this.fetch(url,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({dataFilters:ranges.map(gridRange=>({gridRange}))}),signal:AbortSignal.timeout(15_000)});
    } catch {throw Grid.err('구글 예약표에 연결할 수 없습니다.',502);}
    if(res.status===401&&!retried){
      this.access=null;
      return this.readGoogle(config,ranges,true);
    }
    if(!res.ok)throw googleError(res,'sheets');
    const chunks=[];
    let length=0;
    for await (const part of res.body ?? []) {
      length+=part.length;
      if(length>8_000_000)throw Grid.err('조회 범위가 너무 큽니다. 범위를 나눠 주세요.',409);
      chunks.push(part);
    }
    try {return JSON.parse(Buffer.concat(chunks).toString('utf8'));}
    catch {throw Grid.err('구글 예약표 응답의 구조를 확인할 수 없습니다.',502);}
  }
  async snapshot(config, board, now) {
    const filters=Grid.ranges(config);
    let data=Grid.grid(await this.readGoogle(config,filters),config);
    if(data.anchors.length) {
      data=Grid.grid(await this.readGoogle(config,[...filters,...data.anchors]),config);

    }
    return Grid.parseGrid(data,config,board,C.day(now));
  }
  async commit(before, draft, command, actor, now, detail) {
    if (this.stopping || this.blocked()) throw Grid.err('서버 점검 또는 종료 중입니다.',423);
    draft.revision=before.revision+1;
    draft.updatedAt=Math.max(now,before.updatedAt);
    draft.audit=[...draft.audit,{at:now,actor,type:command,detail}].slice(-5000);
    C.validate(draft);
    if (!await this.store.commit(draft,before,actor,command)) throw Grid.err('예약 현황이 변경되었습니다. 다시 동기화하세요.',409);
    this.broadcast();
  }
  async run(config, mode, user, approval) {
    let board=await this.store.read();
    const now=this.clock();
    const snapshot=await this.snapshot(config,board,now);
    const stamp=digest({source:config.source,rows:snapshot.rows,issues:snapshot.issues,
      dates:[...snapshot.dates],times:[...snapshot.times]});
    return this.serialize(async()=>{
      if (this.stopping || this.blocked()) throw Grid.err('서버 점검 또는 종료 중입니다.',423);
      board=await this.store.read();
      const result=Sync.plan(board,snapshot,config.source,now), preview=Sync.preview(result);
      const planKey=digest({issues:result.issues,hold:result.hold,operations:result.operations.map(x=>[
        x.kind,x.current?.id,x.current?.updatedAt,x.row?.cell
      ])});
      if (mode==='preview') {
        const ticket=randomBytes(24).toString('base64url');
        this.review={ticket,config,stamp,planKey,actor:user.id,until:this.clock()+TTL};
        return {...preview,ticket,title:snapshot.title};
      }
      if (mode==='activate') {
        if (!approval || approval.stamp!==stamp || approval.planKey!==planKey) throw Grid.err('미리보기 이후 시트 또는 FLOW 예약이 변경되었습니다. 다시 검토하세요.',409);
        if (!snapshot.dates.size || !snapshot.times.size) throw Grid.err('예약표의 날짜·시간 범위를 확인한 뒤 연결하세요.',409);
      }
      const {draft,changed,counts}=Sync.apply(board,result.operations,config.source,now);
      if (changed) await this.commit(board,draft,'GOOGLE_BOOKING_SYNC',Sync.actor,now,counts);
      const connection={...this.state,config,approved:true,enabled:mode==='activate'||this.state.enabled,lastSuccess:this.clock()};
      await this.save(connection);
      this.error='';
      this.result={counts,issues:preview.issues,issueCount:preview.issueCount,hold:preview.hold,title:snapshot.title};
      return {ok:true,...this.result};
    });
  }
  async execute(task) {
    if(this.operation)throw Grid.err('예약표 동기화가 이미 진행 중입니다.',409);
    const operation=Promise.resolve().then(task);
    this.operation=operation;
    try {
      const result=await operation;
      this.failures=0;
      this.nextAt=this.clock()+60_000;
      return result;
    } catch(error) {
      this.failures++;
      this.nextAt=this.clock()+Math.min(15*60_000,60_000*2**Math.min(this.failures-1,4));
      this.error=error.status?error.message:'예약표 동기화에 실패했습니다. 연결과 저장소를 확인하세요.';
      if (error.status) throw error;
      throw Grid.err(this.error,500);
    } finally {this.operation=null;}
  }
  async action(command, input, user) {
    if (this.stopping || this.blocked()) throw Grid.err('서버 점검 또는 종료 중입니다.',423);
    if (command==='start-auth') return this.startAuth(user);
    return this.execute(async()=>{
      if (this.readError) throw Grid.err(this.error,409);
      if (command==='complete-auth') {await this.completeAuth(user);return this.status(user);}
      if (command==='preview') return this.run(Grid.configuration(input),'preview',user);
      if (command==='enable') {
        const approval=this.review;
        if (!approval || approval.ticket!==input.ticket || approval.actor!==user.id || approval.until<=this.clock()) throw Grid.err('미리보기를 다시 실행하세요.',409);
        this.review=null;
        return this.run(approval.config,'activate',user,approval);
      }
      if (command==='pause') {await this.save({...this.state,enabled:false});return this.status(user);}
      if (command==='disconnect') {
        this.pending=this.review=this.access=this.result=null;
        await this.save({version:1,refresh:null,config:this.state.config,approved:false,enabled:false});
        return this.status(user);
      }
      if (command==='sync') {
        if (!this.state.approved || !this.state.config) throw Grid.err('대상 시트를 미리보고 연결하세요.',409);
        return this.run(this.state.config,'sync',user);
      }
      throw Grid.err('예약 동기화 경로를 확인하세요.',404);
    });
  }
  async historyEdit(input,user) {
    return this.serialize(async()=>{
      const before=await this.store.read(), now=this.clock(), draft=Sync.editHistory(before,input,now,user.id);
      await this.commit(before,draft,'GOOGLE_BOOKING_HISTORY_EDIT',user.id,now,{bookingId:input.id});
      return {ok:true};
    });
  }
  tick() {
    if (this.stopping || this.blocked() || this.operation || this.readError || !this.linked ||
        !this.state.enabled || !this.state.config || this.clock()<this.nextAt) return;
    void this.execute(()=>this.run(this.state.config,'sync')).catch(()=>{});
  }
  async close() {
    this.stopping=true;
    await this.operation?.catch(()=>{});
  }
}
module.exports={BookingSheets,CALLBACK,SCOPE};
