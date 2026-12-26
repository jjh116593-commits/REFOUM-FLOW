"""Generate 189 checks from the 188 workflow, preserving historical fixture pins."""
from pathlib import Path
import json,re,runpy
runpy.run_path('validation188/gen_ci.py')
p=Path('validation188');v=Path('validation189')
delta=json.loads((v/'delta.json').read_bytes())
pin=json.loads((p/'delta.json').read_bytes())['flow']['public/index.html']['after'].encode()
assert pin==b'5f7715958c6ba40e260f8a13134de7cd5a8dbc8f55b978c555489228636e5310'
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p);dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'188',tag+b'189')
 data=data.replace(b'releases/v1.9.187',b'releases/v1.9.188')
 if file.name=='functional.py' and 'src/core.js' in delta['flow']:
  core=delta['flow']['src/core.js']
  assert data.count(core['before'].encode())==1
  data=data.replace(core['before'].encode(),core['after'].encode())
 if file.name=='part.cjs':
  # Reply tests run in a VM. Execute the same notification path used by the client.
  start=data.index(b'const code=')
  end=data.index(b'for(const beta',start)
  data=data[:start]+br"""const source=fs.readFileSync(p+'/src/queue-call-ui.js','utf8');
const code=['receiveCallResponse','announce189','callStage189'].map(name=>{
 const from=source.indexOf('function '+name+'('),end=source.indexOf('\n}',from);
 assert(from>=0&&end>from,name);
 return source.slice(from,end+2);
}).join('\n');
for(const enabled of [false,true])
"""+data[end:]
  data=data.replace(b'let hits=0;',b'let hits=0,arrivals=0,spoken=0;const stages=[];')
  data=data.replace(b'{data,queueCallCanUse',b'{data,queueCallVoiceEnabled:enabled,callBell:null,callVolume:100,callSpeechLevel:50,callToneLevel:50,CustomEvent:class{constructor(n,o){this.detail=o.detail}},queueCallCanUse')
  data=data.replace(b'window:{PTCallReply',b'window:{dispatchEvent:e=>stages.push(e.detail.stage),PTCallReply')
  data=data.replace(b'confirmCallArrival:()=>{},queueCallSpeech:()=>{}',b'confirmCallArrival:()=>arrivals++,queueCallSpeech:()=>spoken++')
  data=data.replace(b'assert.equal(hits,expected)',b"""assert.equal(hits,expected);
 assert.equal(arrivals,expected);assert.equal(spoken,enabled?expected:0);
 assert.deepEqual(stages,expected?(enabled?['display']:['display','muted']):[])""")
  assert b'assert.equal(hits,expected)' in data and b'assert.equal(spoken' in data
 if file.name=='functional.py':
  # Legacy VM tests cut out receiveCallResponse by name; supply its two new production dependencies too.
  anchor=b'for spec in sorted'
  assert data.count(anchor)==1
  data=data.replace(anchor,br"""source=(target/'src/queue-call-ui.js').read_text(encoding='utf-8')
pieces=['const queueCallVoiceEnabled=true,callBell=null,callVolume=100,callSpeechLevel=50,callToneLevel=50;']
for helper in ('announce189','callStage189'):
    start=source.index('function '+helper+'(')
    pieces.append(source[start:source.index('\n}',start)+2])
for case,expr in [('call-response-v1958','s.slice('),('quiet-ack-v1969','fn,ctx')]:
    fixture=target/'tests'/(case+'.test.cjs')
    code=fixture.read_text(encoding='utf-8')
    before='vm.runInContext('+expr
    assert code.count(before)==1,(case,before)
    fixture.write_text(code.replace(before,'vm.runInContext('+json.dumps('\n'.join(pieces)+'\n')+'+'+expr),encoding='utf-8')
# At volume zero the preview must not enqueue speech. Check the gain itself independently too.
fixture=target/'tests/deletion-volume-v1915.test.cjs'
code=fixture.read_text(encoding='utf-8')
before='await box.previewCallVolume();assert.equal(spoken.at(-1).volume,0);'
assert code.count(before)==1
fixture.write_text(code.replace(before,"const n=spoken.length;await box.previewCallVolume();assert.equal(spoken.length,n);assert.equal(saved.get('pt-board-call-volume-v1915'),'0');box.speakCallText('silent',true);assert.equal(spoken.at(-1).volume,0);"),encoding='utf-8')
# 189 requires a server playback grant. Keep all native receipt and cancellation scenarios.
fixture=target/'tests/native-receiver-v1962.test.cjs'
code=fixture.read_text(encoding='utf-8')
assert code.count('async function run(result,change)')==1 and code.count("test('")==3
fixture.write_text(code[:code.index('async function run(result,change)')]+r'''
async function run(replies,change){
 const spoken=[],events=[],requests=[],alerts=[];
 const b={workPrefs:{privacy:false},deviceStorage:{getItem:()=> 'device'},queueCallStation:'therapy',currentUser:{id:'a'},
   queueCallCanUse:()=>true,localClosedCall:()=>false,callAudioEpoch:0,callBell:null,queueCallVoiceEnabled:true,
   clientPageId:'test',window:{dispatchEvent:e=>events.push(e.detail.stage)},CustomEvent:class{constructor(n,o){this.detail=o.detail}},
   setTimeout:f=>{if(change)change(b);f();},queueCallSpeech:s=>spoken.push(s),paintCallDeliveryHealth:s=>alerts.push(s),
   api:async(url,options)=>{const item=replies[requests.length];requests.push({url,...JSON.parse(options.body)});if(item instanceof Error)throw item;return item;}};
 vm.createContext(b);
 const part=(a,z)=>source.slice(source.indexOf(a),source.indexOf(z));
 vm.runInContext([part('function callStage189(','function played189('),part('async function confirmCallArrival(','async function recoverPendingCalls('),part('async function nativeOrWebSpeech(','function nativeReceiverControls(')].join('\n'),b);
 await b.nativeOrWebSpeech('call','id',{kind:'desk'});
 for(const r of requests){assert.equal(r.url,'/api/calls/received');assert.equal(r.fallbackDevice,'device');assert.deepEqual(r.ids,['id']);assert.equal(r.station,'therapy');}
 return {spoken,events,alerts,grace:requests.map(r=>r.afterGrace)};
}
test('native success suppresses only sound; missing/failed receipt falls back when the server grants playback',async()=>{
 const skip={playback:'skip'},play={playback:'play'},wait={playback:'wait'},offline=Error('offline');
 for(const [replies,spoken,grace] of [[[skip],[],[false]],[[play],['call'],[false]],[[wait,play],['call'],[false,true]],[[offline,play],['call'],[false,true]],[[wait,skip],[],[false,true]]]){
   assert.deepEqual(await run(replies),{spoken,grace,events:[],alerts:[]});
 }
 for(const replies of [[offline,offline],[wait,wait]]){
   const r=await run(replies);assert.deepEqual(r.spoken,[]);assert.deepEqual(r.grace,[false,true]);assert.deepEqual(r.events,['audio-error']);assert.equal(r.alerts.length,1);
 }
});
test('delayed fallback cancelled when user or station changes',async()=>{
 for(const change of [b=>b.currentUser={id:'b'},b=>b.queueCallStation='manual',b=>b.callAudioEpoch++,b=>b.queueCallVoiceEnabled=false,b=>b.localClosedCall=()=>true]){
   assert.deepEqual(await run([{playback:'wait'},{playback:'play'}],change),{spoken:[],grace:[false],events:[],alerts:[]});
 }
});
''',encoding='utf-8')
"""+anchor)
 if file.name=='cycle.cjs':
  data=data.replace(b'186,187].includes(baseline)',b'186,187,188].includes(baseline)')
  data=data.replace(b"187:'0412f",b"188:'"+pin+b"',187:'0412f")
  data=data.replace(b'baseline===186 || baseline===187',b'baseline===186 || baseline===187 || baseline===188')
  data=data.replace(b'for(const baseline of [187])',b'for(const baseline of [188])')
  for token in (b'baseline=',b'1.9.',b'REFOUM_V',b'v'):
   data=data.replace(token+b'187',token+b'188')
  assert b'baseline=188)' in data and b'187,188].includes(baseline)' in data and data.count(pin)==1 and b'for(const baseline of [188])' in data
 if file.name=='promote.py':
  assert data.count(b'paths=[187]')==1 and data.count(b'1.9.187-approved')==3
  data=data.replace(b'paths=[187]',b'paths=[188]').replace(b'1.9.187-approved',b'1.9.188-approved')
 dest.write_bytes(data)
