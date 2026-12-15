using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using RefoumReceiver;

// Run in a disposable interactive Windows desktop with test-only data.
static class WindowsNativeGlassSmoke {
 static void Check(bool ok,string why){if(!ok)throw new Exception(why);}
 static T Field<T>(object o,string name){return (T)o.GetType().GetField(name,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(o);}
 static void Pump(){for(int i=0;i<4;i++){Application.DoEvents();Thread.Sleep(10);}}
 static void Snapshot(Popup popup,string dir,string label){
  using(var pixels=new Bitmap(popup.Width,popup.Height)){
   popup.DrawToBitmap(pixels,new Rectangle(Point.Empty,pixels.Size));
   pixels.Save(Path.Combine(dir,label+".png"));
  }
 }
 [STAThread] static int Main(string[] args){
  if(args.Length!=1||!Directory.Exists(args[0]))return 2;
  string output=args[0];
  try{
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   var options=new Options{Width=620,PopupMessagePoints=22,User="synthetic-station",Server="http://127.0.0.1:49152",Sound=false,Voice=false,EndSound=false,EndVoice=false};
   var view=PopupView144.For(options);
   Check(!view.GlassBetaOn&&!view.GlassBetaReduce,"A new local profile must have glass disabled");
   var notice=new Notice{CanReplySender=true,Id="glass-synthetic",Text="가상 환자님 입실 준비 안내입니다.",Demo=true,SourceStation="frontdesk",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
   using(var popup=new Popup()){
    var msg=Field<TextBox>(popup,"message");var draft=Field<TextBox>(popup,"replyInput");var send=Field<Button>(popup,"replyButton");
    string reply=null;popup.WorkReply+=s=>reply=s;
    popup.Present(notice,1,options,"",true,false);Pump();
    Check(popup.OnDesktop&&popup.CurrentNotice==notice&&msg.Visible&&draft.Visible,"Baseline call presentation failed");
    var scope=Field<CheckBox>(popup,"senderOnly");
    Check(scope.Visible&&!scope.Checked&&!notice.ReplySenderOnly,"Default scope is not department");
    typeof(CheckBox).GetMethod("OnClick",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(scope,new object[]{EventArgs.Empty});Pump();
    Check(notice.ReplySenderOnly&&scope.Checked,"Cannot select sender-only delivery");
    typeof(CheckBox).GetMethod("OnClick",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(scope,new object[]{EventArgs.Empty});Pump();
    Check(!notice.ReplySenderOnly&&!scope.Checked,"Cannot restore department delivery");
    draft.Text="가상 답신";draft.Select(2,1);
    string original=msg.Text;Size size=popup.ClientSize;var baseBackground=popup.BackColor;
    var refresh=typeof(Popup).GetMethod("RefreshGlassBeta",BindingFlags.NonPublic|BindingFlags.Instance);
    Snapshot(popup,output,"glass-baseline-off");
    view.GlassBetaOn=true;refresh.Invoke(popup,new object[]{options});Pump();
    Check(popup.BackColor==baseBackground,"Legacy opt-in auto-enabled upgraded palette");
    view.GlassDesignV2=true;refresh.Invoke(popup,new object[]{options});Pump();
    Check(popup.CurrentNotice==notice&&msg.Text==original&&popup.ClientSize==size,"Paint-only glass changed message or layout");
    Check(draft.Text=="가상 답신"&&draft.SelectionStart==2&&draft.SelectionLength==1,"Paint-only glass changed reply draft or selection");
    var tintBackground=popup.BackColor;
    if(SystemInformation.HighContrast)Check(popup.BackColor==SystemColors.Window&&msg.ForeColor==SystemColors.WindowText,"Windows high contrast not respected");
    else Check(tintBackground!=baseBackground,"On did not apply glass palette");
    Snapshot(popup,output,"glass-beta-on");
    view.GlassBetaReduce=true;refresh.Invoke(popup,new object[]{options});Pump();
    if(!SystemInformation.HighContrast)Check(popup.BackColor!=tintBackground&&popup.BackColor.A==255&&msg.BackColor.A==255,"Reduced mode must apply opaque palette");
    Snapshot(popup,output,"glass-reduced");
    view.GlassBetaOn=false;refresh.Invoke(popup,new object[]{options});Pump();
    Check(popup.BackColor==baseBackground,"Turning off did not restore the baseline palette");
    popup.WindowState=FormWindowState.Minimized;Pump();popup.Present(notice,1,options,"",true,false);Pump();
    Check(popup.OnDesktop&&popup.WindowState==FormWindowState.Normal&&draft.Text=="가상 답신","Minimized call/draft recovery regressed");
    send.PerformClick();Check(reply=="가상 답신","Paint-only setting broke the real reply event");
    File.WriteAllText(Path.Combine(output,"glass-smoke.txt"),"PASS actual WinForms synthetic alert, off/on/opaque state and screenshot, draft/caret, minimized recovery, existing reply event; highContrast="+SystemInformation.HighContrast+", deviceDpi="+popup.DeviceDpi+"; physical audibility not tested.");
   }
  }catch(Exception e){File.WriteAllText(Path.Combine(output,"glass-smoke.error.txt"),e.ToString());return 1;}
  return 0;
 }
}
