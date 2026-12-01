using System;using System.IO;using System.Drawing;using System.Linq;using System.Collections.Generic;using System.Diagnostics;using System.Reflection;using System.Threading;using System.Windows.Forms;using System.Web.Script.Serialization;using Microsoft.Web.WebView2.WinForms;using RefoumReceiver;
class Ui140 {
 static string output;static List<string> errors=new List<string>();static int checks;static bool before;
 static object Field(object o,string name){return o.GetType().GetField(name,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(o);}
 static void Set(object o,string name,object value){o.GetType().GetField(name,BindingFlags.Instance|BindingFlags.NonPublic).SetValue(o,value);}
 static void Call(object o,string name,params object[] args){o.GetType().GetMethod(name,BindingFlags.Instance|BindingFlags.NonPublic).Invoke(o,args);}
 static IEnumerable<Control> All(Control c){foreach(Control x in c.Controls){yield return x;foreach(var y in All(x))yield return y;}}
 static void Pump(int ms){var w=Stopwatch.StartNew();do{Application.DoEvents();Thread.Sleep(5);}while(w.ElapsedMilliseconds<ms);}
 static void Check(bool value,string message){checks++;if(!before&&!value)throw new Exception(message);}
 [STAThread]static int Main(string[] args){string app=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe"),name=AssemblyName.GetAssemblyName(app).Name;AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>new AssemblyName(e.Name).Name==name?Assembly.LoadFrom(app):null;return Run(args);}
 [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
 static int Run(string[] args){output=args[0];before=args.Length>1&&args[1]=="before";Directory.CreateDirectory(output);Environment.SetEnvironmentVariable("LOCALAPPDATA",Path.Combine(output,"isolated-local-appdata"));Application.EnableVisualStyles();Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);Application.ThreadException+=(s,e)=>errors.Add(e.Exception.ToString());
  string failure=null;bool passed=false;var results=new List<object>();
  try{foreach(int width in new[]{1280,1440,1920,680}){
   var window=new UnifiedWindow();try{window.ClientSize=new Size(width,720);Set(window,"origin",new Uri("http://127.0.0.1:9/"));Set(window,"identity","SYNTHETIC-UI140");Set(window,"web",new WebView2{Dock=DockStyle.Fill});Call(window,"PrepareR10Workspace");window.Show();Pump(100);window.ClientSize=new Size(width,720);Pump(100);Call(window,"OpenR10Link","",true);Pump(400);
    var tabs=(WorkspaceTabs)Field(window,"r10Tabs");var pane=All(window).OfType<WorkspaceWebPane>().First();var address=All(pane).OfType<TextBox>().First();address.Text="https://example.com/reference?source=synthetic&long=preserved-complete-address";
    var controls=All(window).OfType<SoftButton>().Where(b=>b.Visible).ToArray();foreach(var b in controls){Check(!String.IsNullOrEmpty(b.AccessibleName)||!String.IsNullOrEmpty(b.Text),"missing accessible name");Check(b.Height>=30,"short control: "+b.Text);Check(b.Bounds.Right<=b.Parent.ClientSize.Width+2,"overflow: "+b.Text);}
    Check(address.Width>120,"address field too narrow");Check(tabs.SelectedIndex>0,"external tab not selected");
    using(var bitmap=new Bitmap(window.Width,window.Height)){window.DrawToBitmap(bitmap,new Rectangle(0,0,bitmap.Width,bitmap.Height));bitmap.Save(Path.Combine(output,(before?"before":"after")+"-"+width+".png"));}
    results.Add(new{requestedWidth=width,actualClientWidth=window.ClientSize.Width,deviceDpi=window.DeviceDpi,buttonCount=controls.Length,addressWidth=address.Width,source="actual Windows Forms controls; synthetic blank web content"});
    tabs.SelectedIndex=0;Pump(30);Check(tabs.SelectedIndex==0,"business tab missing");
   }finally{window.Shutdown();window.Dispose();Pump(80);}
  }Check(errors.Count==0,"native UI exceptions");passed=true;}catch(Exception ex){failure=ex.ToString();}
  var result=new{passed,before,checks,failure,nativeErrors=errors,cases=results,manualWindowsDpi125And150Verified=false};File.WriteAllText(Path.Combine(output,"ui-result.json"),new JavaScriptSerializer().Serialize(result));Console.WriteLine(new JavaScriptSerializer().Serialize(result));return passed?0:1;
 }
}
