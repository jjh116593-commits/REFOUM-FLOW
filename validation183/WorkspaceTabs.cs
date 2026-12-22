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
  readonly List<WorkspacePage> pages=new List<WorkspacePage>();readonly Panel header=new Panel{Dock=DockStyle.Top,Height=44};readonly Panel body=new Panel{Dock=DockStyle.Fill};WorkspacePage selected;
  public event Action NewRequested,PageChanged;bool headerCollapsed;
  public void SetHeaderCollapsed(bool value){headerCollapsed=value;PaintTabs();}
  public event Action ReopenRequested,SwitchLayout,SplitBeds;
  public bool Locked180;
  public void ShowPageMenu(Control anchor){
   if(Locked180)return;
   var menu=new DeferredContextMenu();
   foreach(string group in new[]{"업무","문서","일반 웹"}){
    foreach(var page in pages){
     var p=page.Controls.OfType<WorkspaceWebPane>().FirstOrDefault();
     if((page==pages[0]?"업무":p!=null&&p.Document180?"문서":"일반 웹")!=group)continue;
     string title=page.Text.Replace("&","&&");
     if(title.Length>42)title=title.Substring(0,41)+"…";
     var captured=page;
     var item=new ToolStripMenuItem(page==pages[0]?title:group+"    "+title){Checked=page==selected};
     item.Click+=(s,e)=>SelectedTab=captured;
     menu.Items.Add(item);
    }
   }
   menu.Items.Add(new ToolStripSeparator());
   menu.Items.Add("방금 닫은 탭 다시 열기",null,(s,e)=>{if(ReopenRequested!=null)ReopenRequested();});
   menu.Show(anchor,new Point(0,anchor.Height));
  }
  public WorkspaceTabs(){Dock=DockStyle.Fill;BackColor=Theme.Background;Controls.Add(body);Controls.Add(header);header.Resize+=(s,e)=>PaintTabs();}
  public WorkspacePage SelectedTab{get{return selected;}set{if(!pages.Contains(value)||Locked180&&value!=pages[0])return;selected=value;foreach(var page in pages)page.Visible=page==value;value.BringToFront();PaintTabs();if(PageChanged!=null)PageChanged();}}
  public int SelectedIndex{get{return pages.IndexOf(selected);}set{if(value>=0&&value<pages.Count)SelectedTab=pages[value];}}
  public void AddPage(WorkspacePage page){pages.Add(page);page.Visible=false;body.Controls.Add(page);if(selected==null)SelectedTab=page;else PaintTabs();}
  public void RemovePage(WorkspacePage page){if(pages.IndexOf(page)<=0)return;pages.Remove(page);body.Controls.Remove(page);if(selected==page)SelectedTab=pages[0];else PaintTabs();}
  public void UpdateTitle(WorkspacePage page,string title){page.Text=title;PaintTabs();if(PageChanged!=null)PageChanged();}
  SoftButton primary180,menu180,plus180,side180,work180;
  Label active180;
  bool sizing180;
  SoftButton Add180(string title,string hint,Action act){
   var b=WorkspaceChrome.Button(title,80,hint,act);b.MinimumSize=Size.Empty;header.Controls.Add(b);return b;
  }
  void PaintTabs(){
   if(IsDisposed||Disposing||sizing180)return;
   sizing180=true;
   try{
    bool open=pages.Count>1&&(!headerCollapsed||SelectedIndex>0)&&!Locked180;
    header.Visible=open;
    float d=DeviceDpi/96f;header.Height=open?(int)(42*d):0;
    if(!open)return;
    if(active180==null){
     primary180=Add180("업무로","베드 현황으로 돌아가기",()=>SelectedIndex=0);
     menu180=Add180("열린 탭","전체 탭 목록",()=>ShowPageMenu(menu180));
     plus180=Add180("＋","새 웹 탭",()=>{if(NewRequested!=null)NewRequested();});
     side180=Add180("베드와 나란히","웹과 베드 나란히",()=>{if(SplitBeds!=null)SplitBeds();});
     work180=Add180("간편업무","간편업무 사이드바 열기 및 접기",()=>{if(SwitchLayout!=null)SwitchLayout();});
     active180=new Label{TextAlign=ContentAlignment.MiddleLeft,AutoEllipsis=true,UseMnemonic=false,ForeColor=Theme.Ink};
     header.Controls.Add(active180);
    }
    int x=(int)(5*d),y=(int)(3*d),h=(int)(36*d),w=header.ClientSize.Width;
    active180.Text=selected==null?"":selected.Text;
    menu180.Text="열린 탭 "+(pages.Count-1)+" ▾";
    primary180.SetBounds(x,y,(int)(80*d),h);primary180.Enabled=SelectedIndex!=0;primary180.Visible=w>490*d;x=w>490*d?primary180.Right+(int)(10*d):x;
    int end=w-(int)(6*d);
    plus180.SetBounds(end-(int)(38*d),y,(int)(38*d),h);
    menu180.SetBounds(plus180.Left-(int)(115*d),y,(int)(115*d),h);
    end=menu180.Left;
    bool wide=SelectedIndex>0&&w>600*d;
    work180.Visible=side180.Visible=wide;
    if(wide){
     work180.SetBounds(end-(int)(95*d),y,(int)(95*d),h);
     side180.SetBounds(work180.Left-(int)(130*d),y,(int)(130*d),h);
     end=side180.Left;
    }
    active180.SetBounds(x,y,Math.Max(0,end-x-(int)(8*d)),h);
   }finally{sizing180=false;}
  }

 }
 public sealed class WorkspaceAddress : Panel {
  public readonly TextBox Input=new TextBox{BorderStyle=BorderStyle.None,Dock=DockStyle.Fill};
  public WorkspaceAddress(){DoubleBuffered=true;Padding=new Padding(11,8,11,6);BackColor=Theme.WorkspacePaper;Height=36;Input.Font=new Font("Malgun Gothic",10);Input.BackColor=Theme.WorkspacePaper;Input.ForeColor=Theme.Ink;Controls.Add(Input);Input.Enter+=(s,e)=>{if(IsDisposed||Disposing||!IsHandleCreated)return;try{BeginInvoke((Action)(()=>{if(!IsDisposed&&!Disposing&&!Input.IsDisposed)Input.SelectAll();}));}catch(InvalidOperationException){if(!IsDisposed&&!Disposing)throw;}};}
  protected override void OnPaint(PaintEventArgs e){base.OnPaint(e);e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;using(var shape=Theme.Round(new RectangleF(0,0,Math.Max(1,Width-1),Math.Max(1,Height-1)),10))using(var pen=new Pen(Input.Focused?Theme.Green:Theme.Border))e.Graphics.DrawPath(pen,shape);}
 }
}
