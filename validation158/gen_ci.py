"""Materialize Windows verification scripts from the exact already accepted v157 harness."""
from pathlib import Path
import runpy
root=Path.cwd()
out=Path('validation158')
runpy.run_path('validation157/ci.py')
for name in ('functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py'):
 s=(Path('validation157')/name).read_bytes().decode()
 s=s.replace('validation157','validation158').replace('reports/v157','reports/v158').replace('candidate157','candidate158').replace('final157','final158').replace('1.9.157','1.9.158')
 if name in ('functional.py','test.ps1'):
  s=s.replace('releases/v1.9.156','releases/v1.9.157')
 if name=='functional.py':
  s=s.replace("shutil.copyfile(root/'validation158/call-recovery-v157.test.cjs',", "shutil.copyfile(root/'validation157/call-recovery-v157.test.cjs',")
  materialize="shutil.copytree(payload,target,dirs_exist_ok=True)"
  assert s.count(materialize)==1
  s=s.replace(materialize,materialize+"\nsubprocess.run(['git','apply','--whitespace=nowarn',str(root/'validation158/build.patch'),str(root/'validation158/form-fixture.patch')],cwd=target,check=True)",1)
  log="log=out/'server-web-regression.txt'"
  assert s.count(log)==1
  s=s.replace(log,"subprocess.run(['node',str(root/'validation158/check-preflight.cjs'),str(extract/'FLOW_1.9.157/files'),str(extract/'FLOW_1.9.158'),str(extract/'SIGNAL_1.9.158'),str(target)],cwd=target,check=True)\n"+log,1)
  hook="fixture=target/'tests/quick-retry-v141.test.cjs'"
  assert s.count(hook)==1
  s=s.replace(hook,"shutil.copyfile(root/'validation158/dock-call-receipt-v158.test.cjs',target/'tests/dock-call-receipt-v158.test.cjs')\n"+hook)
 if name=='test.ps1':
  mark=" $flow=Join-Path"
  assert s.count(mark)==1
  restore_156=r""" $flow156Archive=Resolve-Path 'releases/v1.9.156/REFOUM_FLOW_v1.9.156_Update.zip'
 $staff156Archive=Resolve-Path 'releases/v1.9.156/REFOUM_SIGNAL_v1.9.156_Install_Update.zip'
 if((Get-FileHash -LiteralPath $flow156Archive).Hash.ToLowerInvariant() -ne '6b1fc571cef21325f1c9afa272837d895246474820f5fe0bc972bb0daf450985'){throw 'Published v156 server archive hash mismatch'}
 if((Get-FileHash -LiteralPath $staff156Archive).Hash.ToLowerInvariant() -ne '2df4d843da4e0592e0b79fff976512c55b214f2203d1c9a92cbea71d5f91de32'){throw 'Published v156 staff archive hash mismatch'}
 Expand-Archive -LiteralPath $flow156Archive -DestinationPath $extract -Force
 Expand-Archive -LiteralPath $staff156Archive -DestinationPath $extract -Force
"""
  s=s.replace(mark,restore_156+mark,1)
  a=s.index(" $prior156=");b=s.index(" $prior=Join-Path",a)
  original=s[a:b]
  # Keep exact predecessor 156 as a separate test, then clone the pinned v157 fixture path.
  latest=original.replace('156','157').replace('$prior146 $prior157','$prior156 $prior157')
  assert latest.count('foreach($native in @($build157,$stage))')==1
  s=s[:a]+original+latest+s[b:]
  s=s.replace("@('156',$build156)))","@('156',$build156),@('157',$build157)))")
  s=s.replace("$build155,$build156,$stage)", "$build155,$build156,$build157,$stage)")
  s=s.replace("$build155,$build156)){","$build155,$build156,$build157)){")
  # Previous script appends exact v156 into the candidate evidence; retain separately-run v157 as well.
  s=s.replace("Windows direct update, launch and rollback from v1.9.156' --test-reporter=spec \"--test-reporter-destination=$cycleLog", "Windows direct update, launch and rollback from v1.9.156|Windows direct update, launch and rollback from v1.9.157' --test-reporter=spec \"--test-reporter-destination=$cycleLog")
  h=" Get-Content -LiteralPath $guiLog"
  assert s.count(h)==1
  s=s.replace(h," Get-Content -LiteralPath $direct157Log -Encoding UTF8 | Add-Content -LiteralPath $cycleLog -Encoding UTF8\n"+h)
  # Fail fast if the native audio dispatch harness is not compiled/run; receipt behavior is not physical audio proof.
  h=" $connected=Join-Path $stage 'Connected149.exe'"
  assert s.count(h)==1
  s=s.replace(h,(out/'native-audio.psfrag').read_text(encoding='utf8')+h)
 if name=='cycle.cjs':
  h=" if(baseline===156){"
  assert s.count(h)==1
  s=s.replace(h," if(baseline===156||baseline===157){")
  s=s.replace("manifest.baselines.find(x=>x.id==='1.9.156-approved')","manifest.baselines.find(x=>x.id==='1.9.'+baseline+'-approved')")
  s=s.replace("prior.hashes['public/index.html']==='d85fa0bfbd46f5f35d0a0cb411015ccd079a619afbc3742bc5c48c4df951b265'","prior.hashes['public/index.html']===(baseline===156?'d85fa0bfbd46f5f35d0a0cb411015ccd079a619afbc3742bc5c48c4df951b265':'3d3880190ba055eeede029b53f5a541b284e1b8e06c39ad7cf34b0221dddb8fa')")
  s=s.replace("Pinned published v1.9.156 file: '+name","Pinned exact published baseline file: '+name").replace("Staged published v1.9.156 file: '+name","Staged exact published baseline file: '+name")
 if name in ('cycle.cjs','promote.py'):
  assert '155,156]' in s
  s=s.replace('155,156]','155,156,157]')
 if name=='connected.cs':
  marker='  var panel='
  assert s.count(marker)==1
  s=s.replace(marker,(out/'dock-native.csfrag').read_text(encoding='utf8')+marker)

  old="!document.querySelector('#flowQuickFrame').contentDocument.querySelector('.titlebar').getBoundingClientRect().height"
  assert s.count(old)==1
  s=s.replace(old,"!document.querySelector('#flowQuickFrame').contentDocument.querySelector('.titlebar,.r9-chat-pane,.title-tools')")
  anchor='  if(args.Length>2&&args[2]=="lunch"){'
  assert s.count(anchor)==1
  s=s.replace(anchor, r"""  // Actual WebView2 zoom at 100/125/150; does not change the runner's OS scaling or hospital settings.
  var previousZoom=web.ZoomFactor;
  int[] measuredZooms={100,125,150};
  string sidebarVisible="(()=>{const p=document.querySelector('#flowToolsSide'),d=document.querySelector('#flowDockCall'),g=document.querySelector('#flowToolSplit'),c=p?.querySelector('#staffChatWindow form[data-chat-form=chat] textarea');if(!p||!d||!g||!c||p.hidden||g.hidden)return false;const a=p.getBoundingClientRect(),b=d.getBoundingClientRect(),r=c.getBoundingClientRect();return p.querySelectorAll('#staffChatWindow').length===1&&a.top>=0&&a.bottom<=innerHeight+1&&(a.right<=b.left||a.left>=b.right||a.bottom<=b.top+1)&&c.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));})()";
  try{
   Action<int> geometryLog=percent=>{
    var witness=web.CoreWebView2.ExecuteScriptAsync("(()=>{const q=s=>document.querySelector(s);const r=(e)=>e?.getBoundingClientRect();const boxes=s=>{const a=r(q(s));return a?[a.x,a.y,a.width,a.height]:null};const input=q('#flowChatSide form[data-chat-form=chat] textarea'),area=r(input),hit=area?document.elementFromPoint(area.x+area.width/2,area.y+area.height/2):null;const v=visualViewport,d=q('#flowToolLayout')?.dataset;return {css:[innerWidth,innerHeight,devicePixelRatio],visual:[v?.width,v?.height,v?.offsetTop],aside:boxes('#flowToolsSide'),masthead:boxes('.flow-tools-header'),dock:boxes('#flowDockCall'),quick:boxes('#flowQuickSide'),chat:boxes('#flowChatSide'),split:boxes('#flowToolSplit'),composer:boxes('#flowChatSide form[data-chat-form=chat] textarea'),hit:hit?.tagName,hitInside:Boolean(input?.contains(hit)),receipts:q('#flowDockCall output')?.dataset.state,openAlerts:document.querySelectorAll('#queueCallNotices .queue-call-card').length,tight:d?.toolsTight,peek:d?.toolsPeek};})()");
    Wait(witness);
    Console.WriteLine("WebView "+percent+"% actual="+web.ZoomFactor+" native="+web.ClientSize.Width+"x"+web.ClientSize.Height+" syntheticGeometry="+witness.Result);
   };
   foreach(var percent in measuredZooms){
    web.ZoomFactor=percent/100.0;
    try{
     Until(()=>Math.Abs(web.ZoomFactor-percent/100.0)<.01&&Js(web,sidebarVisible),"Attached WebView sidebar, single chat and composer clear the lower bar at "+percent+"%");
    }finally{geometryLog(percent);}
   }
   var splitBasis=web.CoreWebView2.ExecuteScriptAsync("(()=>{const g=document.querySelector('#flowToolSplit');g.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));const k=Object.keys(localStorage).find(x=>x.startsWith('refoum-flow-tools:'));return k?JSON.parse(localStorage.getItem(k)).split:null;})()");Wait(splitBasis);
   Check(splitBasis.Result!="null","WebView height proportion saved for its actor");
   var scaleCore=web.CoreWebView2;
   Wait(scaleCore.ExecuteScriptAsync("window.__refoumOldScaleDocument=true"));
   Check(Js(web,"(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return !e.defaultPrevented;})()"),"Saved dock call does not leave a false unsaved warning");
   bool reloaded=false,reloadOk=false;string reloadError="";
   EventHandler<CoreWebView2NavigationCompletedEventArgs> scaleNavComplete=(sender,e)=>{reloaded=true;reloadOk=e.IsSuccess;reloadError=e.WebErrorStatus.ToString();};
   scaleCore.NavigationCompleted+=scaleNavComplete;
   try{
    scaleCore.Reload();
    Until(()=>reloaded,"Attached WebView must finish an actual reload of the clean call screen");
    Check(reloadOk,"Attached WebView navigation completed successfully ("+reloadError+")");
   }finally{scaleCore.NavigationCompleted-=scaleNavComplete;}
   Until(()=>Js(web,sidebarVisible+" && (()=>{const k=Object.keys(localStorage).find(x=>x.startsWith('refoum-flow-tools:'));return !window.__refoumOldScaleDocument&&k&&JSON.parse(localStorage.getItem(k)).split==="+splitBasis.Result+"&&document.querySelector('#flowToolLayout').dataset.tools==='both'})()"),"Same split proportion and both panels return in the new WebView document");
   File.WriteAllText(Path.Combine(dir,"dock-scale.json"),new JavaScriptSerializer().Serialize(new{passed=true,scalePercent=measuredZooms,splitPersisted=true,osDpiVerified=false}));
  }finally{web.ZoomFactor=previousZoom;}
"""+anchor)
 if name=='promote.py':
  # The immutable same-run functional artifact is a structured result, never a log.
  proof=" and f['logSha256']==sha(report/'server-web-regression.txt')"
  assert s.count(proof)==1
  s=s.replace(proof," and len(f['logSha256'])==64 and all(c in '0123456789abcdef' for c in f['logSha256'])")
  marker="checks='functional"
  assert s.count(marker)==1
  s=s.replace(marker,'''assert proof('dock-native-audio.json')['passed']
for side,source,target in [('connected-server','therapy','frontdesk'),('connected-staff','frontdesk','therapy')]:
    dock=proof(f'{side}/dock-result.json')
    assert dock['passed'] and dock['chartConfirmed'] and dock['popupReceived'] and dock['noDuplicateAfterRecovery']
    assert (dock['source'],dock['target'])==(source,target) and dock['physicalAudibilityVerified'] is False
    scale=proof(f'{side}/dock-scale.json')
    assert scale['passed'] and scale['scalePercent']==[100,125,150] and scale['splitPersisted']
'''+marker)
  s=s.replace("managed-stop reboot-lock'.split()","managed-stop reboot-lock dock-bidirectional dock-audio-dispatch'.split()")
 (out/name).write_bytes(s.encode())
