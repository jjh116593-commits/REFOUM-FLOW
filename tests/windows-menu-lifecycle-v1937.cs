using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Reflection;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using RefoumReceiver;
class MenuLifecycleRegression {
 [DllImport("user32.dll")]static extern bool PostMessage(IntPtr hwnd,int message,IntPtr wparam,IntPtr lparam);
 [DllImport("user32.dll")]static extern bool EnumThreadWindows(int thread,EnumWindow callback,IntPtr value);
 [DllImport("kernel32.dll")]static extern int GetCurrentThreadId();
 delegate bool EnumWindow(IntPtr hwnd,IntPtr value);
 static List<string> errors=new List<string>();static int cases,disposedInsideClosed,selected;
 static string output;static bool legacy;
 static void Check(bool value,string text){if(!value)throw new Exception(text);}
 static void Pump(int ms){var watch=Stopwatch.StartNew();do{Application.DoEvents();Thread.Sleep(2);}while(watch.ElapsedMilliseconds<ms);}
 static IntPtr Position(int x,int y){return (IntPtr)((y<<16)|(x&65535));}
 static void Click(IntPtr hwnd,int x,int y){PostMessage(hwnd,0x200,IntPtr.Zero,Position(x,y));PostMessage(hwnd,0x201,(IntPtr)1,Position(x,y));PostMessage(hwnd,0x202,IntPtr.Zero,Position(x,y));}
 static void Key(IntPtr hwnd,int key){PostMessage(hwnd,0x100,(IntPtr)key,IntPtr.Zero);PostMessage(hwnd,0x101,(IntPtr)key,IntPtr.Zero);}
 static ContextMenuStrip Menu(){
  ContextMenuStrip menu=legacy?new ContextMenuStrip():new DeferredContextMenu();
  if(legacy)menu.Closed+=(s,e)=>menu.Dispose();
  menu.Closed+=(s,e)=>{if(menu.IsDisposed)disposedInsideClosed++;};return menu;
 }
 static void RunCase(Form owner,int kind,string action){
  var source=new Button{Text="open",Location=new Point(24,24)};owner.Controls.Add(source);
  var menu=Menu();int chosen=0,disposals=0;menu.Disposed+=(s,e)=>disposals++;
  var item=menu.Items.Add(kind==0?"Web menu":kind==1?"Tab list":"Work mode",null,(s,e)=>{chosen++;selected++;if(kind==1){owner.Controls.Remove(source);source.Dispose();}});
  menu.Show(source,new Point(0,source.Height));Pump(10);
  var rect=item.Bounds;
  if(action=="mouse")Click(menu.Handle,rect.Left+rect.Width/2,rect.Top+rect.Height/2);
  else if(action=="enter"){item.Select();Key(menu.Handle,13);}
  else if(action=="escape")Key(menu.Handle,27);
  else Click(owner.Handle,owner.ClientSize.Width-12,owner.ClientSize.Height-12);
  Pump(35);
  if(legacy){cases++;if(!menu.IsDisposed)menu.Dispose();source.Dispose();return;}
  WaitFor(()=>menu.IsDisposed,"menu cleanup timeout: "+action);
  Check(!menu.Visible,"menu remained visible: "+action);
  Check(menu.IsDisposed,"menu was not cleaned after native dispatch: "+action);
  Check(disposals==1,"menu disposed more than once");
  Check(chosen==(action=="mouse"||action=="enter"?1:0),"selection count differs: "+action);
  Check(disposedInsideClosed==0,"disposed inside Closed dispatch");
  Check(errors.Count==0,"unhandled native UI exception: "+String.Join(" | ",errors));
  cases++;source.Dispose();
 }
 static ContextMenuStrip ActiveMenu(){ContextMenuStrip found=null;EnumThreadWindows(GetCurrentThreadId(),(hwnd,value)=>{var c=Control.FromHandle(hwnd) as DeferredContextMenu;if(c!=null&&c.Visible)found=c;return true;},IntPtr.Zero);return found;}
 static void ActualTabList(Form owner){
  var tabs=new WorkspaceTabs();owner.Controls.Add(tabs);tabs.BringToFront();
  var work=new WorkspacePage("Work");var web=new WorkspacePage("Synthetic web");tabs.AddPage(work);tabs.AddPage(web);Pump(15);
  for(int n=0;n<10;n++){
   Button list=null;foreach(Control row in tabs.Controls)foreach(Control child in row.Controls)if(child is Button&&child.AccessibleName=="전체 탭 목록")list=(Button)child;
   Check(list!=null,"production tab menu opener missing");list.PerformClick();Pump(10);
   var menu=ActiveMenu();Check(menu!=null,"production tab popup not found");var target=menu.Items[1];var rect=target.Bounds;
   Click(menu.Handle,rect.Left+rect.Width/2,rect.Top+rect.Height/2);Pump(40);
   Check(tabs.SelectedTab==web,"production tab did not switch");WaitFor(()=>menu.IsDisposed,"production popup cleanup missing");Check(errors.Count==0,"production tab exception");cases++;
   tabs.SelectedTab=work;
  }
  tabs.Dispose();Pump(10);
 }
 static void ReentrantClose(Form owner){
  for(int n=0;n<10;n++){
   var menu=Menu();menu.Items.Add("Nested message pump",null,(s,e)=>{menu.Close();Pump(15);Check(!menu.IsDisposed,"disposed during nested click dispatch");});
   menu.Show(owner,new Point(30,30));Pump(10);var rect=menu.Items[0].Bounds;
   Click(menu.Handle,rect.Left+rect.Width/2,rect.Top+rect.Height/2);Pump(40);
   WaitFor(()=>menu.IsDisposed,"nested dispatch did not finish cleanup; depth="+Field(menu,"dispatchDepth")+" queued="+Field(menu,"cleanupQueued"));Check(errors.Count==0,"nested dispatch exception");cases++;
  }
 }
 static void ClosingOwner(){
  for(int n=0;n<10;n++){
   var owner=new Form{Size=new Size(420,280),ShowInTaskbar=false};owner.Show();
   var menu=Menu();menu.Items.Add("Close owner",null,(s,e)=>owner.Close());menu.Show(owner,new Point(20,30));Pump(10);var rect=menu.Items[0].Bounds;
   Click(menu.Handle,rect.Left+rect.Width/2,rect.Top+rect.Height/2);Pump(40);
   Check(owner.IsDisposed,"owner remained open");WaitFor(()=>menu.IsDisposed,"owner-close menu retained");Check(errors.Count==0,"owner-close exception");cases++;
  }
 }
 static object Field(object value,string name){return value.GetType().GetField(name,BindingFlags.Instance|BindingFlags.NonPublic).GetValue(value);}
 static void WaitFor(Func<bool> ready,string label){var watch=Stopwatch.StartNew();while(!ready()&&watch.ElapsedMilliseconds<10000)Pump(15);Check(ready(),label);}
 static void ExternalWebFailure(){
  string folder=Path.Combine(Path.GetTempPath(),"refoum-web-synthetic-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(folder);string blocked=Path.Combine(folder,"profile-is-file");File.WriteAllText(blocked,"synthetic only");
  try{
   for(int n=0;n<3;n++){
    var owner=new Form{Text="Synthetic external web failure",Size=new Size(740,440)};var pane=new WorkspaceWebPane("https://example.invalid/",blocked);owner.Controls.Add(pane);owner.Show();
    pane.GetType().GetMethod("Initialize",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(pane,new object[]{blocked});
    var initWatch=Stopwatch.StartNew();while(!Convert.ToBoolean(Field(pane,"browserFailed"))&&initWatch.ElapsedMilliseconds<10000)Pump(15);Check(Convert.ToBoolean(Field(pane,"browserFailed")),"failed environment initialization was not reported; initialized="+Field(pane,"initialized")+"; generation="+Field(pane,"loadGeneration")+"; disposed="+pane.IsDisposed+"; native="+String.Join(" | ",errors));
    Check(!Convert.ToBoolean(Field(pane,"initialized")),"failed initialization blocks retry");cases++;
    int generation=(int)Field(pane,"loadGeneration");Button button=null;foreach(Control bar in pane.Controls)foreach(Control row in bar.Controls)foreach(Control item in row.Controls)if(item is Button&&item.AccessibleName=="웹 보기 메뉴")button=(Button)item;
    Check(button!=null,"external web menu missing");button.PerformClick();Pump(15);var menu=ActiveMenu();Check(menu!=null,"external web menu did not open");ToolStripItem retry=null;foreach(ToolStripItem item in menu.Items)if(item.Text=="웹 보기 다시 연결")retry=item;Check(retry!=null,"retry action missing");var rect=retry.Bounds;Click(menu.Handle,rect.Left+rect.Width/2,rect.Top+rect.Height/2);
    WaitFor(()=>((int)Field(pane,"loadGeneration"))>generation&&Convert.ToBoolean(Field(pane,"browserFailed")),"native retry did not reinitialize the failed view");Check(!Convert.ToBoolean(Field(pane,"initialized")),"retry failed to return to recoverable state");Check(errors.Count==0,"external failure escalated to native exception");cases++;
    owner.Close();pane.Navigate("https://example.invalid/");Pump(25);Check(pane.IsDisposed,"closed external view remained live");cases++;
    var pendingOwner=new Form{Size=new Size(740,440)};var pending=new WorkspaceWebPane("https://example.invalid/",Path.Combine(folder,"pending-"+n));pendingOwner.Controls.Add(pending);pendingOwner.Show();pendingOwner.Close();Pump(100);Check(pending.IsDisposed,"pending view was not disposed");Check(errors.Count==0,"late initialization accessed disposed UI");cases++;
   }
  }finally{for(int cleanup=0;;cleanup++){try{Directory.Delete(folder,true);break;}catch(IOException){if(cleanup>=100)throw;Pump(50);}catch(UnauthorizedAccessException){if(cleanup>=100)throw;Pump(50);}}}
 }
 static void QueuedAddressFocus(Form owner){for(int n=0;n<10;n++){var address=new WorkspaceAddress();owner.Controls.Add(address);address.Input.Focus();address.Dispose();Pump(10);Check(errors.Count==0,"queued address focus accessed disposed control");cases++;}}
 [STAThread]static int Main(string[] args){
  // The existing installer compiles a .new.exe then atomically renames it.
  // Resolve the embedded assembly name to that verified staged executable.
  var appFile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe");
  var appName=AssemblyName.GetAssemblyName(appFile).Name;
  AppDomain.CurrentDomain.AssemblyResolve+=(sender,e)=>new AssemblyName(e.Name).Name==appName?Assembly.LoadFrom(appFile):null;
  legacy=Array.IndexOf(args,"--legacy")>=0;output=args[0];Directory.CreateDirectory(output);
  Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
  Application.ThreadException+=(s,e)=>errors.Add(e.Exception.GetType().Name+": "+e.Exception.StackTrace);
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  var main=new Form{Text="REFOUM native menu regression - synthetic only",Size=new Size(760,460),StartPosition=FormStartPosition.CenterScreen};
  string failure=null;
  main.Shown+=(s,e)=>main.BeginInvoke((Action)(()=>{
   try{
    if(legacy)RunCase(main,0,"mouse");
    else{
     for(int kind=0;kind<3;kind++)foreach(string action in new[]{"mouse","enter","escape","outside"})for(int n=0;n<10;n++)RunCase(main,kind,action);
     ActualTabList(main);ReentrantClose(main);ClosingOwner();ExternalWebFailure();QueuedAddressFocus(main);
     Check(disposedInsideClosed==0,"synchronous disposal detected");
    }
   }catch(Exception ex){failure=ex.ToString();}finally{main.Close();}
  }));
  try{Application.Run(main);}catch(Exception ex){failure=ex.ToString();}
  var result=new Dictionary<string,object>{{"legacy",legacy},{"cases",cases},{"selected",selected},{"disposedInsideClosed",disposedInsideClosed},{"nativeErrors",errors},{"failure",failure},{"passed",failure==null&&(!legacy?errors.Count==0:true)},{"input","posted Win32 mouse and keyboard messages to native menu handles; not manual physical input"},{"windowsDpiVerified",false}};
  File.WriteAllText(Path.Combine(output,legacy?"legacy-result.json":"fixed-result.json"),new JavaScriptSerializer().Serialize(result));
  Console.WriteLine(new JavaScriptSerializer().Serialize(result));
  if(legacy)return errors.Count>0||disposedInsideClosed>0?21:0;
  return failure==null&&errors.Count==0?0:1;
 }
}
