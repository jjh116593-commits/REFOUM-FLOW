using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using RefoumReceiver;

// Synthetic, local-only WinForms check; never connects to a server or reads user data.
internal static class Popup143Test {
 [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int message,IntPtr w,IntPtr l);
 static int FirstVisible(TextBox msg){return SendMessage(msg.Handle,0x00CE,IntPtr.Zero,IntPtr.Zero).ToInt32();}
 static T Field<T>(object obj,string name) where T:class {
  return (T)obj.GetType().GetField(name,BindingFlags.NonPublic|BindingFlags.Instance).GetValue(obj);
 }
 static void Check(bool value,string message) { if(!value) throw new Exception(message); }
 static void Pump(){for(int i=0;i<4;i++){Application.DoEvents();Thread.Sleep(30);}}
 static void Capture(Form f,string dir,string name){using(var b=new Bitmap(f.Width,f.Height)){f.DrawToBitmap(b,new Rectangle(0,0,b.Width,b.Height));b.Save(Path.Combine(dir,name+".png"));}}
 static void CheckBottom(TextBox msg){
  Check(msg.TextLength>0 && msg.ClientSize.Width>0 && msg.ClientSize.Height>=msg.Font.Height,"Message area not readable");
  int last=msg.TextLength-1;
  msg.Focus();msg.Select(last,0);msg.ScrollToCaret();Pump();
  var pos=msg.GetPositionFromCharIndex(last);
  Check(pos.Y>=0 && pos.Y<msg.ClientSize.Height && FirstVisible(msg)>0 && msg.GetLineFromCharIndex(last)-FirstVisible(msg)<Math.Ceiling((double)msg.ClientSize.Height/msg.Font.Height)+1,"End of message cannot be reached");
 }
 [STAThread] static int Main(string[] args){
  string dir=args[0];Directory.CreateDirectory(dir);
  try{
   Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
   using(var popup=new Popup()){
    var options=new Options{Sound=false,Voice=false,EndSound=false,EndVoice=false,PopupToolsExpanded=true,Width=700,PopupMessagePoints=22,DockTopMost=true};
    var n=new Notice{Id="test-143-one",Text="가상 환자님 물리치료실로 들어오세요.\r\n안내 문구 마지막 줄입니다.",Demo=true,SourceStation="frontdesk",Name="가상 환자",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
    popup.Present(n,1,options,"",true,false);Pump();
    var msg=Field<TextBox>(popup,"message");var replies=Field<TableLayoutPanel>(popup,"replyChoices");
    var replyToggle=Field<SoftButton>(popup,"repliesToggle");var toolsToggle=Field<SoftButton>(popup,"toolsToggle");
    var draft=Field<TextBox>(popup,"replyInput");var extras=Field<Panel>(popup,"optionsViewport");
    var send=Field<Button>(popup,"replyButton");
    Check(popup.Visible && msg.Visible,"Popup or message hidden");
    Check(msg.Text==n.Text,"Message modified or truncated");
    Check(!replies.Visible&&!draft.Visible&&!popup.NameEntry.Visible&&!extras.Visible&&!send.Visible,"New notice not in message-only mode");
    var last=msg.GetPositionFromCharIndex(msg.TextLength-1);
    Check(FirstVisible(msg)==0&&last.Y>=0&&last.Y+msg.Font.Height<=msg.ClientSize.Height+2&&((msg.GetLineFromCharIndex(msg.TextLength-1)+1)*msg.Font.Height)<=msg.ClientSize.Height+2,"Default message does not fit the viewport");
    Capture(popup,dir,"01-message-only");
    replyToggle.PerformClick();Pump();
    Check(replies.Visible&&!draft.Visible&&!popup.NameEntry.Visible&&extras.Visible&&extras.Height>0&&send.Visible,"Opening replies also opened tools or did not expose replies");
    Check(msg.Height>=msg.Font.Height,"Replies hid the message");Capture(popup,dir,"02-replies-only");
    toolsToggle.PerformClick();Pump();
    Check(replies.Visible&&draft.Visible&&popup.NameEntry.Visible&&extras.Height>0,"Tools and reply toggles not independent");
    draft.Text="synthetic draft";
    Capture(popup,dir,"03-both-expanded");
    replyToggle.PerformClick();Pump();
    Check(!replies.Visible&&draft.Visible&&popup.NameEntry.Visible,"Closing replies also closed tools");
    Capture(popup,dir,"04-tools-only");
    toolsToggle.PerformClick();Pump();
    Check(!replies.Visible&&!draft.Visible&&!extras.Visible&&!send.Visible,"Message-only mode not restored");
    toolsToggle.PerformClick();Pump();Check(draft.Text=="synthetic draft","Draft lost while toggling");
    popup.Present(n,1,options,"",true,false);Pump();Check(draft.Visible&&draft.Text=="synthetic draft","Polling reset expansion or draft");
    popup.WindowState=FormWindowState.Minimized;Pump();popup.Present(n,1,options,"",true,false);Pump();
    Check(popup.Visible&&popup.WindowState==FormWindowState.Normal,"Minimized popup not restored");
    string longText=String.Join("\r\n",Enumerable.Range(1,30).Select(i=>i+". 가상 호출 메시지 전체 표시 검사입니다. 줄 끝까지 확인합니다."))+"\r\n마지막 문장 끝";
    options.PopupMessagePoints=48;options.HasPlacement=false;options.Width=340;
    var longer=new Notice{Id="test-143-long",Text=longText,Demo=true,SourceStation="frontdesk",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
    popup.Present(longer,1,options,"",true,false);Pump();
    Check(!replies.Visible&&!draft.Visible&&!extras.Visible,"New message did not restore default collapsed state");
    Check(msg.Text==longText&&msg.Font.SizeInPoints>=47.5f&&msg.ScrollBars==ScrollBars.Vertical,"Long message or font/scroll setting lost");
    CheckBottom(msg);Capture(popup,dir,"05-long-message-bottom-48pt");
    msg.Select(0,0);msg.ScrollToCaret();Pump();Capture(popup,dir,"06-long-message-top-48pt");
    replyToggle.PerformClick();Pump();Check(replies.Visible&&extras.Height>0,"Long message prevents access to replies");CheckBottom(msg);
    toolsToggle.PerformClick();Pump();Check(draft.Visible&&replies.Visible&&msg.Height>=msg.Font.Height,"Expanded controls hide long message");CheckBottom(msg);
    Capture(popup,dir,"07-long-message-both-expanded");
    File.WriteAllText(Path.Combine(dir,"result.txt"),"PASS: full default message, independent toggles, collapse defaults, draft preservation, minimized restoration, long message reachability at 48pt. DeviceDpi="+popup.DeviceDpi+"; working area="+Screen.FromControl(popup).WorkingArea.ToString());
    popup.Clear();
   }
   return 0;
  }catch(Exception ex){File.WriteAllText(Path.Combine(dir,"error.txt"),ex.ToString());Console.Error.WriteLine(ex);return 1;}
 }
}
