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
  protected virtual bool UseLegacyRoundedRegion {get{return true;}}
  protected bool WorkspaceFrame { get; set; }
  protected override void OnPaint(PaintEventArgs e){
   base.OnPaint(e);
   if(!WorkspaceFrame||SystemInformation.HighContrast||WindowState==FormWindowState.Maximized||ClientSize.Width<18||ClientSize.Height<18)return;
   float scale=e.Graphics.DpiX/96f;
   e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
   var outer=new RectangleF(scale,scale,ClientSize.Width-2*scale,ClientSize.Height-2*scale);
   using(var line=Theme.Round(outer,10*scale))
   using(var pen=new Pen(Color.FromArgb(166,185,211),scale))e.Graphics.DrawPath(pen,line);
   outer.Inflate(-2*scale,-2*scale);
   using(var line=Theme.Round(outer,8*scale))
   using(var pen=new Pen(Color.White,scale))e.Graphics.DrawPath(pen,line);
  }
  public BrandWindow(){HandleCreated+=(s,e)=>ApplyFrame();Shown+=(s,e)=>ApplyFrame();SizeChanged+=(s,e)=>RoundFallback();}
  static int ColorRef(Color c){return c.R|(c.G<<8)|(c.B<<16);}
  void ApplyFrame(){if(!IsHandleCreated)return;try{int round=2;nativeRound=DwmSetWindowAttribute(Handle,33,ref round,4)==0;if(!SystemInformation.HighContrast){int caption=ColorRef(Theme.Background),text=ColorRef(Theme.Green),border=ColorRef(WorkspaceFrame?Color.FromArgb(155,176,208):Theme.Border);DwmSetWindowAttribute(Handle,35,ref caption,4);DwmSetWindowAttribute(Handle,36,ref text,4);DwmSetWindowAttribute(Handle,34,ref border,4);}RoundFallback();}catch(DllNotFoundException){}catch(EntryPointNotFoundException){}catch(ExternalException){}}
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
