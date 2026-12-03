using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
namespace RefoumReceiver {
 public static class WorkspaceChrome {
  public static SoftButton Button(string text,int width,string hint,Action click){
   var b=new SoftButton{Text=text,Width=width,AccessibleName=hint,CompactChrome=true};Theme.Button(b);b.Height=36;b.Margin=new Padding(2);b.Padding=new Padding(0);b.Font=new Font("Malgun Gothic",9);b.MinimumSize=new Size(width,36);
   b.ChromeGlyph=text=="←"?"back":text=="→"?"forward":text=="↻"?"reload":text=="×"?"close":text=="＋"?"plus":text=="⋯"?"more":"";
   var tip=CompactTheme.Tip();tip.SetToolTip(b,hint);b.Disposed+=(s,e)=>tip.Dispose();b.Click+=(s,e)=>{if(!b.IsDisposed)click();};return b;
  }
  public static void DrawGlyph(Graphics g,Rectangle bounds,string key,Color ink){
   float d=g.DpiX/96f,x=bounds.X+bounds.Width/2f,y=bounds.Y+bounds.Height/2f,z=Math.Min(7*d,Math.Min(bounds.Width,bounds.Height)/2f-1);
   if(z<2)return;using(var pen=new Pen(ink,1.7f*d)){pen.StartCap=pen.EndCap=System.Drawing.Drawing2D.LineCap.Round;
    if(key=="back"||key=="forward"){float sign=key=="back"?-1:1;g.DrawLine(pen,x-z,y,x+z,y);g.DrawLines(pen,new[]{new PointF(x-sign*z*.1f,y-z*.7f),new PointF(x+sign*z,y),new PointF(x-sign*z*.1f,y+z*.7f)});}
    else if(key=="close"){g.DrawLine(pen,x-z*.65f,y-z*.65f,x+z*.65f,y+z*.65f);g.DrawLine(pen,x+z*.65f,y-z*.65f,x-z*.65f,y+z*.65f);}
    else if(key=="plus"){g.DrawLine(pen,x-z*.7f,y,x+z*.7f,y);g.DrawLine(pen,x,y-z*.7f,x,y+z*.7f);}
    else if(key=="reload"){g.DrawArc(pen,x-z,y-z,z*2,z*2,35,290);g.DrawLines(pen,new[]{new PointF(x+z*.95f,y-z*.9f),new PointF(x+z*.95f,y-z*.1f),new PointF(x+z*.15f,y-z*.1f)});}
    else {using(var brush=new SolidBrush(ink))for(int i=-1;i<=1;i++)g.FillEllipse(brush,x+i*5*d-d,y-d,2*d,2*d);}
   }
  }
 }
 public sealed class WorkspacePage : Panel {public WorkspacePage(string title){Text=title;Dock=DockStyle.Fill;BackColor=Theme.Background;}}
 public sealed class WorkspaceTabs : UserControl {
  readonly List<WorkspacePage> pages=new List<WorkspacePage>();readonly Panel header=new Panel{Dock=DockStyle.Top,Height=44};readonly Panel body=new Panel{Dock=DockStyle.Fill};readonly ToolTip hints=CompactTheme.Tip();WorkspacePage selected;
  public event Action NewRequested,PageChanged;bool headerCollapsed;
  public void SetHeaderCollapsed(bool value){headerCollapsed=value;PaintTabs();}
  public void ShowPageMenu(Control anchor){var menu=new DeferredContextMenu();foreach(var page in pages){var captured=page;menu.Items.Add(page.Text,null,(s,e)=>SelectedTab=captured);}menu.Show(anchor,new Point(0,anchor.Height));}
  public WorkspaceTabs(){Dock=DockStyle.Fill;BackColor=Theme.Background;Controls.Add(body);Controls.Add(header);header.Resize+=(s,e)=>PaintTabs();}
  public WorkspacePage SelectedTab{get{return selected;}set{if(!pages.Contains(value))return;selected=value;foreach(var page in pages)page.Visible=page==value;value.BringToFront();PaintTabs();if(PageChanged!=null)PageChanged();}}
  public int SelectedIndex{get{return pages.IndexOf(selected);}set{if(value>=0&&value<pages.Count)SelectedTab=pages[value];}}
  public void AddPage(WorkspacePage page){pages.Add(page);page.Visible=false;body.Controls.Add(page);if(selected==null)SelectedTab=page;else PaintTabs();}
  public void RemovePage(WorkspacePage page){if(pages.IndexOf(page)<=0)return;pages.Remove(page);body.Controls.Remove(page);if(selected==page)SelectedTab=pages[0];else PaintTabs();}
  public void UpdateTitle(WorkspacePage page,string title){page.Text=title;PaintTabs();if(PageChanged!=null)PageChanged();}
  SoftButton Button(string text,int width,Action click){return WorkspaceChrome.Button(text,width,text,click);}
  void PaintTabs(){
   if(IsDisposed||Disposing)return;header.Visible=pages.Count>1&&!headerCollapsed;header.Height=header.Visible?(int)(38*DeviceDpi/96f):0;if(!header.Visible)return;
   header.SuspendLayout();foreach(Control c in header.Controls.Cast<Control>().ToArray()){header.Controls.Remove(c);c.Dispose();}
   // Positions use actual DPI, including 125% and 150%.
   float scale=DeviceDpi/96f;int reserve=(int)(88*scale),available=Math.Max(0,header.ClientSize.Width-reserve),x=(int)(6*scale);
   var shown=new List<WorkspacePage>();foreach(var p in pages)if(p==pages[0]||p==selected)shown.Add(p);foreach(var p in pages)if(!shown.Contains(p))shown.Add(p);
   int slots=Math.Max(1,Math.Min(5,available/(int)(150*scale))),tabWidth=Math.Min((int)(230*scale),Math.Max((int)(126*scale),available/slots));
   foreach(var page in shown){if(x+tabWidth>available)continue;var captured=page;int closeWidth=page==pages[0]?0:(int)(32*scale);var button=Button(page.Text,Math.Max(64,tabWidth-closeWidth-4),()=>SelectedTab=captured);button.MinimumSize=Size.Empty;button.Height=(int)(32*scale);button.Location=new Point(x,(int)(3*scale));if(page==selected){button.Accent=Theme.WorkspaceWell;button.CustomInk=Theme.Green;button.CustomEdge=CompactTheme.SelectionEdge;}button.AccessibleName="탭: "+page.Text;hints.SetToolTip(button,page.Text);header.Controls.Add(button);
    button.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Right){SelectedIndex=(SelectedIndex+1)%pages.Count;e.Handled=true;}if(e.KeyCode==Keys.Left){SelectedIndex=(SelectedIndex+pages.Count-1)%pages.Count;e.Handled=true;}};
    if(closeWidth>0){var close=Button("×",36,()=>{var action=captured.Tag as Action;if(action!=null)action();});close.MinimumSize=Size.Empty;close.Size=new Size(closeWidth,(int)(32*scale));close.AccessibleName=page.Text+" 탭 닫기";close.Location=new Point(x+tabWidth-closeWidth,(int)(3*scale));header.Controls.Add(close);}x+=tabWidth+4;
   }
   var add=Button("＋",36,()=>{if(NewRequested!=null)NewRequested();});add.MinimumSize=Size.Empty;add.Size=new Size((int)(32*scale),(int)(32*scale));add.Location=new Point(Math.Max(0,header.ClientSize.Width-(int)(82*scale)),(int)(3*scale));add.AccessibleName="새 웹 탭";header.Controls.Add(add);
   var list=Button("⋯",36,()=>{var menu=new DeferredContextMenu();foreach(var page in pages){var item=page;menu.Items.Add(page.Text,null,(s,e)=>SelectedTab=item);}menu.Show(header,new Point(Math.Max(0,header.Width-180),header.Height));});list.MinimumSize=Size.Empty;list.Size=new Size((int)(32*scale),(int)(32*scale));list.Location=new Point(Math.Max(0,header.ClientSize.Width-(int)(42*scale)),(int)(3*scale));list.AccessibleName="전체 탭 목록";header.Controls.Add(list);header.Height=(int)(38*scale);header.ResumeLayout();
  }
  protected override void Dispose(bool disposing){if(disposing)hints.Dispose();base.Dispose(disposing);}
 }
 public sealed class WorkspaceAddress : Panel {
  public readonly TextBox Input=new TextBox{BorderStyle=BorderStyle.None,Dock=DockStyle.Fill};
  public WorkspaceAddress(){DoubleBuffered=true;Padding=new Padding(11,8,11,6);BackColor=Theme.WorkspacePaper;Height=36;Input.Font=new Font("Malgun Gothic",10);Input.BackColor=Theme.WorkspacePaper;Input.ForeColor=Theme.Ink;Controls.Add(Input);Input.Enter+=(s,e)=>{if(IsDisposed||Disposing||!IsHandleCreated)return;try{BeginInvoke((Action)(()=>{if(!IsDisposed&&!Disposing&&!Input.IsDisposed)Input.SelectAll();}));}catch(InvalidOperationException){if(!IsDisposed&&!Disposing)throw;}};}
  protected override void OnPaint(PaintEventArgs e){base.OnPaint(e);e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;using(var shape=Theme.Round(new RectangleF(0,0,Math.Max(1,Width-1),Math.Max(1,Height-1)),10))using(var pen=new Pen(Input.Focused?Theme.Green:Theme.Border))e.Graphics.DrawPath(pen,shape);}
 }
}
