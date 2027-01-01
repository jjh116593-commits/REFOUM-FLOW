'use strict';
// Strict post-UI overlay. Works only on disposable, pinned 195 stage files.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=process.argv[2];
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const edit=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Unexpected count: '+a);return s.replace(a,()=>b)};
const server='server/server.cjs',ui='public/sage/speed189.js';
let js=read(server),page=read(ui);
if(sha(js)!==require('../ui/base.json')[server]||sha(page)!=='97a94fd550241854d1a09aefd7441bea80f87bf0546d7efc9ae39e6ebf9e0102')throw Error('Not a pristine staged 195 runtime');
const probe=fs.readFileSync(path.join(__dirname,'diagnostics.cjs'),'utf8');
js=edit(js,'const health188=',probe+'\nconst monitor195=secureLocal?connectionCounters195():null;\nconst health188=');
js=edit(js,'listeners.add(client);','listeners.add(client);const closed195=monitor195?.attach(client,listeners);');
js=edit(js,'clearInterval(heartbeat);listeners.delete(client);','clearInterval(heartbeat);listeners.delete(client);closed195?.();');
js=edit(js,'records193.sweep();','records193.sweep();monitor195?.trim(now);');
js=edit(js,'perf189:metrics189.report()', 'live195:monitor195.snapshot(),perf189:metrics189.report()');
page=edit(page,'  if(op?.stats){',`  const live=r.live195;
  if(live){
   const delivery=stats.admitReceipt195;
   data.append(el('strong','','실시간 연결 · 현재'),
    el('p','','접속 세션 '+live.sessions+'개 · 실시간 연결 '+live.streams+'개 · 재연결 '+live.reconnects+'회'),
    el('p','','최근 2분 안에 같은 세션과 수신 구역에서 다시 열린 연결을 서버 시작부터 집계합니다. 창을 다시 열어도 포함됩니다.'),
    el('p',r.backupError?'slow':'','백업 '+(live.backupBusy?'진행 중':r.backupError?'오류 확인 필요':r.backup?'완료':'대기')+' · 서버 메모리 '+live.rssMiB+' MiB'),
    el('p','','선택 기간 입실 호출 수신 보고 '+(delivery?.n?delivery.n+'건 · 최근 '+fmt(delivery.last)+' · 최대 '+fmt(delivery.max):'없음')+' · 직원 답신은 별도입니다.'));
  }
  if(op?.stats){`);
page=edit(page,'operations:r.operations193,delays:slow','operations:r.operations193,live195:r.live195,delays:slow');
const metrics='server/metrics189.cjs',admit='server/admission186.cjs';
const metricsCode=edit(read(metrics),"'delivery','failed'","'delivery','admitReceipt195','failed'");
const receipt="require('./metrics189.cjs').phase('delivery',at-a.calledAt);";
const admitCode=edit(read(admit),receipt,receipt+"\n     require('./metrics189.cjs').phase('admitReceipt195',at-a.calledAt);");
for(const [k,v] of [[server,js],[ui,page],[metrics,metricsCode],[admit,admitCode]]){fs.writeFileSync(path.join(root,k),v);if(sha(read(k))!==sha(v))throw Error(k)}
// Keep the inline training fallback byte-identical to the updated standalone board.
const training=edit(read('src/training-shell.html'),'/*__TRAINING_DOCUMENT__*/',
 JSON.stringify(read('public/training-board.html')).replace(/</g,'\\u003c'));
fs.writeFileSync(path.join(root,'public/training.html'),training);
if(read('public/training.html')!==training)throw Error('Training shell');
// The cumulative build gate must check the live package version and both config fields.
const gate='scripts/release-check.cjs';
let policy=edit(read(gate),'"patch:\'1.9.194\'"',`"const RELEASE=require('../package.json').version","version:RELEASE,patch:RELEASE,uiRevision:'v'+RELEASE"`);
policy=edit(policy,'function assertSources(root){',`function assertSources(root){
 for(const name of ['package.json','release.json','package-lock.json']){
  if(JSON.parse(fs.readFileSync(path.join(root,name),'utf8')).version!=='1.9.195')throw Error('누적 패치 버전 불일치: '+name);
 }
`);
policy=edit(policy,'name="refoum-release" content="1.9.194"','name="refoum-release" content="1.9.195"');
fs.writeFileSync(path.join(root,gate),policy);
// The KPI summary floats above the first bed. The generic scrollable bed-tip
// rule uses !important, so a plain pointerEvents assignment is overridden.
const standard='public/sage/standard181.js';
const original=read(standard);
if(sha(original)!=='5044214bfd43fa552cc3dc653b5a792d07cc2e3ac0670ef7aacf9dff44cf7808')throw Error('Unexpected brief renderer');
const brief=edit(original,"if(b.closest('.meter183'))tool.style.pointerEvents='none';",
 "if(b.closest('.meter183'))tool.style.setProperty('pointer-events','none','important');");
fs.writeFileSync(path.join(root,standard),brief);
