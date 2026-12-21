using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace RefoumReceiver {
 public partial class BrandWindow {
  [DllImport("user32.dll")] static extern bool ReleaseCapture();
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr wParam,IntPtr lParam);
  Panel compactCaption;
  protected void DisplayCaption181(bool visible){if(compactCaption!=null)compactCaption.Visible=visible;}
  protected void DragCaption181(){
   if((Control.MouseButtons & MouseButtons.Left)==0)return;
   ReleaseCapture();SendMessage(Handle,0xA1,new IntPtr(2),IntPtr.Zero);
  }
  public bool UseCompactTheme {get;set;}
  protected bool CompactViewportManaged {get;set;}
  protected bool InlineWindowClose {get;set;}
  protected int CompactCaptionHeight {get{return compactCaption==null?0:compactCaption.Height;}}
  public bool UseCompactHeader {get{return compactCaption!=null;}set{if(value)EnableCompactCaption();}}
  public void EnableCompactCaption(){
   if(compactCaption!=null||SystemInformation.HighContrast)return;
   UseCompactTheme=true;
   compactCaption=new Panel{Dock=DockStyle.Top,BackColor=Theme.Background};
   var title=new Label{Dock=DockStyle.Fill,Padding=new Padding(2,0,4,0),AutoEllipsis=true,Text=Text,TextAlign=ContentAlignment.MiddleLeft,ForeColor=Theme.Ink};
   var close=new CaptionButton("close"){Dock=DockStyle.Right,AccessibleName="닫기"};
   var maximize=new CaptionButton("maximize"){Dock=DockStyle.Right,AccessibleName="최대화 또는 복원"};
   var minimize=new CaptionButton("minimize"){Dock=DockStyle.Right,AccessibleName="최소화"};
   close.Click+=(s,e)=>Close();
   maximize.Click+=(s,e)=>WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
   minimize.Click+=(s,e)=>WindowState=FormWindowState.Minimized;
   MouseEventHandler drag=(s,e)=>{if(e.Button==MouseButtons.Left){ReleaseCapture();SendMessage(Handle,0xA1,new IntPtr(2),IntPtr.Zero);}};
   title.MouseDown+=drag;compactCaption.MouseDown+=drag;
   TextChanged+=(s,e)=>title.Text=Text;
   Action resize=()=>{
    int edge=(int)Math.Ceiling(4*DeviceDpi/96.0);
    compactCaption.Height=(int)Math.Ceiling(36*DeviceDpi/96.0);
    compactCaption.Padding=new Padding(edge*2,edge,edge,edge);
    close.Width=maximize.Width=minimize.Width=compactCaption.Height-edge*2;
   };
   DpiChanged+=(s,e)=>resize();
   var brand=Theme.Logo("brand-icon.png",new Size(26,26));brand.Dock=DockStyle.Left;brand.MouseDown+=drag;brand.Disposed+=(s,e)=>{if(brand.Image!=null)brand.Image.Dispose();};
   compactCaption.Controls.Add(title);compactCaption.Controls.Add(brand);compactCaption.Controls.Add(minimize);compactCaption.Controls.Add(maximize);compactCaption.Controls.Add(close);
   Controls.Add(compactCaption);compactCaption.SendToBack();resize();
   ControlAdded+=(s,e)=>{if(e.Control!=compactCaption)compactCaption.SendToBack();};
   Shown+=(s,e)=>{
    if(!UseCompactTheme)return;
    ApplyCompactInputs(this);
    if(!CompactViewportManaged)FitCompactPopup();
   };
   Load+=(s,e)=>{
    bool toolWindow=FormBorderStyle==FormBorderStyle.SizableToolWindow||FormBorderStyle==FormBorderStyle.FixedToolWindow;
    maximize.Visible=!toolWindow&&MaximizeBox;minimize.Visible=MinimizeBox;close.Visible=!InlineWindowClose;
    compactCaption.SendToBack();
   };
   if(IsHandleCreated)RecreateHandle();
  }
  protected void ApplyCompactCaptionColor(Color color){if(compactCaption!=null){compactCaption.BackColor=SystemInformation.HighContrast?SystemColors.Window:color;compactCaption.Invalidate(true);}}
  protected bool SetCompactCaptionAccessory(Control accessory){
   if(compactCaption==null)return false;
   accessory.Dock=DockStyle.Right;
   compactCaption.Controls.Add(accessory);
   compactCaption.Controls.SetChildIndex(accessory,1);
   return true;
  }
  static void ApplyCompactInputs(Control root){
   foreach(Control child in root.Controls){
    var combo=child as ComboBox;
    if(combo!=null){combo.FlatStyle=FlatStyle.Flat;combo.BackColor=CompactTheme.Paper;combo.ForeColor=Theme.Ink;}
    var input=child as TextBox;
    if(input!=null&&input.BorderStyle!=BorderStyle.None){input.BackColor=CompactTheme.Paper;input.ForeColor=Theme.Ink;}
    ApplyCompactInputs(child);
   }
  }
  void FitCompactPopup(){
   var area=Screen.FromControl(Owner??this).WorkingArea;
   var target=CompactTheme.Fit(Bounds,area);
   if(target.Size!=Size){
    var preferred=new Size(ClientSize.Width,Math.Max(1,ClientSize.Height-CompactCaptionHeight));
    var body=new Panel{Dock=DockStyle.Fill,AutoScroll=true,BackColor=BackColor};
    var inner=new Panel{Size=preferred,BackColor=BackColor};
    SuspendLayout();
    try{
     var children=new Control[Controls.Count];Controls.CopyTo(children,0);
     foreach(var child in children)if(child!=compactCaption)inner.Controls.Add(child);
     body.Controls.Add(inner);Controls.Add(body);body.AutoScrollMinSize=preferred;
     MinimumSize=new Size(Math.Min(MinimumSize.Width,area.Width),Math.Min(MinimumSize.Height,area.Height));
    }finally{ResumeLayout();}
   }
   if(Bounds!=target)Bounds=target;
  }
  protected override CreateParams CreateParams {
   get {
    var value=base.CreateParams;
    if(compactCaption!=null)value.Style&=~0x00C00000; // Keep the existing sizing frame and window commands.
    return value;
   }
  }
 }
 sealed class CaptionButton : Button {
  bool hover,pressed;readonly string glyph;
  public CaptionButton(string glyph){
   this.glyph=glyph;
   SetStyle(ControlStyles.UserPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.ResizeRedraw,true);
   FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;UseVisualStyleBackColor=false;
  }
  protected override void OnMouseEnter(EventArgs e){hover=true;Invalidate();base.OnMouseEnter(e);}
  protected override void OnMouseLeave(EventArgs e){hover=false;pressed=false;Invalidate();base.OnMouseLeave(e);}
  protected override void OnMouseDown(MouseEventArgs e){pressed=e.Button==MouseButtons.Left;Invalidate();base.OnMouseDown(e);}
  protected override void OnMouseUp(MouseEventArgs e){pressed=false;Invalidate();base.OnMouseUp(e);}
  protected override void OnEnabledChanged(EventArgs e){pressed=false;Invalidate();base.OnEnabledChanged(e);}
  protected override void OnPaint(PaintEventArgs e){
   var g=e.Graphics;float scale=g.DpiX/96f;
   g.Clear(Parent.BackColor);g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
   var area=ClientRectangle;area.Inflate(-1,-1);
   if(Enabled&&hover){
    if(CompactTheme.Applies(this))CompactTheme.Surface(g,area,pressed?CompactTheme.Pressed:glyph=="close"?Color.FromArgb(241,226,226):CompactTheme.Hover,CompactTheme.Edge,8,false);
    else using(var path=Theme.Round(area,6*scale))using(var brush=new SolidBrush(Theme.WorkspaceWell))g.FillPath(brush,path);
   }
   float x=ClientSize.Width/2f,y=ClientSize.Height/2f,r=4*scale;
   using(var pen=new Pen(Enabled?Theme.Ink:CompactTheme.DisabledInk,1.5f*scale)){
    if(glyph=="minimize")g.DrawLine(pen,x-r,y,x+r,y);
    else if(glyph=="maximize")g.DrawRectangle(pen,x-r,y-r,r*2,r*2);
    else{g.DrawLine(pen,x-r,y-r,x+r,y+r);g.DrawLine(pen,x-r,y+r,x+r,y-r);}
   }
   if(Focused&&ShowFocusCues)ControlPaint.DrawFocusRectangle(g,area);
  }
 }
}
