using System;
using System.Drawing;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class LiveDock {
  readonly Panel workStack=new Panel{Dock=DockStyle.Fill,Margin=Padding.Empty};
  readonly Label dockStation=new Label{TextAlign=ContentAlignment.MiddleRight,AutoEllipsis=true,ForeColor=Theme.WorkspaceMuted,Margin=Padding.Empty};
  FlowLayoutPanel dockHeaderTools;
  SoftButton dock66Chat,dock66Pin,dock66Mode,dockFlowOpen;
  ColumnStyle workMenuColumn;
  static readonly string[] fullViewLabels={"대기 환자","베드 현황 · 간편 보기","사용 중인 베드 · 상세 보기","최근 호출"};

  void BuildDockShell(){
   dockShell.Dock=DockStyle.Fill;
   dockShell.ColumnCount=1;
   dockShell.RowCount=6;
   dockShell.Padding=new Padding(7,0,7,4);
   dockShell.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Absolute,NameEntry.Height));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Absolute,32));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   dockShell.RowStyles.Add(new RowStyle(SizeType.Absolute,22));
   dockShell.Controls.Add(workStack,0,3);
   dockShell.Controls.Add(dockViewport,0,4);
   Controls.Add(dockShell);
   DpiChanged+=(s,e)=>RefreshDockHeader();
  }

  int staffNoteUnread=-1;
  public void SetStaffNoteUnread(int count){if(staffNoteUnread==count)return;staffNoteUnread=count;if(dock66Chat!=null){dock66Chat.BadgeCount=count;dock66Chat.AccessibleName=count<0?"직원채팅 · 쪽지 확인 필요":"직원채팅 · 미확인 쪽지 "+count+"건";dock66Chat.Invalidate();}}
  void RefreshWorkMenu(){
   bool shown=IsFullView;
   menuToggle.Visible=shown;
   float width=shown?DockScale(75):0;
   if(workMenuColumn.Width!=width)workMenuColumn.Width=width;
  }

  public void SetFlowOpening(bool opening){
   if(dockFlowOpen==null)return;
   dockFlowOpen.Text=opening?"FLOW 연결 중":"FLOW 전체 화면 ↗";
   dockFlowOpen.Enabled=!opening;
  }

  void RefreshDockHeader(){
   if(dockHeaderTools==null||options==null)return;
   string station=MainWindow.StationName(options.Station);
   if(dockStation.Text!=station)dockStation.Text=station;
   var settings=dockHeaderTools.Controls[1];
   int width=DockScale(30),label=DockScale(49),height=DockScale(27);
   if(settings.Width!=width||dockStation.Width!=label||settings.Height!=height){
    dockStation.Size=new Size(label,height);
    settings.Size=new Size(width,height);
    dockFlowOpen.Size=new Size(DockScale(110),height);
    dockHeaderTools.Width=label+4*(width+settings.Margin.Horizontal)+dockFlowOpen.Width+dockFlowOpen.Margin.Horizontal;
    if(dock66Chat!=null)dock66Chat.Size=new Size(width,height);if(dock66Pin!=null)dock66Pin.Size=new Size(width,height);if(dock66Mode!=null)dock66Mode.Size=new Size(width,height);
   }
   if(dock66Chat!=null&&dock66Chat.BadgeCount!=staffNoteUnread){dock66Chat.BadgeCount=staffNoteUnread;dock66Chat.Invalidate();}if(dock66Pin!=null){dock66Pin.Accent=TopMost?Theme.Teal:Color.Empty;dock66Pin.Invalidate();}
   int fallback=dockHeaderTools.Parent==dockShell?DockScale(29):0;
   if(dockShell.RowStyles[0].Height!=fallback)dockShell.RowStyles[0].Height=fallback;
   if(dockShell.RowStyles[5].Height!=DockScale(18))dockShell.RowStyles[5].Height=DockScale(18);
   var statusPadding=new Padding(DockScale(5),0,DockScale(5),0);
   if(status.Padding!=statusPadding)status.Padding=statusPadding;
   RefreshWorkMenu();
   string menuText=actionsExpanded?"업무 접기":"업무 메뉴";
   if(menuToggle!=null&&menuToggle.Text!=menuText)menuToggle.Text=menuText;
  }

  void LayoutWorkStack(){
   int height=(workRail.Visible?workRail.Height:0)+(workFeedback.Visible?workFeedback.Height:0);
   if(dockShell.RowStyles[3].Height==height)return;
   dockShell.RowStyles[3].Height=height;
   UpdateDockMinimum();
  }

  void ToggleDockActions(){
   if(options==null)return;
   int previous=(int)fullLayout.RowStyles[1].Height;
   if(actionsExpanded)expandedHeight=Height;
   actionsExpanded=!actionsExpanded;
   RefreshDockHeader();
   actions.Visible=actionsExpanded;
   SizeActionButtons();
   UpdateDockMinimum();
   int height=actionsExpanded?Math.Max(expandedHeight,Height+(int)fullLayout.RowStyles[1].Height):Height-previous;
   var area=Screen.FromControl(this).WorkingArea;
   Height=Math.Min(area.Height,Math.Max(MinimumSize.Height,height));
   if(!placing){
    options.DockExpanded=actionsExpanded;
    options.DockHeight=Height;
    Storage.Save(options);
   }
  }
 }
}
