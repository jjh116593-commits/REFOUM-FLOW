using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed class WorkspacePage : Panel {public WorkspacePage(string title){Text=title;Dock=DockStyle.Fill;BackColor=Theme.Background;}}
 public sealed class WorkspaceTabs : UserControl {
  readonly List<WorkspacePage> pages=new List<WorkspacePage>();readonly Panel header=new Panel{Dock=DockStyle.Top,Height=42};readonly Panel body=new Panel{Dock=DockStyle.Fill};readonly ToolTip hints=new ToolTip();WorkspacePage selected;
  public event Action NewRequested;
  public WorkspaceTabs(){Dock=DockStyle.Fill;BackColor=Theme.Background;Controls.Add(body);Controls.Add(header);header.Resize+=(s,e)=>PaintTabs();}
  public WorkspacePage SelectedTab{get{return selected;}set{if(!pages.Contains(value))return;selected=value;foreach(var page in pages)page.Visible=page==value;value.BringToFront();PaintTabs();}}
  public int SelectedIndex{get{return pages.IndexOf(selected);}set{if(value>=0&&value<pages.Count)SelectedTab=pages[value];}}
  public void AddPage(WorkspacePage page){pages.Add(page);page.Visible=false;body.Controls.Add(page);if(selected==null)SelectedTab=page;else PaintTabs();}
  public void RemovePage(WorkspacePage page){if(pages.IndexOf(page)<=0)return;pages.Remove(page);body.Controls.Remove(page);if(selected==page)SelectedTab=pages[0];else PaintTabs();}
  public void UpdateTitle(WorkspacePage page,string title){page.Text=title;PaintTabs();}
  SoftButton Button(string text,int width,Action click){var b=new SoftButton{Text=text,Width=width,Height=30,Margin=new Padding(0),Font=new Font("Malgun Gothic",9)};Theme.Button(b);b.Height=30;b.Click+=(s,e)=>click();return b;}
  void PaintTabs(){
   header.SuspendLayout();foreach(Control c in header.Controls.Cast<Control>().ToArray()){header.Controls.Remove(c);c.Dispose();}
   int reserved=76,available=Math.Max(0,header.ClientSize.Width-reserved),x=6;var shown=new List<WorkspacePage>();
   foreach(var p in pages){if(p==pages[0]||p==selected)shown.Add(p);}foreach(var p in pages)if(!shown.Contains(p))shown.Add(p);
   var hidden=new List<WorkspacePage>();int tabWidth=Math.Min(170,Math.Max(84,available/Math.Max(1,Math.Min(pages.Count,5))));
   foreach(var page in shown){if(x+tabWidth>available){hidden.Add(page);continue;}var captured=page;var button=Button(page.Text,tabWidth-24,()=>SelectedTab=captured);button.Location=new Point(x,6);button.Primary=page==selected;button.AccessibleName="탭: "+page.Text;hints.SetToolTip(button,page.Text);header.Controls.Add(button);
    button.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Right){SelectedIndex=(SelectedIndex+1)%pages.Count;e.Handled=true;}if(e.KeyCode==Keys.Left){SelectedIndex=(SelectedIndex+pages.Count-1)%pages.Count;e.Handled=true;}};
    if(page!=pages[0]){var close=Button("×",24,()=>{var action=captured.Tag as Action;if(action!=null)action();});close.AccessibleName=page.Text+" 탭 닫기";close.Location=new Point(x+tabWidth-24,6);header.Controls.Add(close);}x+=tabWidth+4;
   }
   var add=Button("＋",32,()=>{if(NewRequested!=null)NewRequested();});add.Location=new Point(Math.Max(0,header.ClientSize.Width-72),6);add.AccessibleName="새 웹 탭";header.Controls.Add(add);
   var list=Button("⋯",32,()=>{var menu=new DeferredContextMenu();foreach(var page in pages){var item=page;menu.Items.Add(page.Text,null,(s,e)=>SelectedTab=item);}menu.Show(header,new Point(Math.Max(0,header.Width-180),header.Height));});list.Location=new Point(Math.Max(0,header.ClientSize.Width-36),6);list.AccessibleName="전체 탭 목록";header.Controls.Add(list);header.ResumeLayout();
  }
  protected override void Dispose(bool disposing){if(disposing)hints.Dispose();base.Dispose(disposing);}
 }
 public sealed class WorkspaceAddress : Panel {
  public readonly TextBox Input=new TextBox{BorderStyle=BorderStyle.None,Dock=DockStyle.Fill};
  public WorkspaceAddress(){DoubleBuffered=true;Padding=new Padding(10,7,10,6);BackColor=Theme.Background;Height=32;Input.Font=new Font("Malgun Gothic",9);Input.BackColor=Theme.Background;Input.ForeColor=Theme.Ink;Controls.Add(Input);Input.Enter+=(s,e)=>{if(IsDisposed||Disposing||!IsHandleCreated)return;try{BeginInvoke((Action)(()=>{if(!IsDisposed&&!Disposing&&!Input.IsDisposed)Input.SelectAll();}));}catch(InvalidOperationException){if(!IsDisposed&&!Disposing)throw;}};}
  protected override void OnPaint(PaintEventArgs e){base.OnPaint(e);e.Graphics.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;using(var shape=Theme.Round(new RectangleF(0,0,Width-1,Height-1),9))using(var pen=new Pen(Theme.Border))e.Graphics.DrawPath(pen,shape);}
 }
}
