"""Reuse the published installer matrix and add upgrade/rollback from approved 168."""
from pathlib import Path
import runpy
runpy.run_path('validation168/gen_ci.py')
here=Path('validation173')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation168'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'168',key+'173')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.167','releases/v1.9.168')
 if name=='test.ps1':
  a=s.index(' $prior167=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('167','168').replace('prior166 $prior168','prior167 $prior168')+s[b:]
  s=s.replace("@('167',$build167)))","@('167',$build167),@('168',$build168)))")
  s=s.replace('$build166,$build167,$stage','$build166,$build167,$build168,$stage').replace('$build166,$build167)){','$build166,$build167,$build168)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165,166,167]','161,162,163,164,165,166,167,168]')
  s=s.replace("167:'125ac9cc","168:'1182cd0301284a5be7b84effe397f7b5431261cf0ef49ff281112dd41777cc2e',167:'125ac9cc")
 if name=='promote.py':s=s.replace('161,162,163,164,165,166,167]','161,162,163,164,165,166,167,168]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))

# Preserve the 30-second startup requirement; log only operational state, no page contents.
cs=here/'connected.cs'
s=cs.read_text()
probe='Until(()=>quickWeb.CoreWebView2!=null&&quickWeb.Visible,"Actual quick-work WebView failed to load");'
assert s.count(probe)==1
s=s.replace(probe,r'''var navTimer=Stopwatch.StartNew();
  quickWeb.NavigationCompleted+=(senderNav,argsNav)=>Console.WriteLine("Navigation completed: success="+argsNav.IsSuccess+" status="+argsNav.WebErrorStatus+" ms="+navTimer.ElapsedMilliseconds);
  quickWeb.CoreWebView2InitializationCompleted+=(senderInit,argsInit)=>Console.WriteLine("WebView initialized="+argsInit.IsSuccess+" ms="+navTimer.ElapsedMilliseconds+(argsInit.InitializationException==null?"":" "+argsInit.InitializationException.GetType().Name));
  try{
   Until(()=>quickWeb.CoreWebView2!=null&&quickWeb.Visible,"Actual quick-work WebView failed to load");
  }catch{
   try{
    var viewTask=Field(quick,"opening") as Task;
    var label=(Label)Field(quick,"status");
    Console.WriteLine("Quick visible="+quick.Visible+" web visible="+quickWeb.Visible+" initialized="+(quickWeb.CoreWebView2!=null)+" loaded="+Field(quick,"loaded")+" current page="+(quickWeb.Source==null?"none":quickWeb.Source.AbsolutePath)+" status="+label.Text+" task="+(viewTask==null?"none":viewTask.Status.ToString()));
    if(viewTask!=null&&viewTask.Exception!=null)Console.WriteLine(viewTask.Exception.GetBaseException().GetType().Name);
    if(quickWeb.CoreWebView2!=null){
     var dbg=quickWeb.CoreWebView2.ExecuteScriptAsync("({state:document.readyState,work:!!document.querySelector('#work'),quick:!!document.querySelector('.quick-green'),host:!!window.__REFOUM_UNIFIED_CONTEXT__,version:window.__REFOUM_UNIFIED_CONTEXT__?.installedBuild})");
     Wait(dbg);Console.WriteLine("WebView diagnostics "+dbg.Result);
    }
   }catch(Exception diagEx){Console.WriteLine("Diagnostic code "+diagEx.GetType().Name);}
   throw;
  }
  Check(Js(quickWeb,"window.__REFOUM_UNIFIED_CONTEXT__?.installedBuild==='1.9.173.0'"),"SIGNAL reports the installed Windows build");''')
cs.write_text(s,encoding='utf-8')
