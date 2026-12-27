using System;using System.Linq;using System.IO;using System.Drawing;using System.Reflection;using System.Diagnostics;using System.Threading;using System.Threading.Tasks;using System.Windows.Forms;using System.Collections.Generic;using System.Web.Script.Serialization;using Microsoft.Web.WebView2.Core;using Microsoft.Web.WebView2.WinForms;using RefoumReceiver;
using System.Runtime.InteropServices;
class FrameTest {
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(o);}
 static object Call(object o,string n,params object[] a){return o.GetType().GetMethod(n,BindingFlags.Instance|BindingFlags.NonPublic).Invoke(o,a);}
 static void Pump(){Application.DoEvents();Thread.Sleep(15);}
 static void Wait(Task t){var s=Stopwatch.StartNew();while(!t.IsCompleted&&s.ElapsedMilliseconds<90000)Pump();if(!t.IsCompleted)throw new Exception("Task timeout");if(t.IsFaulted)throw t.Exception.GetBaseException();}
 static void Until(Func<bool> f,string why){var s=Stopwatch.StartNew();while(!f()&&s.ElapsedMilliseconds<30000)Pump();if(!f())throw new Exception(why);}
 static void Check(bool value,string why){if(!value)throw new Exception(why);Console.WriteLine("PASS "+why);}
 [STAThread]static int Main(string[] args){Application.EnableVisualStyles();int result=1;using(var pump=new Form{ShowInTaskbar=false,Opacity=0,Size=new Size(1,1)}){pump.Shown+=(s,e)=>pump.BeginInvoke(new Action(()=>{pump.Hide();SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());result=Run(args);pump.Close();}));Application.Run(pump);}return result;}
 static bool Js(WebView2 web,string script){var r=web.CoreWebView2.ExecuteScriptAsync(script);Wait(r);return r.Result=="true";}
 [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd, IntPtr dc, uint flags);
 [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr hwnd, int index);
 static void Settle(int ms){var t=Stopwatch.StartNew();while(t.ElapsedMilliseconds<ms)Pump();}
 [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
 static readonly List<string> defects=new List<string>();
 static void Require184(bool ok,string text){
  if(ok)Console.WriteLine("PASS "+text);
  else{Console.WriteLine("FAIL "+text);defects.Add(text);}
 }
 static void Measure184(Form f,WebView2 web,string name,Bitmap shot){
  if(!new[]{"FLOW","FLOW-max","SIGNAL","SIGNAL-max","Mini","Mini-max"}.Contains(name))return;
  bool full=name.EndsWith("-max");
  var origin=web.PointToScreen(Point.Empty);
  var area=Screen.FromHandle(f.Handle).WorkingArea;
  Console.WriteLine(name+" desktop="+area+" host="+f.Bounds+" client="+f.ClientSize+" web="+web.Size+" origin="+origin);
  Require184(origin==f.Location&&web.Width==f.Width&&f.ClientSize==f.Size,name+" flush client and WebView with no extra tab strip");
  Require184(full?f.Bounds==area:f.WindowState==FormWindowState.Normal,name+" screen work area and state");
  Require184((GetWindowLong(f.Handle,-16)&0x40000)!=0,name+" WS_THICKFRAME retained");
  string title=name.StartsWith("FLOW")?".work-status-top":name.StartsWith("Mini")?".m180MiniBar":"header.titlebar";
  var report=web.CoreWebView2.ExecuteScriptAsync("(()=>{const r=document.querySelector('"+title+"').getBoundingClientRect(),s=document.scrollingElement;return [innerWidth,innerHeight,s.clientWidth,s.scrollHeight,r.x,r.y,r.width,document.documentElement.hasAttribute('data-win-max184')]})()");
  Wait(report);Console.WriteLine(name+" viewport, scrollport, title x/y/width, maximized "+report.Result);
  Require184(Js(web,"(()=>{const r=document.querySelector('"+title+"').getBoundingClientRect(),s=document.scrollingElement;return r.x===0&&r.y===0&&Math.abs(r.width-innerWidth)<1&&s.clientWidth===innerWidth&&s.scrollHeight<=innerHeight+1&&document.documentElement.hasAttribute('data-win-max184')==="+(full?"true":"false")+"})()"),name+" full-width header, no root scrollbar");
  int matches=0;
  for(int x=12;x<shot.Width-12;x+=8){
   var c=shot.GetPixel(x,2);
   if(c.G>38&&c.G>c.R+5&&c.R<210)matches++;
  }
  Require184(matches*8>shot.Width*0.75,name+" title color at top edge");
  if(full){
   Require184(Js(web,"!document.querySelector('.rfEdges184')?.getClientRects().length"),name+" edge controls disabled while maximized");
   if(name=="Mini-max")Require184(Js(web,"document.documentElement.dataset.m180Expanded==='beds'&&!!document.querySelector('.map .bed')?.offsetWidth"),"Mini shows live beds");
   return;
  }
  int mid=f.Width/2,half=f.Height/2,rgt=f.Width-2,bot=f.Height-2;
  var pts=new[]{new Point(1,half),new Point(rgt,half),new Point(mid,1),new Point(1,1),new Point(rgt,1),new Point(mid,bot),new Point(1,bot),new Point(rgt,bot)};
  bool pass=true;
  for(int i=0;i<8;i++){
   var pt=f.PointToScreen(pts[i]);
   int hit=SendMessage(f.Handle,0x84,IntPtr.Zero,new IntPtr(unchecked((pt.Y<<16)|(pt.X&65535)))).ToInt32();
   if(hit!=10+i){Console.WriteLine("Edge "+i+" returned "+hit);pass=false;}
  }
  Require184(pass&&Js(web,"[...document.querySelectorAll('.rfEdges184>i')].filter(h=>{const r=h.getBoundingClientRect();return r.width>0&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===h}).length===8"),name+" all eight Win32 and child resize targets");
 }
 static void Expand184(Form f,WebView2 web,string dir,string name,string button){
  var original=f.Size;
  var click="document.querySelector('"+button+"').click()";
  Wait(web.CoreWebView2.ExecuteScriptAsync(click));
  Until(()=>f.WindowState==FormWindowState.Maximized,name+" maximize");
  Shot(f,web,dir,name+"-max");
  Wait(web.CoreWebView2.ExecuteScriptAsync(click));
  Until(()=>f.WindowState==FormWindowState.Normal,name+" restore");
  Settle(1050);
  Console.WriteLine(name+" restored="+f.Size+" before="+original);
  Require184(Math.Abs(f.Width-original.Width)<=2&&Math.Abs(f.Height-original.Height)<=3,name+" restored normal size");
 }
 static void Resize184(Form f,WebView2 web,string name){
  var original=f.Bounds;
  int change=f.Width>=940?-45:40;
  f.Width+=change;Settle(185);
  Require184(f.Width==original.Width+change&&web.Width==f.Width,name+" manual width change and full relayout");
  f.Bounds=original;Settle(380);
 }
 static void Shot(Form f, WebView2 web, string dir,string name){
  f.Activate();f.BringToFront();Settle(900);
  Check((GetWindowLong(f.Handle,-16)&0x00c00000)==0,"No duplicate OS caption on "+name);
  Console.WriteLine(name+" "+f.Bounds+" WebView top "+(web.PointToScreen(Point.Empty).Y-f.Top));
  using(var bitmap=new Bitmap(f.Width,f.Height)){
   using(var g=Graphics.FromImage(bitmap)){
    var dc=g.GetHdc();
    try{Check(PrintWindow(f.Handle,dc,2),"Win32 PrintWindow captures the entire HWND");}
    finally{g.ReleaseHdc(dc);}
   }
   bitmap.Save(Path.Combine(dir,name+".png"),System.Drawing.Imaging.ImageFormat.Png);
   Measure184(f,web,name,bitmap);
   Check(Enumerable.Range(0,1000).Select(i=>bitmap.GetPixel((i*47)%f.Width,(i*31)%f.Height).ToArgb()).Distinct().Count()>15,"Rendered frame contains content");
  }
 }
 static void VerifyRefresh187(){
  var merge=typeof(MainWindow).GetMethod("MergePatientRefresh187",BindingFlags.Static|BindingFlags.NonPublic);
  Check(merge!=null,"Installed native dock refresh guard present");
  foreach(var kind in new[]{"bed","queue"}){
   string visit=kind=="bed"?"visit-1":"";
   var target=new Dictionary<string,object>{{"kind",kind},{"id","demo-1"},{"visit",visit},{"key","k1"}};
   var row=new Dictionary<string,object>{{"id","demo-1"},{"visitId",visit},{"workKey","k1"},{"workMemo","live"}};
   var incoming=new Dictionary<string,object>(row);incoming["workMemo"]="response";
   var value=new Dictionary<string,object>(target){{"row",incoming},{"revision",33L},{"serverAt",900L},{"workSerial",12L},{"conflict",false}};
   var list=new List<Dictionary<string,object>>{row};
   Func<bool> apply=()=>(bool)merge.Invoke(null,new object[]{target,value,list,33L,901L,12L});
   Func<bool> blocked=()=>{try{apply();return false;}catch(TargetInvocationException e){return e.InnerException is InvalidOperationException;}};
   Check(!apply()&&(string)row["workMemo"]=="live",kind+" slow manual refresh after live update, no false conflict or overwrite");
   value["serverAt"]=905L;value["revision"]=32L;
   Check(!apply()&&(string)row["workMemo"]=="live",kind+" late board revision ignored");
   value["revision"]=33L;value["workSerial"]=11L;
   Check(!apply()&&(string)row["workMemo"]=="live",kind+" stale personal data ignored");
   value["workSerial"]=12L;value["conflict"]=true;
   Check(blocked()&&(string)row["workMemo"]=="live",kind+" genuine conflict rejected");
   value["conflict"]=false;row["workKey"]="k2";
   Check(blocked()&&(string)row["workMemo"]=="live",kind+" reassigned target rejected");
   row["workKey"]="k1";incoming["visitId"]="other";
   Check(blocked()&&(string)row["workMemo"]=="live",kind+" mismatched server row rejected");
   incoming["visitId"]=visit;
   Check(apply()&&(string)row["workMemo"]=="response",kind+" latest valid response accepted");
  }
 }
 static int Run(string[] args){
  try{
   VerifyRefresh187();
   Directory.CreateDirectory(args[1]);
   string store=Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"),"Frame181");
   Directory.CreateDirectory(store);typeof(Storage).GetField("Dir",BindingFlags.Public|BindingFlags.Static).SetValue(null,store);
   using(var main=new MainWindow(true)){
    var o=(Options)Field(main,"options");o.Remember=false;o.Privacy=false;((CheckBox)Field(main,"privacy")).Checked=false;o.Sound=false;o.Voice=false;o.EndSound=false;o.EndVoice=false;
    ((CheckBox)Field(main,"remember")).Checked=false;
    main.Show();Pump();
    ((TextBox)Field(main,"server")).Text=args[0];((TextBox)Field(main,"username")).Text="owner";
    ((TextBox)Field(main,"password")).Text=Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD");
    ((ComboBox)Field(main,"station")).SelectedIndex=0;
    Wait((Task)Call(main,"Login",true));
    Check(Field(main,"api")!=null&&!String.IsNullOrEmpty((string)Field(main,"myId")),"Login to isolated test server");
    Until(()=>Field(main,"fix67Quick") is Form && ((Form)Field(main,"fix67Quick")).Visible,"Quick work not shown");
    var quick=(Form)Field(main,"fix67Quick");var q=(WebView2)Field(quick,"web");
    Until(()=>q.CoreWebView2!=null&&q.Visible&&Js(q,"!!document.querySelector('.bed')"),"SIGNAL is unavailable");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-panel=beds][aria-expanded=false]')?.click();document.querySelector('[data-panel=queue][aria-expanded=false]')?.click()"));
    Settle(1000);
    Check((bool)Field(quick,"frame182")&&q.PointToScreen(Point.Empty).Y-quick.Top<22,"SIGNAL integrated HWND");
    Check(Js(q,"Math.abs(innerWidth-420)<4 && !!document.querySelector('.rf-max182')?.offsetWidth"),"Automatic SIGNAL width and controls");
    quick.TopMost=false;
    Shot(quick,q,args[1],"SIGNAL");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-density=detail]')?.click()"));
    Settle(400);
    Require184(Js(q,"!!document.querySelector('.map .bed[data-compact=false] .bed-patient strong') && parseFloat(getComputedStyle(document.querySelector('.map .bed .bed-patient strong')).fontSize)>=14"),"Detailed SIGNAL patient label is legible");
    Shot(quick,q,args[1],"SIGNAL-beds");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('button[data-density=simple]')?.click()"));
    Resize184(quick,q,"SIGNAL");
    Expand184(quick,q,args[1],"SIGNAL",".rf-max182");
    int height182=quick.Height;
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-panel=beds]').click();document.querySelector('[data-panel=queue]').click()"));
    Until(()=>quick.Height<height182-50,"SIGNAL did not shrink with panels");
    Settle(380);Shot(quick,q,args[1],"Folded");
    Wait((Task)Call(main,"Switch180","mini",false));
    Until(()=>Js(q,"document.documentElement.dataset.m180Mode==='mini' && innerHeight<=105 && Math.abs(innerWidth-424)<4"),"Mini dimensions");
    Settle(430);Shot(quick,q,args[1],"Mini");
    Resize184(quick,q,"Mini");
    Expand184(quick,q,args[1],"Mini",".rf-mini-max184");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-m180-open=call]').click()"));
    Until(()=>Js(q,"innerHeight>145 && innerHeight<360 && !!document.querySelector('.workbar input').offsetWidth"),"Mini call expansion");
    Settle(330);Shot(quick,q,args[1],"Mini-call");
    Wait((Task)Call(main,"Switch180","signal",false));
    Until(()=>Js(q,"document.documentElement.dataset.m180Mode==='signal' && innerHeight>=230"),"Back to SIGNAL");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-panel=beds][aria-expanded=false]')?.click();document.querySelector('[data-panel=queue][aria-expanded=false]')?.click()"));
    Settle(900);
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('.map .bed[data-bed-id=bed-1]').click()"));
    Settle(700);
    var quickInfo=q.CoreWebView2.ExecuteScriptAsync("['.bed','.txDetail','#quick-bed-menu'].map(s=>[s,document.querySelector(s)?.offsetWidth])");Wait(quickInfo);Console.WriteLine(quickInfo.Result);
    bool detail=Js(q,"!!document.querySelector('#quick-bed-menu .txDetail')");
    Shot(quick,q,args[1],"SIGNAL-detail");
    Check(Js(q,"!!document.querySelector('#quick-bed-menu [data-form=discharge]')?.offsetWidth"),"Native discharge shortcut");
    Wait(q.CoreWebView2.ExecuteScriptAsync("document.querySelector('#quick-bed-menu [data-form=discharge]').click()"));
    Until(()=>Field(main,"unified") is UnifiedWindow && ((UnifiedWindow)Field(main,"unified")).Visible,"SIGNAL handoff did not open FLOW");
    var u=(UnifiedWindow)Field(main,"unified");var w=(WebView2)Field(u,"web");
    Until(()=>w.CoreWebView2!=null&&w.Visible&&Js(w,"!!document.querySelector('#board .rb-card')"),"Board not rendered");
    try{Until(()=>Js(w,"document.querySelector('#modal[open] #dischargeForm')?.dataset.bed==='bed-1'"),"SIGNAL discharge form did not reach the intended bed");}
    catch{
     var forms=w.CoreWebView2.ExecuteScriptAsync("[location.pathname,typeof window.rfOpenForm181,document.hasFocus(),document.hidden,document.querySelector('#modal')?.dataset.kind,document.querySelectorAll('#board [data-command=discharge]').length]");Wait(forms);Console.WriteLine(forms.Result);
     var qforms=q.CoreWebView2.ExecuteScriptAsync("[typeof window.refoumFormAnswer181,window.__REFOUM_UNIFIED_CONTEXT__?.installedBuild,document.querySelector('[role=status]')?.textContent]");Wait(qforms);Console.WriteLine(qforms.Result);
     throw;
    }
    Shot(u,w,args[1],"SIGNAL-discharge");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#modal .modal-head [data-action=close-modal]').click()"));
    Settle(800);
    Console.WriteLine("Board page "+w.Source.AbsolutePath+" width "+w.Width);
    var info=w.CoreWebView2.ExecuteScriptAsync("['#sgNav','#stdDock','#stdCaption','#board article'].map(s=>[s,document.querySelector(s)?.offsetWidth])");Wait(info);Console.WriteLine(info.Result);
    Until(()=>Js(w,"!!document.querySelector('#stdCaption .s-max')?.offsetWidth"),"Unified title controls unavailable");
    u.WindowState=FormWindowState.Normal;u.Bounds=new Rectangle(10,10,984,692);Settle(500);
    Call(u,"SetHeader142",true,false);Settle(300);
    Check(Js(w,"!!document.querySelector('#stdCaption .s-max')?.offsetWidth && !!document.querySelector('#sgBrand')?.offsetWidth"),"Folded preference keeps brand and caption visible");
    Check(Js(w,"Math.abs(document.documentElement.clientWidth-document.querySelector('#stdCaption .s-close').getBoundingClientRect().right)<40"),"Window buttons at the right edge");
    Shot(u,w,args[1],"FLOW");
    Resize184(u,w,"FLOW");
    Require184(Js(w,"(()=>{const p=document.querySelector('body>.shell');p.scrollTop=p.scrollHeight;const ok=p.scrollTop>0&&document.querySelector('.work-status-top').getBoundingClientRect().top===0&&document.querySelector('#board article:last-of-type').getBoundingClientRect().top<innerHeight;p.scrollTop=0;return ok})()"),"Board scroll reaches final card under a stationary title");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('.sgEdit').click()"));
    Until(()=>Js(w,"!!document.querySelector('[data-swatch]')"),"Palette");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-swatch=\\\"오션 블루\\\"]').click();document.querySelector('[data-apply]').click()"));
    Until(()=>Js(w,"RFSage.settings().title==='#20567A'"),"Changed the frame color");
    Shot(u,w,args[1],"Ocean");
    Check(w.PointToScreen(Point.Empty).Y-u.Top<22,"Native fallback header removed after app handshake");
    Call(u,"OpenR10Link","",true);
    Until(()=>(bool)Field(u,"webChrome183"),"Native work web title not visible");
    var cap=(Panel)Field(u,"webCaption183");
    Check(cap.Visible&&cap.Height>=30&&cap.Controls["Close183"].Visible,"Native web chrome and controls");
    Shot(u,w,args[1],"Web");
    ((Button)cap.Controls["Max183"]).PerformClick();
    Until(()=>u.WindowState==FormWindowState.Maximized,"Web maximize");
    ((Button)cap.Controls["Max183"]).PerformClick();
    Until(()=>u.WindowState==FormWindowState.Normal,"Web restore");
    ((Button)cap.Controls["Board183"]).PerformClick();
    Until(()=>!(bool)Field(u,"webChrome183")&&w.Visible,"Return to FLOW");
    Call(u,"SetHeader142",false,false);Settle(500);
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#stdCaption .s-max').click()"));
    Until(()=>u.WindowState==FormWindowState.Maximized,"Window did not maximize");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#board article footer [data-command=discharge]').focus()"));
    Settle(550);
    Check(Js(w,"[...document.querySelectorAll('#board article:first-of-type footer [data-command=discharge]')].some(b=>{const r=b.getBoundingClientRect();return r.width>0&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})"),"Accessible discharge button in maximized window");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.activeElement?.blur();document.querySelector('body>.shell').scrollTop=0"));
    Settle(480);
    Shot(u,w,args[1],"FLOW-max");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#flowToolsSide:not([hidden]) [data-action=split-tools-close]')?.click()"));
    Settle(600);
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('.equipment-toggle[aria-expanded=true]')?.click();document.querySelector('#waitingDock h3[aria-expanded=true]')?.click()"));
    Settle(550);
    Require184(Js(w,"!!document.querySelector('#boardArea .board-heading .p185-icon') && Math.abs(document.querySelector('#stdRows').getBoundingClientRect().top-document.querySelector('#stdRows+button').getBoundingClientRect().top)<1"),"Aligned Sage bed controls");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#sidePanelList')?.scrollIntoView({block:'start'})"));
    Settle(380);
    Shot(u,w,args[1],"FLOW-panels");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('body>.shell').scrollTop=0;document.querySelector('#flowToolMain').scrollTop=0"));
    Settle(320);
    Wait(w.CoreWebView2.ExecuteScriptAsync("window.pre185=document.querySelector('#board').getBoundingClientRect().width;document.querySelector('#workSidebarToggle').click()"));
    Settle(480);
    Require184(Js(w,"document.querySelector('#workNavSurface').offsetWidth>0 && Math.abs(pre185-document.querySelector('#board').getBoundingClientRect().width)<1 && !document.querySelector('#sgIntake #waitingDock')"),"Popup menu preserves the real board and queue");
    Shot(u,w,args[1],"FLOW-menu");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#workSidebarBackdrop').click()"));
    Settle(300);
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#stdCaption .s-max').click()"));
    Until(()=>u.WindowState==FormWindowState.Normal,"Window did not restore");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#stdCaption .s-min').click()"));
    Until(()=>u.WindowState==FormWindowState.Minimized,"Window did not minimize");
    u.WindowState=FormWindowState.Normal;u.Activate();Settle(400);
    Check(u.Visible&&Js(w,"!!document.querySelector('#stdCaption .s-close')?.offsetWidth"),"Restore and close command present");
    Check(detail,"SIGNAL treatment details");
    Wait(w.CoreWebView2.ExecuteScriptAsync("document.querySelector('#stdCaption .s-close').click()"));
    Until(()=>u.IsDisposed||!u.Visible,"Close command did not dismiss the board");
    Check(!main.IsDisposed,"Receiver preserved after board close");
    if(!u.IsDisposed)u.Shutdown();quick.Dispose();
    Check(defects.Count==0,"No window defects: "+String.Join(", ",defects));return 0;
   }
  }catch(Exception e){Console.WriteLine(e.ToString());return 1;}
 }
}