# Preserve the real receiver methods. Model just the server RPC at the WinMM test boundary.
with (v/'audio-coverage.py').open('a',encoding='utf-8') as extra:
 extra.write("""
before(' public sealed class Notice {',''' public sealed class ApiException : Exception { public int Status; }
 public sealed class ReceiptEndpoint {
  public string Version="1.9.189";
  public bool allowed=true;
  public int failCount,requests;
  public TaskCompletionSource<Dictionary<string,object>> delayed;
  public Task<Dictionary<string,object>> Json(string path,object input,CancellationToken token){
   if(path!="/api/calls/received")throw new IOException("wrong fixture endpoint");
   token.ThrowIfCancellationRequested();requests++;
   if(failCount-- > 0)throw new IOException("response lost");
   if(delayed!=null)return delayed.Task;
   return Task.FromResult(new Dictionary<string,object>{{"playback",allowed}});
  }
 }''')
before('  public bool Treatment,Estimated,ResponseOnly,NeedsPatientName,AwaitingPresentation,PopupShown,AudioAttempted;','  public bool Demo,SystemNotice;')
before('  public bool LargePopup=true,Privacy,EndSound=true,EndVoice,Sound=true,Voice;','  public string Station="therapy",Device="synthetic";')
before('  public bool PopupFault;', '''  public ReceiptEndpoint api=new ReceiptEndpoint();
  readonly CancellationTokenSource connection=new CancellationTokenSource();
  string myId="staff",recoveryClient="desktop";
  bool exiting;''')
before('   var overlapping=new MainWindow(MakeBell());','''   var denied=new MainWindow(MakeBell());denied.api.allowed=false;
   var webOnly=new Notice{Id="web-owner",Text="test"};denied.Arrive(webOnly);Idle(denied.Audio);
   Check(denied.api.requests==1&&webOnly.PopupShown&&testWrites()==0&&!denied.HasReceipt(webOnly.Id,true,true),"web playback already granted cannot be repeated by the real receiver");
   testReset(0);
   var retried=new MainWindow(MakeBell());retried.api.failCount=1;
   var lost=new Notice{Id="response-lost",Text="test"};retried.Arrive(lost);Idle(retried.Audio);
   Check(retried.api.requests==2&&testWrites()==1&&lost.PopupShown,"lost reservation response retries once, one playback");
   testReset(0);
   var delayed=new MainWindow(MakeBell());delayed.api.delayed=new TaskCompletionSource<Dictionary<string,object>>();
   var late=new Notice{Id="late",Text="test"};delayed.Arrive(late);
   Check(late.PopupShown&&testWrites()==0,"popup is visible before reservation");
   delayed.options.Station="frontdesk";
   delayed.api.delayed.SetResult(new Dictionary<string,object>{{"playback",true}});Idle(delayed.Audio);
   Check(testWrites()==0,"late reservation cannot play after station change");
   testReset(0);''')
p.write_text(source,encoding='utf-8')
""")
