using System;using System.IO;using System.Drawing;using System.Windows.Forms;using System.Reflection;using System.Linq;using RefoumReceiver;
class Startup141 {
 static object Field(object o,string n){return o.GetType().GetField(n,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(o);}
 static void Call(object o,string n){o.GetType().GetMethod(n,BindingFlags.NonPublic|BindingFlags.Instance).Invoke(o,null);}
 static void CheckFonts(Control c){var h=c.Font.Height;if(h<=0)throw new Exception("Invalid font");foreach(Control x in c.Controls)CheckFonts(x);}
 [STAThread]static int Main(string[] args){AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>new AssemblyName(e.Name).Name==AssemblyName.GetAssemblyName(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe")).Name?Assembly.LoadFrom(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe")):null;return Run(args);}
 [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
 static int Run(string[] args){bool before=args[0]=="before";string output=args[1];Directory.CreateDirectory(output);Application.EnableVisualStyles();try{if(args.Length>2 && StationPackage.Reception!=(args[2]=="reception"))throw new Exception("Reception build profile changed");
  using(var window=new MainWindow(false)){CheckFonts(window);var points=(NumericUpDown)Field(window,"popupMessagePoints");foreach(int n in new[]{12,22,48,12,48,22}){points.Value=n;CheckFonts(window);using(var b=new Bitmap(window.Width,window.Height))window.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));}Call(window,"CloseApp");}
  using(var popup=new Popup()){var options=new Options{PopupMessagePoints=22,PopupToolsExpanded=false};foreach(int n in new[]{12,22,48}){options.PopupMessagePoints=n;popup.Present(new Notice{Id=Guid.NewGuid().ToString(),Text="테스트 환자님 물리치료실로 들어오세요.",Name="테스트",Demo=true,At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()},1,options,"검증",true,false);Application.DoEvents();CheckFonts(popup);using(var b=new Bitmap(popup.Width,popup.Height)){popup.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));b.Save(Path.Combine(output,"popup-"+n+".png"));}}popup.Clear();}
  using(var fresh=new Label()){int h=fresh.Font.Height;TextRenderer.MeasureText("기본 글꼴 보존",fresh.Font);}
  File.WriteAllText(Path.Combine(output,"result.txt"),"PASS: MainWindow constructor, repeated preview sizes, popup 12/22/48 and default font.");if(before){Console.WriteLine("Original fault did not reproduce");return 2;}return 0;
 }catch(Exception ex){File.WriteAllText(Path.Combine(output,"exception.txt"),ex.ToString());Console.WriteLine(ex.ToString());return before?0:1;}}
}
