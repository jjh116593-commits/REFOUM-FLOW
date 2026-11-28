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
  public event Action<int> OpenModeChanged;public event Action CollapseRequested;public event Action MoveToTab;public event Action CloseRequested;public event Action<string> TitleChanged;
  string currentUrl,profileDirectory;bool disposed,initialized,browserFailed;int loadGeneration;
  public static bool SafeUrl(string value,out Uri uri){return Uri.TryCreate(value,UriKind.Absolute,out uri)&&(uri.Scheme=="https"||uri.Scheme=="http")&&String.IsNullOrEmpty(uri.UserInfo);}
  public WorkspaceWebPane(string url,string profile){
   profileDirectory=profile;Dock=DockStyle.Fill;BackColor=Theme.Background;
   var bar=new Panel{Dock=DockStyle.Top,Height=44,Padding=new Padding(6),BackColor=Theme.Background};
   var left=new FlowLayoutPanel{Dock=DockStyle.Left,Width=100,WrapContents=false,Margin=new Padding(0)};
   var right=new FlowLayoutPanel{Dock=DockStyle.Right,Width=112,WrapContents=false,Margin=new Padding(0)};
   addressFrame.Dock=DockStyle.Fill;address.AccessibleName="인터넷 주소";
   bar.Controls.Add(addressFrame);bar.Controls.Add(right);bar.Controls.Add(left);
   Controls.Add(browser);Controls.Add(status);Controls.Add(bar);
   Add(left,"←","뒤로",()=>{if(browser.CoreWebView2!=null&&browser.CoreWebView2.CanGoBack)browser.CoreWebView2.GoBack();});
   Add(left,"→","앞으로",()=>{if(browser.CoreWebView2!=null&&browser.CoreWebView2.CanGoForward)browser.CoreWebView2.GoForward();});
   Add(left,"↻","새로고침",()=>{if(browser.CoreWebView2!=null)browser.CoreWebView2.Reload();});
   Add(right,"이동","주소로 이동",()=>Navigate(address.Text));
   Add(right,"⋯","웹 보기 메뉴",()=>{var menu=new DeferredContextMenu();
    menu.Items.Add("뒤로",null,(s,e)=>{if(browser.CoreWebView2!=null&&browser.CoreWebView2.CanGoBack)browser.CoreWebView2.GoBack();});menu.Items.Add("앞으로",null,(s,e)=>{if(browser.CoreWebView2!=null&&browser.CoreWebView2.CanGoForward)browser.CoreWebView2.GoForward();});
    menu.Items.Add("웹 보기 다시 연결",null,(s,e)=>RetryInitialize());
    menu.Items.Add("기본 브라우저로 열기",null,(s,e)=>OpenExternal(currentUrl));
    menu.Items.Add("탭으로 이동",null,(s,e)=>{if(MoveToTab!=null)MoveToTab();});
    menu.Items.Add("접고 업무로 돌아가기",null,(s,e)=>{if(CollapseRequested!=null)CollapseRequested();});
    menu.Items.Add(new ToolStripSeparator());
    string[] modes={"기본 열기: 새 내부 탭","기본 열기: 웹 사이드바","기본 열기: 기본 브라우저"};for(int i=0;i<modes.Length;i++){int mode=i;menu.Items.Add(modes[i],null,(s,e)=>{if(OpenModeChanged!=null)OpenModeChanged(mode);});}
    menu.Show(right,new Point(0,right.Height));});
   Add(right,"×","웹 보기 닫기",()=>{if(CloseRequested!=null)CloseRequested();});
   bar.Resize+=(s,e)=>{bool compact=bar.ClientSize.Width<480;left.Width=compact?34:100;left.Controls[0].Visible=!compact;left.Controls[1].Visible=!compact;};
   address.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;Navigate(address.Text);}};
   currentUrl=url;address.Text=url;Load+=(s,e)=>Initialize(profile);
  }
  static void Add(FlowLayoutPanel bar,string label,string hint,Action action){var b=new SoftButton{Text=label,Width=label=="이동"?42:30,Height=30,Margin=new Padding(1),AccessibleName=hint};Theme.Button(b);b.Height=30;b.Margin=new Padding(1);bar.Controls.Add(b);var tip=new ToolTip();tip.SetToolTip(b,hint);b.Disposed+=(s,e)=>tip.Dispose();b.Click+=(s,e)=>action();}
  public static void OpenExternal(string url){Uri uri;if(!SafeUrl(url,out uri))return;try{System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true});}catch(Exception ex){MessageBox.Show("기본 브라우저를 열지 못했습니다. "+ex.Message);}}
  bool IsLive(int generation,WebView2 active){return !disposed&&!IsDisposed&&!Disposing&&generation==loadGeneration&&active==browser&&!active.IsDisposed;}
  void RetryInitialize(){
   if(disposed||IsDisposed||Disposing)return;
   loadGeneration++;initialized=false;browserFailed=false;
   var old=browser;int index=Controls.GetChildIndex(old);Controls.Remove(old);
   browser=new WebView2{Dock=DockStyle.Fill};Controls.Add(browser);Controls.SetChildIndex(browser,index);old.Dispose();Initialize(profileDirectory);
  }
  async void Initialize(string profile){
   if(initialized||disposed||IsDisposed||Disposing)return;initialized=true;
   var active=browser;int generation=++loadGeneration;
   try{
    if(File.Exists(profile))throw new IOException("웹 보기 프로필 경로가 파일입니다. 기존 파일을 보존하고 프로필 위치를 확인하세요.");
    var env=await CoreWebView2Environment.CreateAsync(null,profile);if(!IsLive(generation,active))return;
    await active.EnsureCoreWebView2Async(env);if(!IsLive(generation,active))return;
    var c=active.CoreWebView2;c.Settings.AreHostObjectsAllowed=false;c.Settings.IsWebMessageEnabled=false;c.Settings.IsPasswordAutosaveEnabled=false;c.Settings.IsGeneralAutofillEnabled=false;
    c.NavigationStarting+=(s,e)=>{if(!IsLive(generation,active))return;Uri u;if(!SafeUrl(e.Uri,out u)){e.Cancel=true;status.Text="지원하지 않는 주소 형식입니다.";}};
    c.FrameNavigationStarting+=(s,e)=>{if(!IsLive(generation,active))return;Uri u;if(e.Uri!="about:blank"&&!SafeUrl(e.Uri,out u))e.Cancel=true;};
    c.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
    c.DownloadStarting+=(s,e)=>{e.Cancel=true;if(IsLive(generation,active))status.Text="다운로드는 기본 브라우저에서 진행하세요.";};
    c.NewWindowRequested+=(s,e)=>{e.Handled=true;if(!IsLive(generation,active))return;status.Text="새 창 요청: 브라우저 버튼으로 계속할 수 있습니다.";Uri u;if(e.IsUserInitiated&&SafeUrl(e.Uri,out u))Navigate(u.AbsoluteUri);};
    c.SourceChanged+=(s,e)=>{if(!IsLive(generation,active))return;currentUrl=c.Source;address.Text=currentUrl;};
    c.DocumentTitleChanged+=(s,e)=>{if(IsLive(generation,active)&&TitleChanged!=null)TitleChanged(c.DocumentTitle);};
    c.NavigationCompleted+=(s,e)=>{if(IsLive(generation,active))status.Text=e.IsSuccess?"외부 웹 보기 · 업무 화면과 분리됨":"내부에서 열지 못했습니다. 기본 브라우저로 열 수 있습니다. ("+e.WebErrorStatus+")";};
    c.ProcessFailed+=(s,e)=>{if(!IsLive(generation,active))return;browserFailed=true;initialized=false;status.Text="웹 보기 연결이 종료됐습니다. ⋯에서 다시 연결하거나 기본 브라우저로 여세요.";Program.Record("EXTERNAL_WEB_PROCESS_FAILED");};
    browserFailed=false;if(!String.IsNullOrEmpty(currentUrl))Navigate(currentUrl);else{status.Text="인터넷 주소를 입력하세요.";address.Focus();}
   }catch(Exception ex){if(!IsLive(generation,active))return;initialized=false;browserFailed=true;status.Text="웹 보기를 준비하지 못했습니다. ⋯에서 다시 연결할 수 있습니다.";Program.Record("EXTERNAL_WEB_INIT",ex);}
  }
  public void Navigate(string url){
   if(disposed||IsDisposed||Disposing)return;Uri uri;if(!SafeUrl(url,out uri)){status.Text="http 또는 https 주소를 입력하세요.";return;}
   currentUrl=uri.AbsoluteUri;address.Text=currentUrl;
   if(browserFailed){RetryInitialize();return;}if(browser.CoreWebView2!=null)browser.CoreWebView2.Navigate(currentUrl);
  }
  protected override void Dispose(bool disposing){disposed=true;loadGeneration++;if(disposing)browser.Dispose();base.Dispose(disposing);}

 }
 public sealed partial class UnifiedWindow {
  WorkspaceTabs r10Tabs;SplitContainer r10Split;Panel r10Side;int r10OpenMode;SoftButton r10OpenButton;string r10Profile;Action r10RetainSidebar;
  string R10Settings {get{return Path.Combine(Storage.Dir,"web-view-r10-"+UnifiedCore.ProfileKey(origin,identity)+".txt");}}
  void PrepareR10Workspace(){
   r10Profile=Path.Combine(Storage.Dir,"ExternalWebProfiles",UnifiedCore.ProfileKey(origin,identity));
   r10Tabs=new WorkspaceTabs();var work=new WorkspacePage("업무");web.Parent=work;r10Tabs.AddPage(work);
   r10Side=new Panel{Dock=DockStyle.Fill};r10Split=new SplitContainer{Dock=DockStyle.Fill,FixedPanel=FixedPanel.Panel2,Panel2Collapsed=true};r10Split.Panel1.Controls.Add(r10Tabs);r10Split.Panel2.Controls.Add(r10Side);content.Controls.Add(r10Split);
   r10Tabs.NewRequested+=()=>OpenR10Link("",true);
   r10OpenMode=0;try{int n;if(File.Exists(R10Settings)&&Int32.TryParse(File.ReadAllText(R10Settings),out n)&&n>=0&&n<3)r10OpenMode=n;}catch{}
   if(r10OpenButton==null){r10OpenButton=new SoftButton{Text="웹 보기",Width=96,Height=40};Theme.Button(r10OpenButton);commands.Controls.Add(r10OpenButton);r10OpenButton.Click+=(s,e)=>OpenR10Link("",true);}
  }
  void SetR10OpenMode(int mode){if(mode<0||mode>2)return;try{File.WriteAllText(R10Settings,mode.ToString());r10OpenMode=mode;}catch{connectionLabel.Text="링크 열기 설정을 저장하지 못했습니다.";}}

  void ClearR10Workspace(){if(r10Split!=null){r10Split.Dispose();r10Split=null;}r10Tabs=null;r10Side=null;r10RetainSidebar=null;}
  void OpenR10Link(string url,bool blank=false){
   Uri uri;if(!blank&&!WorkspaceWebPane.SafeUrl(url,out uri)){connectionLabel.Text="http 또는 https 인터넷 주소를 입력하세요.";return;}
   if(r10Tabs==null||r10Tabs.IsDisposed)return;
   if(!blank&&r10OpenMode==2){WorkspaceWebPane.OpenExternal(url);return;}
   var pane=new WorkspaceWebPane(blank?"":url,r10Profile);WorkspacePage page=null;
   Action close=()=>{if(page!=null){r10Tabs.RemovePage(page);page.Dispose();}else{r10Side.Controls.Remove(pane);pane.Dispose();r10Split.Panel2Collapsed=true;}};
   Action tab=()=>{if(pane.IsDisposed)return;if(page!=null){r10Tabs.SelectedTab=page;return;}pane.Parent=null;page=new WorkspacePage("웹 보기");page.Controls.Add(pane);page.Tag=close;r10Tabs.AddPage(page);r10Tabs.SelectedTab=page;r10Split.Panel2Collapsed=true;};
   pane.OpenModeChanged+=SetR10OpenMode;pane.CloseRequested+=close;pane.MoveToTab+=tab;pane.CollapseRequested+=()=>{tab();r10Tabs.SelectedIndex=0;};pane.TitleChanged+=title=>{if(page!=null)r10Tabs.UpdateTitle(page,String.IsNullOrEmpty(title)?"웹 보기":title);};
   if(!blank&&r10OpenMode==1&&r10Split.ClientSize.Width>=700){if(r10RetainSidebar!=null)r10RetainSidebar();r10RetainSidebar=tab;r10Side.Controls.Add(pane);r10Split.Panel2Collapsed=false;int total=r10Split.ClientSize.Width;if(total>600)r10Split.SplitterDistance=Math.Max(300,total-Math.Min(460,total/2));}else tab();
  }
 }
}
