using System;
using System.Drawing;
using System.IO;
using System.Net;
using System.Runtime.InteropServices;
using System.Globalization;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace RefoumReceiver {
 sealed class StaffChatWindow : BrandWindow {
  protected override bool UseLegacyRoundedRegion {get{return false;}}
  readonly Options options;
  readonly bool quick;
  internal Task Opening180 {get{return opening;}}
  string scoped180="",mode180="signal";bool timer180,cover180;
  public event Action<string> ModeCommand180;
  internal void Set180(string mode,string key){
   if(closing||!quick||!(mode=="timer"||mode=="mini"||mode=="signal"))return;
   if(quick&&mode!="timer"){
    manualSize=false;fitW182=fitH182=0;
    if(WindowState==FormWindowState.Maximized)WindowState=FormWindowState.Normal;
   }
   if(mode!=mode180){
    if(loaded)RememberBounds();
    scoped180=key;timer180=mode=="timer";mode180=mode;
    if(timer180){Text="RE:FOUM · 치료 타이머";TopMost=Desktop180.Read(key,"timerpin")!="no";}
    if(loaded){
     docked=false;manualSize=false;
     Rectangle saved;
     if(Desktop180.GetBounds(key,mode,out saved))FitToArea(saved,DockLayout.WorkArea(saved,true));
     else if(mode=="signal")FitSaved();else FitHeight180(timer180?430:90);
    }
   }
   if(loaded)SyncMode180();
  }
  // Same-origin QuickWork supplies intrinsic CSS dimensions, never physical screen coordinates.
  bool frame182,auto182=true;
  int fitW182,fitH182;
  bool? maximized184;
  void PublishFrame184(){
   if(!frame182||closing||web==null||web.IsDisposed||web.CoreWebView2==null||WindowState==FormWindowState.Minimized)return;
   bool full=WindowState==FormWindowState.Maximized;
   if(maximized184==full)return;
   try{web.CoreWebView2.PostWebMessageAsString(full?"rf184:max":"rf184:normal");maximized184=full;}
   catch(InvalidOperationException){maximized184=null;}
  }
  void Refit182(){
   if(!frame182||fitW182==0||closing||docked||userSizing||miniOpen||WindowState!=FormWindowState.Normal)return;
   if(!auto182||manualSize)return;
   var area=DockLayout.WorkArea(Bounds,true);
   double scale=DeviceDpi/96.0;
   int w=Math.Min(area.Width,(int)Math.Ceiling(fitW182*scale)+Width-ClientSize.Width);
   int h=Math.Min(area.Height,(int)Math.Ceiling(fitH182*scale)+Height-ClientSize.Height);
   if(Math.Abs(Width-w)<=1&&Math.Abs(Height-h)<=1)return;
   int x=(area.Right-Right<18*scale)?area.Right-w:Left;
   FitToArea(new Rectangle(x,Top,w,h),area);
  }
  void Measure182(string key){
   if(!quick||timer180||key.Length>60)return;
   var fields=key.Split(':');int w,h;
   if(fields.Length!=6||fields[1]!=mode180||!Int32.TryParse(fields[2],out w)||!Int32.TryParse(fields[3],out h)||
      w<340||w>1600||h<60||h>1200||(fields[4]!="1"&&fields[4]!="0")||(fields[5]!="1"&&fields[5]!="0"))return;
   if(!frame182){
    frame182=true;DisplayCaption181(false);Padding=Padding.Empty;SyncViewport();
   }
   if(!auto182&&fields[4]=="1")manualSize=false;
   auto182=fields[4]=="1";
   fitW182=w;fitH182=h;PublishFrame184();
   bool top=fields[5]=="1";
   if(TopMost!=top)TopMost=top;
   Refit182();
  }
  void FitHeight180(int css){
   if(!quick||closing||docked||userSizing||miniOpen||WindowState!=FormWindowState.Normal||css<45||css>2200||mode180=="signal"&&manualSize)return;
   var area=DockLayout.WorkArea(Bounds,true);
   int h=Math.Min(area.Height,(int)Math.Ceiling(css*DeviceDpi/96d)+Height-ClientSize.Height);
   if(Math.Abs(h-Height)>1)FitToArea(new Rectangle(Left,Top,Width,h),area);
  }
  void SyncMode180(){if(quick)Send180("window.rf180SetMode?.('"+mode180+"')");}
  internal async void Send180(string script){
   if(closing||IsDisposed||!loaded)return;
   try{if(web.CoreWebView2!=null&&web.Source!=null&&UnifiedCore.SameOrigin(origin,web.Source.AbsoluteUri))await web.CoreWebView2.ExecuteScriptAsync(script);}
   catch(Exception ex){if(!closing)Program.Record("SIGNAL180_SYNC",ex);}
  }
  internal void Lock180(bool on){
   cover180=on;
   if(on)foreach(var c in r9Children.ToArray())if(!c.IsDisposed)c.Hide();
   Send180("window.rf180Lock?.("+(on?"true":"false")+")");
  }

  readonly Timer contentTimer=new Timer{Interval=155};
  bool fitting,syncingViewport,userSizing,manualSize;
  bool miniOpen,manualBeforeMini;
  Rectangle beforeMini;
  async void NotifyMiniVisibility(){
   if(!quick||!loaded||closing||web.CoreWebView2==null)return;
   try{await web.CoreWebView2.ExecuteScriptAsync("window.refoumMiniVisibility && window.refoumMiniVisibility("+(Visible&&WindowState!=FormWindowState.Minimized?"true":"false")+")");}
   catch(InvalidOperationException){}catch(COMException){}
  }
  void ToggleMini(bool open){
   if(miniOpen==open)return;
   if(open){
    beforeMini=Bounds;manualBeforeMini=manualSize;miniOpen=true;manualSize=true;
    if(!docked&&WindowState==FormWindowState.Normal){
     var area=DockLayout.WorkArea(Bounds,true);
     int desired=Math.Max(Height,Math.Min(area.Height,(int)Math.Ceiling(835*DeviceDpi/96.0)));
     FitToArea(new Rectangle(Location,new Size(Width,desired)),area);
    }
   }else{
    if(!docked&&WindowState==FormWindowState.Normal)FitToArea(beforeMini,DockLayout.WorkArea(beforeMini,true));
    manualSize=manualBeforeMini;miniOpen=false;ScheduleGeometry();
   }
  }
  Size resizeStart;
  public event Action OpenChat,OpenExistingWork,ReplayCall;
  public event Func<Task> OpenFlow;
  internal Func<string,Task> BedForm181;
  bool openingFlow;
  string PagePath {get{return quick?"/fix67/index.html?view=quick":"/fix67/index.html?view=chat";}}
  [DllImport("user32.dll")] static extern bool ReleaseCapture();
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr wParam,IntPtr lParam);
  protected override CreateParams CreateParams {
   get{var value=base.CreateParams;if(!SystemInformation.HighContrast)value.Style&=~0x00C00000;return value;}
  }
  readonly WebView2 web=new WebView2{Dock=DockStyle.None,Visible=false};
  readonly Label status=new Label{Dock=DockStyle.Top,Height=30,Text="직원 채팅 연결 중…"};
  readonly Timer geometryTimer=new Timer{Interval=250};
  public event Action NoteReadChanged;
  Uri origin;
  Task opening;
  CoreWebView2Environment r9Environment;
  readonly List<Form> r9Children=new List<Form>();
  string initScriptId;
  Rectangle floatingBounds;
  bool docked;
  bool wired,closing,loaded,requestedNotes,requestedTab;
  public StaffChatWindow(Options options,bool quick=false){
   this.options=options;this.quick=quick;
   if(quick){WorkspaceFrame=true;CompactViewportManaged=true;UseCompactHeader=true;UseCompactTheme=false;Padding=Padding.Empty;}
   Text=quick?"RE:FOUM SIGNAL":"RE:FOUM · 직원 채팅";
   AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
   MinimumSize=quick?new Size(340,82):new Size(340,400);
   StartPosition=FormStartPosition.Manual;
   BackColor=Theme.WorkspacePaper;
   SetStyle(ControlStyles.ResizeRedraw,true);
   Controls.Add(web);Controls.Add(status);
   web.DefaultBackgroundColor=Theme.WorkspacePaper;
   status.VisibleChanged+=(s,e)=>SyncViewport();
   web.VisibleChanged+=(s,e)=>SyncViewport();
   TopMost=quick?options.DockTopMost:options.StaffChatTopMost??options.DockTopMost;
   contentTimer.Tick+=(s,e)=>{contentTimer.Stop();FitQuickContent();};
   if(quick)status.Text="간편업무 연결 중…";
   status.Padding=new Padding(8,0,8,0);status.ForeColor=Theme.WorkspaceMuted;
   Load+=(s,e)=>FitSaved();
   FormClosing+=(s,e)=>{if(closing||e.CloseReason!=CloseReason.UserClosing)return;e.Cancel=true;RememberBounds();Hide();};
   ResizeEnd+=(s,e)=>{RememberBounds();};
   Resize+=(s,e)=>{SyncViewport();PublishFrame184();ScheduleGeometry();if(miniOpen)NotifyMiniVisibility();};
   VisibleChanged+=(s,e)=>NotifyMiniVisibility();
   LocationChanged+=(s,e)=>ScheduleGeometry();
   DpiChanged+=(s,e)=>{SyncViewport();ScheduleGeometry();if(frame182)ScheduleContent();};
   geometryTimer.Tick+=(s,e)=>{geometryTimer.Stop();RecordGeometry();};
  }
  protected override void OnLayout(LayoutEventArgs e){base.OnLayout(e);SyncViewport();}
  void SyncViewport(){
   if(syncingViewport||closing||web==null||web.IsDisposed||status==null||WindowState==FormWindowState.Minimized)return;
   syncingViewport=true;
   try{
    int top=(status.Visible?status.Height:0)+(quick&&!frame182?CompactCaptionHeight:0);
    var target=new Rectangle(0,top,Math.Max(0,ClientSize.Width),Math.Max(0,ClientSize.Height-top));
    if(web.Bounds!=target)web.Bounds=target;
   }finally{syncingViewport=false;}
  }
  void BeginCaptionDrag(){
   if(closing||docked||(GetAsyncKeyState(1)&0x8000)==0)return;
   var point=Cursor.Position;
   var packed=new IntPtr(unchecked((point.Y<<16)|(point.X&0xffff)));
   ReleaseCapture();SendMessage(Handle,0xA1,new IntPtr(2),packed);
  }
  void FitSaved(){
   Rectangle saved180;if(Desktop180.GetBounds(scoped180,mode180,out saved180)){FitToArea(saved180,DockLayout.WorkArea(saved180,true));return;}
   if(timer180){var area180=Screen.FromPoint(Cursor.Position).WorkingArea;FitToArea(new Rectangle(area180.Right-410,area180.Top+42,395,440),area180);return;}
   if(quick){
    var monitor=Screen.FromPoint(Cursor.Position);
    int[] saved;
    if(options.QuickDisplays!=null&&options.QuickDisplays.TryGetValue(monitor.DeviceName,out saved)&&saved!=null&&saved.Length==4&&saved[2]>=200&&saved[3]>=80){
     var work=monitor.WorkingArea;
     FitToArea(new Rectangle(work.Left+saved[0],work.Top+saved[1],saved[2],saved[3]),work);return;
    }
    if(options.Fix67QuickPlaced||options.DockHasPlacement){
     var old=options.Fix67QuickPlaced?new Rectangle(options.Fix67QuickX,options.Fix67QuickY,options.Fix67QuickWidth,options.Fix67QuickHeight):
      new Rectangle(options.DockX,options.DockY,Math.Max(340,options.DockWidth),240);
     FitToArea(old,DockLayout.WorkArea(old,true));return;
    }
    var quickArea=Screen.FromPoint(Cursor.Position).WorkingArea;
    int width=Math.Min(quickArea.Width,(int)Math.Ceiling(380*DeviceDpi/96.0)),height=Math.Min(quickArea.Height,(int)Math.Ceiling(240*DeviceDpi/96.0));
    FitToArea(new Rectangle(quickArea.Left+12,quickArea.Top+12,width,height),quickArea);return;
   }
   var raw=new Rectangle(options.StaffChatX,options.StaffChatY,Math.Max(340,options.StaffChatWidth),Math.Max(400,options.StaffChatHeight));
   var area=DockLayout.WorkArea(raw,options.StaffChatPlaced);
   if(!options.StaffChatPlaced)raw.Location=new Point(area.Left+(area.Width-raw.Width)/2,area.Top+(area.Height-raw.Height)/2);
   FitToArea(raw,area);
  }
  void FitToArea(Rectangle bounds,Rectangle area){
   int width=(int)Math.Ceiling(340*DeviceDpi/96.0),height=(int)Math.Ceiling((mode180=="mini"?62:quick?82:400)*DeviceDpi/96.0);
   MinimumSize=new Size(Math.Min(width,area.Width),Math.Min(height,area.Height));
   Bounds=CompactTheme.Fit(new Rectangle(bounds.Location,new Size(Math.Max(width,bounds.Width),Math.Max(height,bounds.Height))),area);
  }
  protected override void WndProc(ref Message message){
   bool displayChanged=message.Msg==0x007e;
   if(message.Msg==0x0231){userSizing=true;resizeStart=Size;contentTimer.Stop();}
   if(message.Msg==0x0232){userSizing=false;if(Size!=resizeStart)manualSize=true;
    else if(quick&&!docked&&!miniOpen&&WindowState==FormWindowState.Normal){
     var area=Screen.FromRectangle(Bounds).WorkingArea;
     int gap=Math.Max(6,10*DeviceDpi/96);
     int x=Left,y=Top;
     if(Math.Abs(area.Left-Left)<=gap)x=area.Left;
     else if(Math.Abs(area.Right-Right)<=gap)x=area.Right-Width;
     if(Math.Abs(area.Top-Top)<=gap)y=area.Top;
     else if(Math.Abs(area.Bottom-Bottom)<=gap)y=area.Bottom-Height;
     if(x!=Left||y!=Top)Location=new Point(x,y);
    }
    SyncViewport();RememberBounds();}
   base.WndProc(ref message);
   if(displayChanged&&IsHandleCreated&&!closing)BeginInvoke((Action)(()=>{
    if(closing||WindowState!=FormWindowState.Normal)return;
    if(docked)DockToEdge();else FitToArea(Bounds,DockLayout.WorkArea(Bounds,true));
   }));
  }
  void DockToEdge(){
   WindowState=FormWindowState.Normal;
   var area=DockLayout.WorkArea(Bounds,true);
   int width=Math.Min(area.Width,Math.Max(MinimumSize.Width,floatingBounds.Width));
   FitToArea(new Rectangle(area.Right-width,area.Top,width,area.Height),area);
   ScheduleGeometry();
  }
  void RememberBounds(){
   if(!loaded||docked||miniOpen)return;
   var box=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
   if(box.Width<1||box.Height<1)return;
   Desktop180.SaveBounds(scoped180,mode180,box);
   if(timer180||mode180=="mini")return;
   if(quick){
    options.Fix67QuickPlaced=true;options.Fix67QuickX=box.X;options.Fix67QuickY=box.Y;
    options.Fix67QuickWidth=box.Width;options.Fix67QuickHeight=box.Height;
    var monitor=Screen.FromRectangle(box);
    if(options.QuickDisplays==null)options.QuickDisplays=new Dictionary<string,int[]>();
    options.QuickDisplays[monitor.DeviceName]=new int[]{box.X-monitor.WorkingArea.Left,box.Y-monitor.WorkingArea.Top,box.Width,box.Height};
    try{Storage.Save(options);}catch(Exception error){Program.Record("FIX67_QUICK_PLACEMENT",error);}return;
   }
   options.StaffChatPlaced=true;options.StaffChatX=box.X;options.StaffChatY=box.Y;
   options.StaffChatWidth=box.Width;options.StaffChatHeight=box.Height;
   try{Storage.Save(options);}catch(Exception error){Program.Record("STAFF_CHAT_PLACEMENT",error);}
  }
  public async Task Open(ReceiverApi api,string user,bool notes,bool incoming){
   scoped180=UnifiedCore.ProfileKey(api.Server,user);if(!quick)mode180="chat";
   if(!incoming||!Visible){requestedNotes=notes;requestedTab=true;}
   if(!Visible)Show();
   if(!incoming&&WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
   if(!incoming)Activate();
   if(loaded)ScheduleGeometry();
   if(opening==null)opening=Initialize(api,user);
   try{await opening;}
   catch{opening=null;throw;}
   await WakePage();
  }
  async void OpenQuickFlow(CoreWebView2 core){
   if(openingFlow)return;
   openingFlow=true;
   try{if(OpenFlow!=null)await OpenFlow();}
   catch(Exception error){Program.Record("QUICK_OPEN_FLOW",error);}
   finally{openingFlow=false;}
   if(closing||IsDisposed||web.CoreWebView2!=core)return;
   try{await core.ExecuteScriptAsync("window.refoumFix67FlowOpening?.(false)");}
   catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
  }
  async Task Initialize(ReceiverApi api,string user){
   try{
    origin=api.Server;
    var profile=Path.Combine(Storage.Dir,"WebProfiles",UnifiedCore.ProfileKey(origin,user));
    var env=await CoreWebView2Environment.CreateAsync(null,profile);r9Environment=env;
    if(closing)return;
    await web.EnsureCoreWebView2Async(env);
    if(closing)return;
    var core=web.CoreWebView2;
    if(!wired){
    core.Settings.AreDevToolsEnabled=false;core.Settings.IsStatusBarEnabled=false;
    core.Settings.IsPasswordAutosaveEnabled=false;core.Settings.IsGeneralAutofillEnabled=false;
    core.NavigationStarting+=(s,e)=>{if(!UnifiedCore.SameOrigin(origin,e.Uri)||new Uri(e.Uri).PathAndQuery!=PagePath)e.Cancel=true;};
    core.NewWindowRequested+=(s,e)=>{e.Handled=true;if(quick&&UnifiedCore.SameOrigin(origin,e.Uri)&&new Uri(e.Uri).AbsolutePath=="/fix67/chat-shell.html"&&e.IsUserInitiated)OpenR9Popup(e);else if(e.IsUserInitiated&&LunchLink(e.Uri))WorkspaceWebPane.OpenExternal(e.Uri);};
    core.WebMessageReceived+=(s,e)=>{
     if(!UnifiedCore.SameOrigin(origin,e.Source)||new Uri(e.Source).PathAndQuery!=PagePath)return;
     try{
      string action=e.TryGetWebMessageAsString();
      if(action!=null&&action.StartsWith("r180:",StringComparison.Ordinal)){
       string key=action.Substring(5);
       int h;
       if(quick&&key.StartsWith("fit182:",StringComparison.Ordinal)){Measure182(key);return;}
       if(quick&&key=="resize184"&&!docked){ResizeEdge184();return;}
       if(quick&&key=="frame184"){maximized184=null;PublishFrame184();return;}
       if(quick&&key=="max182"){
        WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
        if(WindowState==FormWindowState.Normal)Refit182();return;
       }
       if(quick&&key.StartsWith("height:",StringComparison.Ordinal)&&Int32.TryParse(key.Substring(7),out h)){FitHeight180(h);return;}
       if(ModeCommand180!=null)ModeCommand180(key);return;
      }
      if(action=="chat-note-read"){if(NoteReadChanged!=null)NoteReadChanged();}
      else if(action=="chat-ready"){ScheduleGeometry();if(quick)ScheduleContent();}
      else if(action=="chat-pin"){
       TopMost=!TopMost;if(timer180)Desktop180.Write(scoped180,"timerpin",TopMost?"yes":"no");else if(quick)options.DockTopMost=TopMost;else options.StaffChatTopMost=TopMost;
       try{Storage.Save(options);}catch(Exception error){Program.Record("FIX67_PIN",error);}
       var update=core.ExecuteScriptAsync("window.refoumFix67Pin&&window.refoumFix67Pin("+(TopMost?"true":"false")+")");
       update.ContinueWith(t=>{var ignored=t.Exception;},TaskContinuationOptions.OnlyOnFaulted);
      }else if(action=="chat-minimize")WindowState=FormWindowState.Minimized;
      else if(action=="chat-drag")BeginCaptionDrag();
      else if(quick&&action=="quick-chat"){if(OpenChat!=null)OpenChat();}
      else if(quick&&action=="quick-open-flow"){OpenQuickFlow(core);}
      else if(quick&&!timer180&&action!=null&&action.Length<1600&&action.StartsWith("quick-bed:",StringComparison.Ordinal)&&BedForm181!=null){
       var request=BedForm181(action.Substring(10));request.ContinueWith(t=>{var ignored=t.Exception;},TaskContinuationOptions.OnlyOnFaulted);
      }
      else if(quick&&action=="quick-replay-call"){if(ReplayCall!=null)ReplayCall();}
      else if(quick&&action=="quick-original"){if(OpenExistingWork!=null)OpenExistingWork();}
      else if(quick&&action=="mini-open")ToggleMini(true);
      else if(quick&&action=="mini-close")ToggleMini(false);
      else if(quick&&action=="quick-layout"){ScheduleContent();}
      else if(quick&&action=="quick-auto-fit"){manualSize=false;ScheduleContent();}
      else if(quick&&action=="quick-content"&&!manualSize)ScheduleContent();
      else if(action=="chat-close"){RememberBounds();Hide();}
      else if(action=="chat-dock"&&!docked){
       RememberBounds();floatingBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;docked=true;
       DockToEdge();
      }else if(action=="chat-float"&&docked){
       docked=false;FitToArea(floatingBounds,DockLayout.WorkArea(floatingBounds,true));ScheduleGeometry();
      }
     }catch(ArgumentException){}
    };
    core.NavigationCompleted+=async(s,e)=>{
     if(closing)return;
     loaded=e.IsSuccess;
     status.Visible=!loaded;status.Text="채팅 화면에 연결하지 못했습니다. 서버 주소와 업데이트 상태를 확인하세요.";
     if(loaded){
      try{
       var available=await core.ExecuteScriptAsync("!!document.querySelector('#work')");
       if(closing)return;
       if(available!="true"){
        loaded=false;opening=null;status.Visible=true;
        status.Text="서버에 Fix67 업무창이 없습니다. 검증용 서버 패치와 연결을 확인하세요.";
        web.Visible=false;return;
       }
       web.Visible=true;SyncViewport();SyncMode180();if(cover180)Lock180(true);await WakePage();ScheduleGeometry();if(quick)ScheduleContent();
      }catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
     }
     else opening=null;
    };
    wired=true;
    }
    int count=0;
    foreach(Cookie cookie in api.Cookies.GetCookies(origin)){
     if(cookie.Name!="pt_access"||cookie.Expired)continue;
     var shared=core.CookieManager.CreateCookie(cookie.Name,cookie.Value,origin.Host,"/");
     shared.IsHttpOnly=true;shared.IsSecure=origin.Scheme=="https";shared.SameSite=CoreWebView2CookieSameSiteKind.Strict;
     if(cookie.Expires!=DateTime.MinValue)shared.Expires=cookie.Expires.ToUniversalTime();
     core.CookieManager.AddOrUpdateCookie(shared);count++;
    }
    if(count==0)throw new InvalidOperationException("직원 로그인 세션을 확인하세요.");
    if(initScriptId==null)initScriptId=await core.AddScriptToExecuteOnDocumentCreatedAsync(UnifiedCore.ChatHostScript(options.Station,requestedNotes,options,TopMost)+"Object.assign(window.__REFOUM_UNIFIED_CONTEXT__,"+new JavaScriptSerializer().Serialize(new {mode180=mode180,timer180=timer180})+");"+WindowHostScript.Source);
    if(closing)return;
    web.Source=new Uri(origin,PagePath);
   }catch{
    if(!closing){status.Visible=true;status.Text="직원 채팅을 열지 못했습니다. 서버 연결과 WebView2를 확인하세요.";}
    throw;
   }
  }
  async Task WakePage(){
   if(quick||closing||!loaded||!Visible||web.CoreWebView2==null)return;
   try{
    var result=await web.CoreWebView2.ExecuteScriptAsync("window.refoumStaffChatOpen ? window.refoumStaffChatOpen("+(requestedNotes?"true":"false")+","+(requestedTab?"true":"false")+") : false");
    if(result=="true")requestedTab=false;
   }catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
  }
  internal static bool LunchLink(string value){
   Uri uri;
   if(!WorkspaceWebPane.SafeUrl(value,out uri)||uri.Scheme!="https"||!uri.IsDefaultPort)return false;
   return uri.Host=="map.naver.com" || uri.Host=="naver.me"
    ||uri.Host=="www.baemin.com"&&uri.AbsolutePath=="/"&&uri.Query.Length==0&&uri.Fragment.Length==0;
  }
  async void OpenR9Popup(CoreWebView2NewWindowRequestedEventArgs request){
   var deferred=request.GetDeferral();Form child=null;
   try{
    child=new Form{Text="RE:FOUM SIGNAL · 직원채팅",AutoScaleMode=AutoScaleMode.Dpi,BackColor=Theme.WorkspacePaper,MinimumSize=new Size(340,400),StartPosition=FormStartPosition.Manual,TopMost=options.StaffChatTopMost??false};
    var saved=new Rectangle(options.StaffChatX,options.StaffChatY,Math.Max(360,options.StaffChatWidth),Math.Max(420,options.StaffChatHeight));
    child.Bounds=CompactTheme.Fit(saved,DockLayout.WorkArea(saved,options.StaffChatPlaced));
    var browser=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=Theme.WorkspacePaper};child.Controls.Add(browser);r9Children.Add(child);
    var popup=child;
    child.FormClosed+=(sender,args)=>{var bounds=popup.WindowState==FormWindowState.Normal?popup.Bounds:popup.RestoreBounds;options.StaffChatX=bounds.X;options.StaffChatY=bounds.Y;options.StaffChatWidth=bounds.Width;options.StaffChatHeight=bounds.Height;options.StaffChatPlaced=true;try{Storage.Save(options);}catch(Exception error){Program.Record("R9_CHAT_POPUP",error);}r9Children.Remove(popup);browser.Dispose();};
    await browser.EnsureCoreWebView2Async(r9Environment);
    if(closing){child.Dispose();return;}
    browser.CoreWebView2.Settings.AreDevToolsEnabled=false;browser.CoreWebView2.Settings.IsStatusBarEnabled=false;
    browser.CoreWebView2.NavigationStarting+=(sender,args)=>{if(args.Uri!="about:blank"&&(!UnifiedCore.SameOrigin(origin,args.Uri)||new Uri(args.Uri).AbsolutePath!="/fix67/chat-shell.html"))args.Cancel=true;};
    browser.CoreWebView2.NewWindowRequested+=(sender,args)=>{args.Handled=true;if(args.IsUserInitiated&&LunchLink(args.Uri))WorkspaceWebPane.OpenExternal(args.Uri);};
    browser.CoreWebView2.PermissionRequested+=(sender,args)=>{args.State=CoreWebView2PermissionState.Deny;};
    request.NewWindow=browser.CoreWebView2;child.Show(this);
   }catch(Exception error){if(child!=null){r9Children.Remove(child);child.Dispose();}Program.Record("R9_CHAT_POPUP",error);}
   finally{try{deferred.Complete();}catch(InvalidOperationException error){Program.Record("CHAT_POPUP_RELEASE",error);}catch(COMException error){Program.Record("CHAT_POPUP_RELEASE",error);}}
  }
  void ScheduleContent(){if(closing||fitting)return;contentTimer.Stop();contentTimer.Start();}
  async void FitQuickContent(){
   if(frame182){Refit182();return;}
   if(mode180!="signal"||closing||miniOpen||fitting||userSizing||manualSize||!loaded||!Visible||WindowState!=FormWindowState.Normal||web.CoreWebView2==null)return;
   fitting=true;
   try{
    string value=await web.CoreWebView2.ExecuteScriptAsync("({width:window.refoumFix67QuickSize?window.refoumFix67QuickSize().width:innerWidth,height:window.refoumFix67QuickHeight?window.refoumFix67QuickHeight():null})");
    if(frame182||mode180!="signal"||closing||miniOpen||userSizing||manualSize||!Visible)return;
    var geometry=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(value);
    if(geometry==null||!geometry.ContainsKey("height")||geometry["height"]==null)return;
    double css=Convert.ToDouble(geometry["height"],CultureInfo.InvariantCulture);
    double cssWidth=geometry.ContainsKey("width")?Convert.ToDouble(geometry["width"],CultureInfo.InvariantCulture):ClientSize.Width*96.0/DeviceDpi;
    if(css<40||css>10000||cssWidth<300||cssWidth>3000)return;
    var area=DockLayout.WorkArea(Bounds,true);
    int nextWidth=Math.Min(area.Width,Math.Max(MinimumSize.Width,(int)Math.Ceiling(cssWidth*DeviceDpi/96.0)+Width-ClientSize.Width));
    if(Math.Abs(Width-nextWidth)>1)Width=nextWidth;
    if(Right>area.Right)Left=Math.Max(area.Left,area.Right-Width);
    int frame=Height-ClientSize.Height,desired=(int)Math.Ceiling(css*DeviceDpi/96.0)+frame;
    int ceiling=Math.Max(MinimumSize.Height,area.Bottom-Top);
    int next=Math.Min(ceiling,Math.Max(MinimumSize.Height,desired));
    if(Math.Abs(Height-next)>1)Height=next;
   }catch(InvalidOperationException){}catch(COMException){}
   finally{fitting=false;}
  }
  void ScheduleGeometry(){if(closing||!loaded||WindowState==FormWindowState.Minimized)return;geometryTimer.Stop();geometryTimer.Start();}
  async void RecordGeometry(){
   if(closing||!loaded||!Visible||web.CoreWebView2==null)return;
   try{
    SyncViewport();
    var result=await web.CoreWebView2.ExecuteScriptAsync("JSON.stringify({viewport:[innerWidth,innerHeight],root:(function(){var r=document.querySelector('#work');return r?[Math.round(r.getBoundingClientRect().width),Math.round(r.getBoundingClientRect().height)]:null;})(),scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],dpr:devicePixelRatio})");
    if(!closing&&result!="null")Program.Record("FIX67_STAFF_R9 managedRegion="+(Region!=null)+" dpi="+DeviceDpi+" outer="+Width+"x"+Height+" client="+ClientSize.Width+"x"+ClientSize.Height+" webview="+web.Width+"x"+web.Height+" css="+result);
   }catch(InvalidOperationException){}catch(System.Runtime.InteropServices.COMException){}
  }
  public void Shutdown(){foreach(var popup in r9Children.ToArray())popup.Close();RememberBounds();closing=true;geometryTimer.Stop();geometryTimer.Dispose();contentTimer.Stop();contentTimer.Dispose();Close();Dispose();}
 }
}
