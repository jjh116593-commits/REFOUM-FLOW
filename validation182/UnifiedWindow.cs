﻿using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
namespace RefoumReceiver {
 public sealed partial class UnifiedWindow : BrandWindow {
  readonly Panel content=new Panel();readonly Label connectionLabel=new Label();readonly FlowLayoutPanel commands=new FlowLayoutPanel();WebView2 web;Uri origin;string identity="";bool shutdown,initializing;int epoch;CoreWebView2Environment environment;string bridgeScript;readonly List<Form> auxiliary=new List<Form>();
  public event Action<string> Command;public event Action<int> AuthenticationRequired;
  public event Action<bool,bool> NativeGlassPreferenceChanged;
  public bool IsRadiology {get{return web!=null&&web.Source!=null&&web.Source.AbsolutePath.StartsWith("/radiology",StringComparison.Ordinal);}}
  public UnifiedWindow(){WorkspaceFrame=true;CompactViewportManaged=true;UseCompactHeader=true;UseCompactTheme=false;Padding=Padding.Empty;Text="RE:FOUM FLOW · 통합 업무 · v1.9.182";Size=new Size(1420,940);MinimumSize=new Size(640,480);StartPosition=FormStartPosition.CenterScreen;BackColor=Theme.Background;Font=new Font("Malgun Gothic",9);var layout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3};layout.RowStyles.Add(new RowStyle(SizeType.AutoSize));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,18));layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));Controls.Add(layout);commands.Dock=DockStyle.Top;commands.AutoSize=true;commands.AutoSizeMode=AutoSizeMode.GrowAndShrink;commands.Margin=new Padding(0);commands.Padding=new Padding(4,1,4,1);commands.WrapContents=true;BuildHeader142(layout);
   foreach(string key in new[]{"flow","settings","logout"}){string action=key;var b=new SoftButton{Text=key=="flow"?"전체 현황":key=="mini"?"간편 업무":key=="radiology"?"방사선실":key=="chat"?"업무 채팅":key=="settings"?"통합 설정":"로그아웃",Width=key=="settings"?106:key=="logout"?82:94,Height=32};Theme.Button(b,key=="flow");b.CompactChrome=true;b.Height=32;b.Margin=new Padding(2);b.AccessibleName=b.Text;b.Accent=Color.Empty;commands.Controls.Add(b);b.Click+=(s,e)=>{if(Command!=null)Command(action);};}
   var modeChoice=new SoftButton{Text="업무 모드 ▾",Width=112,AccessibleName="업무 모드"};Theme.Button(modeChoice);modeChoice.CompactChrome=true;modeChoice.Height=32;modeChoice.Margin=new Padding(2);commands.Controls.Add(modeChoice);
   modeChoice.Click+=(s,e)=>{var menu=new DeferredContextMenu();string[] labels={"물리치료실","안내데스크","방사선실"},modes={"board","frontdesk","radiology"};for(int i=0;i<labels.Length;i++){string mode=modes[i];menu.Items.Add(labels[i],null,async(sender,args)=>{try{await NavigateTarget(new Dictionary<string,object>{{"mode",mode}});}catch(Exception ex){MessageBox.Show(this,ex.Message,"모드 전환 확인");}});}menu.Show(modeChoice,new Point(0,modeChoice.Height));};
   connectionLabel.AutoEllipsis=true;connectionLabel.Dock=DockStyle.Fill;connectionLabel.Padding=new Padding(10,0,8,0);connectionLabel.ForeColor=Theme.Green;connectionLabel.Text="연결 확인 중 · 창을 닫아도 트레이에서 호출을 받습니다.";connectionLabel.Margin=Padding.Empty;layout.Controls.Add(connectionLabel,0,1);content.Dock=DockStyle.Fill;content.Margin=Padding.Empty;layout.Controls.Add(content,0,2);MeasureHeader144();
   Resize+=(s,e)=>Notify181();
   Activated+=(s,e)=>RestoreFlowSettings();
   ResizeEnd+=(s,e)=>RememberFlow180();VisibleChanged+=(s,e)=>{if(!Visible)RememberFlow180();};
   FormClosing+=(s,e)=>{if(!shutdown&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;RequestWindowClose();}};
  }
  bool closePromptActive;
  bool privacy180;
  internal event Action<string> ModeCommand180;
  void RememberFlow180(){
   if(origin==null||String.IsNullOrEmpty(identity)||IsDisposed)return;
   Desktop180.SaveBounds(UnifiedCore.ProfileKey(origin,identity),"flow",WindowState==FormWindowState.Normal?Bounds:RestoreBounds);
  }
  internal void SelectBoard180(){if(r10Tabs!=null&&!r10Tabs.IsDisposed)r10Tabs.SelectedIndex=0;}
  internal void OpenWeb180(string link){OpenR10Link(link,String.IsNullOrEmpty(link));}
  internal void Alert180(string kind){
   SendDesktop180("window.dispatchEvent(new CustomEvent('rf180:notice',{detail:'"+kind+"'}));");
   Duck180(kind);
  }
  internal void Lock180(bool on){
   if(on){foreach(var c in auxiliary.ToArray())if(!c.IsDisposed)c.Hide();SelectBoard180();if(r10Split!=null&&!r10Split.IsDisposed)r10Split.Panel2Collapsed=true;}
   ProtectWeb180(on);
   SendDesktop180("window.rf180Lock?.("+(on?"true":"false")+")");
  }
  async void SendDesktop180(string script){
   try{if(web!=null&&!web.IsDisposed&&web.CoreWebView2!=null&&web.Source!=null&&UnifiedCore.SameOrigin(origin,web.Source.AbsoluteUri))await web.CoreWebView2.ExecuteScriptAsync(script);}
   catch(Exception ex){if(!shutdown)Program.Record("FLOW180_SYNC",ex);}
  }

  async void RequestWindowClose(){
   if(closePromptActive)return;
   var app=AppDomain.CurrentDomain.BaseDirectory;
   var role=Path.Combine(app,"role.txt");
   var state=Path.Combine(app,"..","OneClick");
   var control=Path.Combine(state,"server-control.json");
   try{
    if((File.Exists(role)&&File.ReadAllText(role).Trim()=="staff")||!File.Exists(control)){Hide();return;}
    var record=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(control));
    if(!record.ContainsKey("pid")){Hide();return;}
    using(var server=System.Diagnostics.Process.GetProcessById(Convert.ToInt32(record["pid"]))){
     if(server.HasExited||!String.Equals(server.ProcessName,"node",StringComparison.OrdinalIgnoreCase)){Hide();return;}
    }
   }catch(ArgumentException){Hide();return;}
   catch(Exception error){MessageBox.Show(this,error.Message,"서버 상태 확인");return;}
   closePromptActive=true;
   try{
    using(var dialog=new Form{Text="FLOW 종료",Width=490,Height=170,StartPosition=FormStartPosition.CenterParent,FormBorderStyle=FormBorderStyle.FixedDialog,MinimizeBox=false,MaximizeBox=false}){
     var label=new Label{Text="서버를 종료하면 다른 직원의 접속이 끊깁니다.",Dock=DockStyle.Fill,Padding=new Padding(14)};
     var row=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=48,Padding=new Padding(10,5,0,0)};
     var hide=new Button{Text="창만 닫기",DialogResult=DialogResult.Yes,Width=135};
     var stop=new Button{Text="서버도 종료",DialogResult=DialogResult.No,Width=135};
     var cancel=new Button{Text="취소",DialogResult=DialogResult.Cancel,Width=90};
     row.Controls.AddRange(new Control[]{hide,stop,cancel});dialog.Controls.Add(label);dialog.Controls.Add(row);dialog.AcceptButton=hide;dialog.CancelButton=cancel;NativeGlassBeta.Register(dialog);
     var choice=dialog.ShowDialog(this);
     if(choice==DialogResult.Yes){Hide();return;}
     if(choice!=DialogResult.No)return;
    }
    UseWaitCursor=true;
    var info=new System.Diagnostics.ProcessStartInfo("powershell.exe","-NoProfile -STA -ExecutionPolicy Bypass -File \""+Path.Combine(app,"START_ALL.ps1")+"\" -StopServer"){UseShellExecute=false,CreateNoWindow=true};
    using(var process=System.Diagnostics.Process.Start(info)){
     await Task.Run(()=>process.WaitForExit());
     if(process.ExitCode==0)Hide();
    }
   }catch(Exception error){MessageBox.Show(this,error.Message,"FLOW 종료 오류");}
   finally{UseWaitCursor=false;closePromptActive=false;}
  }
  public void UpdateConnection(string text){if(!IsDisposed){connectionLabel.Text=text;UpdateHeader142Title();MeasureHeader144();}}
  void SafeCommand(string action){if(UnifiedCore.AllowedMessage(action)&&Command!=null)Command(action);}
  public async Task OpenWorkspace(ReceiverApi api,string user,string device,string route,bool privacy){
   if(initializing)return;if(api==null||String.IsNullOrEmpty(user))throw new InvalidOperationException("직원 계정으로 먼저 로그인하세요.");
   if(web!=null&&web.CoreWebView2!=null&&identity==user&&UnifiedCore.SameOrigin(api.Server,origin.AbsoluteUri)){UpdatePrivacy(privacy);Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Activate();return;}
   initializing=true;int current=++epoch;origin=api.Server;identity=user;
   try{
    if(web!=null){ClearR10Workspace();web.Dispose();web=null;content.Controls.Clear();}
    web=new WebView2{Dock=DockStyle.Fill};content.Controls.Add(web);
    string profile=Path.Combine(Storage.Dir,"WebProfiles",UnifiedCore.ProfileKey(origin,user));var env=await CoreWebView2Environment.CreateAsync(null,profile);environment=env;bridgeScript=UnifiedCore.InitialScript(device,route,privacy);
    if(current!=epoch||shutdown||IsDisposed||web==null||web.IsDisposed)return;var opening=web;await opening.EnsureCoreWebView2Async(env);if(current!=epoch||shutdown||IsDisposed||opening.IsDisposed||opening!=web)return;
    var core=web.CoreWebView2;core.Settings.AreDevToolsEnabled=false;core.Settings.IsStatusBarEnabled=false;core.Settings.IsPasswordAutosaveEnabled=false;core.Settings.IsGeneralAutofillEnabled=false;
    privacy180=privacy;PrepareR10Workspace();
    Rectangle saved180;if(Desktop180.GetBounds(UnifiedCore.ProfileKey(origin,identity),"flow",out saved180)){StartPosition=FormStartPosition.Manual;Bounds=CompactTheme.Fit(saved180,DockLayout.WorkArea(saved180,true));}
    core.NavigationCompleted+=(s,e)=>{SyncHeader152();if(protect180)Lock180(true);};
    core.DocumentTitleChanged+=(s,e)=>UpdateHeader142Title();
    // Reinstate a lost title-bar handshake after WebView2 navigation or process recovery.
    core.NavigationCompleted+=(sender,args)=>{
     if(args.IsSuccess&&WorkspaceAlive(opening,current)&&opening.Source!=null&&opening.Source.AbsolutePath=="/"&&UnifiedCore.SameOrigin(origin,opening.Source.AbsoluteUri)){
      try{core.PostWebMessageAsString("rf182:caption");}catch(InvalidOperationException){}
     }
    };
    core.ContentLoading+=(s,e)=>{if(WorkspaceAlive(opening,current))Caption181("rf181:reset");};
    core.NavigationStarting+=(s,e)=>{if(e.Uri=="about:blank")return;if(!UnifiedCore.SameOrigin(origin,e.Uri)){e.Cancel=true;OpenR10Link(e.Uri);}};
    core.NewWindowRequested+=async(s,e)=>{
     e.Handled=true;var source=web;if(!WorkspaceAlive(source,current))return;
     if(!UnifiedCore.SameOrigin(origin,e.Uri)){Uri link;if(e.IsUserInitiated&&StaffChatWindow.LunchLink(e.Uri))WorkspaceWebPane.OpenExternal(e.Uri);else if(e.IsUserInitiated&&WorkspaceWebPane.SafeUrl(e.Uri,out link))OpenR10Link(link.AbsoluteUri);return;}
     var deferral=e.GetDeferral();Form child=null;WebView2 childBrowser=null;
     try{
      child=new Form{Text="RE:FOUM FLOW · 추가 업무",Size=new Size(1180,820),StartPosition=FormStartPosition.CenterParent};childBrowser=new WebView2{Dock=DockStyle.Fill};child.Controls.Add(childBrowser);auxiliary.Add(child);
      var owned=child;var browser=childBrowser;owned.FormClosed+=(sender,args)=>{auxiliary.Remove(owned);browser.Dispose();};
      await browser.EnsureCoreWebView2Async(environment);if(!WorkspaceAlive(source,current)||owned.IsDisposed||browser.IsDisposed){owned.Dispose();auxiliary.Remove(owned);return;}
      await browser.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(bridgeScript);if(!WorkspaceAlive(source,current)||owned.IsDisposed||browser.IsDisposed){owned.Dispose();auxiliary.Remove(owned);return;}
      browser.CoreWebView2.NavigationStarting+=(sender,args)=>{if(!WorkspaceAlive(source,current)||!UnifiedCore.SameOrigin(origin,args.Uri)&&args.Uri!="about:blank")args.Cancel=true;};
      browser.CoreWebView2.PermissionRequested+=(sender,args)=>{if(args.PermissionKind==CoreWebView2PermissionKind.Notifications)args.State=CoreWebView2PermissionState.Deny;};
      browser.CoreWebView2.WebMessageReceived+=(sender,args)=>{if(WorkspaceAlive(source,current)&&UnifiedCore.SameOrigin(origin,args.Source))try{SafeCommand(args.TryGetWebMessageAsString());}catch(ArgumentException){}};
      e.NewWindow=browser.CoreWebView2;owned.Show(this);
     }catch(Exception ex){if(child!=null){auxiliary.Remove(child);child.Dispose();}Program.Record("UNIFIED_CHILD_WEB",ex);if(WorkspaceAlive(source,current))connectionLabel.Text="추가 업무 화면을 열지 못했습니다. 다시 시도하세요.";}
     finally{try{deferral.Complete();}catch(Exception ex){Program.Record("UNIFIED_CHILD_DEFERRAL",ex);}}
    };
    core.PermissionRequested+=(s,e)=>{if(e.PermissionKind==CoreWebView2PermissionKind.Notifications)e.State=CoreWebView2PermissionState.Deny;};
    core.WebMessageReceived+=(s,e)=>{
     if(!WorkspaceAlive(opening,current)||!UnifiedCore.SameOrigin(origin,e.Source))return;
     try{
      var value=e.TryGetWebMessageAsString();
      if(value!=null && value.StartsWith("rf181:",StringComparison.Ordinal)){
       if(NativeGlassBeta.FromActiveDocument(opening.Source,e.Source)&&opening.Source.AbsolutePath=="/")Caption181(value);
       return;
      }
      if(value!=null&&value.StartsWith("r180:",StringComparison.Ordinal)&&NativeGlassBeta.FromActiveDocument(opening.Source,e.Source)){
       if(ModeCommand180!=null)ModeCommand180(value.Substring(5));return;
      }
      if(value!=null && System.Text.RegularExpressions.Regex.IsMatch(value,@"\Asage-title:#[a-fA-F0-9]{6}\z")){
       if(!SystemInformation.HighContrast && NativeGlassBeta.FromActiveDocument(opening.Source,e.Source) && chromeHeader!=null){
        Color tint=ColorTranslator.FromHtml(value.Substring(11));
        chromeHeader.BackColor=headerContent144.BackColor=commands.BackColor=compactHeader.BackColor=tint;
        compactScreen.ForeColor=(tint.R*299+tint.G*587+tint.B*114)>143000?Color.Black:Color.White;
       }
       return;
      }
      bool on,reduce;
      if(NativeGlassBeta.Decode(value,out on,out reduce)){
       var receive=NativeGlassPreferenceChanged;
       if(receive!=null&&NativeGlassBeta.FromActiveDocument(opening.Source,e.Source))receive(on,reduce);
       return;
      }
      SafeCommand(value);
     }catch(ArgumentException){}
    };
    core.WebResourceResponseReceived+=(s,e)=>{if(current!=epoch||!UnifiedCore.SameOrigin(origin,e.Request.Uri))return;Uri u;if(!Uri.TryCreate(e.Request.Uri,UriKind.Absolute,out u))return;int status=e.Response.StatusCode;if((u.AbsolutePath=="/api/state"||u.AbsolutePath=="/api/me")&&(status==401||status==403)&&AuthenticationRequired!=null)AuthenticationRequired(status);};
    await core.AddScriptToExecuteOnDocumentCreatedAsync(bridgeScript);if(current!=epoch)return;
    core.CookieManager.DeleteAllCookies();int count=0;foreach(Cookie cookie in api.Cookies.GetCookies(origin)){if(cookie.Name!="pt_access"||cookie.Expired)continue;var shared=core.CookieManager.CreateCookie(cookie.Name,cookie.Value,origin.Host,"/");shared.IsHttpOnly=true;shared.IsSecure=origin.Scheme=="https";shared.SameSite=CoreWebView2CookieSameSiteKind.Strict;if(cookie.Expires!=DateTime.MinValue)shared.Expires=cookie.Expires.ToUniversalTime();core.CookieManager.AddOrUpdateCookie(shared);count++;}
    if(count==0)throw new InvalidOperationException("유효한 직원 로그인 세션이 없습니다. 연결 설정에서 다시 로그인하세요.");
    // Verify the authenticated cookie has reached the browser profile before navigation.
    var stagedCookies=await core.CookieManager.GetCookiesAsync(origin.AbsoluteUri);
    if(!WorkspaceAlive(opening,current))return;
    if(!System.Linq.Enumerable.Any(stagedCookies,c=>c.Name=="pt_access"&&!String.IsNullOrEmpty(c.Value)))throw new InvalidOperationException("전체 화면의 직원 세션을 확인하지 못했습니다. 다시 연결하세요.");
    web.Source=new Uri(origin,UnifiedCore.EntryPath(route));Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Activate();
   }catch{SuspendSession();throw;}finally{initializing=false;}
  }
  public async Task<bool> OpenStaffChatPanel(){
   if(!Visible||web==null||web.CoreWebView2==null)return false;
   try{return await web.CoreWebView2.ExecuteScriptAsync("typeof staffChatAllowed==='function'&&staffChatAllowed()&&(openStaffChat(),true)")=="true";}
   catch(InvalidOperationException){return false;}
  }
  bool WorkspaceAlive(WebView2 active,int generation){return !shutdown&&!IsDisposed&&!Disposing&&generation==epoch&&active!=null&&active==web&&!active.IsDisposed&&active.CoreWebView2!=null;}
  internal async Task<bool> OpenForm181(string body){
   SelectBoard180();var active=web;int generation=epoch;
   string arg=new JavaScriptSerializer().Serialize(body);
   for(int retry=0;retry<44;retry++){
    if(!WorkspaceAlive(active,generation)||!Visible||protect180||privacy180)return false;
    var source=active.Source;
    if(source!=null&&UnifiedCore.SameOrigin(origin,source.AbsoluteUri)&&(source.AbsolutePath=="/"||source.AbsolutePath=="/index.html")){
     var result=await active.CoreWebView2.ExecuteScriptAsync("typeof window.rfOpenForm181==='function'?window.rfOpenForm181(JSON.parse("+arg+")):null");
     if(!WorkspaceAlive(active,generation))return false;
     if(result=="true"){Activate();active.Focus();return true;}
     if(result=="false")return false;
    }
    await Task.Delay(250);
   }
   return false;
  }
  public async Task<bool> NavigateTarget(Dictionary<string,object> target){
   SelectBoard180();var active=web;int generation=epoch;if(!WorkspaceAlive(active,generation))return false;
   Dictionary<string,object> d=null;
   for(int attempt=0;attempt<16;attempt++){
    if(!WorkspaceAlive(active,generation))return false;
    object requested;string mode=target.TryGetValue("mode",out requested)?Convert.ToString(requested):"";
    var source=active.Source;bool radio=source!=null&&source.AbsolutePath.StartsWith("/radiology",StringComparison.Ordinal);
    if(mode=="radiology"||(radio||source!=null&&source.AbsolutePath.StartsWith("/reception",StringComparison.Ordinal))&&mode.Length>0){
     string ready=await active.CoreWebView2.ExecuteScriptAsync("typeof window.refoumUnifiedCanNavigate==='function'&&window.refoumUnifiedCanNavigate()");
     if(!WorkspaceAlive(active,generation))return false;
     if(ready!="true"){MessageBox.Show(this,"작성 중인 내용을 저장하거나 닫은 뒤 이동하세요.");return false;}
     active.Source=new Uri(origin,UnifiedCore.EntryPath(mode=="radiology"?"radiology":mode=="board"?"therapy":mode));return true;
    }
    string result=await active.CoreWebView2.ExecuteScriptAsync("typeof window.refoumUnifiedNavigate==='function'?window.refoumUnifiedNavigate("+new JavaScriptSerializer().Serialize(target)+"):{ok:false,reason:'loading'}");
    if(!WorkspaceAlive(active,generation))return false;
    d=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(result);
    if(d!=null&&d.ContainsKey("ok")&&Convert.ToBoolean(d["ok"])){Show();if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;Activate();return true;}
    if(d!=null&&Protocol.Str(d,"reason")=="dirty")break;await Task.Delay(250);
   }
   if(!WorkspaceAlive(active,generation))return false;
   MessageBox.Show(this,d!=null&&Protocol.Str(d,"reason")=="dirty"?"전체 화면에 작성 중인 내용이 있습니다. 저장하거나 닫은 뒤 다시 이동하세요.":"대상 화면을 아직 열 수 없습니다. 전체 화면의 연결과 환자 상태를 확인하세요.","업무 화면 이동");return false;
  }
  public async Task<string> ReadProblemVersion(){
   var active=web;
   if(!WorkspaceAlive(active,epoch))return "";
   try{
    var read=active.CoreWebView2.ExecuteScriptAsync("document.querySelector('meta[name=refoum-release]')?.content || ''");
    if(await Task.WhenAny(read,Task.Delay(1200))!=read)return "";
    return new JavaScriptSerializer().Deserialize<string>(await read);
   }catch(Exception){return "";}
  }
  public async void UpdatePrivacy(bool value){if(privacy180!=value){privacy180=value;WebPrivacy180(value);}if(web==null||web.CoreWebView2==null)return;try{await web.CoreWebView2.ExecuteScriptAsync("window.refoumUnifiedPrivacy&&window.refoumUnifiedPrivacy("+(value?"true":"false")+")");}catch{}}
  public void HideSensitive(){Hide();foreach(var child in auxiliary)child.Hide();}
  public void SuspendSession(){Caption181("rf181:reset");RememberFlow180();RestoreFlowSettings();epoch++;foreach(var child in auxiliary.ToArray())child.Close();auxiliary.Clear();identity="";Hide();ClearR10Workspace();if(web==null)return;var old=web;web=null;content.Controls.Clear();try{if(old.CoreWebView2!=null){old.CoreWebView2.Stop();old.CoreWebView2.CookieManager.DeleteAllCookies();var cleanup=old.CoreWebView2.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.DiskCache|CoreWebView2BrowsingDataKinds.CacheStorage|CoreWebView2BrowsingDataKinds.IndexedDb|CoreWebView2BrowsingDataKinds.FileSystems|CoreWebView2BrowsingDataKinds.ServiceWorkers);cleanup.ContinueWith(t=>{var ignored=t.Exception;},TaskContinuationOptions.OnlyOnFaulted);}}catch{}try{old.Dispose();}catch(Exception ex){Program.Record("UNIFIED_DISPOSE",ex);}}
  public void Shutdown(){shutdown=true;SuspendSession();Close();Dispose();}
 }
 public sealed partial class MainWindow {
  UnifiedWindow unified;bool unifiedAuthenticationBusy,preserveUnifiedWorkspace;
  public async void ActivateUnified(){
   if(locked)return;
   if(api==null||String.IsNullOrEmpty(myId)){openWorkspaceOnLogin=true;OpenSettings();return;}
   await RestoreDesktop180(true);
  }
  void SaveNativeGlassPreference(bool on,bool reduce){
   if(locked||api==null||!connected||String.IsNullOrEmpty(myId))return;
   var prefs=PopupView144.For(options);
   if(prefs.GlassDesignV2&&prefs.GlassBetaOn==on&&prefs.GlassBetaReduce==reduce)return;
   var before=prefs.Copy();prefs.GlassDesignV2=true;prefs.GlassBetaOn=on;prefs.GlassBetaReduce=reduce;
   try{Storage.Save(options);}catch(Exception ex){prefs.GlassDesignV2=before.GlassDesignV2;prefs.GlassBetaOn=before.GlassBetaOn;prefs.GlassBetaReduce=before.GlassBetaReduce;Program.Record("NATIVE_GLASS_PREF_SAVE",ex);return;}
   popup.RefreshGlassBeta(options);NativeGlassBeta.RefreshWindows();
  }
  async Task OpenBedForm181(StaffChatWindow from,string body){
   int epoch=generation;string request="";bool ok=false;
   try{
    var serializer=new JavaScriptSerializer{MaxJsonLength=1600,RecursionLimit=3};
    var input=serializer.Deserialize<Dictionary<string,object>>(body);
    Guid nonce;request=Protocol.Str(input,"request");
    if(!Guid.TryParse(request,out nonce)||Protocol.Str(input,"account")!=myId||!CanQuick180||from!=fix67Quick||options.Privacy||locked||lock180||exiting)return;
    var op=Protocol.Str(input,"op");
    if(!new HashSet<string>{"memo","caution","add","away","discharge","delete","admit"}.Contains(op))return;
    await ShowUnifiedFlow();
    if(epoch!=generation||from!=fix67Quick||unified==null||unified.IsDisposed||locked||lock180||options.Privacy||exiting)return;
    ok=await unified.OpenForm181(body);
   }catch(Exception ex){Program.Record("SIGNAL_OPEN_BED_FORM",ex);}
   finally{
    if(epoch==generation&&from==fix67Quick&&!from.IsDisposed)
     from.Send180("window.refoumFormAnswer181?.("+new JavaScriptSerializer().Serialize(request)+","+(ok?"true":"false")+")");
   }
  }
  async Task ShowUnifiedFlow(bool radiology=false){if(locked)return;if(api==null||String.IsNullOrEmpty(myId)){OpenSettings();return;}try{if(unified==null||unified.IsDisposed){unified=new UnifiedWindow();unified.ModeCommand180+=RunMode180;unified.QuickBridge180=()=>CanQuick180?UnifiedCore.ChatHostScript(options.Station,false,options):null;unified.NativeGlassPreferenceChanged+=SaveNativeGlassPreference;unified.Command+=async action=>{try{if(lock180&&action!="logout")return;if(action.StartsWith("privacy-",StringComparison.Ordinal)){privacy.Checked=action=="privacy-toggle"?!privacy.Checked:action=="privacy-on";SaveOptions();}else if(action=="settings")OpenSettings();else if(action=="sound-settings")OpenSoundSettings();else if(action=="mini")OpenFix67Quick();else if(action=="logout")await Logout();else if(action=="chat")OpenLiveChat();else if(action=="radiology")await ShowUnifiedFlow(true);else if(action=="flow"){unified.SelectBoard180();await unified.NavigateTarget(new Dictionary<string,object>{{"mode",options.Station=="frontdesk"?"frontdesk":options.Station=="manual"?"manual":"board"}});}}catch(Exception ex){Problem(ex);}};unified.AuthenticationRequired+=async status=>{if(unifiedAuthenticationBusy||api==null)return;unifiedAuthenticationBusy=true;AuthenticationLost(generation,status);await Task.Delay(1500);unifiedAuthenticationBusy=false;};}
    await unified.OpenWorkspace(api,myId,options.Device,radiology?"radiology":StationPackage.Reception?(options.Station=="radiology"?"radiology":"reception"):options.Station,options.Privacy);unified.UpdateConnection(connectionText);if(radiology&&unified.Visible&&!unified.IsRadiology)await unified.NavigateTarget(new Dictionary<string,object>{{"mode","radiology"}});
   }catch(Exception ex){Program.Record("UNIFIED_VIEW",ex);Problem(new Exception("전체 화면을 열지 못했습니다. WebView2 Runtime 설치와 병원 서버 연결을 확인하세요.\n"+ex.Message));}}
  void SuspendUnified(){if(unified!=null&&!unified.IsDisposed)unified.SuspendSession();}
  async Task OpenUnifiedTarget(Notice notice){if(api==null||notice==null)return;await ShowUnifiedFlow();if(unified==null||unified.IsDisposed)return;await unified.NavigateTarget(new Dictionary<string,object>{{"bedId",notice.BedId??""},{"queueId",notice.QueueId??""}});}
 }
}
