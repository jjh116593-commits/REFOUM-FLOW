using System;using System.Linq;using System.IO;using System.Drawing;using System.Reflection;using System.Diagnostics;using System.Threading;using System.Threading.Tasks;using System.Windows.Forms;using System.Collections.Generic;using System.Web.Script.Serialization;using Microsoft.Web.WebView2.Core;using Microsoft.Web.WebView2.WinForms;using RefoumReceiver;
class Connected144 {
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(o);}
 static object Call(object o,string n,params object[] a){return o.GetType().GetMethod(n,BindingFlags.Instance|BindingFlags.NonPublic).Invoke(o,a);}
 static void Pump(){Application.DoEvents();Thread.Sleep(15);}
 static void Wait(Task t){var s=Stopwatch.StartNew();while(!t.IsCompleted&&s.ElapsedMilliseconds<90000)Pump();if(!t.IsCompleted)throw new Exception("Task timeout");if(t.IsFaulted)throw t.Exception.GetBaseException();}
 static void Until(Func<bool> f,string why){var s=Stopwatch.StartNew();while(!f()&&s.ElapsedMilliseconds<30000)Pump();if(!f())throw new Exception(why);}
 static void Check(bool value,string why){if(!value)throw new Exception(why);Console.WriteLine("PASS "+why);}
 static void Capture(Form w,string file){using(var b=new Bitmap(w.Width,w.Height)){w.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));b.Save(file);}}
 [STAThread]static int Main(string[] args){Application.EnableVisualStyles();int result=1;using(var pump=new Form{ShowInTaskbar=false,Opacity=0,Size=new Size(1,1)}){pump.Shown+=(s,e)=>pump.BeginInvoke(new Action(()=>{pump.Hide();SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());result=Run(args);pump.Close();}));Application.Run(pump);}return result;}
 static int Run(string[] args){string dir=args[1];Directory.CreateDirectory(dir);try{
  // Windows known folders need not follow an overridden LOCALAPPDATA; redirect only this test process's storage root.
  var storage=Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"),"REFOUM-Flow-Integrated","UserData");Directory.CreateDirectory(storage);typeof(Storage).GetField("Dir",BindingFlags.Public|BindingFlags.Static).SetValue(null,storage);
  using(var main=new MainWindow(true)){
  var o=(Options)Field(main,"options");o.Remember=false;((CheckBox)Field(main,"remember")).Checked=false;o.Sound=false;o.Voice=false;o.EndSound=false;o.EndVoice=false;main.Show();Pump();
  ((TextBox)Field(main,"server")).Text=args[0];((TextBox)Field(main,"username")).Text="owner";((TextBox)Field(main,"password")).Text="Synthetic144-Only!";((ComboBox)Field(main,"station")).SelectedIndex=0;
  Wait((Task)Call(main,"Login",true));Check(Field(main,"api")!=null&&!String.IsNullOrEmpty((string)Field(main,"myId")),"actual receiver authenticated to isolated server");
  Wait((Task)Call(main,"ShowUnifiedFlow",false));var unified=(UnifiedWindow)Field(main,"unified");Check(unified!=null&&unified.Visible,"actual integrated workspace started");var web=(WebView2)Field(unified,"web");Until(()=>web.CoreWebView2!=null,"Actual WebView failed to initialize");
  Until(()=>{var t=web.CoreWebView2.ExecuteScriptAsync("Boolean(document.querySelector('#workNavSurface') && window.PTCallReply)");Wait(t);return t.Result=="true";},"Actual FLOW UI did not render in Windows WebView");
  using(var pixels=new MemoryStream()){Wait(web.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,pixels));File.WriteAllBytes(Path.Combine(dir,"connected-webview.png"),pixels.ToArray());}
  Until(()=>(bool)Field(main,"connected"),"SSE receiver did not connect");var api=(ReceiverApi)Field(main,"api");var popup=(Popup)Field(main,"popup");
  var settle=Stopwatch.StartNew();while(settle.ElapsedMilliseconds<1200)Pump();var prior=((IEnumerable<Notice>)Field(main,"pending")).ToArray();if(prior.Length>0){Call(main,"DismissLocally",prior,true);Call(main,"SafePresent");}
  foreach(bool hidden in new[]{false,true}){
   if(hidden)unified.Hide();else unified.WindowState=FormWindowState.Minimized;
   var sent=api.Json("/api/desk/announce",new {callKind="general",name=hidden?"가상트레이환자":"가상최소화환자",template="{name}님 물리치료실로 안내 부탁드립니다.",targetStation="therapy"},CancellationToken.None);Wait(sent);string callId=Protocol.Str(sent.Result,"id");
   Until(()=>popup.Visible&&popup.WindowState==FormWindowState.Normal,"Real call popup did not restore");var msg=(TextBox)Field(popup,"message");Check(msg.Text.Contains(hidden?"가상트레이환자":"가상최소화환자"),"actual SSE call message displayed");Capture(popup,Path.Combine(dir,hidden?"tray-call.png":"minimized-call.png"));
   var input=(TextBox)Field(popup,"replyInput");string expected=hidden?"가상 트레이 답신":"가상 최소화 답신";input.Text=expected;((Button)Field(popup,"replyButton")).PerformClick();Until(()=>!(bool)Field(main,"responding")&&!((IEnumerable<Notice>)Field(main,"pending")).Any(n=>n.Id==callId),"Original call was not completed");
   var board=api.Json("/api/reply-operations?station=therapy&view=history&mask=off",null,CancellationToken.None);Wait(board);var rows=(System.Collections.IEnumerable)board.Result["rows"];bool persisted=false;foreach(var item in rows){var row=(Dictionary<string,object>)item;object raw;if(Protocol.Str(row,"id")==callId && row.TryGetValue("reply",out raw) && raw is Dictionary<string,object> && Protocol.Str((Dictionary<string,object>)raw,"text")==expected)persisted=true;}Check(persisted,"native reply persisted on actual server");
   var responses=((IEnumerable<Notice>)Field(main,"pending")).Where(n=>n.ResponseOnly).ToArray();if(responses.Length>0){Call(main,"DismissLocally",responses,true);Call(main,"SafePresent");}
   var delay=Stopwatch.StartNew();while(delay.ElapsedMilliseconds<1600)Pump();
  }
  Call(main,"CloseApp");
 }File.WriteAllText(Path.Combine(dir,"result.txt"),"PASS: real receiver login, integrated WebView loading actual FLOW, SSE with minimized and hidden workspace, popup message, native reply persisted in server state. Synthetic data only.");return 0;
 }catch(Exception ex){File.WriteAllText(Path.Combine(dir,"exception.txt"),ex.ToString());Console.Error.WriteLine(ex);return 1;}}
}
