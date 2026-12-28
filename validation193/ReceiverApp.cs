using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Media;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("REFOUM FLOW Unified")]
[assembly: AssemblyInformationalVersion("1.9.192")]
[assembly: AssemblyVersion("0.1.2.0")]
[assembly: AssemblyFileVersion("1.9.192.0")]
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8",FrameworkDisplayName=".NET Framework 4.8")]
namespace RefoumReceiver {
 public sealed class Options {
  public string RadiologyStatus="available";public bool DockExpanded=true,DockCallOnly=false,DockPresetsExpanded=true;public int DockView=0,DockDetail=-1;public bool LargePopup=true,SmallNotifications=false,DockTopMost=true;public int DockX=-1,DockY=-1,DockWidth=440,DockHeight=520;
  public int Fix67QuickX,Fix67QuickY,Fix67QuickWidth=380,Fix67QuickHeight=240;public bool Fix67QuickPlaced;
  public Dictionary<string,int[]> QuickDisplays=new Dictionary<string,int[]>();
  public int StaffChatX,StaffChatY,StaffChatWidth=440,StaffChatHeight=480;public bool StaffChatPlaced;public bool? StaffChatTopMost;
  public int DockOverview=-1,DockDensityMode=1,DockOverviewHeight,DockSplitPercent=44,DockNarrowTab=1;
  public DockDisplaySettings DockDisplay;
  public Dictionary<string,string> DockClickByUser=new Dictionary<string,string>();
  public bool DockHasPlacement,DockBedSidebar;
  public string CallPreset="call";public int TonePercent=55,SpeechPercent=100;
  public int PopupMessagePoints=22;
  public Dictionary<string,PopupView144> PopupViews144=new Dictionary<string,PopupView144>();
  public bool SimpleFinishDisplay=false;
  public CallPhrase PatientPrimary;
  public List<CallPhrase> PatientPhrases=new List<CallPhrase>();
  public string PatientTarget="";
  public string PatientTemplate="{name}님 물리치료 대기 중입니다.";
  public bool HasPlacement=false,PopupToolsExpanded=false;public string Monitor="",AudioDevice="";public int PopupX=-1,PopupY=-1,PopupHeight=0,PopupCompactHeight=0;public Dictionary<string,List<QuickCall>> Profiles=new Dictionary<string,List<QuickCall>>();
  public List<QuickCall> QuickCalls=new List<QuickCall>();
  public string Server="",User="",Station="therapy",Position="center";
  public Dictionary<string,bool> EndByStation=new Dictionary<string,bool>();
  public string Device=Guid.NewGuid().ToString();
  public bool TreatmentConfigured=false,TreatmentEnabled=true,EndSound=true,EndVoice=false,EndRepeat=true;public int EndVolume=100;public int ManualVolume=-1;public string ManualKeywords="";public string CallFile="",GeneralFile="",ManualFile="";public string CallFileName="",GeneralFileName="",ManualFileName="";
  public int Width=700,Volume=100;public bool Sound=true,Voice=true,Privacy=false,Remember=true,AutoStart=false;
 }
 public sealed class SavedCredential {public string Server,User,Password;}
 public sealed class SavedCookie {public string Name,Value;public long Expires;}
 public sealed class SavedSession {public string Server;public List<SavedCookie> Cookies=new List<SavedCookie>();}
 public static class Storage {
  public static readonly string Dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"REFOUM-Flow-Integrated","UserData");
  static string PathOf(string name){Directory.CreateDirectory(Dir);return Path.Combine(Dir,name);}
  public static Options Load(){Options value;try{value=new JavaScriptSerializer().Deserialize<Options>(File.ReadAllText(PathOf("settings.json")))??new Options();}catch{value=new Options();}try{string app=Path.GetDirectoryName(Application.ExecutablePath),role=Path.Combine(app,"role.txt"),profile=Path.Combine(Directory.GetParent(Dir).FullName,"OneClick","server-profile.json");if(File.Exists(role)&&File.ReadAllText(role).Trim()=="server"&&File.Exists(profile)){var saved=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(profile));string origin=Protocol.Str(saved,"origin");if(!String.IsNullOrEmpty(origin))value.Server=origin;}}catch{}return value;}
  public static void Save(Options o){string path=PathOf("settings.json"),tmp=path+".tmp";File.WriteAllText(tmp,new JavaScriptSerializer().Serialize(o),Encoding.UTF8);if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);}
  public static void Forget(){foreach(string name in new[]{"session.bin","credentials.bin"}){string p=PathOf(name);if(File.Exists(p))File.Delete(p);}}
  public static void SaveCredential(string server,string user,string password){var value=new SavedCredential{Server=server,User=user,Password=password};byte[] plain=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(value));try{byte[] encrypted=ProtectedData.Protect(plain,null,DataProtectionScope.CurrentUser);string dest=PathOf("credentials.bin"),tmp=dest+".tmp";File.WriteAllBytes(tmp,encrypted);if(File.Exists(dest))File.Replace(tmp,dest,null);else File.Move(tmp,dest);}finally{Array.Clear(plain,0,plain.Length);value.Password=null;}}
  public static string ReadCredential(string server,string user){try{byte[] plain=ProtectedData.Unprotect(File.ReadAllBytes(PathOf("credentials.bin")),null,DataProtectionScope.CurrentUser);try{var saved=new JavaScriptSerializer().Deserialize<SavedCredential>(Encoding.UTF8.GetString(plain));return saved.Server==server&&saved.User==user?saved.Password:null;}finally{Array.Clear(plain,0,plain.Length);}}catch{return null;}}
  public static bool HasCredential(){return File.Exists(PathOf("credentials.bin"));}
  public static void SaveSession(ReceiverApi api){var s=new SavedSession{Server=api.Server.AbsoluteUri};foreach(Cookie c in api.Cookies.GetCookies(api.Server))if(c.Name=="pt_access"&&!c.Expired)s.Cookies.Add(new SavedCookie{Name=c.Name,Value=c.Value,Expires=(c.Expires==DateTime.MinValue?DateTime.UtcNow.AddHours(8):c.Expires.ToUniversalTime()).Ticks});byte[] bytes=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(s));File.WriteAllBytes(PathOf("session.bin"),ProtectedData.Protect(bytes,null,DataProtectionScope.CurrentUser));Array.Clear(bytes,0,bytes.Length);}
  public static bool Restore(ReceiverApi api){try{byte[] clear=ProtectedData.Unprotect(File.ReadAllBytes(PathOf("session.bin")),null,DataProtectionScope.CurrentUser);SavedSession s;try{s=new JavaScriptSerializer().Deserialize<SavedSession>(Encoding.UTF8.GetString(clear));}finally{Array.Clear(clear,0,clear.Length);}if(s.Server!=api.Server.AbsoluteUri)return false;foreach(var c in s.Cookies)if(c.Name=="pt_access"&&c.Expires>DateTime.UtcNow.Ticks)api.Cookies.Add(api.Server,new Cookie(c.Name,c.Value,"/"){Secure=api.Server.Scheme=="https",HttpOnly=true,Expires=new DateTime(c.Expires,DateTimeKind.Utc)});return api.Cookies.GetCookies(api.Server).Count>0;}catch{return false;}}
  public static void Startup(bool enabled){using(var key=Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")){if(enabled){string folder=Path.GetDirectoryName(Application.ExecutablePath),script=Path.Combine(folder,"START_ALL.ps1"),role=Path.Combine(folder,"role.txt");bool serverRole=File.Exists(role)&&File.ReadAllText(role).Trim()=="server"&&File.Exists(Path.Combine(Directory.GetParent(Storage.Dir).FullName,"OneClick","server-profile.json"));string command=serverRole&&File.Exists(script)?"\""+Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System),@"WindowsPowerShell\v1.0\powershell.exe")+"\" -NoProfile -STA -ExecutionPolicy Bypass -WindowStyle Hidden -File \""+script+"\" -Tray":"\""+Application.ExecutablePath+"\" --tray";key.SetValue("REFOUMReceiver",command);}else key.DeleteValue("REFOUMReceiver",false);}}
 }
 public sealed class SoftButton : Button {
  public bool CompactChrome;public string ChromeGlyph="";
  public string IconKey="";public bool ShowIconAndText,IconAboveText;public int BadgeCount=-1;
  bool pressed,hover;public bool Primary;
  public Color Accent { get; set; }
  public Color CustomInk { get; set; }
  public Color CustomEdge { get; set; }
  public bool FitLabel { get; set; }
  public bool WrapLabel { get; set; }
  public SoftButton(){SetStyle(ControlStyles.UserPaint|ControlStyles.AllPaintingInWmPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.ResizeRedraw,true);FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;UseVisualStyleBackColor=false;}
  protected override void OnMouseEnter(EventArgs e){hover=true;Invalidate();base.OnMouseEnter(e);}
  protected override void OnMouseLeave(EventArgs e){hover=false;pressed=false;Invalidate();base.OnMouseLeave(e);}
  protected override void OnMouseDown(MouseEventArgs e){pressed=true;Invalidate();base.OnMouseDown(e);}
  protected override void OnMouseUp(MouseEventArgs e){pressed=false;Invalidate();base.OnMouseUp(e);}
  protected override void OnKeyDown(KeyEventArgs e){if(e.KeyCode==Keys.Space)pressed=true;Invalidate();base.OnKeyDown(e);}
  protected override void OnKeyUp(KeyEventArgs e){pressed=false;Invalidate();base.OnKeyUp(e);}
  protected override void OnEnabledChanged(EventArgs e){pressed=false;Invalidate();base.OnEnabledChanged(e);}
  protected override void OnPaint(PaintEventArgs e){
   var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;g.Clear(Parent==null?Theme.Background:Parent.BackColor);
   float d=g.DpiX/96f;float inset=CompactChrome?2:5;var r=new RectangleF(inset*d,inset*d,Math.Max(1,Width-(inset*2+1)*d),Math.Max(1,Height-(inset*2+1)*d));
   bool active=pressed&&Enabled;
   bool colored=Enabled&&!SystemInformation.HighContrast&&!Accent.IsEmpty;
   Color fill=colored?Accent:Enabled&&Primary?Theme.Green:Theme.Background;
   if(hover&&Enabled)fill=colored?ControlPaint.Light(fill,0.14f):Primary?Theme.Green:Color.FromArgb(247,249,251);
   Color textColor=Enabled?(colored||Primary?Color.White:Theme.Ink):Color.FromArgb(113,125,127);
   if(Enabled&&!SystemInformation.HighContrast&&!CustomInk.IsEmpty)textColor=CustomInk;
   if(SystemInformation.HighContrast){
    fill=Enabled&&(Primary||active)?SystemColors.Highlight:SystemColors.Window;
    textColor=Enabled&&(Primary||active)?SystemColors.HighlightText:Enabled?SystemColors.WindowText:SystemColors.GrayText;
    CompactTheme.Surface(g,r,fill,textColor,10,false);
   }else if(CompactTheme.Applies(this)){
    if(!Enabled){fill=Theme.Background;textColor=CompactTheme.DisabledInk;}
    else if(!colored&&!Primary)fill=active?CompactTheme.Pressed:hover?CompactTheme.Hover:CompactTheme.Paper;
    else if(active)fill=ControlPaint.Dark(colored?Accent:Theme.Green,0.08f);
    CompactTheme.Surface(g,r,fill,active?CompactTheme.SelectionEdge:CustomEdge.IsEmpty?CompactTheme.Edge:CustomEdge,10,!active&&Enabled);
   }else Theme.Surface(g,r,fill,active,d);
   if(CompactChrome&&!SystemInformation.HighContrast){using(var edge=Theme.Round(r,10*d))using(var pen=new Pen(Primary?Color.FromArgb(110,158,149):Theme.Border,d))g.DrawPath(pen,edge);}
   var bounds=Rectangle.Round(r);bounds.Inflate(-(int)((CompactChrome?4:6)*d),0);if(active)bounds.Offset(1,1);
   if(CompactChrome&&!String.IsNullOrEmpty(ChromeGlyph))WorkspaceChrome.DrawGlyph(g,bounds,ChromeGlyph,textColor);
   else if(!String.IsNullOrEmpty(IconKey)&&!ShowIconAndText)CallIcons.Draw(g,bounds,IconKey,textColor);
   else {
    if(ShowIconAndText&&IconAboveText&&!String.IsNullOrEmpty(IconKey)&&bounds.Height>=22*d){int ih=Math.Max(9,(int)(bounds.Height*.50f));CallIcons.Draw(g,new Rectangle(bounds.X,bounds.Y,bounds.Width,ih),IconKey,textColor);bounds.Y+=ih;bounds.Height=Math.Max(1,bounds.Height-ih);}
    else if(ShowIconAndText&&!String.IsNullOrEmpty(IconKey)){int iconWidth=Math.Min(bounds.Width/3,(int)(22*d));CallIcons.Draw(g,new Rectangle(bounds.X,bounds.Y,iconWidth,bounds.Height),IconKey,textColor);bounds.X+=iconWidth;bounds.Width=Math.Max(1,bounds.Width-iconWidth);}
    var flags=TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.SingleLine|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix;
    if(WrapLabel)TextRenderer.DrawText(g,Text,Font,bounds,textColor,TextFormatFlags.WordBreak|TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPrefix);
    else if(FitLabel&&TextRenderer.MeasureText(g,Text,Font,System.Drawing.Size.Empty,flags).Width>bounds.Width){
     bool drawn=false;
     for(float size=Font.Size-.5f;size>=7f&&!drawn;size-=.5f){
      using(var smaller=new Font(Font.FontFamily,size,Font.Style)){
       if(TextRenderer.MeasureText(g,Text,smaller,System.Drawing.Size.Empty,flags).Width>bounds.Width)continue;
       TextRenderer.DrawText(g,Text,smaller,bounds,textColor,flags);drawn=true;
      }
     }
     if(!drawn)TextRenderer.DrawText(g,Text,Font,bounds,textColor,flags|TextFormatFlags.EndEllipsis);
    }else TextRenderer.DrawText(g,Text,Font,bounds,textColor,flags|TextFormatFlags.EndEllipsis);
   }
   if(Focused&&ShowFocusCues){bounds.Inflate(-3,-5);ControlPaint.DrawFocusRectangle(g,bounds,colored||Primary?Color.White:Theme.Green,fill);}
   if(BadgeCount>0){string count=BadgeCount>99?"99+":BadgeCount.ToString();int bh=Math.Max(12,(int)(13*d));int bw=Math.Max(bh,(int)((count.Length*5+5)*d));var badge=new Rectangle(Math.Max(0,Width-bw-1),1,bw,bh);using(var brush=new SolidBrush(SystemInformation.HighContrast?SystemColors.Highlight:Color.FromArgb(180,43,55)))using(var path=Theme.Round(badge,bh/2f))using(var font=new Font("Segoe UI",7f,FontStyle.Bold)){g.FillPath(brush,path);TextRenderer.DrawText(g,count,font,badge,SystemInformation.HighContrast?SystemColors.HighlightText:Color.White,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPadding|TextFormatFlags.SingleLine);}}
  }
 }
 public static class Theme {
  public static readonly Color Green=Color.FromArgb(35,100,86),Ink=Color.FromArgb(42,50,61),Background=Color.FromArgb(240,242,244),Border=Color.FromArgb(200,211,211);
  public static readonly Color Blue=Color.FromArgb(28,77,178), Indigo=Color.FromArgb(67,57,151), Slate=Color.FromArgb(51,75,111), Teal=Color.FromArgb(14,98,100);
  public static GraphicsPath Round(RectangleF r,float radius){var p=new GraphicsPath();float d=Math.Min(radius*2,Math.Min(r.Width,r.Height));p.AddArc(r.X,r.Y,d,d,180,90);p.AddArc(r.Right-d,r.Y,d,d,270,90);p.AddArc(r.Right-d,r.Bottom-d,d,d,0,90);p.AddArc(r.X,r.Bottom-d,d,d,90,90);p.CloseFigure();return p;}
  public static void Surface(Graphics g,RectangleF r,Color fill,bool inset,float scale){
   for(int i=3;i>=1;i--){var light=r;light.Offset((inset?i:-i)*scale,(inset?i:-i)*scale);var dark=r;dark.Offset((inset?-i:i)*scale,(inset?-i:i)*scale);using(var p=Round(light,10*scale))using(var brush=new SolidBrush(Color.FromArgb(65,255,255,255)))g.FillPath(brush,p);using(var p=Round(dark,10*scale))using(var brush=new SolidBrush(Color.FromArgb(25,83,103,106)))g.FillPath(brush,p);}
   using(var p=Round(r,14*scale)){using(var brush=new LinearGradientBrush(r,inset?Color.FromArgb(Math.Max(0,fill.R-5),Math.Max(0,fill.G-5),Math.Max(0,fill.B-5)):fill,fill,LinearGradientMode.ForwardDiagonal))g.FillPath(brush,p);using(var pen=new Pen(inset?Border:Color.FromArgb(245,249,250),scale))g.DrawPath(pen,p);}
   if(inset){var line=r;line.Inflate(-2*scale,-2*scale);using(var p=Round(line,8*scale))using(var pen=new Pen(Color.FromArgb(65,98,120,128),scale))g.DrawPath(pen,p);}

  }
  public static void Card(Control c){c.BackColor=Background;c.Paint+=(s,e)=>{e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;float d=e.Graphics.DpiX/96f;var area=new RectangleF(6*d,6*d,Math.Max(1,c.Width-13*d),Math.Max(1,c.Height-13*d));if(CompactTheme.Applies(c))CompactTheme.Surface(e.Graphics,area,CompactTheme.Paper,CompactTheme.Edge,13,true);else Surface(e.Graphics,area,Background,false,d);};c.Resize+=(s,e)=>c.Invalidate();}
  public static Color WorkspacePaper {get{return SystemInformation.HighContrast?SystemColors.Window:Color.FromArgb(248,250,251);}}
  public static Color WorkspaceWell {get{return SystemInformation.HighContrast?SystemColors.Window:Color.FromArgb(231,240,238);}}
  public static Color WorkspaceMuted {get{return SystemInformation.HighContrast?SystemColors.WindowText:Color.FromArgb(81,101,109);}}
  public static void WorkspaceCard(Control control,Color fill){
   control.BackColor=Background;
   control.Paint+=(s,e)=>{
    float d=e.Graphics.DpiX/96f;e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;
    var area=new RectangleF(4*d,4*d,Math.Max(1,control.Width-9*d),Math.Max(1,control.Height-9*d));
    if(CompactTheme.Applies(control))CompactTheme.Surface(e.Graphics,area,fill,CompactTheme.Edge,13,true);else Surface(e.Graphics,area,fill,false,d);
   };
   control.Resize+=(s,e)=>control.Invalidate();
  }
  public static PictureBox Logo(string resource,Size size){var box=new PictureBox{Size=size,SizeMode=PictureBoxSizeMode.Zoom,Margin=new Padding(4)};using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream(resource)){if(stream!=null)using(var image=Image.FromStream(stream))box.Image=new Bitmap(image);}return box;}
  public static void Button(Button b,bool primary=false){b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderColor=Border;b.FlatAppearance.BorderSize=0;b.BackColor=Background;b.ForeColor=primary?Color.White:Ink;var soft=b as SoftButton;if(soft!=null)soft.Primary=primary;if(b.Font.Style!=FontStyle.Bold)b.Font=new Font("Malgun Gothic",9,FontStyle.Regular);b.Cursor=Cursors.Hand;b.Margin=new Padding(4);b.Height=40;b.Invalidate();}
  public static FlowLayoutPanel Page(TabControl tabs,string title){var page=new TabPage(title){BackColor=Background,Padding=new Padding(8)};tabs.TabPages.Add(page);var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,AutoScroll=true,Padding=new Padding(8)};page.Controls.Add(panel);return panel;}
  public static void Tabs(TabControl tabs){tabs.SizeMode=TabSizeMode.Fixed;tabs.ItemSize=new Size(108,44);tabs.Font=new Font("Malgun Gothic",9,FontStyle.Regular);tabs.DrawMode=TabDrawMode.OwnerDrawFixed;tabs.DrawItem+=(s,e)=>{e.Graphics.SmoothingMode=SmoothingMode.AntiAlias;using(var b=new SolidBrush(Background))e.Graphics.FillRectangle(b,e.Bounds);var r=e.Bounds;r.Inflate(-4,-3);bool selected=e.Index==tabs.SelectedIndex;Surface(e.Graphics,r,selected?Color.FromArgb(224,233,230):Background,selected,e.Graphics.DpiX/96f);TextRenderer.DrawText(e.Graphics,tabs.TabPages[e.Index].Text,tabs.Font,r,selected?Green:Ink,TextFormatFlags.HorizontalCenter|TextFormatFlags.VerticalCenter);if(selected&&tabs.Focused)ControlPaint.DrawFocusRectangle(e.Graphics,r);};}
  public static void Heading(FlowLayoutPanel root,string title,string description){root.Controls.Add(new Label{Text=title,AutoSize=true,ForeColor=Green,Font=new Font("Malgun Gothic",11,FontStyle.Bold),Margin=new Padding(4,10,4,5)});root.Controls.Add(new Label{Text=description,Size=new Size(620,44),ForeColor=Color.FromArgb(77,96,102),Margin=new Padding(4,0,4,10)});}
 }
 public sealed class Bell : IDisposable {
  public string CallPreset="call";public int TonePercent=55,SpeechPercent=100;
  readonly System.Collections.Concurrent.ConcurrentDictionary<string,byte> cancelledKeys=new System.Collections.Concurrent.ConcurrentDictionary<string,byte>();public void Cancel(string key){cancelledKeys.TryAdd(key,0);}
  public string Device="";int epoch;readonly object gate=new object();System.Threading.Tasks.Task tail=System.Threading.Tasks.Task.FromResult(0);readonly HashSet<string> queued=new HashSet<string>();object speech;Type speechType;
  public Bell(){try{var assembly=Assembly.Load("System.Speech, Version=4.0.0.0, Culture=neutral, PublicKeyToken=31bf3856ad364e35");speechType=assembly.GetType("System.Speech.Synthesis.SpeechSynthesizer");speech=Activator.CreateInstance(speechType);var voices=(System.Collections.IEnumerable)speechType.GetMethod("GetInstalledVoices",Type.EmptyTypes).Invoke(speech,null);string selected=null;foreach(var v in voices){object info=v.GetType().GetProperty("VoiceInfo").GetValue(v,null);var culture=(System.Globalization.CultureInfo)info.GetType().GetProperty("Culture").GetValue(info,null);if(culture.TwoLetterISOLanguageName=="ko"){selected=(string)info.GetType().GetProperty("Name").GetValue(info,null);break;}}if(selected==null)throw new Exception();speechType.GetMethod("SelectVoice").Invoke(speech,new object[]{selected});}catch{if(speech is IDisposable)((IDisposable)speech).Dispose();speech=null;}}
  public bool HasVoice {get{return speech!=null;}}
  void CancelVoice(){if(speech!=null)try{speechType.GetMethod("SpeakAsyncCancelAll").Invoke(speech,null);}catch{}}
  public void Stop(){Interlocked.Increment(ref epoch);CancelVoice();}
  static void Notify(Action<bool> callback,bool submitted){
   if(callback!=null)try{callback(submitted);}catch(Exception ex){Program.Record("AUDIO_CALLBACK_FAILED",ex);}
  }
  public void Play(string text,int volume,bool voice,Action<bool> done=null,string pattern="call",string custom="",string key=""){
   if(key.Length==0)key="preview:"+Guid.NewGuid().ToString();
   int ticket=Volatile.Read(ref epoch),tone=TonePercent,speechPercent=SpeechPercent;
   string device=Device,preset=CallPreset;
   lock(gate){
    if(volume>0&&queued.Count<200&&queued.Add(key)){
     tail=tail.ContinueWith(prior=>{
      bool reported=false;
      Func<bool> cancelled=()=>ticket!=Volatile.Read(ref epoch)||cancelledKeys.ContainsKey(key);
      Action submitted=()=>{if(!reported){reported=true;Notify(done,true);}};
      try{
       if(cancelled())return;
       int speechVolume=volume*speechPercent/100;
       bool speak=voice&&speech!=null&&speechVolume>0&&!String.IsNullOrWhiteSpace(text);
       bool spokenCall=pattern=="call"&&speak;
       int toneVolume=volume*tone/100;
       if(spokenCall)toneVolume=(int)Math.Round(toneVolume*0.45);
       if(pattern!="speech-only"&&toneVolume>0)try{
        AudioOutput.Play(Wave(toneVolume,pattern=="call"?preset:pattern,custom),device,cancelled,-1,submitted);
       }catch(Exception ex){Program.Record("AUDIO_FAILED",ex);}
       if(speak&&!cancelled())try{
        using(var stream=new MemoryStream()){
         speechType.GetProperty("Volume").SetValue(speech,spokenCall?100:speechVolume,null);
         speechType.GetMethod("SetOutputToWaveStream",new[]{typeof(Stream)}).Invoke(speech,new object[]{stream});
         try{speechType.GetMethod("Speak",new[]{typeof(string)}).Invoke(speech,new object[]{text});}
         finally{speechType.GetMethod("SetOutputToNull",Type.EmptyTypes).Invoke(speech,null);}
         if(!cancelled())AudioOutput.Play(stream.ToArray(),device,cancelled,spokenCall?speechVolume:-1,submitted);
        }
       }catch(Exception ex){Program.Record("AUDIO_FAILED",ex);}
      }finally{
       lock(gate){queued.Remove(key);}
       if(!reported)Notify(done,false);
      }
     },System.Threading.Tasks.TaskScheduler.Default);
     return;
    }
   }
   Notify(done,false);
  }
  static byte[] Wave(int volume,string pattern,string custom){
   if(!String.IsNullOrEmpty(custom))try{return CustomSound.Scale(CustomSound.Read(custom),volume);}catch(Exception ex){Program.Record("CUSTOM_SOUND_FALLBACK",ex);}
   if(pattern!="manual"&&pattern!="general"&&pattern!="call-soft"&&pattern!="call-ding")pattern="call";
   using(var resource=Assembly.GetExecutingAssembly().GetManifestResourceStream("sound-"+pattern+".wav")){if(resource==null)throw new InvalidDataException("알림음 리소스가 없습니다.");using(var output=new MemoryStream()){resource.CopyTo(output);return CustomSound.Scale(output.ToArray(),volume);}}
  }
  public void Dispose(){Stop();/* Speech object is kept until process exit while queued callbacks drain. */}
 }
 public sealed partial class MainWindow : BrandWindow {
  StaffChatWindow liveChat;
  int staffNoteUnread=-1;bool staffNoteLoading,staffNoteRefresh;
  async void RefreshStaffNoteUnread(){
   if(api==null||connection==null||locked)return;
   if(staffNoteLoading){staffNoteRefresh=true;return;}
   var active=api;int epoch=generation;staffNoteLoading=true;
   try{var data=await active.Json("/api/staff/messages",null,connection.Token);if(epoch!=generation||locked)return;object raw;staffNoteUnread=data.TryGetValue("unread",out raw)?Math.Max(0,Convert.ToInt32(raw)):-1;if(liveDock!=null&&!liveDock.IsDisposed)liveDock.SetStaffNoteUnread(staffNoteUnread);}
   catch(Exception){if(epoch==generation){staffNoteUnread=-1;if(liveDock!=null&&!liveDock.IsDisposed)liveDock.SetStaffNoteUnread(-1);}}
   finally{staffNoteLoading=false;if(staffNoteRefresh){staffNoteRefresh=false;RefreshStaffNoteUnread();}}
  }
  readonly HashSet<string> receivedChatIds=new HashSet<string>();
  readonly Queue<string> receivedChatOrder=new Queue<string>();
  StaffChatWindow fix67Quick;
  int modeEpoch180;
  StaffChatWindow timerWindow180;
  bool lock180;
  string quickState180="signal";
  string Scope180{get{return api==null||String.IsNullOrEmpty(myId)?"":UnifiedCore.ProfileKey(api.Server,myId);}}
  bool CanQuick180{get{return dockPermissionUser!=null&&Protocol.Can(dockPermissionUser,"view")&&Protocol.Can(dockPermissionUser,"call");}}
  void Notify180(string kind){
   try{
    if(unified!=null&&!unified.IsDisposed)unified.Alert180(kind);
    string js="window.dispatchEvent(new CustomEvent('rf180:notice',{detail:'"+kind+"'}));";
    if(fix67Quick!=null)fix67Quick.Send180(js);
    if(timerWindow180!=null)timerWindow180.Send180(js);
    if(liveChat!=null)liveChat.Send180(js);
   }catch(Exception ex){Program.Record("ALERT180_BACKSTOP",ex);}
  }
  async Task RestoreDesktop180(bool foreground){
   if(locked||api==null)return;
   string mode=Desktop180.Read(Scope180,"mode");
   if(mode!="mini"&&mode!="signal"&&mode!="flow")mode=foreground?"flow":"signal";
   if(!CanQuick180)mode="flow";
   if(lock180){
    if(fix67Quick!=null&&!fix67Quick.IsDisposed&&mode!="flow"){fix67Quick.Show();fix67Quick.Activate();return;}
    if(unified!=null&&!unified.IsDisposed){unified.Show();unified.Activate();return;}
    if(liveChat!=null&&!liveChat.IsDisposed){liveChat.Show();liveChat.Activate();return;}
    if(timerWindow180!=null&&!timerWindow180.IsDisposed){timerWindow180.Show();timerWindow180.Activate();return;}
    ApplyLock180(false);
   }
   await Switch180(mode,true);
  }
  async Task Switch180(string mode,bool restoring){
   if(locked||api==null||String.IsNullOrEmpty(myId)||lock180&&!restoring)return;
   int current=++modeEpoch180;string key=Scope180;
   if(mode=="flow"){
    await ShowUnifiedFlow();
    if(modeEpoch180!=current||unified==null||unified.IsDisposed||!unified.Visible)return;
    if(fix67Quick!=null&&!fix67Quick.IsDisposed)fix67Quick.Hide();
    if(!restoring)unified.SelectBoard180();
   }else{
    if(!CanQuick180)return;
    quickState180=mode;
    OpenFix67Quick();
    var q=fix67Quick;
    if(q==null||q.IsDisposed||!q.Visible)return;
    if(q.Opening180!=null)try{await q.Opening180;}catch(Exception error){Program.Record("WINDOW180_START",error);return;}
    if(modeEpoch180!=current||locked||q!=fix67Quick||q.IsDisposed||!q.Visible)return;
    if(unified!=null&&!unified.IsDisposed)unified.HideSensitive();
   }
   if(!restoring||Desktop180.Read(key,"mode")!="")Desktop180.Write(key,"mode",mode);
   if(lock180)ApplyLock180(true);
  }
  void ApplyLock180(bool on){
   lock180=on;
   if(unified!=null&&!unified.IsDisposed)unified.Lock180(on);
   if(fix67Quick!=null)fix67Quick.Lock180(on);
   if(timerWindow180!=null)timerWindow180.Lock180(on);
   if(liveChat!=null)liveChat.Lock180(on);
   if(on){
    if(liveDock!=null&&!liveDock.IsDisposed)liveDock.ClearAndHide();
    if(alertList!=null&&!alertList.IsDisposed)alertList.Hide();
    if(popup!=null&&!popup.IsDisposed)popup.Hide();
    ClearFinishWindow();ClearStaffPopup();bell.Stop();
    Hide();
   }else if(!locked&&pending.Count>0){if(pending.Any(x=>!x.AudioAttempted))PresentWaitingCall();else SafePresent();}
  }
  async void RunMode180(string key){
   if(api==null||locked||String.IsNullOrEmpty(key))return;
   try{
    if(key=="lock"||key=="unlock"){if(lock180!=(key=="lock"))ApplyLock180(key=="lock");return;}
    if(lock180)return;
    if(key=="flow"||key=="signal"||key=="mini"){await Switch180(key,false);return;}
    if(key=="chat"){OpenLiveChat();return;}
    if(key=="chat-close"){if(liveChat!=null)liveChat.Hide();return;}
    if(key=="timer-close"){if(timerWindow180!=null)timerWindow180.Hide();return;}
    if(key=="timer"){
     if(!CanQuick180)return;
     if(timerWindow180==null||timerWindow180.IsDisposed){
      timerWindow180=new StaffChatWindow(options,true);
      timerWindow180.ModeCommand180+=RunMode180;
      timerWindow180.OpenFlow+=()=>ShowUnifiedFlow();
      timerWindow180.OpenChat+=()=>OpenLiveChat();
      timerWindow180.ReplayCall+=ReplayLastCall;
      timerWindow180.OpenExistingWork+=OpenLiveDock;
     }
     timerWindow180.Set180("timer",Scope180);
     await timerWindow180.Open(api,myId,false,false);return;
    }
    if(key=="hide"){
     if(fix67Quick!=null)fix67Quick.Hide();if(timerWindow180!=null)timerWindow180.Hide();
     if(unified!=null)unified.HideSensitive();if(liveChat!=null)liveChat.Hide();return;
    }
    if(key=="web"||key.StartsWith("web:",StringComparison.Ordinal)){
     string link=key=="web"?"":key.Substring(4);
     if(link!=""&&(link.Length>4096||!WorkspaceWebPane.ExternalUrlAllowed(link)||UnifiedCore.SameOrigin(api.Server,link)))return;
     string before=Scope180;
     await Switch180("flow",false);
     if(before==Scope180&&!locked&&!lock180&&unified!=null&&!unified.IsDisposed&&unified.Visible)unified.OpenWeb180(link);
    }
   }catch(Exception error){if(!locked)Program.Record("DESKTOP180_SWITCH",error);}
  }

  async void OpenFix67Quick(){
   if(locked||lock180)return;
   if(api==null||String.IsNullOrEmpty(myId)){OpenSettings();return;}
   if(dockPermissionUser==null||!Protocol.Can(dockPermissionUser,"view")||!Protocol.Can(dockPermissionUser,"call"))return;
   if(exiting)return;
   int epoch=generation;
   var current=fix67Quick;
   try{
    if(current==null||current.IsDisposed){
     current=new StaffChatWindow(options,true);fix67Quick=current;current.ModeCommand180+=RunMode180;
     current.OpenChat+=()=>OpenLiveChat();current.OpenExistingWork+=OpenLiveDock;
     current.ReplayCall+=ReplayLastCall;current.OpenFlow+=()=>ShowUnifiedFlow();
     current.BedForm181=json=>OpenBedForm181(current,json);
    }
    current.Set180(quickState180,Scope180);await current.Open(api,myId,false,false);
   }catch(Exception ex){
    if(!exiting&&!locked&&generation==epoch&&current==fix67Quick)Problem(ex);
   }
  }
  void CloseFix67Quick(){var timer=timerWindow180;var current=fix67Quick;timerWindow180=null;fix67Quick=null;if(timer!=null)timer.Shutdown();if(current!=null)current.Shutdown();}
  async void OpenLiveChat(bool notes=false,bool toggle=false,bool incoming=false){
   if(lock180)return;
   if(api==null||locked){if(!incoming&&!locked)Problem(new Exception("직원 계정으로 연결한 후 사용하세요."));return;}
   if(dockPermissionUser==null||!Protocol.Can(dockPermissionUser,"message")){if(!incoming)Problem(new Exception("직원 메시지 권한이 필요합니다."));return;}
   if(liveChat==null||liveChat.IsDisposed){liveChat=new StaffChatWindow(options);liveChat.ModeCommand180+=RunMode180;liveChat.NoteReadChanged+=RefreshStaffNoteUnread;}
   if(!incoming)RefreshStaffNoteUnread();
   var window=liveChat;
   if(toggle&&window.Visible){window.Hide();return;}
   try{await window.Open(api,myId,notes,incoming);}
   catch(Exception error){if(window==liveChat&&!locked&&!incoming)Problem(error);}
  }
  void ReceiveLiveChat(string json){
   if(locked||lock180)return;
   try{
    var row=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
    string id=Protocol.Str(row,"id");
    if(id.Length==0||Protocol.Str(row,"senderId")==myId||!receivedChatIds.Add(id))return;
    receivedChatOrder.Enqueue(id);
    if(receivedChatOrder.Count>2000)receivedChatIds.Remove(receivedChatOrder.Dequeue());
    OpenLiveChat(false,false,true);
   }catch(Exception ex){Program.Record("LIVE_CHAT_EVENT",ex);}
  }
  bool applyingSoundSettings;readonly ComboBox callPresetChoice=new ComboBox();readonly NumericUpDown toneLevel=new NumericUpDown(),speechLevel=new NumericUpDown();
  readonly List<Action> soundLabels=new List<Action>();
  string selectedCall,selectedGeneral,selectedManual,callName,generalName,manualName;
  string SoundFile(string kind){return kind=="call"?selectedCall:kind=="manual"?selectedManual:selectedGeneral;}
  void ChooseSound(string kind,string file,string name){if(kind=="call"){selectedCall=file;callName=name;}else if(kind=="manual"){selectedManual=file;manualName=name;}else{selectedGeneral=file;generalName=name;}}
  void AddSoundCard(FlowLayoutPanel root,string kind,string title,string subtitle,NumericUpDown level,Color accent){
   var card=new Panel{Width=650,Height=196,Margin=new Padding(2,6,2,12),Padding=new Padding(20)};Theme.Card(card);root.Controls.Add(card);
   var bar=new Panel{BackColor=accent,Location=new Point(20,24),Size=new Size(4,42)};card.Controls.Add(bar);
   card.Controls.Add(new Label{Text=title,Location=new Point(34,18),Size=new Size(380,30),ForeColor=Theme.Ink,Font=new Font("Malgun Gothic",11,FontStyle.Bold)});
   card.Controls.Add(new Label{Text=subtitle,Location=new Point(34,49),Size=new Size(470,24),ForeColor=Color.FromArgb(83,102,108)});
   card.Controls.Add(new Label{Text="음량 %",Location=new Point(520,22),Size=new Size(90,24)});level.Location=new Point(520,50);level.Width=90;card.Controls.Add(level);
   var fileLabel=new Label{Location=new Point(30,83),Size=new Size(580,28),AutoEllipsis=true,ForeColor=Theme.Green};card.Controls.Add(fileLabel);
   Action update=()=>{string name=kind=="call"?callName:kind=="manual"?manualName:generalName;fileLabel.Text=String.IsNullOrEmpty(SoundFile(kind))?"기본 알림음 사용 중":"선택한 음원 · "+name;};soundLabels.Add(update);update();
   string[] names={"음원 선택","미리듣기","기본음 복원"};for(int i=0;i<names.Length;i++){int action=i;var button=new SoftButton{Text=names[i],Location=new Point(24+i*204,128),Size=new Size(188,48)};Theme.Button(button,i==0);card.Controls.Add(button);button.Click+=(sender,e)=>{try{
    if(action==0){using(var picker=new OpenFileDialog{Title=title+" 음원 선택",Filter="PCM WAV 파일 (*.wav)|*.wav",CheckFileExists=true,Multiselect=false}){if(picker.ShowDialog(this)!=DialogResult.OK)return;string imported=CustomSound.Import(picker.FileName);ChooseSound(kind,imported,Path.GetFileName(picker.FileName));update();SetStatus("음원을 선택했습니다. ‘사운드 설정 저장’을 눌러 적용하세요.");}}
    else if(action==2){ChooseSound(kind,"","");update();SetStatus("기본음을 선택했습니다. 저장하면 적용됩니다.");}
    else{if(pending.Count>0){MessageBox.Show(this,"미확인 알림을 확인한 후 미리듣기를 실행하세요.");return;}if(level.Value==0){MessageBox.Show(this,"음량을 올린 뒤 미리듣기 하세요.");return;}string file=SoundFile(kind);if(!String.IsNullOrEmpty(file))CustomSound.Read(file);bell.Stop();bell.CallPreset=callPresetChoice.SelectedIndex==1?"call-soft":callPresetChoice.SelectedIndex==2?"call-ding":"call";bell.TonePercent=(int)toneLevel.Value;bell.SpeechPercent=(int)speechLevel.Value;bell.Play(kind=="call"?"홍길동님 물리치료실로 들어오세요.":"",(int)level.Value,kind=="call",null,kind,file);}
   }catch(Exception ex){Problem(ex);}};}
  }

  void OpenMessenger(){OpenLiveChat(true);}

  Options options=Storage.Load();ReceiverApi api;CancellationTokenSource connection;int generation;bool connected,loggingIn,responding,exiting,locked,lostWarned;bool openWorkspaceOnLogin;bool autoBlocked,switching;CookieContainer stationCookies;readonly System.Windows.Forms.Timer autoRetry=new System.Windows.Forms.Timer();readonly Button[] stationButtons={new SoftButton(),new SoftButton(),new SoftButton(),new SoftButton()};readonly Label routeLabel=new Label();
  readonly string recoveryClient=Guid.NewGuid().ToString();readonly HashSet<string> audioHandled=new HashSet<string>();readonly System.Windows.Forms.Timer reminder=new System.Windows.Forms.Timer();
  readonly Bell bell=new Bell();int reminderKind;readonly Popup popup=new Popup();readonly List<Notice> pending=new List<Notice>();readonly HashSet<string> seen=new HashSet<string>();readonly Queue<string> seenOrder=new Queue<string>();int selected,overflow;string connectionText="연결 전";
  readonly TextBox server=new TextBox(),username=new TextBox(),password=new TextBox();readonly ComboBox station=new ComboBox(),position=new ComboBox(),size=new ComboBox();readonly CheckBox sound=new CheckBox(),voice=new CheckBox(),privacy=new CheckBox(),remember=new CheckBox(),startup=new CheckBox();readonly CheckBox treatment=new CheckBox(),endSound=new CheckBox(),endVoice=new CheckBox(),endRepeat=new CheckBox();readonly NumericUpDown endVolume=new NumericUpDown(),manualVolume=new NumericUpDown();readonly TextBox manualKeywords=new TextBox();readonly NumericUpDown volume=new NumericUpDown();readonly Label status=new Label(),unread=new Label();readonly Button login=new SoftButton(),logout=new SoftButton();readonly NotifyIcon tray=new NotifyIcon();
  public MainWindow(bool background){NativeGlassBeta.ActivePreference=()=>PopupView144.Saved(options);bell.Device=options.AudioDevice;bell.CallPreset=options.CallPreset;bell.TonePercent=options.TonePercent;bell.SpeechPercent=options.SpeechPercent;openWorkspaceOnLogin=!background;
   if(String.IsNullOrEmpty(options.Server)&&IsStaffInstallation())options.Station="frontdesk";selectedCall=options.CallFile;selectedGeneral=options.GeneralFile;selectedManual=options.ManualFile;callName=options.CallFileName;generalName=options.GeneralFileName;manualName=options.ManualFileName;WorkspaceFrame=true;Padding=new Padding(4);Text="RE:FOUM FLOW · 통합 설정";Size=new Size(760,800);MinimumSize=new Size(760,620);Font=new Font("Malgun Gothic",10);BackColor=Theme.Background;ForeColor=Theme.Ink;AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;StartPosition=FormStartPosition.CenterScreen;
   if(options.EndByStation==null)options.EndByStation=new Dictionary<string,bool>();if(!options.EndByStation.ContainsKey(options.Station))options.EndByStation[options.Station]=options.TreatmentEnabled&&(options.TreatmentConfigured||options.Station!="frontdesk");
   var shell=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=4,Padding=new Padding(14)};shell.RowStyles.Add(new RowStyle(SizeType.Absolute,76));shell.RowStyles.Add(new RowStyle(SizeType.Absolute,96));shell.RowStyles.Add(new RowStyle(SizeType.Percent,100));shell.RowStyles.Add(new RowStyle(SizeType.Absolute,120));Controls.Add(shell);
   var header=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false,BackColor=Theme.Background,Padding=new Padding(14)};header.Controls.Add(Theme.Logo("brand-icon.png",new Size(58,58)));header.Controls.Add(new Label{Text="RE:FOUM FLOW",Font=new Font("Segoe UI",18,FontStyle.Regular),ForeColor=Theme.Green,Size=new Size(280,48),Margin=new Padding(14,6,0,0)});header.Controls.Add(new Label{Text="플로우 + 시그널\n전체 화면 · 업무센터 · 수신",AutoSize=true,Margin=new Padding(16,8,0,0),ForeColor=Theme.Green});Theme.Card(header);shell.Controls.Add(header);
   var routes=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false};routeLabel.Size=new Size(680,32);routeLabel.Font=new Font(Font.FontFamily,12,FontStyle.Bold);routeLabel.Padding=new Padding(4,6,0,0);routes.Controls.Add(routeLabel);var pills=new FlowLayoutPanel{Width=700,Height=64};string[] routeNames={"물리치료실","안내데스크","도수치료실","방사선실"};for(int i=0;i<4;i++){int index=i;var button=stationButtons[i];button.Text=routeNames[i];button.Width=160;button.Height=44;button.Click+=async(sender,e)=>await SwitchStation(index);if(!StationPackage.Reception||i==1||i==3)pills.Controls.Add(button);}routes.Controls.Add(pills);shell.Controls.Add(routes);
   station.Items.AddRange(routeNames);if(StationPackage.Reception&&options.Station!="frontdesk"&&options.Station!="radiology")options.Station="frontdesk";station.SelectedIndex=options.Station=="radiology"?3:options.Station=="manual"?2:options.Station=="frontdesk"?1:0;
   var tabs=new TabControl{Dock=DockStyle.Fill,Font=new Font("Malgun Gothic",11),Padding=new Point(18,8)};Theme.Tabs(tabs);shell.Controls.Add(tabs);settingsTabs=tabs;FlowLayoutPanel root=Theme.Page(tabs,"연결"),alerts=Theme.Page(tabs,"알림 동작"),sounds=Theme.Page(tabs,"시그널 소리"),responses=Theme.Page(tabs,"응답 버튼"),display=Theme.Page(tabs,"화면");
   BuildFlowSettingsTab(tabs,sounds.Parent as TabPage);
   Theme.Heading(root,"병원 현황판에 연결","직원 계정으로 한 번 저장하면 Windows 로그인 후 자동으로 수신을 시작합니다.");server.Width=username.Width=password.Width=630;server.Text=options.Server;username.Text=options.User;password.UseSystemPasswordChar=true;Field(root,"현황판 주소 (https://서버주소:포트)",server);Field(root,"직원 아이디",username);Field(root,"비밀번호 (자동 로그인 선택 시 이 Windows 계정에 암호화 저장)",password);
   remember.Text="자동 로그인 저장 · Windows 로그인 시 자동 실행";remember.AutoSize=true;remember.Checked=options.Remember;remember.Margin=new Padding(4,18,4,14);root.Controls.Add(remember);startup.Checked=remember.Checked;
   var row=new FlowLayoutPanel{Width=650,Height=66};login.Text="로그인 · 저장";logout.Text="로그아웃 · 저장 삭제";var save=new SoftButton{Text="설정 저장"};foreach(var button in new[]{login,logout,save}){button.Width=200;Theme.Button(button,button==login);row.Controls.Add(button);}root.Controls.Add(row);
   root.Controls.Add(new Label{Text="이전 버전에서 업데이트했다면 비밀번호를 한 번 입력하고 ‘설정 저장’을 누르세요.\n자동 로그인 해제 후 저장하거나 로그아웃하면 저장된 로그인 정보가 삭제됩니다.",Size=new Size(640,65),ForeColor=Color.DimGray});
   Theme.Heading(alerts,"환자 호출","선택한 구역의 호출과 본인이 보낸 호출에 대한 응답을 받습니다.");sound.Text="호출벨";sound.Checked=options.Sound;voice.Text="음성 안내";voice.Checked=options.Voice&&bell.HasVoice;voice.Enabled=bell.HasVoice;volume.Minimum=0;volume.Maximum=100;volume.Value=Math.Max(0,Math.Min(100,options.Volume));volume.Width=70;row=new FlowLayoutPanel{Width=650,Height=45};foreach(var c in new Control[]{sound,voice}){c.AutoSize=true;row.Controls.Add(c);}alerts.Controls.Add(row);var test=new SoftButton{Text="이 PC 수신 자가점검",Width=210};Theme.Button(test);alerts.Controls.Add(test);
   if(!StationPackage.Reception){
   Theme.Heading(alerts,"치료 종료","타이머 종료와 체크 치료의 예상 마감을 구분합니다. 확인해도 퇴실되지는 않습니다.");treatment.Text="이 구역의 치료 종료 알림 받기";treatment.AutoSize=true;treatment.Checked=options.EndByStation[options.Station];alerts.Controls.Add(treatment);endSound.Text="종료벨";endSound.Checked=options.EndSound;endVoice.Text="종료 음성";endVoice.Checked=options.EndVoice&&bell.HasVoice;endVoice.Enabled=bell.HasVoice;endRepeat.Text="15초 반복";endRepeat.Checked=options.EndRepeat;endVolume.Minimum=0;endVolume.Maximum=100;endVolume.Value=Math.Max(0,Math.Min(100,options.EndVolume));endVolume.Width=70;row=new FlowLayoutPanel{Width=650,Height=48};foreach(var c in new Control[]{endSound,endVoice,endRepeat}){c.AutoSize=true;row.Controls.Add(c);}alerts.Controls.Add(row);var testEnd=new SoftButton{Text="치료 종료 테스트",Width=210};Theme.Button(testEnd);testEnd.Click+=(sender,e)=>{try{SaveOptions();AddNotice(new Notice{Id=Guid.NewGuid().ToString(),Text="테스트 베드 · 표층열치료 타이머 종료",Therapy="표층열치료",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),Demo=true,Treatment=true,ResponseOnly=true});}catch(Exception ex){Problem(ex);}};alerts.Controls.Add(testEnd);
   Theme.Heading(alerts,"구분되는 알림음","환자 호출: 빠른 상승음 두 묶음 / 일반 치료: 짧은 3회 / 도수치료: 긴 2회 하강음");
   manualVolume.Minimum=0;manualVolume.Maximum=100;manualVolume.Value=Math.Max(0,Math.Min(100,options.ManualVolume<0?options.EndVolume:options.ManualVolume));manualVolume.Width=80;
   manualKeywords.Width=620;manualKeywords.Text=options.ManualKeywords;Field(alerts,"도수치료 추가 명칭 (쉼표 구분) · 도수, Manual Therapy, MT는 자동 구분",manualKeywords);
   Theme.Heading(sounds,"소리만 들어도 알 수 있게","각 알림에 원하는 WAV 음원을 지정하세요. 16bit PCM · 최대 15초 · 10MB 이하");
   }
   Theme.Heading(sounds,"기본 호출음 · 음성 균형","파일 없이 기본 제공 호출음을 선택합니다. 이름 호출 시 벨을 낮추고 작은 음성을 보정합니다. 전체 음량 및 Windows 소리와 함께 적용됩니다.");callPresetChoice.DropDownStyle=ComboBoxStyle.DropDownList;callPresetChoice.Width=620;callPresetChoice.Items.AddRange(new object[]{"맑은 상승음","부드러운 두 음","딩동 안내음"});callPresetChoice.SelectedIndex=options.CallPreset=="call-soft"?1:options.CallPreset=="call-ding"?2:0;Field(sounds,"기본 제공 호출음",callPresetChoice);toneLevel.Maximum=speechLevel.Maximum=100;toneLevel.Value=Math.Max(0,Math.Min(100,options.TonePercent));speechLevel.Value=Math.Max(0,Math.Min(100,options.SpeechPercent));Field(sounds,"호출벨 비율 %",toneLevel);Field(sounds,"환자명 · 호출문구 음성 비율 %",speechLevel);callPresetChoice.SelectedIndexChanged+=(sender,args)=>{if(applyingSoundSettings)return;ChooseSound("call","","");foreach(var update in soundLabels)update();};
   AddSoundCard(sounds,"call","01  환자 호출","기본음: 빠른 상승음 두 묶음 · 호출 및 응답 안내",volume,Color.FromArgb(35,100,86));
   if(!StationPackage.Reception)AddSoundCard(sounds,"general","02  일반 물리치료 종료","기본음: 짧고 명확한 3회 알림",endVolume,Color.FromArgb(58,107,143));
   if(!StationPackage.Reception)AddSoundCard(sounds,"manual","03  도수치료 종료","기본음: 긴 2회 하강음 · 치료명으로 자동 구분",manualVolume,Color.FromArgb(163,109,50));
   var saveSounds=new SoftButton{Text="사운드 설정 저장",Width=270};Theme.Button(saveSounds,true);saveSounds.Click+=(sender,e)=>{try{SaveOptions();SetStatus("사운드 설정을 저장했습니다.");}catch(Exception ex){Problem(ex);}};sounds.Controls.Add(saveSounds);
   sounds.Controls.Add(new Label{Text="선택한 음원은 이 PC에 복사됩니다. 원본을 옮겨도 유지됩니다.\n음원이 없거나 손상되면 기본 알림음으로 자동 재생합니다.",Size=new Size(620,60),Margin=new Padding(8,8,8,8)});
   var testManual=new SoftButton{Text="도수치료 종료 테스트",Width=230};Theme.Button(testManual);testManual.Click+=(sender,e)=>{try{SaveOptions();AddNotice(new Notice{Id=Guid.NewGuid().ToString(),Text="테스트 베드 · 도수치료 타이머 종료",Therapy="도수치료",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),Demo=true,Treatment=true,ResponseOnly=true});}catch(Exception ex){Problem(ex);}};alerts.Controls.Add(testManual);
   var saveAlerts=new SoftButton{Text="알림 설정 저장",Width=210};Theme.Button(saveAlerts,true);saveAlerts.Click+=(sender,e)=>{try{SaveOptions();SetStatus("알림 설정을 저장했습니다.");}catch(Exception ex){Problem(ex);}};alerts.Controls.Add(saveAlerts);
   BuildQuickCalls(responses);BuildTeam(root);BuildDevices(display);BuildProfiles(responses);
   Theme.Heading(display,"팝업 화면","지정한 모니터와 저장한 위치에 표시합니다. 미확인 팝업은 최상단 표시를 다시 요청합니다.");position.DropDownStyle=size.DropDownStyle=ComboBoxStyle.DropDownList;position.Items.AddRange(new object[]{"화면 중앙","우측 상단"});position.SelectedIndex=options.Position=="right"?1:0;size.Items.AddRange(new object[]{"작게 520","기본 700","크게 840","아주 크게 920"});size.SelectedIndex=PopupSizing.IndexFor(options.Width);size.SelectedIndexChanged+=(s,e)=>{options.HasPlacement=false;options.PopupHeight=options.PopupCompactHeight=0;PopupView144.For(options).Width=PopupSizing.WidthAt(size.SelectedIndex);};position.SelectedIndexChanged+=(s,e)=>{options.HasPlacement=false;};Field(display,"팝업 위치",position);Field(display,"팝업 크기",size);popupMessagePoints.Value=PopupView144.For(options).Points;Field(display,"호출 메시지 글자 크기 (pt · 기본 22)",popupMessagePoints);var messagePreview=new Label{Text="홍길동님 물리치료실로 들어오세요.",Width=620,Height=140,AutoEllipsis=true};Font ownedPreviewFont=null;Action previewMessage=()=>{var next=new Font("Malgun Gothic",(float)popupMessagePoints.Value,FontStyle.Bold);var previous=ownedPreviewFont;messagePreview.Font=next;ownedPreviewFont=next;if(previous!=null)previous.Dispose();};messagePreview.Disposed+=(s,e)=>{if(ownedPreviewFont!=null){ownedPreviewFont.Dispose();ownedPreviewFont=null;}};popupMessagePoints.ValueChanged+=(s,e)=>previewMessage();previewMessage();display.Controls.Add(messagePreview);var advancedPopup=new SoftButton{Text="호출창 화면 구성·크기 설정",Width=270,Height=38};Theme.Button(advancedPopup);advancedPopup.Click+=(s,e)=>{using(var dialog=new PopupViewDialog144(options)){if(dialog.ShowDialog(this)==DialogResult.OK){dialog.Apply(options);Storage.Save(options);popup.RefreshGlassBeta(options);NativeGlassBeta.RefreshWindows();popupMessagePoints.Value=options.PopupMessagePoints;}}};display.Controls.Add(advancedPopup);privacy.Text="환자 이름 가리기";privacy.AutoSize=true;privacy.Checked=options.Privacy;privacy.Margin=new Padding(4,15,4,10);display.Controls.Add(privacy);
   var simpleFinish=new CheckBox{Text="종료 예정 시간 간단히 표시",AutoSize=true,Checked=options.SimpleFinishDisplay};
   simpleFinish.CheckedChanged+=(sender,e)=>{options.SimpleFinishDisplay=simpleFinish.Checked;Storage.Save(options);};
   display.Controls.Add(simpleFinish);
   Theme.Heading(display,"웹과 중복 소리 방지","같은 PC의 웹 호출 설정에 연결 코드를 입력하세요. 계정과 수신 구역도 맞춰주세요.");var pair=new TextBox{Text=options.Device,ReadOnly=true,Width=630};Field(display,"이 PC 연결 코드",pair);var copy=new SoftButton{Text="연결 코드 복사",Width=210};Theme.Button(copy);copy.Click+=(sender,e)=>{try{Clipboard.SetText(options.Device);SetStatus("연결 코드를 복사했습니다.");}catch(Exception ex){Problem(ex);}};display.Controls.Add(copy);var saveDisplay=new SoftButton{Text="화면 설정 저장",Width=210};Theme.Button(saveDisplay,true);saveDisplay.Click+=(sender,e)=>{try{SaveOptions();SetStatus("화면 설정을 저장했습니다.");}catch(Exception ex){Problem(ex);}};display.Controls.Add(saveDisplay);
   BuildDeviceOverview(root);BuildTransfer(display);BuildLiveSettings(display);
   var footer=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(14,12,14,4)};status.Size=new Size(675,40);unread.Size=new Size(110,32);footer.Controls.Add(status);var actions=new FlowLayoutPanel{Width=690,Height=64};actions.Controls.Add(unread);var chatButton=new SoftButton{Text="쪽지",Width=150};Theme.Button(chatButton,true);chatButton.Click+=(s,e)=>OpenMessenger();actions.Controls.Add(chatButton);var liveChatButton=new SoftButton{Text="실시간 채팅",Width=140};Theme.Button(liveChatButton);liveChatButton.Click+=(s,e)=>OpenLiveChat();actions.Controls.Add(liveChatButton);var open=new SoftButton{Text="알림 목록",Width=150};Theme.Button(open);actions.Controls.Add(open);footer.Controls.Add(actions);Theme.Card(footer);shell.Controls.Add(footer);
   var menu=new ContextMenuStrip();menu.Items.Add("마지막 호출 다시 듣기",null,(s,e)=>ReplayLastCall());menu.Items.Add("문제 기록",null,async(s,e)=>await ShowProblemReport());menu.Items.Add("FLOW 전체 업무",null,(s,e)=>{if(api==null)ActivateUnified();else RunMode180("flow");});menu.Items.Add("SIGNAL 간편업무",null,(s,e)=>{if(api==null)OpenSettings();else RunMode180("signal");});menu.Items.Add("미니 모드",null,(s,e)=>{if(api==null)OpenSettings();else RunMode180("mini");});menu.Items.Add("답신 관리·기록",null,async(s,e)=>await ShowReplyManagement());menu.Items.Add("미확인 전체 강제 닫기 · 이 PC",null,(s,e)=>ForceDismiss(true));menu.Items.Add("강제 숨김 해제",null,(s,e)=>ResetDismissals());menu.Items.Add("기존 시그널 업무센터",null,(s,e)=>OpenLiveDock());menu.Items.Add("실시간 채팅",null,(s,e)=>OpenLiveChat());menu.Items.Add("쪽지",null,(s,e)=>OpenMessenger());menu.Items.Add("통합 설정",null,(s,e)=>OpenSettings());menu.Items.Add("미확인 알림 보기",null,(s,e)=>ShowPending());menu.Items.Add("로그아웃",null,async(s,e)=>await Logout());menu.Items.Add("완전 종료",null,(s,e)=>CloseApp());try{Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);}catch{Icon=SystemIcons.Information;}tray.Icon=Icon;tray.Text="RE:FOUM FLOW · 연결 전";tray.Visible=true;tray.ContextMenuStrip=menu;menu.Opening+=(s,e)=>{if(lock180){e.Cancel=true;ActivateUnified();}};tray.DoubleClick+=(s,e)=>ActivateUnified();tray.BalloonTipClicked+=(s,e)=>OpenMessenger();
   login.Click+=async(s,e)=>{autoBlocked=false;await Login(false);};logout.Click+=async(s,e)=>await Logout();save.Click+=async(s,e)=>{try{if(password.Text.Length>0){Disconnect(false);autoBlocked=false;await Login(false);}else{SaveOptions();SetStatus("설정을 저장했습니다.");}}catch(Exception ex){Problem(ex);}};test.Click+=async(s,e)=>{try{
     SaveOptions();var diagnosticSummary="수신 구역 "+StationName(options.Station)+" · 서버 "+(connected?"연결":"미연결")+" · 큰 팝업 "+(options.LargePopup?"켜짐":"꺼짐")+" · 소리 "+(options.Sound?options.Volume+"%":"꺼짐");
     if(MessageBox.Show(diagnosticSummary+"\n설정 창을 최소화한 뒤 이 PC에 시험 호출을 표시할까요?","이 PC 수신 자가점검",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
     WindowState=FormWindowState.Minimized;await Task.Delay(700);if(IsDisposed)return;
     AddNotice(new Notice{Id=Guid.NewGuid().ToString(),Text="자가점검 환자 호출입니다.",AnnouncedName="자가점검",Name="자가점검",TargetStation=options.Station,At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),Demo=true});}catch(Exception ex){Problem(ex);}};open.Click+=(s,e)=>OpenAlertList();
   BindNameEntry(popup.NameEntry);popup.ForceDismiss+=()=>ForceDismiss(false);popup.ForceDismissAll+=()=>ForceDismiss(true);popup.Claim+=async()=>await ClaimCurrent();popup.WorkReply+=async text=>await SendWorkReply(text);popup.ReadNotice+=async()=>await TrackSelectedRead();popup.ManageReplies+=async()=>await ShowReplyManagement();popup.OpenFlow+=async()=>await OpenFlowCurrent();popup.SavePlacement+=(bounds,monitor)=>{options.PopupX=bounds.X;options.PopupY=bounds.Y;options.Width=bounds.Width;if(options.PopupToolsExpanded)options.PopupHeight=bounds.Height;else options.PopupCompactHeight=bounds.Height;options.Monitor=monitor;options.HasPlacement=true;int monitorIndex=monitorChoice.Items.IndexOf(monitor);if(monitorIndex>=0)monitorChoice.SelectedIndex=monitorIndex;Storage.Save(options);};popup.Register+=async()=>await RegisterWaiting();popup.Dismiss+=()=>{if(pending.Count>0){var n=pending[Math.Min(selected,pending.Count-1)];TrackClosed(n);DismissLocally(new[]{n});SafePresent();}else{bell.Stop();popup.Clear();}};popup.ReadTreatment+=async()=>{if(pending.Count>0){var n=pending[Math.Min(selected,pending.Count-1)];if(n.Treatment)await ConfirmTreatments(new[]{n});}};popup.DismissTreatments+=async()=>await ConfirmTreatments(pending.Where(n=>n.Treatment).ToArray());popup.Next+=()=>OpenAlertList();
   Shown+=async(s,e)=>{Hide();InitStaff181();if(options.Remember&&!String.IsNullOrEmpty(options.Server))await Login(true);else OpenSettings();};FormClosing+=(s,e)=>{if(!exiting&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();}};
   reminder.Interval=15000;reminder.Tick+=(s,e)=>{if(!locked&&pending.Count>0&&!responding){SafePresent();if(options.EndRepeat){var kinds=pending.Where(x=>x.Treatment).GroupBy(x=>Protocol.ManualTherapy(x.Therapy,options.ManualKeywords)).Select(g=>g.First()).ToArray();if(kinds.Length>0)PlayNotice(kinds[(reminderKind++&Int32.MaxValue)%kinds.Length]);}}};reminder.Start();
   autoRetry.Interval=15000;autoRetry.Tick+=async(s,e)=>{if(!exiting&&!autoBlocked&&!loggingIn&&api==null&&options.Remember&&Storage.HasCredential())await Login(true);};autoRetry.Start();
   SystemEvents.SessionSwitch+=SessionChanged;SetStatus("연결 전 · 주소와 직원 계정으로 로그인하세요.");var area=Screen.PrimaryScreen.WorkingArea;Size=new Size(Math.Min(760,area.Width-40),Math.Min(800,area.Height-40));
  }
  internal static string StationName(string route){return route=="radiology"?"방사선실":route=="manual"?"도수치료실":route=="frontdesk"?"안내데스크":"물리치료실";}
  void PaintStation(){for(int i=0;i<stationButtons.Length;i++){stationButtons[i].Text=(i==station.SelectedIndex?"● ":"")+StationName(i==3?"radiology":i==2?"manual":i==1?"frontdesk":"therapy");Theme.Button(stationButtons[i],i==station.SelectedIndex);stationButtons[i].Height=44;stationButtons[i].Enabled=!loggingIn&&!switching;}routeLabel.Text="수신 구역 · "+StationName(options.Station);}
  async Task SwitchStation(int index){if(StationPackage.Reception&&index!=1&&index!=3)return;if(switching||loggingIn||station.SelectedIndex==index)return;switching=true;preserveUnifiedWorkspace=true;bool reconnect=api!=null;try{SaveOptions();stationCookies=api==null?null:api.Cookies;Disconnect(false);station.SelectedIndex=index;options.Station=index==3?"radiology":index==2?"manual":index==1?"frontdesk":"therapy";bool end; treatment.Checked=options.EndByStation.TryGetValue(options.Station,out end)?end:options.Station!="frontdesk";SaveOptions();SetStatus(StationName(options.Station)+" 수신으로 전환했습니다.");if(reconnect)await Login(true);}catch(Exception ex){Problem(ex);}finally{switching=false;preserveUnifiedWorkspace=false;PaintStation();}}
  static void Field(FlowLayoutPanel root,string title,Control control){root.Controls.Add(new Label{Text=title,AutoSize=true,Margin=new Padding(3,8,3,2)});root.Controls.Add(control);}
  void Ui(Action action){if(IsDisposed||Disposing)return;try{BeginInvoke((MethodInvoker)(()=>{if(!IsDisposed)action();}));}catch(InvalidOperationException){}}
  static bool IsStaffInstallation(){
   try {return File.ReadAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"role.txt")).Trim()=="staff";}
   catch(IOException){return false;}
   catch(UnauthorizedAccessException){return false;}
  }
  void OpenSettings(){Show();WindowState=FormWindowState.Normal;Activate();}
  bool rememberWriteFailed;
  void SetStatus(string text){connectionText=text;if(connected&&rememberWriteFailed)text+=" · 이 PC의 자동 로그인 저장 상태를 확인하세요.";if(unified!=null&&!unified.IsDisposed)unified.UpdateConnection(text);if(mainNameEntry!=null)mainNameEntry.SetAvailable(connected&&!responding&&!locked);PaintStation();status.Text=text;status.ForeColor=connected?Color.DarkGreen:Color.Firebrick;tray.Text="RE:FOUM FLOW · "+(connected?"호출 수신 중":"연결 확인 필요");unread.Text="미확인 "+pending.Count+"건"+(overflow>0?" · 표시 한도 초과 "+overflow+"건: 현황판에서 확인":"");}
  void Problem(Exception ex,string display=null,string supportCode=null){
   var http=ex as ApiException;
   work19ProblemCode=supportCode??(http!=null?"HTTP "+http.Status:"WORKFLOW_ERROR");
   work19ProblemAt=DateTime.UtcNow;
   using(var dialog=new BrandWindow{UseCompactHeader=true,Text="리포움 · 오류 확인",ClientSize=new Size(450,220),StartPosition=FormStartPosition.CenterParent}){
    var footer=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=54,Padding=new Padding(8),FlowDirection=FlowDirection.RightToLeft};
    var close=new SoftButton{Text="닫기",Width=94,DialogResult=DialogResult.OK};
    var copy=new SoftButton{Text="지원 정보 복사",Width=140};
    copy.Click+=(sender,args)=>CopySupportInfo();
    footer.Controls.Add(close);footer.Controls.Add(copy);
    var details=new TextBox{Dock=DockStyle.Fill,Text=display??ex.Message,Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Vertical};
    dialog.Controls.Add(details);dialog.Controls.Add(footer);
    dialog.AcceptButton=close;dialog.CancelButton=close;
    dialog.ShowDialog(this);
   }
  }
  readonly NumericUpDown popupMessagePoints=new NumericUpDown{Minimum=12,Maximum=48,Increment=2,Width=110};
  void SaveOptions(bool signingIn=false){var quick=ReadQuickCalls();Uri uri=null;if(!String.IsNullOrWhiteSpace(server.Text))uri=Protocol.Origin(server.Text);if(api!=null&&(uri==null||uri.AbsoluteUri!=api.Server.AbsoluteUri||options.Station!=(station.SelectedIndex==3?"radiology":station.SelectedIndex==2?"manual":station.SelectedIndex==1?"frontdesk":"therapy")))throw new ArgumentException("서버 또는 수신 장소를 변경하려면 먼저 로그아웃하세요.");
   options.PopupMessagePoints=(int)popupMessagePoints.Value;options.CallPreset=callPresetChoice.SelectedIndex==1?"call-soft":callPresetChoice.SelectedIndex==2?"call-ding":"call";options.TonePercent=(int)toneLevel.Value;options.SpeechPercent=(int)speechLevel.Value;bell.CallPreset=options.CallPreset;bell.TonePercent=options.TonePercent;bell.SpeechPercent=options.SpeechPercent;options.QuickCalls=quick;SaveDevices();options.Server=uri==null?"":uri.AbsoluteUri;options.User=username.Text.Trim();PopupView144.For(options).Points=options.PopupMessagePoints;options.Station=station.SelectedIndex==3?"radiology":station.SelectedIndex==2?"manual":station.SelectedIndex==1?"frontdesk":"therapy";options.Position=position.SelectedIndex==1?"right":"center";if(!options.HasPlacement)options.Width=PopupSizing.WidthAt(size.SelectedIndex);options.TreatmentConfigured=true;options.TreatmentEnabled=treatment.Checked;options.EndByStation[options.Station]=treatment.Checked;options.EndSound=endSound.Checked;options.EndVoice=endVoice.Checked;options.EndRepeat=endRepeat.Checked;options.EndVolume=(int)endVolume.Value;options.ManualVolume=(int)manualVolume.Value;options.ManualKeywords=manualKeywords.Text.Trim();options.CallFile=selectedCall;options.GeneralFile=selectedGeneral;options.ManualFile=selectedManual;options.CallFileName=callName;options.GeneralFileName=generalName;options.ManualFileName=manualName;if(!options.TreatmentEnabled){pending.RemoveAll(n=>n.Treatment);audioHandled.RemoveWhere(id=>id.StartsWith("treatment:")||id.StartsWith("estimate:"));}
   options.Sound=sound.Checked;options.Voice=voice.Checked;options.Volume=(int)volume.Value;bool hideChanged=options.Privacy!=privacy.Checked;options.Privacy=privacy.Checked;options.Remember=remember.Checked;options.AutoStart=options.Remember;Storage.Save(options);if(!options.Remember)Storage.Forget();else if(api!=null&&connected)Storage.SaveSession(api);
   if(signingIn)SaveLoginPreference(()=>Storage.Startup(options.AutoStart));else Storage.Startup(options.AutoStart);if(hideChanged)lastCallVoice=null;if(hideChanged&&unified!=null)unified.UpdatePrivacy(options.Privacy);if(hideChanged)CloseFix67Quick();bell.Stop();if(hideChanged&&options.Privacy)foreach(var n in pending)n.Text="호출 안내가 도착했습니다. 현황판에서 확인하세요.";RefreshAlertList();if(popup.Visible)ShowPending();
  }
  void StartBackground(Func<Task> work,int epoch){Task.Run(work).ContinueWith(t=>{var ignored=t.Exception;Ui(()=>{if(epoch==generation){connected=false;SetStatus("수신 처리 오류 · 로그아웃 후 다시 연결하세요.");WarnDisconnected();}});},TaskContinuationOptions.OnlyOnFaulted);}
  void SaveLoginPreference(Action save){
   try{save();}
   catch(Exception ex){
    if(!(ex is IOException||ex is UnauthorizedAccessException||ex is CryptographicException||ex is System.Security.SecurityException))throw;
    rememberWriteFailed=true;
    Program.Record("LOGIN_PREFERENCE_WRITE_FAILED",ex);
   }
  }
  static string LoginFailureCode(string stage,Exception error){
   var http=error as ApiException;
   var web=error as WebException;
   string kind=http!=null?"HTTP_"+http.Status:web!=null?web.Status.ToString():error.GetType().Name;
   return stage+"_"+kind;
  }
  async Task Login(bool restore){
   if(loggingIn||api!=null)return;
   loggingIn=true;login.Enabled=false;rememberWriteFailed=false;
   string supplied=password.Text,stage="SETTINGS";password.Clear();
   try{
    SaveOptions(true);
    if(String.IsNullOrEmpty(options.Server))throw new ArgumentException("현황판 주소를 입력하세요.");
    var candidate=new ReceiverApi(Protocol.Origin(options.Server));api=candidate;
    connection=new CancellationTokenSource();var token=connection.Token;int epoch=++generation;
    SetStatus("서버 연결 확인 중…");
    bool restored=options.Remember&&Storage.Restore(candidate);
    if(stationCookies!=null){candidate.Cookies=stationCookies;stationCookies=null;restored=true;}
    stage="LOGIN";
    var chatUser=await candidate.Authenticate(options.User,supplied,restored,()=>options.Remember?Storage.ReadCredential(candidate.Server.AbsoluteUri,options.User):null,token);
    if(epoch!=generation)return;
    myId=Protocol.Str(chatUser,"id");dockPermissionUser=chatUser;
    stage="SIGNAL_CLOCK";
    await BeginNoticeSession(candidate,epoch,token);
    if(epoch!=generation)return;
    teamMissing=false;teamChanges.Clear();
    if(options.Remember){
     if(!String.IsNullOrEmpty(supplied))SaveLoginPreference(()=>Storage.SaveCredential(candidate.Server.AbsoluteUri,options.User,supplied));
     SaveLoginPreference(()=>Storage.SaveSession(candidate));
    }
    autoBlocked=false;server.Enabled=username.Enabled=false;
    SetStatus("로그인 완료 · 호출 연결 중…");
    var recoveryPulse=new CallRecoveryPulse();
    StartBackground(()=>ReceiveLoop(candidate,options.Station,epoch,token,recoveryPulse),epoch);
    StartBackground(()=>Monitor(candidate,epoch,token,recoveryPulse),epoch);
    bool showWorkspace=openWorkspaceOnLogin;openWorkspaceOnLogin=false;
    Ui(async ()=>{
     if(epoch!=generation||token.IsCancellationRequested||exiting)return;
     try{await RestoreDesktop180(showWorkspace);}catch(Exception error){if(epoch==generation&&!token.IsCancellationRequested&&!exiting)Program.Record("DESKTOP180_RESTORE",error);}
    });
   }catch(Exception ex){
    var auth=ex as ApiException;bool invalid=auth!=null&&(auth.Status==401||auth.Status==403);
    string code=LoginFailureCode(stage,ex);
    string hint=Friendly(ex)+" ["+code+"]";
    Program.Record("SIGNAL_LOGIN_"+code,ex);
    Disconnect(invalid);autoBlocked=invalid||ex is ArgumentException;
    work19ProblemCode=code;work19ProblemAt=DateTime.UtcNow;
    SetStatus(hint+(autoBlocked?"":" · 자동 재시도 대기"));
    if(!restore)Problem(ex,hint,code);else if(autoBlocked)OpenSettings();
   }finally{supplied=null;loggingIn=false;login.Enabled=api==null;PaintStation();}
  }
  async void AuthenticationLost(int epoch,int status){if(epoch!=generation)return;Disconnect(status==403);if(status==401&&options.Remember&&Storage.HasCredential()){await Login(true);}else{autoBlocked=true;SetStatus("로그인 또는 호출 권한을 확인하세요.");OpenSettings();}}
  string Friendly(Exception ex){var a=ex as ApiException;if(a!=null)return a.Message;if(ex is ArgumentException)return ex.Message;return "연결 실패: 서버 실행·병원 네트워크·주소·인증서를 확인하세요. 브라우저에서 같은 주소가 정상 연결되는지 확인해 주세요.";}
  async void ReceiveFix34Test(ReceiverApi active,string json,int epoch,CancellationToken token){
   try{
    var row=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
    Guid id;
    if(!Guid.TryParse(Protocol.Str(row,"id"),out id)||row.ContainsKey("result")||locked)return;
    if(options.Sound&&options.Volume>0)bell.Play("직원 PC 호출 수신 테스트입니다.",options.Volume,options.Voice);
    using(var dialog=new BrandWindow{UseCompactHeader=true,Text="직원 PC 호출 수신 테스트",Width=510,Height=170,TopMost=true,StartPosition=FormStartPosition.CenterScreen}){
     var buttons=new FlowLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(18)};
     buttons.Controls.Add(new Label{Text="팝업이 도착했습니다. 시험음이 들렸나요?",AutoSize=true,Width=450});
     foreach(bool heard in new[]{true,false}){
      var button=new Button{Text=heard?"소리 들림":"소리 안 들림",AutoSize=true};
      button.Click+=(sender,args)=>{dialog.DialogResult=heard?DialogResult.Yes:DialogResult.No;dialog.Close();};
      buttons.Controls.Add(button);
     }
     dialog.Controls.Add(buttons);
     var result=dialog.ShowDialog();
     if(epoch==generation&&(result==DialogResult.Yes||result==DialogResult.No)){
      await active.Json("/api/fix34/call-test",new {id=id.ToString(),popup=true,sound=result==DialogResult.Yes},token);
     }
    }
   }catch(Exception ex){if(epoch==generation&&!token.IsCancellationRequested)SetStatus("시험 호출 확인 실패 · "+Friendly(ex));}
  }
  async Task ReceiveLoop(ReceiverApi active,string route,int epoch,CancellationToken token,CallRecoveryPulse recoveryPulse){
   int delay=1000;bool openedBefore=false;
   while(!token.IsCancellationRequested){
    var streamTime=new System.Diagnostics.Stopwatch();
    try{await active.Verify(token);await active.Events(route,(kind,json)=>{
     if(kind=="receiver-connected"){
      streamTime.Start();
      if(openedBefore&&!token.IsCancellationRequested)recoveryPulse.Reconnected();
      openedBefore=true;
     }
     Ui(()=>{if(epoch!=generation||token.IsCancellationRequested)return;if(kind=="receiver-connected"){connected=true;lostWarned=false;SetStatus("호출 수신 중 · "+StationName(route));Program.Record("CALL_CONNECTED");Online181();RefreshStaffNoteUnread();if(pending.Count>0)SafePresent();return;}if(kind=="fix34-call-test"){ReceiveFix34Test(active,json,epoch,token);return;}if(kind=="staff-message"){RefreshStaffNoteUnread();var note=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);if(Protocol.Str(note,"target")=="station:frontdesk")ReceiveStaffPopup(json);else if(options.SmallNotifications&&!locked&&!exiting&&(liveChat==null||!liveChat.ContainsFocus))tray.ShowBalloonTip(4000,"리포움 시그널 · 업무 메시지","새 쪽지가 도착했습니다.",ToolTipIcon.Info);return;}if(kind=="signal-chat"){ReceiveLiveChat(json);return;}if(kind=="signal-change"){ApplyTeamChange(new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json));return;}if(kind=="maintenance"){SetStatus("서버 점검 안내 · 현황판의 점검 상태를 확인하세요.");return;}try{var n=Protocol.Parse(kind,json,route,options.Privacy);if(n!=null)AddNotice(n);}catch{SetStatus("일부 호출 형식을 확인하지 못했습니다. 현황판을 확인하세요.");}});},token);}
    catch(ApiException ex){
     if(token.IsCancellationRequested)return;
     if(ex.Status==401||ex.Status==403){Ui(()=>AuthenticationLost(epoch,ex.Status));return;}
     SignalConnectionLost(epoch,token,ex);
    }
    catch(Exception ex){if(token.IsCancellationRequested)return;SignalConnectionLost(epoch,token,ex);}
    if(streamTime.ElapsedMilliseconds>=15000)delay=1000;
    try{await Task.Delay(delay,token);}catch(OperationCanceledException){return;}delay=Math.Min(15000,delay*2);
   }}
  void SignalConnectionLost(int epoch,CancellationToken token,Exception error){
   Ui(()=>{if(epoch!=generation||token.IsCancellationRequested)return;
    connected=false;
    Program.Record("CALL_DISCONNECTED",error);
    work19ProblemCode=LoginFailureCode("SIGNAL_STREAM",error);work19ProblemAt=DateTime.UtcNow;
    SetStatus("호출 연결 중단 · 자동 재연결 중 ["+work19ProblemCode+"]");
    WarnDisconnected();
   });
  }
  async Task Monitor(ReceiverApi active,int epoch,CancellationToken token,CallRecoveryPulse recoveryPulse){
   while(!token.IsCancellationRequested){
    try{await Recover(active,epoch,token);await RecoverTreatments(active,epoch,token);await SyncTeam(active,epoch,token);Ui(()=>{if(epoch==generation)foreach(var n in retryReceipts.Values.ToArray())Receipt(n,audioHandled.Contains(n.Id));});}
    catch(ApiException e){
     if(e.Status==401||e.Status==403){Ui(()=>AuthenticationLost(epoch,e.Status));return;}
     Program.Record("RECOVERY_HTTP_FAILED",e);
    }
    catch(Exception ex){
     if(token.IsCancellationRequested)return;
     Program.Record("RECOVERY_FAILED",ex);
     Ui(()=>{if(epoch==generation)SetStatus("누락 조회 지연 · 자동 재시도 중 / 실시간 연결 "+(connected?"유지":"확인 필요"));});
    }
    // A new stream wakes the same consumer; keep one pending recovery request
    // if it reconnects mid-cycle instead of starting concurrent catch-up work.
    try{await recoveryPulse.WaitAsync(2000,token);}catch(OperationCanceledException){return;}
   }
  }
  void WarnDisconnected(){if(pending.Count>0){ShowPending();return;}if(lostWarned||locked)return;lostWarned=true;popup.Present(new Notice{Text="호출 연결이 끊겼습니다. 자동 재연결 중입니다. 중단 중 호출은 현황판에서 확인하세요.",SystemNotice=true},0,options,"서버와 병원 네트워크를 확인하세요.",false,false);}
  async Task Recover(ReceiverApi active,int epoch,CancellationToken token){
   var data=await active.Json("/api/calls/pending?station="+options.Station+"&client="+recoveryClient,null,token);object rows;
   if(data.TryGetValue("events",out rows))foreach(var item in (System.Collections.IEnumerable)rows){var e=item as Dictionary<string,object>;if(e==null)continue;object raw;if(!e.TryGetValue("data",out raw))continue;var n=Protocol.Parse(Protocol.Str(e,"type"),new JavaScriptSerializer().Serialize(raw),options.Station,options.Privacy);if(n!=null)Ui(()=>{if(epoch==generation)AddNotice(n);});}
  }
  async Task RecoverTreatments(ReceiverApi active,int epoch,CancellationToken token){
   if(!options.TreatmentEnabled)return;var data=await active.Json("/api/treatment-notices?station="+options.Station,null,token);object rows;if(!data.TryGetValue("events",out rows))return;var notices=new List<Notice>();foreach(var item in (System.Collections.IEnumerable)rows){var e=item as Dictionary<string,object>;object raw;if(e==null||!e.TryGetValue("data",out raw))continue;var n=Protocol.Parse("treatment-end",new JavaScriptSerializer().Serialize(raw),options.Station,options.Privacy);if(n!=null)notices.Add(n);}
   Ui(()=>{if(epoch!=generation||!options.TreatmentEnabled)return;var current=pending.Count>0?pending[Math.Min(selected,pending.Count-1)]:null;var ids=new HashSet<string>(notices.Select(n=>n.Id));pending.RemoveAll(n=>n.Treatment&&!n.Demo&&!ids.Contains(n.Id));if(current!=null&&pending.Contains(current))selected=pending.IndexOf(current);else selected=0;foreach(var n in notices){var existing=pending.FirstOrDefault(x=>x.Id==n.Id);if(existing!=null)existing.Text=n.Text;AddNotice(n);}if(pending.Count==0)popup.Clear();});
  }
  async Task ConfirmTreatments(Notice[] notices){if(responding)return;responding=true;SafePresent();try{var real=notices.Where(n=>!n.Demo).ToArray();if(real.Length>0){if(api==null)throw new Exception("서버에 연결한 후 확인하세요.");int epoch=generation;await api.Json("/api/treatment-notices/ack",new {station=options.Station,ids=real.Select(n=>n.Id).ToArray()},connection.Token);if(epoch!=generation)return;}foreach(var n in notices){pending.Remove(n);audioHandled.Remove(n.Id);bell.Cancel(n.Id);}if(pending.Count==0)bell.Stop();selected=0;}catch(Exception ex){Program.Record("END_CONFIRM_FAILED",ex);Problem(new Exception("종료 알림 확인을 저장하지 못했습니다. 연결 후 다시 확인하세요."));}finally{responding=false;SafePresent();}}
  readonly Dictionary<string,Notice> retryReceipts=new Dictionary<string,Notice>();
  async void Receipt(Notice n,bool played){if(n.Demo||api==null)return;var active=api;int epoch=generation;bool shown=n.PopupShown&&!lock180;Func<bool> current=()=>epoch==generation&&shown==(n.PopupShown&&!lock180)&&played==audioHandled.Contains(n.Id);try{await active.Json("/api/calls/received",new {client=recoveryClient,station=options.Station,ids=new[]{n.Id},receiverDevice=options.Device,popupShown=shown,audioOk=played,audioDispatched=played},connection.Token);if(current()){retryReceipts.Remove(n.Id);Program.Record("RECEIPT_OK");}}catch(Exception ex){if(current())retryReceipts[n.Id]=n;Program.Record("RECEIPT_RETRY",ex);}}
  static string ProblemVersion(string value){
   Version result;return Version.TryParse(value,out result)?result.ToString():"미확인";
  }
  async Task ShowProblemReport(){
   try{
    string webVersion=unified==null?"":await unified.ReadProblemVersion();
    string fileVersion=System.Diagnostics.FileVersionInfo.GetVersionInfo(typeof(MainWindow).Assembly.Location).FileVersion;
    var lines=new List<string>{"RE:FOUM 문제 기록",DateTime.Now.ToString("s"),"업무 구역: "+StationName(options.Station),
     "직원 앱: "+ProblemVersion(fileVersion),"연결 서버: "+ProblemVersion(api==null?"":api.Version),"내장 웹: "+ProblemVersion(webVersion),
     "연결: "+(connected?"연결됨":"미확인"),"화면: "+(locked?"잠금":popup.Visible?"호출창":liveDock!=null&&liveDock.Visible?"간편업무":"트레이"),"최근 10분 · 최대 30건"};
    var labels=new Dictionary<string,string>{{"CALL_CONNECTED","호출 연결됨"},{"CALL_DISCONNECTED","호출 연결 중단"},
      {"CALL_QUEUED","호출 수신 목록 추가"},{"CALL_POPUP_VISIBLE","호출창 실제 표시"},{"POPUP_FAILED","호출창 표시 실패"},
      {"CALL_AUDIO_DISPATCHED","Windows가 호출 음원 출력 요청 수락"},{"AUDIO_FAILED","Windows 호출 음원 출력 실패"},
      {"RECEIPT_OK","수신 확인 저장"},{"RECEIPT_RETRY","수신 확인 재시도"},{"ERROR","앱 오류"},{"REPLY_RECOVERY_FAILED","답신 조회 실패"}};
    string log=Path.Combine(Storage.Dir,"startup.log");
    var observed=new Queue<string>();
    try{
     if(File.Exists(log))foreach(var line in File.ReadLines(log)){
      var match=System.Text.RegularExpressions.Regex.Match(line,@"^([0-9T:\-]{19}) \| ([A-Z_]+)(?= \||$)");
      DateTime at;string label;
      if(!match.Success||!DateTime.TryParseExact(match.Groups[1].Value,"s",System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out at)||at<DateTime.Now.AddMinutes(-10)||!labels.TryGetValue(match.Groups[2].Value,out label))continue;
      var code=System.Text.RegularExpressions.Regex.Match(line,@" \| HRESULT=([A-F0-9]{8})(?: \||$)");
      observed.Enqueue(at.ToString("HH:mm:ss")+" · "+label+(code.Success?" · "+code.Groups[1].Value:""));
      if(observed.Count>30)observed.Dequeue();
     }
     if(observed.Count==0)lines.Add("관측된 동작 없음");else lines.AddRange(observed);
    }catch(IOException){lines.Add("최근 동작 파일 미확인");}
    using(var form=new Form{Text="문제 기록",StartPosition=FormStartPosition.CenterScreen,Size=new Size(650,480)})
    using(var preview=new TextBox{Dock=DockStyle.Fill,ReadOnly=true,Multiline=true,ScrollBars=ScrollBars.Vertical,Text=String.Join(Environment.NewLine,lines)})
    using(var footer=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=44,Padding=new Padding(5)})
    using(var copy=new Button{Text="복사",AutoSize=true})
    using(var save=new Button{Text="파일 저장",AutoSize=true}){
     copy.Click+=(s,e)=>{try{Clipboard.SetText(preview.Text);}catch(Exception){MessageBox.Show(form,"복사에 실패했습니다. 파일 저장을 사용하세요.");}};
     save.Click+=(s,e)=>{using(var picker=new SaveFileDialog{Filter="텍스트 (*.txt)|*.txt",FileName="REFOUM_Problem_"+DateTime.Now.ToString("yyyyMMdd_HHmmss")+".txt"})if(picker.ShowDialog(form)==DialogResult.OK)
      try{File.WriteAllText(picker.FileName,preview.Text,Encoding.UTF8);}catch(Exception){MessageBox.Show(form,"파일을 저장할 수 없습니다.");}};
     footer.Controls.Add(copy);footer.Controls.Add(save);form.Controls.Add(preview);form.Controls.Add(footer);NativeGlassBeta.Register(form);form.ShowDialog();
    }
   }catch(Exception){MessageBox.Show("문제 기록을 열지 못했습니다. 기존 설치 진단을 사용하세요.","RE:FOUM");}
  }
  bool SafePresent(){try{ShowPending();return !locked&&!lock180&&(popup.OnDesktop||!options.LargePopup&&pending.Count>0);}catch(Exception ex){Program.Record("POPUP_FAILED",ex);SetStatus("팝업 표시 실패 · 웹 알림을 확인하세요.");return false;}}
  string lastCallVoice;
  void ReplayLastCall(){
   if(locked||lock180||!connected||String.IsNullOrEmpty(lastCallVoice))return;
   bell.Play(options.Privacy?"환자 안내가 도착했습니다.":lastCallVoice,options.Volume,true,null,"speech-only","","local-replay");
  }
  // Live, delayed SSE and recovery share one authorization. The popup does
  // not wait for it. A lost reply retries with exactly the same owner.
  bool CanSound189(){return options.Volume>0&&((options.Sound&&bell.TonePercent>0)||(options.Voice&&bell.SpeechPercent>0));}
  async void RecoverSound189(Notice n){
   var active=api;var session=connection;int epoch=generation;
   if(active==null||session==null)return;
   var token=session.Token;string account=myId,route=options.Station,device=options.Device;
   bool covered=lock180;
   Func<bool> same=()=>!exiting&&epoch==generation&&active==api&&session==connection&&!token.IsCancellationRequested&&account==myId&&route==options.Station&&device==options.Device;
   Func<bool> ready=()=>same()&&!locked&&pending.Contains(n)&&!audioHandled.Contains(n.Id)&&!IsLocallyDismissed(n.Id)&&CanSound189();
   try{
    for(int attempt=0;attempt<2;attempt++){
     covered=covered||lock180;
     if(!ready()){if(same()&&attempt>0)ReleaseSound189(n);return;}
     Dictionary<string,object> response;
     try{
      using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(token)){
       timeout.CancelAfter(1450);
       response=await active.Json("/api/calls/received",new {client=recoveryClient,station=route,ids=new[]{n.Id},receiverDevice=device,nativeAttempt=true,popupShown=n.PopupShown&&!lock180},timeout.Token);
      }
     }catch(Exception error){
      if(!same())return;
      var http=error as ApiException;
      if(attempt==0&&(http==null||http.Status>=500))continue;
      throw;
     }
     if(!same())return;
     object allow;
     if(response.TryGetValue("playback",out allow)){
      if(!Object.Equals(allow,true))return;
     }else{
      // Older servers support transport receipts only.
      Version version;
      if(!Version.TryParse(active.Version,out version)||version>=new Version(1,9,189))throw new InvalidDataException("호출음 승인 응답 누락");
     }
     if(!ready()){ReleaseSound189(n);return;}
     PlayNotice189(n,covered||lock180,false);
     return;
    }
   }catch(Exception ex){
    if(!same())return;
    Program.Record("CALL_RECOVERY_CHECK_FAILED",ex);
    ReleaseSound189(n);
    if(pending.Contains(n)){
     Receipt(n,false);
     SetStatus("호출음 확인 필요 · 수신 팝업과 마지막 호출 다시 듣기를 확인하세요.");
    }
   }
  }
  async void ReleaseSound189(Notice n){
   if(n.Demo||n.Treatment||api==null||connection==null)return;
   try{await api.Json("/api/calls/received",new {client=recoveryClient,station=options.Station,ids=new[]{n.Id},receiverDevice=options.Device,audioFailed=true},connection.Token);}
   catch(Exception ex){Program.Record("CALL_AUDIO_RELEASE_FAILED",ex);}
  }
  void PlayNotice(Notice n){PlayNotice189(n,lock180,false);}
  void PlayNotice189(Notice n,bool covered,bool retry){
   if(locked)return;
   if(!retry)Notify180(n.Treatment?"timer":"call");
   // The privacy cover permits a neutral cue, never patient speech or a
   // user-supplied recording. OS session lock still suppresses all output.
   covered=covered||lock180;
   bool manual=n.Treatment&&Protocol.ManualTherapy(n.Therapy,options.ManualKeywords);
   bool tone=n.Treatment?options.EndSound:options.Sound,voice=n.Treatment?options.EndVoice:options.Voice;
   int level=n.Treatment?(manual?(options.ManualVolume<0?options.EndVolume:options.ManualVolume):options.EndVolume):options.Volume;
   if(level<=0||((!tone||bell.TonePercent<=0)&&(!voice||bell.SpeechPercent<=0)))return;
   if(covered){
    tone=tone&&level*bell.TonePercent/100>0;
    if(tone)voice=false;
   }
   int epoch=generation;
   string prefix=n.Treatment?(manual?(n.Estimated?"도수치료 예상 마감. ":"도수치료 종료. "):(n.Estimated?"일반 물리치료 예상 마감. ":"일반 물리치료 종료. ")):"";
   bell.Play(covered?(n.Treatment?"치료 종료 확인이 필요합니다.":"환자 안내가 도착했습니다."):prefix+n.Text,level,voice,ok=>Ui(()=>{
    if(epoch!=generation||locked||!pending.Contains(n))return;
    // Applying the cover stops queued speech. Only a pre-dispatch cancellation
    // can be replaced, once, under the same audio reservation.
    if(!ok&&!covered&&lock180&&!retry&&!audioHandled.Contains(n.Id)){PlayNotice189(n,true,true);return;}
    if(ok){audioHandled.Add(n.Id);Program.Record("CALL_AUDIO_DISPATCHED");Receipt(n,true);}
    else {ReleaseSound189(n);SetStatus("호출 소리 재생 실패 · Windows 출력 장치를 확인하세요.");}
   }),!tone?"speech-only":n.Treatment?(manual?"manual":"general"):"call",
      covered?"":n.Treatment?(manual?options.ManualFile:options.GeneralFile):options.CallFile,n.Id);
  }
  void AddNotice(Notice n){if(!noticeSession.Accept(DismissScope,n)||IsLocallyDismissed(n.Id))return;ApplyClinical(n);if(n.NeedsPatientName && !options.Privacy && String.IsNullOrWhiteSpace(n.AnnouncedName)){
    if(String.IsNullOrWhiteSpace(n.Name))return;
    n.AnnouncedName=n.Name;
   }if(n.CancelledIn(liveCalls,liveQueues))return;Dictionary<string,object> change;if(teamChanges.TryGetValue(n.Id,out change)){if(Protocol.Str(change,"closed").Length>0)return;n.ClaimId=Protocol.Str(change,"claimId");n.ClaimName=Protocol.Str(change,"claimName");}if(seen.Contains(n.Id)){if(!locked)PresentWaitingCall();return;}
   if(pending.Count>=200){overflow++;SetStatus(connectionText);return;}
   n.AwaitingPresentation=true;pending.Add(n);
   seen.Add(n.Id);seenOrder.Enqueue(n.Id);while(seenOrder.Count>5000){string old=seenOrder.Dequeue();seen.Remove(old);audioHandled.Remove(old);}
   Program.Record("CALL_QUEUED");PresentWaitingCall();
  }
  void PresentWaitingCall(){
   if(locked)return;
   // Deliver each accepted notice once, even if a reply is in flight or the popup cannot open.
   foreach(var n in pending.Where(x=>!x.AudioAttempted).ToArray()){
    n.AudioAttempted=true;
    if(!n.ResponseOnly&&!n.Treatment)lastCallVoice=lock180||options.Privacy?"환자 안내가 도착했습니다.":n.Text;
    if(!n.Demo&&!n.SystemNotice&&!n.Treatment&&CanSound189())RecoverSound189(n);
    else {Receipt(n,false);PlayNotice(n);}
   }
   if(responding)return;
   int index=pending.FindIndex(x=>x.AwaitingPresentation);if(index<0)return;
   selected=index;
   if(SafePresent()&&!options.LargePopup)pending[index].AwaitingPresentation=false;
  }
  void ShowPending(bool manual=false){
   if(lock180){popup.Hide();return;}
   try{RefreshAlertList();PaintLiveDock();SetStatus(connectionText);}catch(Exception ex){Program.Record("AUX_REFRESH_FAILED",ex);}
   if(!options.LargePopup&&!manual&&!popup.Visible){popup.Clear();return;}
   if(pending.Count==0||locked){popup.Clear();return;}
   selected=Math.Min(selected,pending.Count-1);
   var chosen=pending[selected];
   RefreshReplyPhrases();
   popup.Present(chosen,pending.Count,options,responding?"응답 전송 중…":!LiveFresh&&chosen.ClinicalKey.Length>0?"현황 갱신 지연 · 입실/베드 상태를 다시 확인하세요.":connected?"":"서버 미연결 · 응답 전송 불가",(connected||LiveFresh),responding,pending.Count(CanBatchConfirm));
   if(popup.OnDesktop&&popup.CurrentNotice==chosen){
    chosen.AwaitingPresentation=false;
    if(!chosen.PopupShown){
     chosen.PopupShown=true;Program.Record("CALL_POPUP_VISIBLE");Receipt(chosen,audioHandled.Contains(chosen.Id));
    }
   }
  }
  string replyPhraseScope="";
  DateTime replyPhraseRefresh=DateTime.MinValue;
  bool fetchingReplyPhrases;
  async void RefreshReplyPhrases(){
   if(api==null||connection==null||locked)return;
   var scope=api.Server.AbsoluteUri+"|"+myId+"|"+options.Station;
   if(replyPhraseScope!=scope){replyPhraseScope=scope;replyPhraseRefresh=DateTime.MinValue;popup.SetReplyCatalog(null);}
   if(fetchingReplyPhrases||DateTime.UtcNow<replyPhraseRefresh)return;
   replyPhraseRefresh=DateTime.UtcNow.AddSeconds(15);fetchingReplyPhrases=true;
   var active=api;int epoch=generation;
   try{
    var values=await active.Json("/api/reply-operations?station="+options.Station,null,connection.Token);
    object items;
    if(epoch==generation&&scope==replyPhraseScope&&values.TryGetValue("items",out items)&&items is System.Collections.IEnumerable)
     popup.SetReplyCatalog(((System.Collections.IEnumerable)items).Cast<object>().OfType<string>().Take(12).ToArray(),Protocol.Str(values,"defaultReply"));
   }catch(Exception ex){Program.Record("REPLY_PHRASES",ex);}finally{fetchingReplyPhrases=false;}
  }
  async Task ShowReplyManagement(){
   await ShowUnifiedFlow();
   if(unified!=null&&!unified.IsDisposed){
    var legacy=(options.QuickCalls??new List<QuickCall>()).Where(x=>x.Enabled&&!String.IsNullOrEmpty(x.Template))
     .Select(x=>x.Template.Replace("{name}","환자분")).Where(x=>x.Length<=200).Take(12).ToArray();
    await unified.NavigateTarget(new Dictionary<string,object>{{"replyManagement",true},{"legacyReplyPhrases",legacy}});
   }
  }
  bool CanTrackReply(Notice n){return api!=null&&connection!=null&&!locked&&!n.Demo&&!n.Treatment&&!n.SystemNotice&&(!n.ResponseOnly||n.Id.StartsWith("reply:",StringComparison.Ordinal));}
  async Task TrackSelectedRead(){
   if(pending.Count==0)return;
   var n=pending[Math.Min(selected,pending.Count-1)];
   if(!CanTrackReply(n)||n.WorkReadSaved||n.WorkReadPending)return;
   n.WorkReadPending=true;
   try{
    await api.Json("/api/reply-operations?station="+options.Station,new {id=n.Id,action="read"},connection.Token);n.WorkReadSaved=true;
   }catch(Exception ex){Program.Record("REPLY_READ",ex);SetStatus("읽음 기록을 저장하지 못했습니다.");}
   finally{n.WorkReadPending=false;SafePresent();}
  }
  async void TrackClosed(Notice n){
   if(!CanTrackReply(n))return;
   try{await api.Json("/api/reply-operations?station="+options.Station,new {id=n.Id,action="closed"},connection.Token);}
   catch(Exception ex){Program.Record("REPLY_CLOSED",ex);}
  }
  async Task SendWorkReply(string text){
   if(responding||locked||pending.Count==0)return;
   var n=popup.CurrentNotice;if(n==null||!pending.Contains(n))return;
   if(n.ResponseOnly||n.Treatment||n.SystemNotice||n.PatientInactive)return;
   var active=api;int epoch=generation;
   if(!n.Demo&&(active==null||connection==null))return;
   var token=n.Demo?CancellationToken.None:connection.Token;
   responding=true;SafePresent();
   try{
    if(!n.Demo){
     if(n.WorkReplyRequest145==null){n.WorkReplyRequest145=n.Response("acknowledged");n.WorkReplyRequest145["calledAt"]=n.At;n.WorkReplyRequest145["station"]=options.Station;n.WorkReplyRequest145["replyText"]=text;if(n.CanReplySender&&n.ReplySenderOnly)n.WorkReplyRequest145["replyScope"]="sender";n.WorkReplyRequest145["requestId"]=Guid.NewGuid().ToString();}
     var body=n.WorkReplyRequest145;
     if(Protocol.Str(body,"replyText")!=text)throw new InvalidOperationException("이전 답신 전송 결과를 먼저 확인하세요. 같은 문구로 다시 시도할 수 있습니다.");
     n.WorkReplyError=null;
     var result=await active.Json(Protocol.Str(body,"replyScope")=="sender"?"/api/queue/respond-origin":"/api/queue/respond",body,token);object ok;if(!result.TryGetValue("ok",out ok)||!Object.Equals(ok,true))throw new InvalidOperationException("답신 저장 결과를 확인하지 못했습니다.");
     replyPhraseRefresh=DateTime.MinValue;RefreshReplyPhrases();
    }
    if(epoch==generation){DismissLocally(new[]{n});SetStatus(n.Demo?"시험 답신을 확인했습니다.":"업무 답신을 전송했습니다.");}
   }catch(Exception ex){if(epoch==generation&&!token.IsCancellationRequested){var failure=ex as ApiException;if(failure!=null&&failure.Status>=400&&failure.Status<500&&failure.Status!=408&&failure.Status!=429)n.WorkReplyRequest145=null;n.WorkReplyError=ex.Message;SetStatus(ex.Message);}}
   finally{responding=false;if(epoch==generation)SafePresent();}
  }
  async Task Respond(string value){if(responding||pending.Count==0)return;Notice n=pending[selected];if(n.ResponseRequest!=null&&Protocol.Str(n.ResponseRequest,"status")!=value&&MessageBox.Show(popup,"이전 응답 결과가 미확인입니다. 새 응답 대신 이전 요청을 재확인할까요?","응답 재확인",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;if(n.ActionRequest!=null){MessageBox.Show(popup,"이전 커스텀 상태 변경 결과를 먼저 재확인하세요. 같은 커스텀 버튼을 누르면 재확인할 수 있습니다.");return;}if(n.Demo){pending.Remove(n);selected=0;ShowPending();return;}if(api==null||!connected&&!LiveFresh)return;int epoch=generation;ReceiverApi active=api;responding=true;ShowPending();try{await active.Verify(connection.Token);if(n.ResponseRequest==null){n.ResponseRequest=n.Response(value);n.ResponseRequest["op"]="respond";n.ResponseRequest["calledAt"]=n.At;n.ResponseRequest["requestId"]=Guid.NewGuid().ToString();}await ResponseCompatibility.Send((path,body)=>active.Json(path,body,connection.Token),n.ResponseRequest);n.ResponseRequest=null;if(epoch==generation){DismissLocally(new[]{n});SetStatus("응답 저장 완료 · 입실 상태는 시그널 업무센터에서 확인할 수 있습니다.");}}
   catch(ApiException ex){if(epoch==generation){if(ex.Status<500&&ex.Status!=429)n.ResponseRequest=null;if(ex.Status==401||ex.Status==403){Disconnect(true);OpenSettings();}SetStatus(ex.Message);MessageBox.Show(popup.Visible?(IWin32Window)popup:this,ex.Message+"\n전송 성공 전에는 호출을 처리 완료로 표시하지 않습니다.","응답 확인");}}
   catch{if(epoch==generation){SetStatus("응답 전송 결과를 확인하지 못했습니다. 현황판 상태를 확인한 후 다시 시도하세요.");MessageBox.Show(popup.Visible?(IWin32Window)popup:this,connectionText,"응답 확인");}}
   finally{responding=false;if(epoch==generation)ShowPending();}}
  void Disconnect(bool forget){lock180=false;modeEpoch180++;lastCallVoice=null;authoritativeReplyEvents145=false;CloseFix67Quick();if(exiting)Program.Record("EXIT_QUICK_WINDOW_CLOSED");ClearDismissUndo();if(!preserveUnifiedWorkspace)SuspendUnified();if(liveChat!=null){liveChat.Shutdown();liveChat=null;}staffNoteUnread=-1;staffNoteRefresh=false;if(liveDock!=null&&!liveDock.IsDisposed)liveDock.SetStaffNoteUnread(-1);receivedChatIds.Clear();receivedChatOrder.Clear();ClearLiveData();teamChanges.Clear();sentCalls.Clear();teamMissing=false;myId="";if(alertList!=null)alertList.ClearItems();generation++;connected=false;responding=false;if(connection!=null){connection.Cancel();connection.Dispose();connection=null;}if(exiting)Program.Record("EXIT_REQUESTS_CANCELLED");if(api!=null){api.Dispose();api=null;}bell.Stop();popup.Clear();pending.Clear();seen.Clear();seenOrder.Clear();audioHandled.Clear();overflow=0;server.Enabled=username.Enabled=station.Enabled=login.Enabled=true;if(forget)try{Storage.Forget();}catch{}SetStatus("연결 종료");}
  async Task Logout(){stationCookies=null;autoBlocked=true;remember.Checked=false;options.Remember=false;options.AutoStart=false;Storage.Startup(false);Storage.Save(options);if(api==null){Disconnect(true);return;}var active=api;try{await active.Json("/api/auth/logout",new {},CancellationToken.None);}catch{}Disconnect(true);password.Clear();SetStatus("로그아웃 완료 · 다시 로그인해야 호출을 받습니다.");}
  void SessionChanged(object sender,SessionSwitchEventArgs e){Ui(()=>{if(e.Reason==SessionSwitchReason.SessionLock){lastCallVoice=null;locked=true;CloseFix67Quick();ClearFinishWindow();ClearStaffPopup();ClearDismissUndo();Hide();if(unified!=null)unified.HideSensitive();if(liveChat!=null)liveChat.Hide();if(liveDock!=null)liveDock.ClearAndHide();if(alertList!=null){alertList.Hide();alertList.ClearItems();}popup.Clear();bell.Stop();}else if(e.Reason==SessionSwitchReason.SessionUnlock){locked=false;if(pending.Any(x=>x.AwaitingPresentation||!x.AudioAttempted))PresentWaitingCall();else if(pending.Count>0){SafePresent();if(pending[selected].Treatment)PlayNotice(pending[selected]);}}});}
  readonly NoticeSession noticeSession=new NoticeSession();
  async Task BeginNoticeSession(ReceiverApi active,int epoch,CancellationToken token){
   string scope=DismissScope;if(noticeSession.HasScope(scope))return;
   // Establish the server clock boundary before starting SSE and all recovery paths.
   long stamp=await active.NoticeStartTime(token);if(epoch!=generation)return;
   noticeSession.Begin(scope,stamp);bell.Stop();pending.Clear();popup.Clear();overflow=0;SetStatus("이전 미확인 알림 초기화 완료 · 새 호출 연결 중…");
  }
  DismissalLedger localDismissals;readonly HashSet<string> temporaryDismissals=new HashSet<string>();
  string DismissScope {get{return options.Server+"|"+options.User+"|"+options.Station;}}
  long DismissNow {get{return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();}}
  void LoadDismissals(){if(localDismissals!=null)return;localDismissals=new DismissalLedger();try{string p=Path.Combine(Storage.Dir,"dismissed-alarm-ids.bin");if(File.Exists(p)){byte[] plain=ProtectedData.Unprotect(File.ReadAllBytes(p),null,DataProtectionScope.CurrentUser);localDismissals.Items=new JavaScriptSerializer().Deserialize<Dictionary<string,long>>(Encoding.UTF8.GetString(plain))??new Dictionary<string,long>();Array.Clear(plain,0,plain.Length);}localDismissals.Prune(DismissNow);}catch(Exception ex){Program.Record("DISMISS_LOAD_FAILED",ex);}}
  bool IsLocallyDismissed(string id){LoadDismissals();return temporaryDismissals.Contains(DismissalLedger.Key(DismissScope,id))||localDismissals.Contains(DismissScope,id,DismissNow);}
  void SaveDismissals(){try{Directory.CreateDirectory(Storage.Dir);string path=Path.Combine(Storage.Dir,"dismissed-alarm-ids.bin"),tmp=path+".tmp";byte[] plain=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(localDismissals.Items));byte[] data=ProtectedData.Protect(plain,null,DataProtectionScope.CurrentUser);Array.Clear(plain,0,plain.Length);File.WriteAllBytes(tmp,data);if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);}catch(Exception ex){Program.Record("DISMISS_SAVE_FAILED",ex);SetStatus("알람은 닫았습니다. 재실행 후 숨김 유지 설정은 저장하지 못했습니다.");}}
  void DismissLocally(IEnumerable<Notice> notices,bool stopAll=true){
   LoadDismissals();
   var current=pending.Count>0?pending[Math.Min(selected,pending.Count-1)]:null;
   foreach(var n in notices.ToArray()){
    temporaryDismissals.Add(DismissalLedger.Key(DismissScope,n.Id));
    localDismissals.Add(DismissScope,n.Id,DismissNow);
    pending.Remove(n);audioHandled.Remove(n.Id);retryReceipts.Remove(n.Id);
    bell.Cancel(n.Id);
   }
   if(stopAll&&pending.Count==0)bell.Stop();
   selected=current!=null&&pending.Contains(current)?pending.IndexOf(current):0;
   SaveDismissals();popup.Clear();RefreshAlertList();SetStatus(connectionText);
  }
  bool CanBatchConfirm(Notice n){
   return !n.Demo&&!n.SystemNotice&&!n.ResponseOnly&&!n.Treatment&&!n.PatientInactive&&n.ResponseRequest==null&&n.ActionRequest==null&&
    (String.IsNullOrEmpty(n.TargetStation)||n.TargetStation==options.Station);
  }
  async Task ConfirmPendingCalls(){
   if(responding||locked||!connected||api==null||connection==null)return;
   var selectedCalls=pending.Where(CanBatchConfirm).ToArray();
   if(selectedCalls.Length==0)return;
   var active=api;var token=connection.Token;int epoch=generation;string station=options.Station;
   int confirmed=0,already=0,skipped=0;
   responding=true;ShowPending();
   try{
    for(int i=0;i<selectedCalls.Length;i+=100){
     var group=selectedCalls.Skip(i).Take(100).ToArray();
     var result=await active.Json("/api/queue/respond",new {station=station,calls=group.Select(n=>n.Response("acknowledged")).ToArray()},token);
     if(epoch!=generation||station!=options.Station)return;
     var close=new List<Notice>();
     foreach(string key in new[]{"confirmed","already","skipped"}){
      object raw;if(!result.TryGetValue(key,out raw))continue;
      foreach(var row in DictRows(raw)){
       var n=group.FirstOrDefault(x=>String.IsNullOrEmpty(x.QueueId)?Protocol.Str(row,"callId")==x.Id:
        Protocol.Str(row,"queueId")==x.QueueId&&Number(row,"calledAt")==x.At);
       if(n==null||close.Contains(n))continue;
       close.Add(n);if(key=="confirmed")confirmed++;else if(key=="already")already++;else skipped++;
      }
     }
     if(close.Count>0)DismissLocally(close,false);
    }
   }catch(Exception ex){if(epoch==generation)Problem(ex);}
   finally{
    if(epoch==generation){responding=false;ShowPending();SetStatus("확인 저장 "+confirmed+"건 · 이전 응답 "+already+"건 · 만료·변경 "+skipped+"건");}
   }
  }
  void ForceDismiss(bool all){if(locked)return;var items=all?pending.ToArray():pending.Count>0?new[]{pending[Math.Min(selected,pending.Count-1)]}:new Notice[0];if(items.Length>0&&MessageBox.Show(popup.Visible?(IWin32Window)popup:this,(all?"미확인 알람 "+items.Length+"건":"현재 알람")+"을 이 PC에서 강제로 닫을까요?\n24시간 동안 같은 알람은 다시 표시하지 않습니다.\n다른 PC의 확인 상태와 Flow 치료 기록은 바꾸지 않습니다.\n전송 중인 요청은 이미 서버에 저장됐을 수 있습니다.","알람 강제 닫기",MessageBoxButtons.YesNo,MessageBoxIcon.Warning)!=DialogResult.Yes)return;DismissLocally(items);lostWarned=true;}
  void ResetDismissals(){if(MessageBox.Show(this,"이 PC에서 숨긴 알람의 표시를 다시 허용할까요? 미처리 알람이 다시 나타날 수 있습니다.","강제 숨김 해제",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;ClearDismissUndo();LoadDismissals();localDismissals.Items.Clear();temporaryDismissals.Clear();seen.Clear();seenOrder.Clear();SaveDismissals();liveRevision=-1;SetStatus("숨김을 해제했습니다. 다음 조회에서 미처리 알람을 다시 확인합니다.");}
  void CloseApp(){if(exiting)return;exiting=true;Program.Record("EXIT_REQUESTED");if(unified!=null)unified.Shutdown();autoRetry.Stop();autoRetry.Dispose();reminder.Stop();reminder.Dispose();SystemEvents.SessionSwitch-=SessionChanged;Disconnect(false);Program.Record("EXIT_RECEIVER_CLOSED");tray.Visible=false;tray.Dispose();if(alertList!=null)alertList.Dispose();popup.Dispose();if(liveDock!=null)liveDock.Dispose();liveTimer.Stop();liveTimer.Dispose();bell.Dispose();Close();}
 }
 public static class Program {
  public static void Record(string stage,Exception error=null){try{Directory.CreateDirectory(Storage.Dir);string log=Path.Combine(Storage.Dir,"startup.log");if(File.Exists(log)&&new FileInfo(log).Length>1048576)File.Delete(log);var text=DateTime.Now.ToString("s")+" | "+stage;if(error!=null)text+=" | "+error.GetType().FullName+" | HRESULT="+error.HResult.ToString("X8")+Environment.NewLine+error.StackTrace;if(error is TypeLoadException)text+=" | Type="+((TypeLoadException)error).TypeName;File.AppendAllText(Path.Combine(Storage.Dir,"startup.log"),text+Environment.NewLine,Encoding.UTF8);}catch{}}
  static void Failure(Exception error){Record("ERROR",error);MessageBox.Show("프로그램 실행 중 오류가 발생했습니다.\n오류 종류: "+error.GetType().Name+"\n진단 파일: "+Path.Combine(Storage.Dir,"startup.log")+"\n이 화면 또는 진단 파일을 보내 주세요.","RE:FOUM 실행 오류",MessageBoxButtons.OK,MessageBoxIcon.Error);}
  [STAThread]public static void Main(string[] args){
   try{
    Record("START Flow Unified FileVersion="+System.Diagnostics.FileVersionInfo.GetVersionInfo(Application.ExecutablePath).FileVersion+" PID="+System.Diagnostics.Process.GetCurrentProcess().Id);
    Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
    Application.ThreadException+=(s,e)=>{Failure(e.Exception);Application.Exit();};
    AppDomain.CurrentDomain.UnhandledException+=(s,e)=>{var ex=e.ExceptionObject as Exception;Record("UNHANDLED",ex);};
    bool first;using(var mutex=new Mutex(true,"Local\\REFOUMReceiver_010",out first)){
     if(!first){Record("ALREADY RUNNING");try{using(var signal=EventWaitHandle.OpenExisting("Local\\REFOUMUnified_OpenFlow"))signal.Set();}catch{MessageBox.Show("기존 Signal 또는 통합 앱이 실행 중입니다. 트레이에서 확인하세요.");}return;}
     ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;UnifiedMigration.ImportOnce();
     Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
     Record("BUILD WINDOW");using(var activate=new EventWaitHandle(false,EventResetMode.AutoReset,"Local\\REFOUMUnified_OpenFlow")){var window=new MainWindow(args.Contains("--tray"));var registration=ThreadPool.RegisterWaitForSingleObject(activate,(state,timedOut)=>{try{if(window.IsHandleCreated&&!window.IsDisposed)window.BeginInvoke(new Action(window.ActivateUnified));}catch{}},null,-1,false);window.Shown+=(sender,e)=>Record("WINDOW SHOWN");try{Application.Run(window);}finally{registration.Unregister(null);}Record("EXIT");}
    }
   }catch(Exception ex){Failure(ex);}
  }
 }
}

