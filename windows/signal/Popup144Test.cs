using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;
using RefoumReceiver;
// Isolated synthetic acceptance harness. No server credentials or patient data.
internal static class Popup144Test {
 [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int message,IntPtr w,IntPtr l);
 static T Field<T>(object o,string name) where T:class{return (T)o.GetType().GetField(name,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(o);}
 static void Check(bool ok,string why){if(!ok)throw new Exception(why);}
 static void Pump(){for(int i=0;i<5;i++){Application.DoEvents();Thread.Sleep(35);}}
 static void Capture(Form f,string dir,string name){using(var b=new Bitmap(f.Width,f.Height)){f.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));b.Save(Path.Combine(dir,name+".png"));}}
 static string TextOnly(string s){return Regex.Replace(s??"",@"\s+","");}
 static void ReachEnd(TextBox msg){Check(msg.ClientSize.Width>0&&msg.ClientSize.Height>=msg.Font.Height,"Message not readable");int i=msg.TextLength-1;msg.Select(i,0);msg.ScrollToCaret();Pump();var p=msg.GetPositionFromCharIndex(i);Check(p.Y>=0&&p.Y<msg.ClientSize.Height,"Last message line not reachable");}
 static Notice Call(string id,string text){return new Notice{Id=id,Text=text,Demo=true,SourceStation="frontdesk",Name="가상 환자",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};}
 [STAThread] static int Main(string[] args){string dir=args[0];Directory.CreateDirectory(dir);try{
  Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  var o=new Options{Sound=false,Voice=false,EndSound=false,EndVoice=false,Width=700,PopupMessagePoints=22,DockTopMost=true,User="synthetic-a",Server="https://synthetic.invalid"};
  var v=PopupView144.For(o);v.Width=640;v.Height=560;v.Points=22;v.Mode="fit";
  using(var popup=new Popup()){
   var msg=Field<TextBox>(popup,"message");var replies=Field<TableLayoutPanel>(popup,"replyChoices");var draft=Field<TextBox>(popup,"replyInput");var send=Field<Button>(popup,"replyButton");var replyToggle=Field<SoftButton>(popup,"repliesToggle");var toolsToggle=Field<SoftButton>(popup,"toolsToggle");
   var n=Call("synthetic-compact","가상환자님 물리치료실로 안내 부탁드립니다.");popup.Present(n,1,o,"",true,false);Pump();
   Check(popup.Visible&&msg.Visible&&draft.Visible&&send.Visible&&!replies.Visible&&!popup.NameEntry.Visible,"Compact default must expose message + direct reply only");
   Check(TextOnly(msg.Text)==TextOnly(n.Text),"Display dropped message characters");Check(msg.Text.Contains("안내 부탁드립니다."),"Request phrase broken despite wide viewport");Check(msg.TextAlign==HorizontalAlignment.Center,"Center alignment missing");Capture(popup,dir,"01-compact");
   int compactHeight=popup.ClientSize.Height;draft.Text="가상 답신 초안";replyToggle.PerformClick();Pump();Check(replies.Visible&&draft.Visible&&!popup.NameEntry.Visible,"Reply toggle not independent");Capture(popup,dir,"02-replies");toolsToggle.PerformClick();Pump();Check(replies.Visible&&popup.NameEntry.Visible&&draft.Visible,"Both sections not accessible");Capture(popup,dir,"03-both");replyToggle.PerformClick();Pump();Check(!replies.Visible&&popup.NameEntry.Visible,"Reply collapse affected tools");toolsToggle.PerformClick();Pump();Check(!popup.NameEntry.Visible&&draft.Text=="가상 답신 초안"&&draft.Visible,"Draft/visibility lost");Check(popup.ClientSize.Height<=compactHeight+30,"Collapsed space not reclaimed");
   string sent=null;popup.WorkReply+=x=>sent=x;send.PerformClick();Check(sent=="가상 답신 초안","Direct response did not use the existing send path");
   popup.WindowState=FormWindowState.Minimized;Pump();popup.Present(n,1,o,"",true,false);Pump();Check(popup.Visible&&popup.WindowState==FormWindowState.Normal&&draft.Text=="가상 답신 초안","Minimized or draft recovery failed");
   v.Preset="quick";v.Primary=true;v.PrimaryCount=3;v.Direct=true;v.Replies=false;popup.Present(Call("quick","가상환자님 입실 부탁드립니다."),1,o,"",true,false);Pump();Check(replies.Visible&&replies.Controls.Cast<Control>().Count(c=>c.Visible)==3,"Primary count not applied");Capture(popup,dir,"04-quick");
   v.Preset="message";v.Primary=false;v.Direct=false;v.Mode="zoom";v.Height=440;v.Points=22;v.MaxPoints=48;popup.Present(Call("zoom","가상환자님 안내 부탁드립니다."),1,o,"",true,false);Pump();Check(!draft.Visible&&msg.Font.SizeInPoints>=22&&msg.Font.SizeInPoints<=48,"Zoom preset failed");Capture(popup,dir,"05-message-zoom");
   v.Mode="fixed";v.Height=500;v.Points=48;v.Width=340;v.Direct=true;o.HasPlacement=false;string text=String.Join("\r\n",Enumerable.Range(1,18).Select(i=>i+". 가상 호출 메시지 치료 종료 후 3번 베드로 안내 부탁드립니다."))+"\r\n마지막 문장 끝";popup.Clear();popup.Present(Call("long",text),1,o,"",true,false);Pump();Check(TextOnly(msg.Text)==TextOnly(text),"Long message changed");ReachEnd(msg);Capture(popup,dir,"06-long-bottom");replyToggle.PerformClick();Pump();ReachEnd(msg);toolsToggle.PerformClick();Pump();ReachEnd(msg);Capture(popup,dir,"07-long-both");
   popup.Clear();
  }
  o.User="synthetic-b";Check(!Object.ReferenceEquals(v,PopupView144.For(o)),"Personal preferences shared across accounts");
  using(var w=new UnifiedWindow()){
   w.Show();Pump();var layout=Field<TableLayoutPanel>(w,"chromeLayout");var content=Field<Panel>(w,"content");var header=Field<SoftButton>(w,"headerToggle");
   foreach(var size in new[]{new Size(1280,720),new Size(1440,900),new Size(1920,1080),new Size(680,720)}){
    w.Size=size;w.UpdateConnection("업무 답신을 전송했습니다.");Pump();Check(layout.RowStyles[0].Height<=160*w.DeviceDpi/96f,"Expanded header left a blank region");Check(content.Height>200,"Content viewport collapsed");Capture(w,dir,"header-expanded-"+size.Width);header.PerformClick();Pump();Check(layout.RowStyles[0].Height<=60*w.DeviceDpi/96f,"Collapsed header too tall");header.PerformClick();Pump();Check(layout.RowStyles[0].Height<=160*w.DeviceDpi/96f,"Expanded header regressed");
   }
  }
  File.WriteAllText(Path.Combine(dir,"result.txt"),"PASS: default compact, independent sections, draft/send, primary count, zoom, fixed 48pt, long scroll, isolated profiles, header layout. Synthetic WinForms; not connected WebView or production.");return 0;
 }catch(Exception ex){File.WriteAllText(Path.Combine(dir,"error.txt"),ex.ToString());Console.Error.WriteLine(ex);return 1;}}
}
