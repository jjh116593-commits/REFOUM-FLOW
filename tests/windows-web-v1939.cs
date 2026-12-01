using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using RefoumReceiver;
class WebRegression139 {
 [DllImport("user32.dll")]static extern bool EnumChildWindows(IntPtr parent,FindWindow callback,IntPtr value);
 [DllImport("user32.dll")]static extern int GetClassName(IntPtr handle,StringBuilder name,int size);
 [DllImport("user32.dll")]static extern bool PostMessage(IntPtr handle,int message,IntPtr wparam,IntPtr lparam);
 delegate bool FindWindow(IntPtr handle,IntPtr value);
 static void NativeWebClick(WebView2 view){IntPtr target=IntPtr.Zero;EnumChildWindows(view.Handle,(h,v)=>{var name=new StringBuilder(256);GetClassName(h,name,256);if(name.ToString().Contains("RenderWidgetHost"))target=h;return true;},IntPtr.Zero);if(target==IntPtr.Zero)throw new Exception("native web render widget not found");var point=(IntPtr)((45<<16)|70);PostMessage(target,0x200,IntPtr.Zero,point);PostMessage(target,0x201,(IntPtr)1,point);PostMessage(target,0x202,IntPtr.Zero,point);}
 static List<string> errors=new List<string>();static int cases;static string output;
 static void Check(bool value,string label){if(!value)throw new Exception(label);cases++;}
 static void Pump(){Application.DoEvents();Thread.Sleep(10);}
 static void Until(Func<bool> ready,string label){var w=Stopwatch.StartNew();while(!ready()&&w.ElapsedMilliseconds<30000)Pump();if(!ready())throw new Exception(label);}
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(o);}
 static void Call(object o,string n,params object[] args){o.GetType().GetMethod(n,BindingFlags.NonPublic|BindingFlags.Instance).Invoke(o,args);}
 static void TaskDone(Task task){Until(()=>task.IsCompleted,"script timeout");task.GetAwaiter().GetResult();}
 [STAThread]static int Main(string[] args){
  var appFile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe");var appName=AssemblyName.GetAssemblyName(appFile).Name;AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>new AssemblyName(e.Name).Name==appName?Assembly.LoadFrom(appFile):null;
  return Run(args);
 }
 [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
 static int Run(string[] args){
  output=args[0];Directory.CreateDirectory(output);string profile=Path.Combine(Path.GetTempPath(),"refoum-web139-"+Guid.NewGuid().ToString("N"));TcpListener listener=null;Form owner=null;bool passed=false;string failure=null;

  Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);Application.ThreadException+=(s,e)=>errors.Add(e.Exception.ToString());Application.EnableVisualStyles();
  try{
   Uri uri;Check(!WorkspaceWebPane.SafeUrl("javascript:alert(1)",out uri),"javascript scheme");Check(!WorkspaceWebPane.SafeUrl("file:///C:/test",out uri),"file scheme");Check(!WorkspaceWebPane.SafeUrl("https://a:b@example.com",out uri),"userinfo");Check(WorkspaceWebPane.SafeUrl("http://127.0.0.1/",out uri),"approved LAN URL");Check(!WorkspaceWebPane.ExternalUrlAllowed("https://example.com/?patient_id=synthetic"),"external patient field");Check(!WorkspaceWebPane.ExternalUrlAllowed("https://example.com/?access_token=synthetic"),"external token");Check(WorkspaceWebPane.ExternalUrlAllowed("https://example.com/?q=reference"),"external reference");
   listener=new TcpListener(IPAddress.Loopback,0);listener.Start();int port=((IPEndPoint)listener.LocalEndpoint).Port;var local=listener;
   Task.Run(()=>{try{while(true){var client=local.AcceptTcpClient();Task.Run(()=>{using(client){var stream=client.GetStream();var buffer=new byte[8192];stream.Read(buffer,0,buffer.Length);var body=Encoding.UTF8.GetBytes("<!doctype html><title>Synthetic external page</title><button style='position:absolute;left:0;top:0;width:180px;height:90px' onclick=\"window.open('/second','_blank')\">Open reference</button>");var header=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: "+body.Length+"\r\nConnection: close\r\n\r\n");stream.Write(header,0,header.Length);stream.Write(body,0,body.Length);}});}}catch(SocketException){}catch(ObjectDisposedException){} });
   string url="http://127.0.0.1:"+port+"/first";owner=new Form{Text="Synthetic external lifecycle",Size=new Size(900,650)};var pane=new WorkspaceWebPane(url,profile);owner.Controls.Add(pane);owner.Show();
   Until(()=>Convert.ToBoolean(Field(pane,"browserFailed"))||((WebView2)Field(pane,"browser")).CoreWebView2!=null,"WebView initialization timeout");
   Check(!Convert.ToBoolean(Field(pane,"browserFailed")),"WebView2 environment initialization failed");var browser=(WebView2)Field(pane,"browser");var core=browser.CoreWebView2;Until(()=>core.Source==url&&core.DocumentTitle=="Synthetic external page","first URL did not load");
   Check(!core.Settings.AreHostObjectsAllowed&&!core.Settings.IsWebMessageEnabled,"external bridge isolation");
   string opened=null;pane.NewWindowRequested+=link=>opened=link;core.NewWindowRequested+=(sender,e)=>Console.WriteLine("POPUP_PROBE user="+e.IsUserInitiated+" handled="+e.Handled);TaskDone(core.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent","{\"type\":\"mousePressed\",\"x\":70,\"y\":45,\"button\":\"left\",\"clickCount\":1}"));TaskDone(core.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent","{\"type\":\"mouseReleased\",\"x\":70,\"y\":45,\"button\":\"left\",\"clickCount\":1}"));var inputWait=Stopwatch.StartNew();while(opened==null&&inputWait.ElapsedMilliseconds<500)Pump();if(opened==null)NativeWebClick(browser);Until(()=>opened!=null,"user popup did not reach host policy");Check(opened.EndsWith("/second"),"popup destination");Check(core.Source==url,"popup replaced original page");
   pane.Navigate("http://127.0.0.1:"+port+"/second");Until(()=>core.Source.EndsWith("/second"),"second navigation timeout");Call(pane,"BrowserAction","back");Until(()=>core.Source==url,"back navigation timeout");Check(core.Source==url,"back works");Call(pane,"BrowserAction","forward");Until(()=>core.Source.EndsWith("/second"),"forward timeout");Check(core.Source.EndsWith("/second"),"forward works");Call(pane,"BrowserAction","reload");Check(!pane.IsDisposed,"reload retains pane");
   int oldPid=(int)core.BrowserProcessId;Process.GetProcessById(oldPid).Kill();Until(()=>Convert.ToBoolean(Field(pane,"browserFailed")),"ProcessFailed was not surfaced");Check(!owner.IsDisposed&&!pane.IsDisposed,"browser crash killed business owner");
   Call(pane,"RetryInitialize");Until(()=>((WebView2)Field(pane,"browser")).CoreWebView2!=null&&!Convert.ToBoolean(Field(pane,"browserFailed")),"retry after process crash failed");var recovered=((WebView2)Field(pane,"browser")).CoreWebView2;Until(()=>recovered.Source.EndsWith("/second"),"retry lost current URL");Check(recovered.Source.EndsWith("/second"),"retry URL retained");
   owner.Close();pane.Navigate(url);Check(pane.IsDisposed,"closed pane retained");Check(errors.Count==0,"unhandled native errors");passed=true;
  }catch(Exception ex){failure=ex.ToString();}finally{if(owner!=null&&!owner.IsDisposed)owner.Close();if(listener!=null)listener.Stop();}
  var result=new{passed,cases,failure,nativeErrors=errors,windowsDpiVerified=false,input="synthetic loopback HTTP, WebView2 DevTools pointer dispatch, posted Win32 render-widget pointer messages, actual browser process kill; not manual physical input"};string json=new JavaScriptSerializer().Serialize(result);File.WriteAllText(Path.Combine(output,"web-result.json"),json);Console.WriteLine(json);return passed?0:1;
 }
}
