using System.Collections.Generic;
using System.Linq;
using System.Web.Script.Serialization;
using System.Security.Cryptography;
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
namespace RefoumReceiver {
 // External pages have no business bridge, host objects or hospital cookies.
 public sealed class WorkspaceWebPane : UserControl {
  WebView2 browser=new WebView2{Dock=DockStyle.Fill};
  readonly WorkspaceAddress addressFrame=new WorkspaceAddress();
  TextBox address {get{return addressFrame.Input;}}
  readonly Label status=new Label{Dock=DockStyle.Bottom,Height=24,AutoEllipsis=true};
  public event Action<string> NewWindowRequested;public event Action<int> OpenModeChanged;public event Action CollapseRequested;public event Action MoveToTab;public event Action CloseRequested;public event Action<string> TitleChanged;
  string currentUrl,profileDirectory;bool disposed,initialized,browserFailed;int loadGeneration;
  internal Func<string,bool> CheckMute180;
  const string DocsHome180="https://docs.google.com/spreadsheets/";
  FlowLayoutPanel home180;
  bool muted180,navPending180;
  DateTime hidden180=DateTime.UtcNow;
  Timer sleepy180=new Timer{Interval=60000};
  public event Action Split180;
  public event Action ToggleQuick180;
  public event Action<string,bool> MuteSite180;
  internal Uri Business180;
  public string Url180{get{return currentUrl??"";}}
  public bool Document180{get{Uri u;return SafeUrl(currentUrl,out u)&&(u.Host=="docs.google.com"||u.Host=="drive.google.com");}}
  public string Site180{get{Uri u;return SafeUrl(currentUrl,out u)?u.Host:"";}}
  public bool IsExternal180(string link){return Business180==null||!UnifiedCore.SameOrigin(Business180,link);}
  public void ApplyMute180(bool value){
   muted180=value;
   try{if(!disposed&&browser.CoreWebView2!=null)browser.CoreWebView2.IsMuted=value;}
   catch(Exception ex){Program.Record("WEB180_SITE_AUDIO",ex);}
  }
  internal async void Reduce180(){
   if(disposed||browserFailed||!initialized||muted180)return;
   try{
    var c=browser.CoreWebView2;
    if(c==null||c.IsMuted||c.IsSuspended||!c.IsDocumentPlayingAudio)return;
    // Stay in this external document. No app data, URL or native object is sent.
    await c.ExecuteScriptAsync(@"(()=>{
      for(const media of document.querySelectorAll('audio, video')){
       if(media.paused||media.muted||!media.volume)continue;
       const key=Symbol.for('rf.external.duck180');
       const last=media[key];
       if(last){clearTimeout(last.timer);if(Math.abs(last.level-media.volume)>0.001){delete media[key];continue}}
       const s=last||{before:media.volume,level:media.volume*0.2};
       media[key]=s;
       try{media.volume=s.level}catch{delete media[key];continue}
       s.timer=setTimeout(()=>{if(media[key]!==s)return;delete media[key];if(Math.abs(media.volume-s.level)<0.001)media.volume=s.before},5500)
      }
     })()");
   }catch(Exception ex){if(!disposed)Program.Record("WEB180_DUCK",ex);}
  }
  void Resume180(){
   try{var c=browser.CoreWebView2;if(c!=null&&c.IsSuspended)c.Resume();}
   catch(Exception ex){if(!disposed)Program.Record("WEB180_RESUME",ex);}
  }
  async void TryIdle180(){
   if(disposed||browserFailed||!initialized||Visible||Document180||navPending180||(DateTime.UtcNow-hidden180).TotalMinutes<8)return;
   try{
    var c=browser.CoreWebView2;
    if(c==null||c.IsSuspended||c.IsDocumentPlayingAudio)return;
    if(await c.ExecuteScriptAsync("Boolean(document.querySelector('form,textarea,input,[contenteditable=true]'))")!="false")return;
    if(disposed||Visible||browser.CoreWebView2!=c||Document180||navPending180)return;
    bool ok=await c.TrySuspendAsync();
    if(ok&&!disposed&&Visible)Resume180();
   }catch(Exception ex){if(!disposed)Program.Record("WEB180_IDLE",ex);}
  }
  string Pins180{get{return Path.Combine(profileDirectory,"Pinned180.dat");}}
  Dictionary<string,string> Bookmarks180(){
   try{
    if(File.Exists(Pins180)&&new FileInfo(Pins180).Length<512000){
     var raw=ProtectedData.Unprotect(File.ReadAllBytes(Pins180),null,DataProtectionScope.CurrentUser);
     return new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(System.Text.Encoding.UTF8.GetString(raw))??new Dictionary<string,string>();
    }
   }catch(Exception ex){Program.Record("WEB180_PINS_READ",ex);}
   return new Dictionary<string,string>();
  }
  void Pin180(){
   if(!ExternalUrlAllowed(currentUrl)||!IsExternal180(currentUrl)||currentUrl.Length>4096){status.Text="민감한 정보가 없는 일반 사이트 주소를 확인하세요.";return;}
   var d=Bookmarks180();
   if(d.ContainsKey(currentUrl))d.Remove(currentUrl);
   else{
    if(d.Count>=24){status.Text="최대 24개까지 고정할 수 있습니다.";return;}
    if(MessageBox.Show(this,"현재 웹 문서의 제목과 주소를 이 PC의 내 즐겨찾기에 저장할까요? 환자 정보나 로그인 정보가 포함된 문서는 저장하지 마세요.","업무 웹",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
    string title=browser.CoreWebView2!=null?browser.CoreWebView2.DocumentTitle:"";
    if(String.IsNullOrWhiteSpace(title))title=Site180;
    d[currentUrl]=title.Length>60?title.Substring(0,60):title;
   }
   try{
    var raw=System.Text.Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(d));
    File.WriteAllBytes(Pins180+".tmp",ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser));
    if(File.Exists(Pins180))File.Replace(Pins180+".tmp",Pins180,null);else File.Move(Pins180+".tmp",Pins180);
    status.Text=d.ContainsKey(currentUrl)?"즐겨찾기에 추가했습니다.":"즐겨찾기에서 제거했습니다.";
   }catch(Exception ex){status.Text="즐겨찾기를 저장하지 못했습니다.";Program.Record("WEB180_PIN_WRITE",ex);}
  }
  void Start180(){
   if(disposed)return;
   if(home180!=null){home180.Dispose();home180=null;}
   home180=new FlowLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(28),AutoScroll=true,BackColor=Theme.WorkspacePaper,WrapContents=true};
   var f=home180;
   browser.Visible=false;Controls.Add(f);f.BringToFront();
   Action<string,bool> title=(text,large)=>{
    var l=new Label{AutoSize=true,Text=text,Font=new Font("Malgun Gothic",large?17:11,FontStyle.Bold),Margin=new Padding(8,large?22:20,6,12),ForeColor=Theme.Green};
    f.Controls.Add(l);f.SetFlowBreak(l,true);
   };
   Action<string,string> add=(text,url)=>{
    int width=(int)(166*DeviceDpi/96.0),height=(int)(58*DeviceDpi/96.0);
    var b=WorkspaceChrome.Button(text,width,text,()=>Navigate(url));b.MinimumSize=Size.Empty;b.Size=new Size(width,height);b.Margin=new Padding(4);b.UseMnemonic=false;
    b.CustomInk=Theme.Green;b.Accent=Color.FromArgb(234,244,239);b.Font=new Font("Malgun Gothic",10,FontStyle.Bold);b.AutoEllipsis=true;
    f.Controls.Add(b);
   };
   title("업무 웹",true);
   var hint=new Label{Text="주소를 입력하거나 네이버에서 검색하세요. 환자 정보는 입력하지 마세요.",AutoSize=true,MaximumSize=new Size(Math.Max(190,Width-72),0),Margin=new Padding(8,0,8,18),ForeColor=Theme.WorkspaceMuted};
   f.Controls.Add(hint);f.SetFlowBreak(hint,true);
   add("네이버","https://www.naver.com/");add("YouTube","https://www.youtube.com/");add("Google 스프레드시트",DocsHome180);
   add("네이버 지도","https://map.naver.com/");add("Google 검색","https://www.google.com/");f.SetFlowBreak(f.Controls[f.Controls.Count-1],true);
   title("고정한 문서 · 내 즐겨찾기",false);
   var pins=Bookmarks180();
   foreach(var entry in pins)if(ExternalUrlAllowed(entry.Key)&&IsExternal180(entry.Key))add(entry.Value,entry.Key);
   if(pins.Count==0)f.Controls.Add(new Label{Text="웹사이트에서 ⋯ 메뉴로 문서를 고정할 수 있어요.",AutoSize=true,MaximumSize=hint.MaximumSize,ForeColor=Theme.WorkspaceMuted,Margin=new Padding(8,2,8,2)});
   f.Resize+=(s,e)=>{
    if(f.IsDisposed||hint.IsDisposed)return;
    int gap=(int)(8*DeviceDpi/96.0),room=Math.Max(132,f.ClientSize.Width-f.Padding.Horizontal-23),cols=Math.Max(1,Math.Min(5,room/Math.Max(120,(int)(149*DeviceDpi/96.0))));
    foreach(var tile in f.Controls.OfType<SoftButton>())tile.Width=Math.Max(90,room/cols-gap);
    foreach(var l in f.Controls.OfType<Label>())l.MaximumSize=new Size(Math.Max(180,f.Width-78),0);
   };
   status.Text="직원별 브라우저 · 병원 업무와 별도 로그인";
   address.Text="";address.Focus();
  }
  void Submit180(){
   string text=address.Text.Trim();Uri u;
   if(text.Length==0){Start180();return;}
   if(text.Length>4096){status.Text="주소가 너무 깁니다.";return;}
   if(!SafeUrl(text,out u)){
    if(text.Contains(":")||text.Contains("@")||text.Contains("\\")||text.StartsWith("/")){status.Text="http 또는 https 주소를 입력하세요.";return;}
    if(text.Contains(".")&&!text.Contains(" ")&&SafeUrl("https://"+text,out u))text=u.AbsoluteUri;
    else{
     if(text.Length>512||MessageBox.Show(this,"이 검색어를 네이버로 전송할까요? 환자와 진료 정보를 포함하지 않았는지 확인하세요.","웹 검색",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
     text="https://search.naver.com/search.naver?query="+Uri.EscapeDataString(text);
    }
   }
   if(!ExternalUrlAllowed(text)||!IsExternal180(text)){status.Text="내부 업무 주소 또는 민감한 주소는 열 수 없습니다.";return;}
   Navigate(text);
  }

  public static bool SafeUrl(string value,out Uri uri){return Uri.TryCreate(value,UriKind.Absolute,out uri)&&(uri.Scheme=="https"||uri.Scheme=="http")&&String.IsNullOrEmpty(uri.UserInfo);}
  public WorkspaceWebPane(string url,string profile){
   AutoScaleDimensions=new SizeF(96F,96F);AutoScaleMode=AutoScaleMode.Dpi;profileDirectory=profile;Dock=DockStyle.Fill;BackColor=Theme.Background;
   var bar=new Panel{Dock=DockStyle.Top,Height=48,Padding=new Padding(6),BackColor=Theme.Background};
   var left=new FlowLayoutPanel{Dock=DockStyle.Left,Width=120,WrapContents=false,Margin=new Padding(0)};
   var right=new FlowLayoutPanel{Dock=DockStyle.Right,Width=136,WrapContents=false,Margin=new Padding(0)};
   addressFrame.Dock=DockStyle.Fill;address.AccessibleName="인터넷 주소";
   bar.Controls.Add(addressFrame);bar.Controls.Add(right);bar.Controls.Add(left);
   Controls.Add(browser);Controls.Add(status);Controls.Add(bar);
   Add(left,"←","뒤로",()=>BrowserAction("back"));
   Add(left,"→","앞으로",()=>BrowserAction("forward"));
   Add(left,"↻","새로고침",()=>BrowserAction("reload"));
   Add(right,"이동","주소로 이동",()=>Submit180());
   Add(right,"⋯","웹 보기 메뉴",()=>{var menu=new DeferredContextMenu();
    if(!left.Controls[0].Visible){menu.Items.Add("뒤로",null,(s,e)=>BrowserAction("back"));menu.Items.Add("앞으로",null,(s,e)=>BrowserAction("forward"));}
    menu.Items.Add("시작 화면과 즐겨찾기",null,(s,e)=>Start180());
    menu.Items.Add(Bookmarks180().ContainsKey(Url180)?"즐겨찾기에서 제거":"현재 문서 즐겨찾기에 추가",null,(s,e)=>Pin180()).Enabled=ExternalUrlAllowed(currentUrl);
    menu.Items.Add(muted180?"이 사이트 소리 켜기":"이 사이트 음소거",null,(s,e)=>{if(MuteSite180!=null)MuteSite180(Site180,!muted180);else ApplyMute180(!muted180);}).Enabled=Site180!="";
    menu.Items.Add("베드와 나란히 보기",null,(s,e)=>{if(Split180!=null)Split180();});
    menu.Items.Add("간편업무 패널 열기 / 접기",null,(s,e)=>{if(ToggleQuick180!=null)ToggleQuick180();});
    menu.Items.Add("웹 보기 다시 연결",null,(s,e)=>RetryInitialize());
    menu.Items.Add("기본 브라우저로 열기",null,(s,e)=>OpenExternal(currentUrl));
    menu.Items.Add("탭으로 이동",null,(s,e)=>{if(MoveToTab!=null)MoveToTab();});
    menu.Items.Add("접고 업무로 돌아가기",null,(s,e)=>{if(CollapseRequested!=null)CollapseRequested();});
    menu.Items.Add(new ToolStripSeparator());
    string[] modes={"기본 열기: 새 내부 탭","기본 열기: 웹 사이드바","기본 열기: 기본 브라우저"};for(int i=0;i<modes.Length;i++){int mode=i;menu.Items.Add(modes[i],null,(s,e)=>{if(OpenModeChanged!=null)OpenModeChanged(mode);});}
    menu.Show(right,new Point(0,right.Height));});
   Add(right,"×","웹 보기 닫기",()=>{if(CloseRequested!=null)CloseRequested();});
   bar.Resize+=(s,e)=>{bool compact=bar.ClientSize.Width<480*bar.DeviceDpi/96f;float d=bar.DeviceDpi/96f;left.Width=(int)((compact?40:120)*d);right.Width=(int)(136*d);left.Controls[0].Visible=!compact;left.Controls[1].Visible=!compact;};
   address.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;Submit180();}};
   currentUrl=url;address.Text=url;
   Load+=(s,e)=>{if(String.IsNullOrEmpty(currentUrl))Start180();Initialize(profile);};
   VisibleChanged+=(s,e)=>{if(Visible)Resume180();else hidden180=DateTime.UtcNow;};
   sleepy180.Tick+=(s,e)=>TryIdle180();sleepy180.Start();
  }
  static void Add(FlowLayoutPanel bar,string label,string hint,Action action){var b=WorkspaceChrome.Button(label,label=="이동"?48:36,hint,()=>{if(bar.IsDisposed)return;try{action();}catch(Exception ex){Program.Record("EXTERNAL_WEB_ACTION",ex);}});bar.Controls.Add(b);}
  public static bool ExternalUrlAllowed(string url){Uri uri;if(!SafeUrl(url,out uri))return false;foreach(string pair in uri.Query.TrimStart('?').Split('&')){string key=Uri.UnescapeDataString(pair.Split('=')[0]);if(System.Text.RegularExpressions.Regex.IsMatch(key,"^(pt_access|access_token|auth_token|password|patient_id|patientId|chart|chartNumber)$",System.Text.RegularExpressions.RegexOptions.IgnoreCase))return false;}return true;}
  public static void OpenExternal(string url){Uri uri;if(!SafeUrl(url,out uri))return;if(!ExternalUrlAllowed(url)){MessageBox.Show("인증·환자정보가 포함된 주소는 외부로 전달할 수 없습니다. 민감한 값이 없는 사이트 주소를 사용하세요.");return;}try{System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});}catch(Exception ex){Program.Record("EXTERNAL_BROWSER_OPEN",ex);MessageBox.Show("기본 브라우저를 열지 못했습니다. Windows 기본 앱 설정을 확인하세요.");}}
  void BrowserAction(string action){
   if(disposed||IsDisposed||Disposing||browserFailed||browser.IsDisposed)return;
   if(home180!=null){if(String.IsNullOrEmpty(currentUrl)){address.Focus();return;}home180.Dispose();home180=null;browser.Visible=true;address.Text=currentUrl;return;}
   try{var c=browser.CoreWebView2;if(c==null)return;if(action=="back"&&c.CanGoBack)c.GoBack();else if(action=="forward"&&c.CanGoForward)c.GoForward();else if(action=="reload")c.Reload();}
   catch(Exception ex){FailBrowser("EXTERNAL_WEB_NAVIGATION",ex);}
  }
  void FailBrowser(string code,Exception ex){if(disposed||IsDisposed||Disposing)return;browserFailed=true;initialized=false;status.Text="웹 보기 연결 확인 필요 · ⋯에서 다시 연결 / 기본 브라우저로 열기";Program.Record(code,ex);}

  bool IsLive(int generation,WebView2 active){return !disposed&&!IsDisposed&&!Disposing&&generation==loadGeneration&&active==browser&&!active.IsDisposed;}
  void RetryInitialize(){
   if(disposed||IsDisposed||Disposing)return;
   loadGeneration++;initialized=false;browserFailed=false;
   var old=browser;int index=Controls.GetChildIndex(old);Controls.Remove(old);
   browser=new WebView2{Dock=DockStyle.Fill,Visible=home180==null};Controls.Add(browser);Controls.SetChildIndex(browser,index);try{old.Dispose();}catch(Exception ex){Program.Record("EXTERNAL_WEB_RETRY_DISPOSE",ex);}Initialize(profileDirectory);
  }
  async void Initialize(string profile){
   if(initialized||disposed||IsDisposed||Disposing)return;initialized=true;
   var active=browser;int generation=++loadGeneration;
   try{
    if(File.Exists(profile))throw new IOException("웹 보기 프로필 경로가 파일입니다. 기존 파일을 보존하고 프로필 위치를 확인하세요.");
    var env=await CoreWebView2Environment.CreateAsync(null,profile);if(!IsLive(generation,active))return;
    await active.EnsureCoreWebView2Async(env);if(!IsLive(generation,active))return;
    var c=active.CoreWebView2;c.Settings.AreHostObjectsAllowed=false;c.Settings.IsWebMessageEnabled=false;c.Settings.IsPasswordAutosaveEnabled=false;c.Settings.IsGeneralAutofillEnabled=false;
    c.NavigationStarting+=(s,e)=>{if(!IsLive(generation,active))return;Uri u;if(!SafeUrl(e.Uri,out u)||!IsExternal180(e.Uri)){e.Cancel=true;status.Text="지원하지 않는 주소 형식입니다.";}else navPending180=true;};
    c.FrameNavigationStarting+=(s,e)=>{if(!IsLive(generation,active))return;Uri u;if(e.Uri!="about:blank"&&(!SafeUrl(e.Uri,out u)||!IsExternal180(e.Uri)))e.Cancel=true;};
    c.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
    c.DownloadStarting+=(s,e)=>{e.Cancel=true;if(IsLive(generation,active))status.Text="다운로드는 기본 브라우저에서 진행하세요.";};
    c.NewWindowRequested+=(s,e)=>{e.Handled=true;if(!IsLive(generation,active))return;Uri u;if(!e.IsUserInitiated||!SafeUrl(e.Uri,out u)){status.Text="자동 팝업을 차단했습니다. 필요한 링크를 직접 선택하세요.";return;}try{if(NewWindowRequested!=null)NewWindowRequested(u.AbsoluteUri);else status.Text="새 창을 열 수 없습니다. 주소를 복사해 기본 브라우저에서 여세요.";}catch(Exception ex){FailBrowser("EXTERNAL_WEB_NEW_WINDOW",ex);}};
    c.SourceChanged+=(s,e)=>{if(!IsLive(generation,active))return;currentUrl=c.Source;if(CheckMute180!=null)ApplyMute180(CheckMute180(Site180));if(!address.Focused)address.Text=currentUrl;};
    c.DocumentTitleChanged+=(s,e)=>{if(IsLive(generation,active)&&TitleChanged!=null)TitleChanged(c.DocumentTitle);};
    c.NavigationCompleted+=(s,e)=>{if(!IsLive(generation,active))return;navPending180=false;status.Text=e.IsSuccess?"외부 웹 보기 · 업무 화면과 분리됨":"내부에서 열지 못했습니다. 기본 브라우저로 열 수 있습니다. ("+e.WebErrorStatus+")";};
    c.ProcessFailed+=(s,e)=>{if(!IsLive(generation,active))return;browserFailed=true;initialized=false;status.Text="웹 보기 연결이 종료됐습니다. ⋯에서 다시 연결하거나 기본 브라우저로 여세요.";Program.Record("EXTERNAL_WEB_PROCESS_FAILED");};
    browserFailed=false;if(!String.IsNullOrEmpty(currentUrl))Navigate(currentUrl);else{if(home180==null)Start180();}
   }catch(Exception ex){if(!IsLive(generation,active))return;initialized=false;browserFailed=true;status.Text="웹 보기를 준비하지 못했습니다. ⋯에서 다시 연결할 수 있습니다.";Program.Record("EXTERNAL_WEB_INIT",ex);}
  }
  public void Navigate(string url){
   if(disposed||IsDisposed||Disposing)return;Uri uri;if(!SafeUrl(url,out uri)||!IsExternal180(url)){status.Text="http 또는 https 주소를 입력하세요.";return;}
   if(home180!=null){home180.Dispose();home180=null;}browser.Visible=true;
   currentUrl=uri.AbsoluteUri;address.Text=currentUrl;
   if(browserFailed){RetryInitialize();return;}BrowserNavigate();
  }
  void BrowserNavigate(){try{if(!disposed&&!browser.IsDisposed&&browser.CoreWebView2!=null)browser.CoreWebView2.Navigate(currentUrl);}catch(Exception ex){FailBrowser("EXTERNAL_WEB_NAVIGATE",ex);}}
  protected override void Dispose(bool disposing){if(disposed){base.Dispose(disposing);return;}disposed=true;loadGeneration++;if(disposing){sleepy180.Stop();sleepy180.Dispose();MuteSite180=null;CheckMute180=null;Split180=null;ToggleQuick180=null;OpenModeChanged=null;NewWindowRequested=null;CollapseRequested=null;MoveToTab=null;CloseRequested=null;TitleChanged=null;try{browser.Dispose();}catch(Exception ex){Program.Record("EXTERNAL_WEB_DISPOSE",ex);}}base.Dispose(disposing);}

 }
 public sealed partial class UnifiedWindow {
  WorkspaceTabs r10Tabs; SplitContainer r10Split;Panel r10Side;int r10OpenMode;SoftButton r10OpenButton;string r10Profile;
  readonly Dictionary<WorkspacePage,WorkspaceWebPane> launch180=new Dictionary<WorkspacePage,WorkspaceWebPane>();
  readonly List<string> recently180=new List<string>();
  readonly HashSet<string> silenced180=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
  string R10Settings {get{return Path.Combine(Storage.Dir,"web-view-r10-"+UnifiedCore.ProfileKey(origin,identity)+".txt");}}
  string Scope180{get{return UnifiedCore.ProfileKey(origin,identity);}}
  internal Func<string> QuickBridge180;
  bool protect180,resize180,showQuick180;
  WorkspacePage beside180;
  WebView2 sideQuick180;
  int quickPercent180=68,boardPercent180=54;
  internal bool CanOpen180{get{return !protect180&&r10Tabs!=null&&r10Split!=null&&!r10Tabs.IsDisposed&&!r10Split.IsDisposed&&!shutdown&&!IsDisposed&&!Disposing;}}
  internal void Duck180(string kind){
   foreach(var pane in launch180.Values.ToArray())pane.Reduce180();
   SideScript180("window.dispatchEvent(new CustomEvent('rf180:notice',{detail:'"+kind+"'}));");
  }
  internal void ProtectWeb180(bool yes){
   if(r10Tabs==null||r10Tabs.IsDisposed||r10Split==null||r10Split.IsDisposed)return;
   protect180=yes;
   if(yes){ReturnSplit180();r10Tabs.SelectedIndex=0;r10Split.Panel2Collapsed=true;}
   r10Tabs.Locked180=yes;r10Tabs.SetHeaderCollapsed(headerCollapsed);
   if(r10OpenButton!=null)r10OpenButton.Enabled=!yes;
   SideScript180("window.rf180Lock?.("+(yes?"true":"false")+")");
  }
  async void SideScript180(string script){
   var side=sideQuick180;
   if(side==null||side.IsDisposed)return;
   try{if(side.CoreWebView2!=null&&side.Source!=null&&UnifiedCore.SameOrigin(origin,side.Source.AbsoluteUri))await side.CoreWebView2.ExecuteScriptAsync(script);}
   catch(Exception ex){if(!shutdown)Program.Record("WEB180_SIDE_SYNC",ex);}
  }
  internal void WebPrivacy180(bool privacy){
   // This panel mirrors the user's own quick window. Reload the host state on privacy changes.
   if(sideQuick180==null)return;
   var view=sideQuick180;sideQuick180=null;
   if(!view.IsDisposed)view.Dispose();
   if(CanOpen180&&showQuick180&&r10Tabs.SelectedIndex>0)ShowQuick180();
  }
  int ReadRatio180(string kind,int fallback){int n;return Int32.TryParse(Desktop180.Read(Scope180,kind),out n)&&n>=15&&n<=85?n:fallback;}
  void PrepareR10Workspace(){
   r10Profile=Path.Combine(Storage.Dir,"ExternalWebProfiles",Scope180);
   protect180=false;showQuick180=Desktop180.Read(Scope180,"webside")!="off";
   quickPercent180=ReadRatio180("webQuick",68);boardPercent180=ReadRatio180("webBoard",54);
   r10Tabs=new WorkspaceTabs();var work=new WorkspacePage("병원 업무");web.Parent=work;r10Tabs.AddPage(work);
   r10Side=new Panel{Dock=DockStyle.Fill};r10Split=new SplitContainer{Dock=DockStyle.Fill,FixedPanel=FixedPanel.Panel2,Panel2Collapsed=true,SplitterWidth=6,BackColor=Theme.Border};r10Split.Panel1.Controls.Add(r10Tabs);r10Split.Panel2.Controls.Add(r10Side);content.Controls.Add(r10Split);
   r10Tabs.NewRequested+=()=>OpenR10Link("",true);
   r10Tabs.PageChanged+=()=>{UpdateHeader142Title();UpdateSplit180();};
   r10Tabs.SwitchLayout+=ToggleQuick180;
   r10Tabs.SplitBeds+=()=>Split180(r10Tabs.SelectedTab);
   r10Tabs.ReopenRequested+=RestoreTab180;
   r10Split.SizeChanged+=(s,e)=>{if(CanOpen180)UpdateSplit180();};
   r10Split.SplitterMoving+=(s,e)=>{
    if(!CanOpen180||r10Split.Panel2Collapsed||!Room180)return;
    int min=(int)Math.Ceiling(340*DeviceDpi/96.0);
    e.SplitX=Math.Max(min,Math.Min(r10Split.ClientSize.Width-r10Split.SplitterWidth-min,e.SplitX));
   };
   r10Split.SplitterMoved+=(s,e)=>{
    if(!CanOpen180||resize180||r10Split.Panel2Collapsed||r10Split.Width<1)return;
    int n=100*r10Split.SplitterDistance/r10Split.ClientSize.Width;
    if(n<15||n>85)return;
    if(beside180!=null)boardPercent180=n;else quickPercent180=n;
    Desktop180.Write(Scope180,beside180==null?"webQuick":"webBoard",n.ToString());
   };
   LoadHeader142();
   r10OpenMode=0;try{int n;if(File.Exists(R10Settings)&&Int32.TryParse(File.ReadAllText(R10Settings),out n)&&n>=0&&n<3)r10OpenMode=n;}catch(IOException ex){Program.Record("WEB180_SETTINGS",ex);}
   if(r10OpenButton==null){
    r10OpenButton=new SoftButton{Text="업무 웹",Width=86,Height=32};Theme.Button(r10OpenButton);r10OpenButton.CompactChrome=true;r10OpenButton.Height=32;r10OpenButton.Margin=new Padding(2);r10OpenButton.AccessibleName="새 웹 보기 열기";commands.Controls.Add(r10OpenButton);
    r10OpenButton.Click+=(s,e)=>{
     if(!CanOpen180)return;
     if(launch180.Count==0){OpenR10Link("",true);return;}
     var menu=new DeferredContextMenu();
     menu.Items.Add("새 탭 열기",null,(x,y)=>OpenR10Link("",true));
     menu.Items.Add("열린 탭  "+launch180.Count,null,(x,y)=>{if(CanOpen180)r10Tabs.ShowPageMenu(r10OpenButton);});
     menu.Items.Add("닫은 탭 다시 열기",null,(x,y)=>RestoreTab180()).Enabled=recently180.Count>0;
     menu.Show(r10OpenButton,new Point(0,r10OpenButton.Height));
    };
   }
   r10OpenButton.Enabled=true;
  }
  void SetR10OpenMode(int mode){if(mode<0||mode>2)return;try{File.WriteAllText(R10Settings,mode.ToString());r10OpenMode=mode;}catch{connectionLabel.Text="링크 열기 설정을 저장하지 못했습니다.";}}
  void ToggleQuick180(){
   if(!CanOpen180)return;
   showQuick180=!showQuick180;
   Desktop180.Write(Scope180,"webside",showQuick180?"on":"off");UpdateSplit180();
  }
  void ClearR10Workspace(){
   var old=r10Split;r10Split=null;r10Tabs=null;r10Side=null;beside180=null;sideQuick180=null;
   launch180.Clear();recently180.Clear();silenced180.Clear();
   if(old!=null)old.Dispose();
  }
  void RestoreTab180(){
   if(!CanOpen180)return;
   if(recently180.Count==0){connectionLabel.Text="이 계정에서 최근에 닫은 웹 탭이 없습니다.";return;}
   int last=recently180.Count-1;string url=recently180[last];recently180.RemoveAt(last);OpenInternal180(url,false,true);
  }
  bool Room180{get{return r10Split.ClientSize.Width>=Math.Ceiling(756*DeviceDpi/96.0);}}
  void FitSplit180(bool beds){
   int total=r10Split.ClientSize.Width;
   if(!Room180)return;
   int min=(int)Math.Ceiling(340*DeviceDpi/96.0);
   int desired=total*(beds?boardPercent180:quickPercent180)/100;
   int fitted=Math.Max(min,Math.Min(total-min-r10Split.SplitterWidth,desired));
   r10Split.Panel2Collapsed=false;
   if(r10Split.SplitterDistance!=fitted)r10Split.SplitterDistance=fitted;
  }
  void ReturnSplit180(){
   if(beside180==null)return;
   var page=beside180;beside180=null;
   WorkspaceWebPane p;
   if(!page.IsDisposed&&launch180.TryGetValue(page,out p)&&!p.IsDisposed)page.Controls.Add(p);
  }
  void Split180(WorkspacePage page){
   if(!CanOpen180||!launch180.ContainsKey(page))return;
   if(!Room180){connectionLabel.Text="창 너비를 756px 이상으로 늘리면 베드와 웹을 함께 볼 수 있습니다.";return;}
   ReturnSplit180();beside180=page;
   if(sideQuick180!=null)sideQuick180.Visible=false;
   r10Side.Controls.Add(launch180[page]);
   launch180[page].BringToFront();
   r10Tabs.SelectedIndex=0;UpdateSplit180();
  }
  void UpdateSplit180(){
   if(!CanOpen180||resize180)return;
   resize180=true;
   try{
    if(beside180!=null&&(!Room180||r10Tabs.SelectedIndex!=0)){
     var prior=beside180;ReturnSplit180();
     if(!Room180&&r10Tabs.SelectedIndex==0&&!prior.IsDisposed)r10Tabs.SelectedTab=prior;
    }
    bool side=beside180==null&&Room180&&showQuick180&&r10Tabs.SelectedIndex>0&&QuickBridge180!=null;
    if(sideQuick180!=null&&!sideQuick180.IsDisposed)sideQuick180.Visible=side;
    if(beside180!=null)FitSplit180(true);
    else if(side){FitSplit180(false);ShowQuick180();}
    else r10Split.Panel2Collapsed=true;
   }catch(Exception ex){Program.Record("WEB180_SPLIT_FIT",ex);}
   finally{resize180=false;}
  }
  async void ShowQuick180(){
   if(!CanOpen180||environment==null||QuickBridge180==null||sideQuick180!=null)return;
   string bridge=QuickBridge180();
   if(String.IsNullOrEmpty(bridge)){r10Split.Panel2Collapsed=true;return;}
   var host=sideQuick180=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=Theme.WorkspacePaper};
   int instance=epoch;
   Func<bool> current=()=>!shutdown&&!IsDisposed&&instance==epoch&&sideQuick180==host&&!host.IsDisposed;
   try{
    r10Side.Controls.Add(host);
    await host.EnsureCoreWebView2Async(environment);if(!current())return;
    var core=host.CoreWebView2;
    core.Settings.AreDevToolsEnabled=false;core.Settings.IsStatusBarEnabled=false;core.Settings.IsPasswordAutosaveEnabled=false;core.Settings.IsGeneralAutofillEnabled=false;
    const string path="/fix67/index.html?view=quick&embedded=1";
    core.NavigationStarting+=(s,e)=>{if(!current()||!UnifiedCore.SameOrigin(origin,e.Uri)||new Uri(e.Uri).PathAndQuery!=path)e.Cancel=true;};
    core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
    core.NewWindowRequested+=(s,e)=>{e.Handled=true;if(current()&&CanOpen180&&e.IsUserInitiated&&WorkspaceWebPane.ExternalUrlAllowed(e.Uri)&&!UnifiedCore.SameOrigin(origin,e.Uri))OpenR10Link(e.Uri);};
    core.WebMessageReceived+=(s,e)=>{
     if(!current()||!UnifiedCore.SameOrigin(origin,e.Source)||new Uri(e.Source).PathAndQuery!=path)return;
     string key;
     try{key=e.TryGetWebMessageAsString();}catch(ArgumentException){return;}
     if(key==null)return;
     if(key.StartsWith("r180:",StringComparison.Ordinal)&&ModeCommand180!=null)ModeCommand180(key.Substring(5));
     else if(key=="chat-close")ToggleQuick180();
     else if(key=="quick-open-flow")SelectBoard180();
     else if(key=="quick-chat"&&Command!=null)Command("chat");
     else if(key=="chat-minimize")WindowState=FormWindowState.Minimized;
     else if(key=="chat-pin")TopMost=!TopMost;
    };
    core.NavigationCompleted+=(s,e)=>{if(current()&&protect180)SideScript180("window.rf180Lock?.(true)");};
    await core.AddScriptToExecuteOnDocumentCreatedAsync(bridge+"Object.assign(window.__REFOUM_UNIFIED_CONTEXT__,{mode180:'signal',embedded180:true});");
    if(current())host.Source=new Uri(origin,path);
   }catch(Exception ex){
    if(current()){sideQuick180=null;host.Dispose();if(r10Split!=null&&beside180==null)r10Split.Panel2Collapsed=true;showQuick180=false;connectionLabel.Text="간편업무를 열지 못했습니다. 간편업무 버튼으로 다시 시도해 주세요.";}
    Program.Record("WEB180_QUICK",ex);
   }
  }
  void OpenR10Link(string url,bool blank=false){OpenInternal180(url,blank,false);}
  void OpenInternal180(string url,bool blank,bool force){
   if(!CanOpen180)return;
   if(!blank&&(!WorkspaceWebPane.ExternalUrlAllowed(url)||UnifiedCore.SameOrigin(origin,url))){connectionLabel.Text="내부 업무 주소나 민감한 주소는 외부 웹 탭에서 열 수 없습니다.";return;}
   if(!force&&!blank&&r10OpenMode==2){WorkspaceWebPane.OpenExternal(url);return;}
   if(launch180.Count>=20){connectionLabel.Text="열린 탭이 20개입니다. 사용하지 않는 탭을 먼저 닫으세요.";return;}
   var tabs=r10Tabs;int generation=epoch;
   var pane=new WorkspaceWebPane(blank?"":url,r10Profile){Business180=origin};
   var page=new WorkspacePage("업무 웹");bool closed=false;
   Func<bool> live=()=>!closed&&!shutdown&&!IsDisposed&&!Disposing&&generation==epoch&&r10Tabs==tabs&&!tabs.IsDisposed&&!pane.IsDisposed;
   Action close=()=>{
    if(!live())return;
    closed=true;
    if(WorkspaceWebPane.ExternalUrlAllowed(pane.Url180)&&!UnifiedCore.SameOrigin(origin,pane.Url180)){
     recently180.Add(pane.Url180);if(recently180.Count>8)recently180.RemoveAt(0);
    }
    if(beside180==page)ReturnSplit180();
    launch180.Remove(page);tabs.RemovePage(page);page.Dispose();UpdateSplit180();
   };
   page.Tag=close;launch180[page]=pane;
   pane.OpenModeChanged+=mode=>{if(live())SetR10OpenMode(mode);};
   pane.NewWindowRequested+=link=>{if(live())OpenR10Link(link);};
   pane.CloseRequested+=close;
   pane.MoveToTab+=()=>{if(!live())return;ReturnSplit180();tabs.SelectedTab=page;};
   pane.CollapseRequested+=()=>{if(!live())return;ReturnSplit180();tabs.SelectedIndex=0;};
   pane.Split180+=()=>{if(live())Split180(page);};
   pane.ToggleQuick180+=()=>{if(!live())return;if(beside180==page){ReturnSplit180();showQuick180=true;tabs.SelectedTab=page;}else ToggleQuick180();};
   pane.TitleChanged+=caption=>{if(live())tabs.UpdateTitle(page,String.IsNullOrWhiteSpace(caption)?"업무 웹":caption);};
   pane.MuteSite180+=(site,mute)=>{
    if(!live()||site=="")return;
    if(mute)silenced180.Add(site);else silenced180.Remove(site);
    foreach(var p in launch180.Values.ToArray())if(p.Site180==site)p.ApplyMute180(mute);
   };
   pane.CheckMute180=site=>silenced180.Contains(site);
   page.Controls.Add(pane);tabs.AddPage(page);tabs.SelectedTab=page;
   if(!blank&&!force&&r10OpenMode==1&&Room180)Split180(page);
  }
 }
}
