﻿using System;using System.Linq;using System.IO;using System.Drawing;using System.Reflection;using System.Diagnostics;using System.Threading;using System.Threading.Tasks;using System.Windows.Forms;using System.Collections.Generic;using System.Web.Script.Serialization;using Microsoft.Web.WebView2.Core;using Microsoft.Web.WebView2.WinForms;using RefoumReceiver;
class Connected147 {
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(o);}
 static object Call(object o,string n,params object[] a){return o.GetType().GetMethod(n,BindingFlags.Instance|BindingFlags.NonPublic).Invoke(o,a);}
 static void Pump(){Application.DoEvents();Thread.Sleep(15);}
 static void Wait(Task t){var s=Stopwatch.StartNew();while(!t.IsCompleted&&s.ElapsedMilliseconds<90000)Pump();if(!t.IsCompleted)throw new Exception("Task timeout");if(t.IsFaulted)throw t.Exception.GetBaseException();}
 static void Until(Func<bool> f,string why){var s=Stopwatch.StartNew();while(!f()&&s.ElapsedMilliseconds<30000)Pump();if(!f())throw new Exception(why);}
 static void Check(bool value,string why){if(!value)throw new Exception(why);Console.WriteLine("PASS "+why);}
 static void Capture(Form w,string file){using(var b=new Bitmap(w.Width,w.Height)){w.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));b.Save(file);}}
 [STAThread]static int Main(string[] args){Application.EnableVisualStyles();int result=1;using(var pump=new Form{ShowInTaskbar=false,Opacity=0,Size=new Size(1,1)}){pump.Shown+=(s,e)=>pump.BeginInvoke(new Action(()=>{pump.Hide();SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());result=Run(args);pump.Close();}));Application.Run(pump);}return result;}
 static bool Js(WebView2 web,string script){var r=web.CoreWebView2.ExecuteScriptAsync(script);Wait(r);return r.Result=="true";}
 static int Waiting154(MainWindow main,Form quick,WebView2 web,string dir){
  var service=(ReceiverApi)Field(main,"api");var alert=(Popup)Field(main,"popup");
  var heading=(Label)Field(alert,"heading");var message=(TextBox)Field(alert,"message");
  Until(()=>(bool)Field(main,"connected"),"Employee receiver connected");
  var startup=Stopwatch.StartNew();while(startup.ElapsedMilliseconds<1800)Pump();
  var old=((IEnumerable<Notice>)Field(main,"pending")).ToArray();if(old.Length>0){Call(main,"DismissLocally",old,true);Call(main,"SafePresent");}
  const string who="첫표시검증환자";string visibleName=null,visibleBody=null,paintName=null;
  alert.VisibleChanged+=(s,e)=>{if(alert.Visible&&visibleName==null){visibleName=heading.Text;visibleBody=message.Text;}};
  heading.Paint+=(s,e)=>{if(alert.Visible&&paintName==null)paintName=heading.Text;};
  main.WindowState=FormWindowState.Minimized;quick.WindowState=FormWindowState.Minimized;
  var unified=Field(main,"unified") as Form;Check(unified!=null,"Integrated employee workspace exists");unified.WindowState=FormWindowState.Minimized;
  Check(quick.WindowState==FormWindowState.Minimized && unified.WindowState==FormWindowState.Minimized,"Both employee work windows minimized before dispatch");
  var call=service.Json("/api/desk/chat-call",new{fix67Quick=true,identityStatus="unresolved",callKind="patient",chart="0154",name=who,template="{name}님 치료실로 들어오세요.",sourceMode="frontdesk",targetStation="therapy",requestId=Guid.NewGuid().ToString()},CancellationToken.None);Wait(call);
  Until(()=>paintName!=null,"First popup heading paint captured");
  Check(visibleName!=null&&visibleName.StartsWith(who)&&visibleBody.Replace("\r","").Replace("\n","").Contains(who)&&paintName.StartsWith(who),"Correct named patient at first visibility and first heading paint with employee workspace minimized");
  Capture(alert,Path.Combine(dir,"minimized-first-patient.png"));
  Call(main,"DismissLocally",new Notice[]{alert.CurrentNotice},true);Call(main,"SafePresent");
  quick.WindowState=FormWindowState.Normal;quick.Show();quick.Activate();
  Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector('button[data-panel=queue][aria-expanded=false]')?.click()"));
  string row="[...document.querySelectorAll('.queue li')].find(x=>x.textContent.includes('첫표시검증환자'))";
  Until(()=>Js(web,"Boolean("+row+")"),"Auto-registered patient visible in staff quick work");
  var meta=service.Json("/api/fix67/quick-board",null,CancellationToken.None);Wait(meta);
  var testRow=((System.Collections.IEnumerable)meta.Result["queues"]).Cast<Dictionary<string,object>>().First(q=>Protocol.Str(q,"name")==who);
  Check(Object.Equals(testRow["cancellable"],true),"Server grants own waiting cancellation to view/call employee");
  quick.Size=new Size(540,650);web.Focus();Pump();
  string preparePoint="(()=>{const b=("+row+").querySelector('.person');b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:b.contains(document.elementFromPoint(x,y)),width:r.width,available:b.getAttribute('aria-description'),screen:[innerWidth,innerHeight]}})()";
  var log=web.CoreWebView2.ExecuteScriptAsync(preparePoint);Wait(log);Console.WriteLine("Right-click geometry: "+log.Result);
  Until(()=>Js(web,"("+preparePoint+").hit"),"Employee waiting button can receive pointer");
  var point=web.CoreWebView2.ExecuteScriptAsync(preparePoint);Wait(point);
  var coords=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(point.Result);
  Wait(web.CoreWebView2.ExecuteScriptAsync("window.__waitingTrace=[];for(const kind of ['pointerup','contextmenu','click','error'])window.addEventListener(kind,e=>{const t=e.target;window.__waitingTrace.push([kind,e.button,t?.tagName,t?.className,e.message||'']);},true)"));
  foreach(var key in new[]{"hit","width","available","screen"})coords.Remove(key);
  foreach(var action in new[]{"mousePressed","mouseReleased"}){
   coords["type"]=action;coords["button"]="right";coords["buttons"]=action=="mousePressed"?2:0;coords["clickCount"]=1;
   Wait(web.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",new JavaScriptSerializer().Serialize(coords)));
  }
  var trace=web.CoreWebView2.ExecuteScriptAsync("JSON.stringify({events:window.__waitingTrace,hidden:document.querySelector('.queue-context-menu').hidden,active:document.activeElement.className})");Wait(trace);Console.WriteLine("Right-click trace: "+trace.Result);
  Until(()=>Js(web,"!document.querySelector('.queue-context-menu').hidden"),"Employee right click opens queue context menu");
  Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector('.queue-context-menu .row-call').click()"));
  Check(Js(web,"document.querySelector('dialog[open]').textContent.includes('첫표시검증환자')"),"Cancellation confirms original patient");
  Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector('dialog[open] [type=submit]').click()"));
  Until(()=>Js(web,"!document.querySelector('dialog[open]')&&!Boolean("+row+")"),"Cancelled patient removed from waiting list");
  var board=service.Json("/api/fix67/quick-board",null,CancellationToken.None);Wait(board);
  var queues=((System.Collections.IEnumerable)board.Result["queues"]).Cast<Dictionary<string,object>>();
  Check(queues.Any(q=>Protocol.Str(q,"name")==who&&Protocol.Str(q,"chart")=="0154"&&Protocol.Str(q,"status")=="cancelled"),"Persistent queue status cancelled on server");
  File.WriteAllText(Path.Combine(dir,"first-paint-and-queue.json"),new JavaScriptSerializer().Serialize(new{passed=true,visibleName,visibleBody,paintName}));
  return 0;
 }
 static int Run(string[] args){string dir=args[1];Directory.CreateDirectory(dir);try{
  // Windows known folders need not follow an overridden LOCALAPPDATA; redirect only this test process's storage root.
  var storage=Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"),"REFOUM-Flow-Integrated","UserData");Directory.CreateDirectory(storage);typeof(Storage).GetField("Dir",BindingFlags.Public|BindingFlags.Static).SetValue(null,storage);
  using(var main=new MainWindow(true)){
  var o=(Options)Field(main,"options");o.Remember=false;((CheckBox)Field(main,"remember")).Checked=false;o.Sound=false;o.Voice=false;o.EndSound=false;o.EndVoice=false;main.Show();Pump();
  ((TextBox)Field(main,"server")).Text=args[0];bool check154=args.Length>2&&args[2]=="queue154";((TextBox)Field(main,"username")).Text=check154?"synthetic.caller":"owner";((TextBox)Field(main,"password")).Text="Synthetic144-Only!";((ComboBox)Field(main,"station")).SelectedIndex=0;
  Wait((Task)Call(main,"Login",true));Check(Field(main,"api")!=null&&!String.IsNullOrEmpty((string)Field(main,"myId")),"actual receiver authenticated to isolated server");
  Until(()=>Field(main,"fix67Quick") is Form && ((Form)Field(main,"fix67Quick")).Visible,"quick-work window did not open automatically on sign-in");
  var quick=(Form)Field(main,"fix67Quick");var quickWeb=(WebView2)Field(quick,"web");
  Until(()=>quickWeb.CoreWebView2!=null&&quickWeb.Visible,"Actual quick-work WebView failed to load");
  Until(()=>{var probe=quickWeb.CoreWebView2.ExecuteScriptAsync("(()=>{const b=document.querySelector('[data-open-flow]');if(!b||b.disabled)return false;const r=b.getBoundingClientRect();return r.width>0&&r.height>0&&r.right<=innerWidth;})()");Wait(probe);return probe.Result=="true";},"permanent FLOW button visible in quick work");
  Until(()=>{var t=quickWeb.CoreWebView2.ExecuteScriptAsync("Boolean([...document.querySelectorAll('.panel-actions button')].find(b=>b.textContent==='호출 취소'))");Wait(t);return t.Result=="true";},"Actual quick-work cancellation entry missing");
  if(check154){Wait((Task)Call(main,"ShowUnifiedFlow",false));return Waiting154(main,quick,quickWeb,dir);}
  var clicks=quickWeb.CoreWebView2.ExecuteScriptAsync("(()=>{const b=document.querySelector('[data-open-flow]');for(let i=0;i<4;i++)b.click();return b.disabled;})()");Wait(clicks);Check(clicks.Result=="true","FLOW button indicates connection progress");
  Until(()=>Field(main,"unified") is UnifiedWindow && ((UnifiedWindow)Field(main,"unified")).Visible,"quick-work FLOW button launches actual workspace");
  var unified=(UnifiedWindow)Field(main,"unified");var web=(WebView2)Field(unified,"web");Until(()=>web.CoreWebView2!=null,"Actual WebView failed to initialize");
  Until(()=>{var t=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('#workNavSurface') && window.PTCallReply)");Wait(t);return t.Result=="true";},"Actual FLOW UI did not render in Windows WebView");
  Until(()=>{var probe=quickWeb.CoreWebView2.ExecuteScriptAsync("!document.querySelector('[data-open-flow]')?.disabled");Wait(probe);return probe.Result=="true";},"FLOW button did not become available again");
  unified.WindowState=FormWindowState.Minimized;
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-open-flow]').click()"));
  Until(()=>unified.WindowState!=FormWindowState.Minimized,"FLOW button restores minimized workspace");
  Check(Object.ReferenceEquals(unified,Field(main,"unified"))&&Object.ReferenceEquals(web,Field(unified,"web")),"same form and WebView after repeated FLOW opening");
  Until(()=>{var t=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('[data-action=split-tools-chat]:not([hidden])'))");Wait(t);return t.Result=="true";},"session did not expose permitted staff chat");
  var panel=web.CoreWebView2.ExecuteScriptAsync("(()=>{window.__workspaceMarker=1;document.querySelector('[data-action=split-tools-quick]').click();document.querySelector('#flowOpenChoices button').click();return document.querySelector('#flowToolLayout').dataset.tools;})()");Wait(panel);Check(panel.Result=="\"quick\"","actual quick-work split panel opens in WebView");
  Until(()=>{var t=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('#flowQuickFrame')?.contentDocument?.querySelector('.quick-green .preset-items button'))");Wait(t);return t.Result=="true";},"Actual compact quick work panel loads call presets");
  var geometry=web.CoreWebView2.ExecuteScriptAsync("(()=>{const b=[...document.querySelectorAll('#flowToolButtons button')].map(x=>x.getBoundingClientRect());return b.length===2&&Math.abs(b[0].top-b[1].top)<2&&b[0].right<=b[1].left+1})()");Wait(geometry);Check(geometry.Result=="true","Staff chat and quick work share one row");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("import('/fix67/transport.js').then(m=>{window.__chosen=m.chooseCallChart('가상환자',[{chart:'0042'},{chart:'4200'}]);})"));
  Until(()=>{var t=quickWeb.CoreWebView2.ExecuteScriptAsync("document.querySelectorAll('dialog.chart-choice .chart-number').length===2");Wait(t);return t.Result=="true";},"Namesake modal loads both charts");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("(()=>{const b=document.querySelector('dialog.chart-choice .chart-number');const size=parseFloat(getComputedStyle(b).fontSize);b.click();window.__chosen.then(v=>window.__chartVerified=size>=24&&v==='0042')})()"));
  Until(()=>{var t=quickWeb.CoreWebView2.ExecuteScriptAsync("Boolean(window.__chartVerified)");Wait(t);return t.Result=="true";},"Large chart buttons preserve leading zeroes");
  var chat=web.CoreWebView2.ExecuteScriptAsync("(()=>{document.querySelector('[data-action=split-tools-chat]').click();document.querySelector('#flowOpenChoices button').click();return window.__workspaceMarker===1&&document.querySelectorAll('#staffChatWindow').length===1&&document.querySelector('#flowToolLayout').dataset.tools==='chat';})()");Wait(chat);Check(chat.Result=="true","WebView reused and one chat tree mounted");
  if(args.Length>2&&args[2]=="lunch"){
   Wait(web.CoreWebView2.ExecuteScriptAsync("Array.from(document.querySelectorAll('#staffChatWindow button')).find(b=>b.textContent==='오늘 뭐 먹지?').click()"));
   Until(()=>{var t=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('dialog.refoum-lunch[open]'))");Wait(t);return t.Result=="true";},"Lunch did not open in the installed Windows WebView");
   Until(()=>{var ready=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('[data-wheel]')?.children.length || document.querySelector('[data-count]')?.textContent.trim())");Wait(ready);return ready.Result=="true";},"Lunch candidates did not load");
   Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector('dialog.refoum-lunch [data-draw]').click()"));
   Until(()=>{var result=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('[data-result]:not([hidden]) [data-winner]')?.textContent.trim() && document.querySelector('[data-map-panel]:not([hidden]) [data-map]')?.href.startsWith('https://map.naver.com/p/search/'))");Wait(result);return result.Result=="true";},"Lunch roulette did not reveal a menu and Naver map search");
   Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector('dialog.refoum-lunch [data-close]').click()"));
   Check(quick.Visible&&Object.ReferenceEquals(web,Field(unified,"web")),"Lunch closes without replacing quick-work or FLOW WebViews");
  }
  File.WriteAllText(Path.Combine(dir,"workspace-result.json"),"{\"passed\":true,\"quickButton\":true,\"windowReused\":true,\"webViewPanel\":true}");
  using(var pixels=new MemoryStream()){Wait(web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,pixels));File.WriteAllBytes(Path.Combine(dir,"connected-webview.png"),pixels.ToArray());}
  Until(()=>(bool)Field(main,"connected"),"SSE receiver did not connect");var api=(ReceiverApi)Field(main,"api");var popup=(Popup)Field(main,"popup");
  var settle=Stopwatch.StartNew();while(settle.ElapsedMilliseconds<1200)Pump();var prior=((IEnumerable<Notice>)Field(main,"pending")).ToArray();if(prior.Length>0){Call(main,"DismissLocally",prior,true);Call(main,"SafePresent");}
  foreach(bool hidden in new[]{false,true}){
   quick.WindowState=FormWindowState.Minimized;if(hidden)unified.Hide();else unified.WindowState=FormWindowState.Minimized;
   var sent=api.Json("/api/desk/announce",new {callKind="patient",requestId=Guid.NewGuid().ToString(),chart=hidden?"151002":"151001",name=hidden?"가상트레이환자":"가상최소화환자",template="{name}님 물리치료실로 안내 부탁드립니다.",targetStation="therapy"},CancellationToken.None);Wait(sent);string callId=Protocol.Str(sent.Result,"id");
   Until(()=>popup.OnDesktop&&popup.WindowState==FormWindowState.Normal,"Real call popup did not restore");var msg=(TextBox)Field(popup,"message");Check(msg.Text.Contains(hidden?"가상트레이환자":"가상최소화환자"),"actual SSE call message displayed");Capture(popup,Path.Combine(dir,hidden?"tray-call.png":"minimized-call.png"));
   var input=(TextBox)Field(popup,"replyInput");string expected=hidden?"가상 트레이 답신":"가상 최소화 답신";input.Text=expected;((Button)Field(popup,"replyButton")).PerformClick();Until(()=>!(bool)Field(main,"responding")&&!((IEnumerable<Notice>)Field(main,"pending")).Any(n=>n.Id==callId),"Original call was not completed");
   var board=api.Json("/api/reply-operations?station=therapy&view=history&mask=off",null,CancellationToken.None);Wait(board);var rows=(System.Collections.IEnumerable)board.Result["rows"];bool persisted=false;foreach(var item in rows){var row=(Dictionary<string,object>)item;object raw;if(Protocol.Str(row,"id")==callId && row.TryGetValue("reply",out raw) && raw is Dictionary<string,object> && Protocol.Str((Dictionary<string,object>)raw,"text")==expected)persisted=true;}Check(persisted,"native reply persisted on actual server");
   var responses=((IEnumerable<Notice>)Field(main,"pending")).Where(n=>n.ResponseOnly).ToArray();if(responses.Length>0){Call(main,"DismissLocally",responses,true);Call(main,"SafePresent");}
   var delay=Stopwatch.StartNew();while(delay.ElapsedMilliseconds<1600)Pump();
  }
  var existing=api.Json("/api/reply-operations?station=therapy",null,CancellationToken.None);Wait(existing);var groups=(System.Collections.IEnumerable)existing.Result["groups"];int revision=0;foreach(Dictionary<string,object> g in groups)if(Protocol.Str(g,"scope")=="personal")revision=Convert.ToInt32(g["revision"]);
  var prefs=api.Json("/api/reply-operations?station=therapy",new{action="phrases",scope="personal",revision=revision,items=new[]{"가상 트레이 답신","가상 최소화 답신","설정 기본 답신"},defaultReply="설정 기본 답신",autoDefault=true},CancellationToken.None);Wait(prefs);
  main.GetType().GetField("replyPhraseRefresh",BindingFlags.Instance|BindingFlags.NonPublic).SetValue(main,DateTime.MinValue);Call(main,"RefreshReplyPhrases");
  var nextCall=api.Json("/api/desk/announce",new{callKind="patient",requestId=Guid.NewGuid().ToString(),chart="151003",name="기본답신환자",template="{name}님 입실 전 확인해주세요.",targetStation="therapy"},CancellationToken.None);Wait(nextCall);string nextId=Protocol.Str(nextCall.Result,"id");
  Until(()=>popup.Visible&&popup.CurrentNotice!=null&&popup.CurrentNotice.Id==nextId,"Default reply call was not shown");
  Until(()=>((Label)Field(popup,"defaultHint")).Text.Contains("가상 트레이 답신"),"Personal most-used server reply did not refresh");
  ((TextBox)Field(popup,"replyInput")).Clear();((Button)Field(popup,"replyButton")).PerformClick();
  Until(()=>!(bool)Field(main,"responding")&&!((IEnumerable<Notice>)Field(main,"pending")).Any(n=>n.Id==nextId),"Default send did not finish");
  var verified=api.Json("/api/reply-operations?station=therapy",null,CancellationToken.None);Wait(verified);Check(Protocol.Str(verified.Result,"defaultReply")=="가상 트레이 답신","Actual button sends ranked personal default");
  File.WriteAllText(Path.Combine(dir,"default-reply.json"),new JavaScriptSerializer().Serialize(verified.Result));
  using(var front=new MainWindow(true)){
   var fo=(Options)Field(front,"options");fo.Remember=false;fo.Sound=false;fo.Voice=false;fo.EndSound=false;fo.EndVoice=false;((CheckBox)Field(front,"remember")).Checked=false;front.Show();((TextBox)Field(front,"server")).Text=args[0];((TextBox)Field(front,"username")).Text="owner";((TextBox)Field(front,"password")).Text="Synthetic144-Only!";((ComboBox)Field(front,"station")).SelectedIndex=1;
   Wait((Task)Call(front,"Login",true));Until(()=>(bool)Field(front,"connected"),"Frontdesk receiver connection failed");
   var settleFront=Stopwatch.StartNew();while(settleFront.ElapsedMilliseconds<2000)Pump();var oldFront=((IEnumerable<Notice>)Field(front,"pending")).ToArray();if(oldFront.Length>0){Call(front,"DismissLocally",oldFront,true);Call(front,"SafePresent");}
   var original=api.Json("/api/desk/announce",new{callKind="patient",requestId=Guid.NewGuid().ToString(),chart="151004",name="중복검사환자",template="{name}님 호출 확인해주세요.",targetStation="therapy",sourceMode="frontdesk"},CancellationToken.None);Wait(original);string originalId=Protocol.Str(original.Result,"id");long originalAt=Convert.ToInt64(original.Result["at"]);
   var atomic=api.Json("/api/signal/action",new{callId=originalId,calledAt=originalAt,status="ready",template="{name}님 물리치료실로 들어오세요.",targetStation="frontdesk",requestId=Guid.NewGuid().ToString()},CancellationToken.None);Wait(atomic);
   var fp=(Popup)Field(front,"popup");Until(()=>fp.Visible&&((TextBox)Field(fp,"message")).Text.Contains("중복검사환자"),"Named canonical alert not received");
   var recover=Stopwatch.StartNew();while(recover.ElapsedMilliseconds<6500)Pump();
   var notices=((IEnumerable<Notice>)Field(front,"pending")).ToArray();
   var serverRecovery=api.Json("/api/calls/pending?station=frontdesk&client="+Guid.NewGuid().ToString(),null,CancellationToken.None);Wait(serverRecovery);
   File.WriteAllText(Path.Combine(dir,"result.json"),new JavaScriptSerializer().Serialize(new{phase="atomic-live-recovery",authoritative=(bool)Field(front,"authoritativeReplyEvents145"),nativePending=notices.Select(n=>new{n.Id,n.Text,n.Name,n.ResponseOnly,n.At}).ToArray(),serverPending=serverRecovery.Result}));
   Capture(fp,Path.Combine(dir,"one-named-call.png"));
   Check((bool)Field(front,"authoritativeReplyEvents145"),"Authoritative server event contract was not applied");
   Check(notices.Length==1,"Atomic call must create only ONE pending native popup after live event and recovery");Check(notices[0].Text.Replace("\\r","").Replace("\\n","").Contains("중복검사환자님 물리치료실로 들어오세요."),"One canonical popup must retain patient and message");
   Capture(fp,Path.Combine(dir,"one-named-call.png"));File.WriteAllText(Path.Combine(dir,"duplicate-call-result.json"),new JavaScriptSerializer().Serialize(new{passed=true,pending=notices.Length,text=notices[0].Text,originalCallId=originalId}));
   Call(front,"CloseApp");
  }
  Call(main,"CloseApp");
 }File.WriteAllText(Path.Combine(dir,"result.txt"),"PASS: real receiver login, integrated WebView loading actual FLOW, SSE with minimized and hidden workspace, popup message, native reply persisted in server state. Synthetic data only.");return 0;
 }catch(Exception ex){File.WriteAllText(Path.Combine(dir,"exception.txt"),ex.ToString());Console.Error.WriteLine(ex);return 1;}}
}