// v181. Only an installed staff receiver can arm this path. The authenticated local server
// sets a policy and target version. Executable content is fetched independently from the
// product repository, verified again in the helper, then run through the existing staff gate.
namespace RefoumReceiver {
 public sealed partial class MainWindow {
  [StructLayout(LayoutKind.Sequential)] struct IdleInput181 {public uint cbSize;public uint tick;}
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref IdleInput181 value);
  static double IdleSeconds181(){
   var value=new IdleInput181{cbSize=(uint)Marshal.SizeOf(typeof(IdleInput181))};
   return GetLastInputInfo(ref value)?unchecked((uint)Environment.TickCount-value.tick)/1000.0:0;
  }
  readonly System.Windows.Forms.Timer updatePulse181=new System.Windows.Forms.Timer{Interval=60000};
  bool updating181,explicit181,ticket183,manual183;
  string failure183="";
  long seenRequest183;
  string planned181="",expected181="",folder181="",phase181="waiting",ticket181="";
  DateTime next181=DateTime.MinValue;
  static string UpdateHome181 {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"REFOUM-Flow-Integrated","StaffUpdates");}}
  bool InstalledStaff181(){
   var installed=Path.Combine(Path.GetDirectoryName(UpdateHome181),"App","REFOUM-Flow-Unified.exe");
   return IsStaffInstallation()&&String.Equals(installed,Application.ExecutablePath,StringComparison.OrdinalIgnoreCase)
    &&File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"fix67-staff-r10.json"));
  }
  void InitStaff181(){
   if(!InstalledStaff181())return;
   Guid id;
   if(Guid.TryParseExact(Environment.GetEnvironmentVariable("RF_STAFF_UPDATE_TICKET"),"N",out id)){
    ticket181=Path.Combine(UpdateHome181,id.ToString("N"));ticket183=Directory.Exists(ticket181);
    Environment.SetEnvironmentVariable("RF_STAFF_UPDATE_TICKET",null);
    var startup=new System.Windows.Forms.Timer{Interval=105000};
    startup.Tick+=(s,e)=>{
     startup.Stop();startup.Dispose();
     if(!exiting&&!connected&&ticket181!=""&&IdleSeconds181()>110&&pending.Count==0&&!responding&&!Visible&&!loggingIn&&!switching)
      CloseApp();
    };startup.Start();
   }
   try{
    var path=Path.Combine(UpdateHome181,"later.txt");DateTime date;
    if(File.Exists(path)&&DateTime.TryParseExact(File.ReadAllText(path),"yyyyMMdd",null,System.Globalization.DateTimeStyles.None,out date)&&date==DateTime.Today){next181=date.AddDays(1);phase181="deferred";}
   }catch(Exception ex){Program.Record("UPDATE_SCHEDULE",ex);}
   updatePulse181.Tick+=async(s,e)=>await StaffUpdate181();
   FormClosed+=(s,e)=>{updatePulse181.Stop();updatePulse181.Dispose();};
  }
  void Online181(){
   if(!InstalledStaff181())return;
   try{
    if(ticket181!=""){
     if(Directory.Exists(ticket181))File.WriteAllText(Path.Combine(ticket181,"connected"),UnifiedCore.InstalledBuild,Encoding.ASCII);
     ticket181="";
    }
    if(!updatePulse181.Enabled){
     try{
      Directory.CreateDirectory(UpdateHome181);
      var mark=Path.Combine(UpdateHome181,"last-build.txt");
      manual183=!ticket183&&File.Exists(mark)&&File.ReadAllText(mark)!=UnifiedCore.InstalledBuild;
      File.WriteAllText(mark,UnifiedCore.InstalledBuild,Encoding.ASCII);
     }catch(Exception ex){Program.Record("STAFF_BUILD_NOTE",ex);}
     updatePulse181.Start();var initial=StaffUpdate181();}
   }catch(Exception ex){Program.Record("STAFF_UPDATE_CHECK",ex);}
  }
  static bool Release181(string release,string installed){
   Version v,local;
   return !String.IsNullOrEmpty(release)&&System.Text.RegularExpressions.Regex.IsMatch(release,@"\A1\.9\.[1-9][0-9]{2,3}\z")
    &&Version.TryParse(release+".0",out v)&&Version.TryParse(installed,out local)&&v>local;
  }
  static string Hash181(string path){
   using(var file=File.OpenRead(path))using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(file)).Replace("-","").ToLowerInvariant();
  }
  static void Space193(string folder,long minimum){
   var root=Path.GetPathRoot(Path.GetFullPath(folder));
   if(new DriveInfo(root).AvailableFreeSpace<minimum)throw new IOException("STAFF_SPACE_193");
  }
  static void Receive181(string uri,string file,long max){
   for(int attempt=0;;attempt++){
    string temp=file+"."+Guid.NewGuid().ToString("N")+".partial";
    try{
     ReceiveOnce193(uri,temp,max);
     File.Move(temp,file);return;
    }catch(WebException net){
     var response=net.Response as HttpWebResponse;
     int code=response==null?0:(int)response.StatusCode;
     if(response!=null)response.Dispose();
     if(attempt>=2 || (code!=0&&code!=408&&code!=429&&code<500))throw;
    }catch(EndOfStreamException){if(attempt>=2)throw;}
    finally{try{if(File.Exists(temp))File.Delete(temp);}catch(IOException){}}
    System.Threading.Thread.Sleep(600*(1<<attempt));
   }
  }
  static void ReceiveOnce193(string uri,string file,long max){
   var request=(HttpWebRequest)WebRequest.Create(uri);
   request.Method="GET";request.AllowAutoRedirect=false;request.Timeout=30000;request.ReadWriteTimeout=30000;
   request.UserAgent="REFOUM-Staff-Update";request.UseDefaultCredentials=false;
   using(var response=(HttpWebResponse)request.GetResponse()){
    if(response.StatusCode!=HttpStatusCode.OK||response.ContentLength>max)throw new InvalidDataException("Unexpected release response");
    using(var source=response.GetResponseStream())using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
     byte[] buffer=new byte[32768];int read;
     while((read=source.Read(buffer,0,buffer.Length))>0){
      if(output.Length+read>max)throw new InvalidDataException("Package limit exceeded");
      output.Write(buffer,0,read);
     }
     if(response.ContentLength>=0&&output.Length!=response.ContentLength)throw new EndOfStreamException();
     output.Flush(true);
    }
   }
  }
  static string Fetch181(string version,string folder){
   if(!Release181(version,UnifiedCore.InstalledBuild))throw new InvalidDataException("Not a new staff build");
   var prefix="https://raw.githubusercontent.com/jjh116593-commits/REFOUM-FLOW/verify/v"+version+"-standard/releases/v"+version+"/";
   var name="REFOUM_SIGNAL_v"+version+"_Install_Update.zip";
   Directory.CreateDirectory(folder);
   Space193(folder,192L*1024*1024);
   var manifest=Path.Combine(folder,"SHA256SUMS.txt");
   Receive181(prefix+"SHA256SUMS.txt",manifest,8192);
   var line=File.ReadAllLines(manifest).Single(l=>l.EndsWith("  "+name,StringComparison.Ordinal));
   var digest=line.Substring(0,64);
   if(line!=digest+"  "+name||!System.Text.RegularExpressions.Regex.IsMatch(digest,@"\A[0-9a-f]{64}\z"))throw new InvalidDataException("Invalid staff manifest");
   var archive=Path.Combine(folder,"staff.zip");Receive181(prefix+name,archive,64000000);
   if(Hash181(archive)!=digest)throw new InvalidDataException("Staff digest mismatch");
   return digest;
  }
  static IEnumerable<Microsoft.Web.WebView2.WinForms.WebView2> Views181(Control c){
   var web=c as Microsoft.Web.WebView2.WinForms.WebView2;
   if(web!=null){yield return web;yield break;}
   foreach(Control x in c.Controls)foreach(var child in Views181(x))yield return child;
  }
  async Task<bool> Clear181(){
   if(!Ready181())return false;
   if(unified!=null&&!unified.IsDisposed&&unified.WebWork181)return false;
   foreach(var w in Application.OpenForms.Cast<Form>().SelectMany(f=>Views181(f)).ToArray()){
    if(w.IsDisposed||w.CoreWebView2==null||w.Source==null||!UnifiedCore.SameOrigin(api.Server,w.Source.AbsoluteUri))return false;
    var task=w.CoreWebView2.ExecuteScriptAsync(@"(()=>{
     function safe(d){
      if(!d||d.readyState!=='complete'||d.querySelector('dialog[open],.m180Sheet:not([hidden]),.d18box[open]'))return false;
      if(Array.from(d.querySelectorAll('textarea,input:not([type]),input[type=text],input[type=search],input[type=password],[contenteditable=true]')).some(n=>(n.value||n.textContent||'').trim()&&(!n.defaultValue||n.value!==n.defaultValue)))return false;
      return Array.from(d.querySelectorAll('iframe')).every(f=>safe(f.contentDocument));
     }
     try{return safe(document)}catch{return false}
    })()");
    if(await Task.WhenAny(task,Task.Delay(3000))!=task||await task!="true")return false;
   }
   return Ready181();
  }
  bool Ready181(){
   return !exiting&&!IsDisposed&&api!=null&&connected&&!loggingIn&&!switching&&!responding&&!locked&&!lock180&&pending.Count==0&&overflow==0&&!Visible&&options.Remember&&Storage.HasCredential();
  }
  static bool IsOn181(Dictionary<string,object> cfg){object v;return cfg.TryGetValue("enabled",out v)&&v is bool&&(bool)v;}
  async Task<Dictionary<string,object>> Poll181(ReceiverApi server,string stage){
   Guid id;if(!Guid.TryParse(options.Device,out id))throw new InvalidDataException();
   return await server.Json("/api/staff/pc180",new{op="agent",actor=myId,id=id.ToString("N").Substring(0,24),station=options.Station,app=UnifiedCore.InstalledBuild,stage=stage,protocol=183,ticket=ticket183,manual=manual183,reason=failure183},connection.Token);
  }
  bool Due181(Dictionary<string,object> rule){
   int hour=Convert.ToInt32(rule["hour"]),idle=Convert.ToInt32(rule["idle"]);
   return IsOn181(rule)&&planned181==Protocol.Str(rule,"version")&&rule.ContainsKey("hold")&&Protocol.Str(rule,"hold")==""&&hour>=0&&hour<=23&&DateTime.Now.Hour>=hour
    &&idle>=10&&idle<=120&&IdleSeconds181()>=idle*60&&DateTime.Now>=next181&&Ready181();
  }
  async Task<bool> Warn181(int epoch){
   using(var form=new Form{Text="직원 PC 업데이트",StartPosition=FormStartPosition.CenterScreen,Size=new Size(454,270),MaximizeBox=false,MinimizeBox=false,TopMost=true,FormBorderStyle=FormBorderStyle.FixedDialog,BackColor=Color.White,Font=new Font("Malgun Gothic",10)}){
    var title=new Label{Text="직원 PC 업데이트",Dock=DockStyle.Top,Height=46,Padding=new Padding(16,0,0,0),TextAlign=ContentAlignment.MiddleLeft,ForeColor=Color.White,BackColor=Color.FromArgb(33,88,70)};
    var message=new Label{Location=new Point(20,61),Size=new Size(398,110),ForeColor=Color.FromArgb(25,57,48)};
    var cancel=new Button{Text="내일로 연기",Location=new Point(165,175),Size=new Size(116,36)};
    var now=new Button{Text="지금 설치",Location=new Point(294,175),Size=new Size(120,36),BackColor=title.BackColor,ForeColor=Color.White,FlatStyle=FlatStyle.Flat};
    explicit181=false;bool later=false,accepted=false;
    cancel.Click+=(s,e)=>later=true;now.Click+=(s,e)=>accepted=true;
    form.Controls.AddRange(new Control[]{title,message,cancel,now});form.Show();
    var until=DateTime.UtcNow.AddMinutes(1);
    while(DateTime.UtcNow<until&&Ready181()&&epoch==generation){
     if(later||form.IsDisposed||!form.Visible){
      next181=DateTime.Today.AddDays(1);phase181="deferred";
      File.WriteAllText(Path.Combine(UpdateHome181,"later.txt"),DateTime.Today.ToString("yyyyMMdd"));return false;
     }
     if(accepted){explicit181=true;return true;}
     message.Text="SIGNAL   "+UnifiedCore.InstalledBuild+"  →  "+planned181+"\r\n\r\n"+Math.Ceiling((until-DateTime.UtcNow).TotalSeconds)+"초 후 앱을 다시 시작합니다. 업무를 시작하거나 새 호출을 받으면 설치를 미룹니다.";
     if(IdleSeconds181()<3&&!form.Bounds.Contains(Control.MousePosition))return false;
     await Task.Delay(450);
    }
    return DateTime.UtcNow>=until&&epoch==generation&&Ready181();
   }
  }
  async Task StaffUpdate181(){
   if(updating181||!connected||exiting||api==null||connection==null||!InstalledStaff181())return;
   var server=api;int epoch=generation;
   updating181=true;
   try{
    Dictionary<string,object> rule=null;
    try{rule=await Poll181(server,phase181);}
    catch(ApiException old){
     if(old.Status!=426||epoch!=generation)throw;
    }
    if(rule==null){
     // Revalidate the same user and permissions on the upgraded server.
     var principal=await server.Verify(connection.Token);
     if(epoch!=generation||Protocol.Str(principal,"id")!=myId)return;
     rule=await Poll181(server,phase181);
    }
    if(epoch!=generation||exiting)return;
    string goal=Protocol.Str(rule,"version");
    if(!Release181(goal,UnifiedCore.InstalledBuild)){phase181="current";ticket183=false;manual183=false;return;}
    if(!IsOn181(rule)){phase181="waiting";return;}
    object req183;
    if(rule.TryGetValue("request",out req183)&&Convert.ToInt64(req183)>seenRequest183){
     seenRequest183=Convert.ToInt64(req183);
     if(phase181=="error")next181=DateTime.MinValue;
    }
    if(DateTime.Now<next181)return;
    if(!options.Remember||!Storage.HasCredential()){phase181="login";return;}
    if(planned181!=goal||String.IsNullOrEmpty(expected181)){
     phase181="downloading";await Poll181(server,phase181);
     var path=Path.Combine(UpdateHome181,Guid.NewGuid().ToString("N"));
     string hash;
     try {hash=await Task.Run(()=>Fetch181(goal,path));}
     catch {
      // Only remove incomplete downloads from our fresh, random attempt.
      foreach(string item in new[]{"staff.zip","SHA256SUMS.txt"})try{File.Delete(Path.Combine(path,item));}catch(IOException){}
      if(Directory.Exists(path))Directory.Delete(path,false);
      throw;
     }
     if(epoch!=generation||exiting)return;
     planned181=goal;expected181=hash;folder181=path;
     phase181="ready";await Poll181(server,phase181);
     if(epoch!=generation||exiting)return;
    }
    phase181=Protocol.Str(rule,"hold")!=""?"working":"ready";
    if(!Due181(rule)||!await Clear181()||epoch!=generation)return;
    bool ok=await Warn181(epoch);
    if(!ok||epoch!=generation||!await Clear181())return;
    // A deliberate press on Install now is allowed to reset Windows idle time.
    var fresh=await Poll181(server,"installing");
    if(epoch!=generation||!Ready181()||!IsOn181(fresh)||Protocol.Str(fresh,"version")!=goal||
     !fresh.ContainsKey("hold")||Protocol.Str(fresh,"hold")!=""||!Equals(fresh["idle"],rule["idle"])||
     !Equals(fresh["hour"],rule["hour"])||DateTime.Now.Hour<Convert.ToInt32(fresh["hour"]))return;
    if(!explicit181&&!Due181(fresh))return;
    Space193(folder181,192L*1024*1024);
    if(!await Clear181()||epoch!=generation)return;
    var helper=Path.Combine(folder181,"StaffUpdate.ps1");
    File.WriteAllText(helper,Script181,Encoding.UTF8);
    if(Hash181(Path.Combine(folder181,"staff.zip"))!=expected181){expected181="";throw new InvalidDataException("Invalid staff archive");}
    if(epoch!=generation||!Ready181()||!explicit181&&!Due181(fresh))return;
    var start=new System.Diagnostics.ProcessStartInfo(Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe"),
     "-STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File \""+helper+"\" -Version "+goal+" -Digest "+expected181+" -Receiver "+System.Diagnostics.Process.GetCurrentProcess().Id);
    start.UseShellExecute=false;start.CreateNoWindow=true;start.WorkingDirectory=folder181;
    using(var child=System.Diagnostics.Process.Start(start)){if(child==null)throw new IOException("Updater failed to launch");}
    CloseApp();
   }catch(Exception ex){failure183=ex.Message=="STAFF_SPACE_193"?"space":ex is WebException||ex is EndOfStreamException?"network":ex is InvalidDataException?(ex.Message.Contains("digest")?"integrity":"package"):ex is IOException||ex is UnauthorizedAccessException?"storage":"unknown";phase181="error";next181=DateTime.Now.AddMinutes(15);Program.Record("UPDATE_181",ex);}
   finally{updating181=false;}
  }
  const string Script181=@"# Run from an isolated, per-attempt directory. No URL, command, or install path is supplied by the server.
