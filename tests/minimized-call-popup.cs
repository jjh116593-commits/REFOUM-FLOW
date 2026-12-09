using System;using System.IO;using System.Drawing;using System.Reflection;using System.Collections;using System.Windows.Forms;using RefoumReceiver;
class MinimizedCall {
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(o);}
 static object Call(object o,string n,params object[] args){return o.GetType().GetMethod(n,BindingFlags.NonPublic|BindingFlags.Instance).Invoke(o,args);}
 static void Check(bool ok,string message){if(!ok)throw new Exception(message);}
 [STAThread]static int Main(string[] args){string app=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe");AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>new AssemblyName(e.Name).Name==AssemblyName.GetAssemblyName(app).Name?Assembly.LoadFrom(app):null;return Run(args);}
 [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
 static int Run(string[] args){Directory.CreateDirectory(args[0]);Environment.SetEnvironmentVariable("LOCALAPPDATA",Path.Combine(args[0],"isolated-profile"));Application.EnableVisualStyles();try{
 using(var main=new MainWindow(true))using(var workspace=new Form{Text="Synthetic workspace"}){
 var options=(Options)Field(main,"options");options.Sound=false;options.EndSound=false;options.LargePopup=true;options.DockTopMost=true;
 var popup=(Popup)Field(main,"popup");var pending=(IList)Field(main,"pending");
 workspace.Show();workspace.WindowState=FormWindowState.Minimized;Application.DoEvents();
 var notice=new Notice{Id="synthetic-minimized-call",Text="가상 환자님 치료실로 들어오세요.",Name="가상 환자",Demo=true,At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
 Call(main,"AddNotice",notice);Application.DoEvents();Check(popup.Visible&&popup.WindowState!=FormWindowState.Minimized,"Call popup absent with minimized workspace");Check(workspace.WindowState==FormWindowState.Minimized,"Workspace unexpectedly restored");
 var reply=(TextBox)Field(popup,"replyInput");reply.Text="preserved draft";
 popup.Owner=workspace;popup.WindowState=FormWindowState.Minimized;Application.DoEvents();
 Check((bool)Call(main,"SafePresent"),"Presentation reported failure");Application.DoEvents();Check(popup.Visible&&popup.WindowState==FormWindowState.Normal&&popup.Owner==null,"Minimized/owned popup not restored independently");Check(reply.Text=="preserved draft","Draft lost");
 Call(main,"AddNotice",notice);Application.DoEvents();Check(pending.Count==1,"Duplicate call queued");
 popup.Clear();workspace.Hide();Call(main,"SafePresent");Application.DoEvents();Check(popup.Visible&&popup.WindowState==FormWindowState.Normal,"Call popup absent with hidden workspace");Check(!workspace.Visible,"Hidden workspace unexpectedly shown");Check(popup.TopMost,"Topmost setting lost");
 using(var bitmap=new Bitmap(popup.Width,popup.Height)){popup.DrawToBitmap(bitmap,new Rectangle(0,0,bitmap.Width,bitmap.Height));bitmap.Save(Path.Combine(args[0],"minimized-call-popup.png"));}
 File.WriteAllText(Path.Combine(args[0],"result.txt"),"PASS: minimized workspace, hidden workspace, minimized owned popup, draft preservation, duplicate call, topmost. DeviceDpi="+popup.DeviceDpi);
 Call(main,"CloseApp");}
 return 0;}catch(Exception ex){File.WriteAllText(Path.Combine(args[0],"exception.txt"),ex.ToString());Console.WriteLine(ex);return 1;}}
}
