using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace RefoumReceiver {
 static class CompactTheme {
  public static Color Paper {get{return Theme.WorkspacePaper;}}
  public static Color Selected {get{return Theme.WorkspaceWell;}}
  public static Color Hover {get{return Color.FromArgb(238,246,244);}}
  public static Color Pressed {get{return Color.FromArgb(221,235,232);}}
  public static Color Edge {get{return Color.FromArgb(209,221,222);}}
  public static Color SelectionEdge {get{return Color.FromArgb(116,155,148);}}
  public static Color Caution {get{return Color.FromArgb(132,72,16);}}
  public static Color Danger {get{return Color.FromArgb(142,48,59);}}
  public static Color DisabledInk {get{return Color.FromArgb(97,111,118);}}
  public static bool Applies(Control control){
   var window=control.FindForm() as BrandWindow;
   return window!=null&&window.UseCompactTheme&&!SystemInformation.HighContrast;
  }
  public static void Surface(Graphics g,RectangleF area,Color fill,Color border,float radius,bool lift){
   if(area.Width<2||area.Height<2)return;
   float scale=g.DpiX/96f;
   var smoothing=g.SmoothingMode;
   g.SmoothingMode=SmoothingMode.AntiAlias;
   if(lift){
    var shade=area;shade.Offset(0,1.5f*scale);
    using(var shape=Theme.Round(shade,radius*scale))using(var brush=new SolidBrush(Color.FromArgb(21,42,68,73)))g.FillPath(brush,shape);
   }
   using(var shape=Theme.Round(area,radius*scale)){
    using(var brush=new SolidBrush(fill))g.FillPath(brush,shape);
    using(var pen=new Pen(border,scale))g.DrawPath(pen,shape);
   }
   g.SmoothingMode=smoothing;
  }
  public static void Menu(ContextMenuStrip menu){
   if(SystemInformation.HighContrast)return;
   menu.BackColor=Paper;menu.ForeColor=Theme.Ink;
   menu.Renderer=new ToolStripProfessionalRenderer(new CompactMenuColors()){RoundedEdges=true};
  }
  public static ToolTip Tip(){
   var tip=new ToolTip{InitialDelay=450,ReshowDelay=120,AutoPopDelay=6000};
   if(SystemInformation.HighContrast)return tip;
   tip.OwnerDraw=true;
   var font=SystemFonts.MessageBoxFont;
   const TextFormatFlags flags=TextFormatFlags.WordBreak|TextFormatFlags.NoPrefix;
   tip.Popup+=(s,e)=>{
    int dpi=e.AssociatedControl==null?96:e.AssociatedControl.DeviceDpi;
    var area=e.AssociatedControl==null?Screen.PrimaryScreen.WorkingArea:Screen.FromControl(e.AssociatedControl).WorkingArea;
    int width=Math.Max(48,Math.Min(area.Width-24,360*dpi/96)),height=Math.Max(28,Math.Min(area.Height-24,240*dpi/96));
    var measured=TextRenderer.MeasureText(e.AssociatedControl==null?"":tip.GetToolTip(e.AssociatedControl),font,new Size(width-18,height-12),flags);
    e.ToolTipSize=new Size(Math.Min(width,measured.Width+18),Math.Min(height,measured.Height+12));
   };
   tip.Draw+=(s,e)=>{
    e.Graphics.Clear(Paper);
    var box=e.Bounds;box.Width--;box.Height--;
    using(var pen=new Pen(Edge))e.Graphics.DrawRectangle(pen,box);
    box.Inflate(-8,-5);
    TextRenderer.DrawText(e.Graphics,e.ToolTipText,font,box,Theme.Ink,flags|TextFormatFlags.EndEllipsis);
   };
   return tip;
  }
  public static Rectangle Fit(Rectangle bounds,Rectangle area){
   int width=Math.Min(bounds.Width,area.Width),height=Math.Min(bounds.Height,area.Height);
   return new Rectangle(Math.Max(area.Left,Math.Min(bounds.Left,area.Right-width)),
    Math.Max(area.Top,Math.Min(bounds.Top,area.Bottom-height)),width,height);
  }
 }
 sealed class CompactMenuColors : ProfessionalColorTable {
  public override Color ToolStripDropDownBackground {get{return CompactTheme.Paper;}}
  public override Color MenuBorder {get{return CompactTheme.Edge;}}
  public override Color MenuItemBorder {get{return CompactTheme.SelectionEdge;}}
  public override Color MenuItemSelected {get{return CompactTheme.Hover;}}
  public override Color MenuItemSelectedGradientBegin {get{return CompactTheme.Hover;}}
  public override Color MenuItemSelectedGradientEnd {get{return CompactTheme.Hover;}}
  public override Color MenuItemPressedGradientBegin {get{return CompactTheme.Pressed;}}
  public override Color MenuItemPressedGradientEnd {get{return CompactTheme.Pressed;}}
  public override Color CheckBackground {get{return CompactTheme.Selected;}}
  public override Color CheckSelectedBackground {get{return CompactTheme.Pressed;}}
  public override Color SeparatorDark {get{return CompactTheme.Edge;}}
  public override Color SeparatorLight {get{return CompactTheme.Paper;}}
 }
}
