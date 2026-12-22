using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
namespace RefoumReceiver {
 public partial class BrandWindow : Form {
  [DllImport("dwmapi.dll")]static extern int DwmSetWindowAttribute(IntPtr window,int attribute,ref int value,int size);
  [DllImport("gdi32.dll")]static extern IntPtr CreateRoundRectRgn(int left,int top,int right,int bottom,int width,int height);
  [DllImport("gdi32.dll")]static extern bool DeleteObject(IntPtr value);
  bool nativeRound;
  // Keep WS_THICKFRAME and the system sizing loop. Only the three
  // integrated workspaces own the entire non-client area.
  bool EdgeFrame184 {get{return WorkspaceFrame&&UseCompactHeader&&!SystemInformation.HighContrast&&(this is UnifiedWindow||this is StaffChatWindow);}}
  int EdgeHit184(Point pt,int allowance){
   if(!EdgeFrame184||WindowState!=FormWindowState.Normal)return 0;
   var p=PointToClient(pt);
   int w=ClientSize.Width,h=ClientSize.Height;
   int grip=(int)Math.Ceiling((5+allowance)*DeviceDpi/96.0);
   if(p.X< -allowance||p.Y< -allowance||p.X>=w+allowance||p.Y>=h+allowance)return 0;
   bool l=p.X<grip,r=p.X>=w-grip,t=p.Y<grip,b=p.Y>=h-grip;
   if(t)return l?13:r?14:12;
   if(b)return l?16:r?17:15;
   return l?10:r?11:0;
  }
  [DllImport("user32.dll",EntryPoint="GetAsyncKeyState")] static extern short KeyState184(int key);
  protected void ResizeEdge184(){
   // WebView2 is a child HWND. Its edge presses arrive via the trusted
   // page handler. Recheck physical input and never trust page coordinates.
   if(!IsHandleCreated||IsDisposed||(KeyState184(1)&0x8000)==0)return;
   int hit=EdgeHit184(Cursor.Position,8);
   if(hit==0)return;
   BeginInvoke(new Action(()=>{
    if(IsDisposed||!IsHandleCreated||WindowState!=FormWindowState.Normal||(KeyState184(1)&0x8000)==0)return;
    var pt=Cursor.Position;
    ReleaseCapture();
    SendMessage(Handle,0x00A1,new IntPtr(hit),new IntPtr(unchecked((pt.Y<<16)|(pt.X&65535))));
   }));
  }
  protected override void WndProc(ref Message m){
   if((m.Msg==0x83||m.Msg==0x84||m.Msg==0x24)&&EdgeFrame184){
    if(m.Msg==0x83){m.Result=IntPtr.Zero;return;} // WM_NCCALCSIZE
    if(m.Msg==0x84&&IsHandleCreated){
     long xy=m.LParam.ToInt64();
     int hit=EdgeHit184(new Point(unchecked((short)xy),unchecked((short)(xy>>16))),0);
     if(hit!=0){m.Result=new IntPtr(hit);return;}
     // DefWindowProc would reintroduce resize zones while maximized.
     if(WindowState==FormWindowState.Maximized){m.Result=new IntPtr(1);return;}
    }
    if(m.Msg==0x24&&m.LParam!=IntPtr.Zero){
     base.WndProc(ref m);
     // MINMAXINFO uses five POINTs. Override only the maximize rectangle,
     // retaining the form's minimum and maximum tracking constraints.
     var monitor=Screen.FromHandle(m.HWnd);
     var area=monitor.WorkingArea;
     Marshal.WriteInt32(m.LParam,8,area.Width);
     Marshal.WriteInt32(m.LParam,12,area.Height);
     Marshal.WriteInt32(m.LParam,16,area.Left-monitor.Bounds.Left);
     Marshal.WriteInt32(m.LParam,20,area.Top-monitor.Bounds.Top);
     m.Result=IntPtr.Zero;return;
    }
   }
   base.WndProc(ref m);
  }
  protected virtual bool UseLegacyRoundedRegion {get{return true;}}
  protected bool WorkspaceFrame { get; set; }
  protected override void OnPaint(PaintEventArgs e){
   base.OnPaint(e);
   if(EdgeFrame184||!WorkspaceFrame||SystemInformation.HighContrast||WindowState==FormWindowState.Maximized||ClientSize.Width<18||ClientSize.Height<18)return;
   float scale=e.Graphics.DpiX/96f;
   e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
   var outer=new RectangleF(scale,scale,ClientSize.Width-2*scale,ClientSize.Height-2*scale);
   using(var line=Theme.Round(outer,10*scale))
   using(var pen=new Pen(Color.FromArgb(166,185,211),scale))e.Graphics.DrawPath(pen,line);
   outer.Inflate(-2*scale,-2*scale);
   using(var line=Theme.Round(outer,8*scale))
   using(var pen=new Pen(Color.White,scale))e.Graphics.DrawPath(pen,line);
  }
  public BrandWindow(){HandleCreated+=(s,e)=>ApplyFrame();Shown+=(s,e)=>ApplyFrame();SizeChanged+=(s,e)=>RoundFallback();
   if(!(this is Popup)&&!(this is MainWindow)&&!(this is UnifiedWindow))NativeGlassBeta.Register(this);
  }
  internal void ApplyGlassCaption(Color color){ApplyCompactCaptionColor(color);}
  static int ColorRef(Color c){return c.R|(c.G<<8)|(c.B<<16);}
  void ApplyFrame(){if(!IsHandleCreated)return;try{int round=2;nativeRound=DwmSetWindowAttribute(Handle,33,ref round,4)==0;if(!SystemInformation.HighContrast){int caption=ColorRef(Theme.Background),text=ColorRef(Theme.Green),border=EdgeFrame184?-2:ColorRef(WorkspaceFrame?Color.FromArgb(155,176,208):Theme.Border);DwmSetWindowAttribute(Handle,35,ref caption,4);DwmSetWindowAttribute(Handle,36,ref text,4);DwmSetWindowAttribute(Handle,34,ref border,4);}RoundFallback();}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}catch(ExternalException){}}
  void ClearRoundedRegion(){
   var previous=Region;
   if(previous==null)return;
   Region=null;
   previous.Dispose();
  }
  void RoundFallback(){
   if(!IsHandleCreated)return;
   try{
    // A WebView2 host must never inherit a fixed GDI clipping region.
    // DWM rounding also requires removing any region left by a prior handle.
    if(!UseLegacyRoundedRegion||nativeRound||WindowState==FormWindowState.Maximized){
     ClearRoundedRegion();return;
    }
    float dpi;using(var g=CreateGraphics())dpi=g.DpiX/96f;
    int radius=(int)(16*dpi);
    IntPtr handle=CreateRoundRectRgn(0,0,Width+1,Height+1,radius,radius);
    if(handle==IntPtr.Zero)return;
    var old=Region;
    try{Region=System.Drawing.Region.FromHrgn(handle);}finally{DeleteObject(handle);}
    if(old!=null)old.Dispose();
   }catch(ExternalException){}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}
  }

 }
}