param([Parameter(Mandatory=$true)][string]$Version,
      [Parameter(Mandatory=$true)][string]$Digest,
      [Parameter(Mandatory=$true)][int]$Receiver)
$ErrorActionPreference='Stop'
if($Version -cnotmatch '^1\.9\.[0-9]{3,4}$' -or $Digest -cnotmatch '^[a-f0-9]{64}$'){throw 'Invalid release'}
$base=Join-Path $env:LOCALAPPDATA 'REFOUM-Flow-Integrated'
$app=Join-Path $base 'App'
$exe=Join-Path $app 'REFOUM-Flow-Unified.exe'
$archive=Join-Path $PSScriptRoot 'staff.zip'
$unpacked=Join-Path $PSScriptRoot 'stage'
$ack=Join-Path $PSScriptRoot 'connected'
$ps=Join-Path $PSHOME 'powershell.exe'
$scriptFile=Join-Path $unpacked ""SIGNAL_$Version\STAFF_FIX67_QUICK_WORK.ps1""
function Test-StaffArchive {
 if((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $Digest){throw 'Archive changed'}
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $zip=[IO.Compression.ZipFile]::OpenRead($archive)
 try {
  $bytes=[long]0
  foreach($file in $zip.Entries){
   $name=$file.FullName
   if(!$name.StartsWith(""SIGNAL_$Version/"",[StringComparison]::Ordinal) -or $name -match '[:\\]|(^|/)\.{1,2}(/|$)' -or ($file.ExternalAttributes -band 0xf0000000) -eq 0xa0000000){throw 'Unexpected archive path'}
   $bytes+=$file.Length
   if($bytes -gt 268435456){throw 'Unexpected expanded size'}
  }
  $volume=New-Object IO.DriveInfo ([IO.Path]::GetPathRoot($PSScriptRoot))
  if($volume.AvailableFreeSpace -lt (64MB+3*$bytes)){throw 'Insufficient disk space'}
 }finally{$zip.Dispose()}
}
function Invoke-StaffInstall([string]$Mode) {
 $env:REFOUM_UPDATE_BACKGROUND='1'
 & $ps -STA -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $scriptFile -Mode $Mode *> (Join-Path $PSScriptRoot ""$Mode.log"")
 if($LASTEXITCODE -ne 0){throw ""Staff installer failed in $Mode""}
}
function Start-Receiver {
 Start-Process -FilePath $exe -ArgumentList '--tray' -WorkingDirectory $app -PassThru
}
function Test-Source {
 if((Get-Content -LiteralPath (Join-Path $app 'role.txt') -Raw).Trim() -cne 'staff'){throw 'Staff role required'}
 if([version]((Get-Item -LiteralPath $exe).VersionInfo.FileVersion) -ge [version]""$Version.0""){throw 'Newer version required'}
}
$installed=$false
$activity=Join-Path $base 'staff-update.log'
function Write-Stage([string]$step) {
 Add-Content -LiteralPath $activity -Value (""{0:u} {1} {2}"" -f [datetime]::UtcNow,$Version,$step) -Encoding UTF8
}
$old=Get-Process -Id $Receiver -ErrorAction SilentlyContinue
if($old -and !$old.WaitForExit(60000)){throw 'Receiver still active'}
try {
 Test-Source
 Test-StaffArchive
 [IO.Compression.ZipFile]::ExtractToDirectory($archive,$unpacked)
 $proof=Get-Content -LiteralPath (Join-Path (Split-Path $scriptFile) 'RELEASE_APPROVAL.json') -Raw -Encoding UTF8 | ConvertFrom-Json
 if($proof.version -cne $Version -or $proof.platform -cne 'win32' -or $proof.sourceCommit -cnotmatch '^[0-9a-f]{40}$' -or $proof.checks.'staff-cycle' -ne 'pass' -or $proof.runUrl -cnotmatch '^https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/[0-9]+$'){throw 'Missing Windows release approval'}
 # The shipped staff installer verifies its inventory and the old installation before its atomic swap.
 Test-Source
 Invoke-StaffInstall StaffUpgrade
 $installed=$true
 Invoke-StaffInstall VerifyInstalled
 if((Get-Item -LiteralPath $exe).VersionInfo.FileVersion -ne ""$Version.0""){throw 'Installed version mismatch'}
 Write-Stage 'verified'
 $env:RF_STAFF_UPDATE_TICKET=Split-Path -Leaf $PSScriptRoot
 $child=Start-Receiver
 Remove-Item Env:\RF_STAFF_UPDATE_TICKET
 for($i=0;$i -lt 150;$i++){
  if((Test-Path -LiteralPath $ack) -and (Get-Content -LiteralPath $ack -Raw) -eq ""$Version.0""){Write-Stage 'connected';exit 0}
  if($child.HasExited){break}
  Start-Sleep -Seconds 1
 }
 if(!$child.HasExited){
  # Never terminate an app in which somebody might now be working.
  Write-Stage 'reconnect-check-required';exit 2
 }
 throw 'No verified reconnection'
}catch{
 Write-Stage ('failed at line '+$_.InvocationInfo.ScriptLineNumber+' '+$_.Exception.GetType().Name)
 if($installed){Invoke-StaffInstall Rollback;Write-Stage 'rolled-back'}
 if(Test-Path -LiteralPath $exe){$null=Start-Receiver}
 exit 1
}
";
 }
 public sealed partial class UnifiedWindow {
  internal bool WebWork181{get{return launch180.Count>0||beside180!=null||auxiliary.Count>0;}}
 }
}
