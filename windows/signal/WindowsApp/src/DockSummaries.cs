using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class LiveDock {
  enum DockDetail { NameOnly, QuickCalls, Waiting, Beds, Full, Both }
  static readonly string[] viewLabels={"기본 호출만","호출 전용","호출 + 대기","호출 + 베드","기존 전체 업무","전체 보기"};
  DockDetail dockDetail=DockDetail.Full;
  Action DockViewChanged;
  readonly TableLayoutPanel summaries=new TableLayoutPanel();
  TableLayoutPanel dock66Navigation;
  readonly Label waitingTitle=new Label(),bedTitle=new Label();
  readonly ListBox waitingSummary=new ListBox();
  readonly Panel bedStrip=new Panel();
  readonly ToolTip waitingTips=CompactTheme.Tip();
  List<Dictionary<string,object>> summaryQueue=new List<Dictionary<string,object>>();
  int hoveredWaiting=-1;
  string queueSummarySignature="",bedSummarySignature="";

  int DockScale(int value){return (int)Math.Ceiling(value*DeviceDpi/96.0);}
  int SummaryHeight {get{
   if(!HasOverview||IsFullView)return 0;
   int waiting=queues.Count(q=>Protocol.Str(q,"status")=="waiting"&&QuickMatches(q));
   int queueHeight=DockScale(24)+QueueHeight(false)*Math.Min(4,Math.Max(1,connected&&fresh?waiting:0));
   int bedHeight=DockScale(24)+Math.Min(DockScale(360),Math.Max(DockScale(50),bedStrip.AutoScrollMinSize.Height));
   return (ShowWaitingSummary&&ShowBedsSummary&&!SideBySide?queueHeight+bedHeight+DockScale(7):Math.Max(ShowWaitingSummary?queueHeight:0,ShowBedsSummary?bedHeight:0))+summaries.Padding.Vertical;
  }}

  void ToggleSummarySection(bool waiting){
   if(options==null||placing)return;
   if(HasFocusView)SetFocus("");
   bool showWaiting=ShowWaitingSummary,showBeds=ShowBedsSummary;
   if(waiting)showWaiting=!showWaiting;else showBeds=!showBeds;
   var mode=showWaiting&&showBeds?DockDetail.Both:showWaiting?DockDetail.Waiting:showBeds?DockDetail.Beds:DockDetail.QuickCalls;
   options.DockDetail=(int)mode;options.DockCallOnly=false;SetDockDetail(mode);Storage.Save(options);
  }
  void BuildViewSelector(){
   callHeader.Dock=DockStyle.Fill;callHeader.Margin=Padding.Empty;
   var row=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=4,RowCount=1,Margin=Padding.Empty};
   row.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   workMenuColumn=new ColumnStyle(SizeType.Absolute,75);
   row.ColumnStyles.Add(workMenuColumn);
   foreach(int width in new[]{82,34})row.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,width));
   var selector=new SoftButton{Dock=DockStyle.Fill,Margin=new Padding(0),FitLabel=true,AccessibleName="간편 업무 보기 모드"};
   Action update=()=>{selector.Text="⌄";selector.AccessibleName="보기 모드: "+viewLabels[(int)dockDetail];};
   Theme.Button(selector);update();
   var menu=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=true};
   CompactTheme.Menu(menu);
   for(int i=0;i<viewLabels.Length;i++){
    var detail=(DockDetail)i;
    var item=new ToolStripMenuItem(viewLabels[i]);
    item.Click+=(sender,args)=>{
     if(placing||options==null)return;
     if(focusMode.Length>0)SetFocus("");
     if(IsFullView)options.DockHeight=Height;
     options.DockDetail=(int)detail;options.DockCallOnly=detail==DockDetail.NameOnly;
     if(detail==DockDetail.Waiting)overview=options.DockOverview=0;
     if(detail==DockDetail.Beds)overview=options.DockOverview=1;
     if(detail==DockDetail.Both)overview=options.DockOverview=2;
     if(detail==DockDetail.Full&&fullView<2)overview=options.DockOverview=fullView;
     SetDockDetail(detail);update();Storage.Save(options);
    };
    menu.Items.Add(item);
   }
   menu.Items.Add(new ToolStripSeparator());
   var waitToggle=new ToolStripMenuItem("대기현황 접기 / 펼치기");waitToggle.Click+=(sender,args)=>ToggleSummarySection(true);menu.Items.Add(waitToggle);
   var bedToggle=new ToolStripMenuItem("베드현황 접기 / 펼치기");bedToggle.Click+=(sender,args)=>ToggleSummarySection(false);menu.Items.Add(bedToggle);
   var fullViews=new ToolStripMenuItem("전체 업무 현황");
   for(int i=0;i<fullViewLabels.Length;i++){
    int view=i;
    var item=new ToolStripMenuItem(fullViewLabels[i]);
    item.Click+=(sender,args)=>{
     if(options==null)return;
     if(HasFocusView)SetFocus("");
     SetFullView(view);
     options.DockDetail=(int)DockDetail.Full;
     options.DockCallOnly=false;
     SetDockDetail(DockDetail.Full);
     Storage.Save(options);
    };
    fullViews.DropDownItems.Add(item);
   }
   fullViews.DropDownOpening+=(sender,args)=>{
    for(int i=0;i<fullViews.DropDownItems.Count;i++)((ToolStripMenuItem)fullViews.DropDownItems[i]).Checked=IsFullView&&fullView==i;
   };
   menu.Items.Add(fullViews);
   splitOption=new ToolStripMenuItem("전체 업무 함께 보기");
   splitOption.Click+=(sender,args)=>{
    if(options==null)return;
    if(HasFocusView)SetFocus("");
    bedsExpanded=options.DockBedSidebar=!bedsExpanded;
    splitOption.Checked=bedsExpanded;
    if(bedsExpanded&&fullView>=1&&fullView<=2)SetFullView(0);
    options.DockDetail=(int)DockDetail.Full;
    options.DockCallOnly=false;
    SetDockDetail(DockDetail.Full);
    Storage.Save(options);
   };
   menu.Items.Add(splitOption);
   AddQuickTools(menu);
   QuickTip(selector,"보기 모드 · 검색 · 두 번 클릭 설정");
   selector.Click+=(sender,args)=>{
    for(int i=0;i<viewLabels.Length;i++)((ToolStripMenuItem)menu.Items[i]).Checked=i==(int)dockDetail;
    var point=selector.PointToScreen(new Point(0,selector.Height));
    menu.Show(CompactTheme.Fit(new Rectangle(point,menu.GetPreferredSize(Size.Empty)),Screen.FromPoint(point).WorkingArea).Location);
   };
   callHeader.VisibleChanged+=(sender,args)=>update();DockViewChanged=update;
   var chat=new SoftButton{Text="✉",Dock=DockStyle.Fill,Margin=new Padding(0),AccessibleName="직원 채팅과 쪽지 열기 또는 닫기"};
   Theme.Button(chat);chat.Click+=(sender,args)=>{if(ActionRequested!=null)ActionRequested("chat-toggle",null);};
   var tip=CompactTheme.Tip();tip.SetToolTip(chat,"직원 채팅 / 쪽지");chat.Disposed+=(sender,args)=>{tip.Dispose();menu.Dispose();};
   var settings=new SoftButton{Text="설정",Dock=DockStyle.Fill,Margin=new Padding(3,0,0,0),FitLabel=true,AccessibleName="간편업무 화면 설정"};
   Theme.Button(settings);settings.Click+=(sender,args)=>ShowDisplaySettings();
   var today=new SoftButton{Text="오늘 예약",Dock=DockStyle.Fill,FitLabel=true,Margin=new Padding(2,0,0,0)};
   Theme.Button(today);today.Click+=(sender,args)=>{if(ActionRequested!=null)ActionRequested("today-bookings",null);};
   menu.Items.Add("치료 횟수·Free 관리",null,(sender,args)=>{if(ActionRequested!=null)ActionRequested("sheet-manage",null);});
   row.Controls.Add(menuToggle,1,0);row.Controls.Add(today,2,0);row.ColumnStyles[3].Width=0;
   dockHeaderTools=new FlowLayoutPanel{WrapContents=false,FlowDirection=FlowDirection.LeftToRight,Margin=Padding.Empty};
   dockHeaderTools.Controls.Add(dockStation);
   settings.Dock=DockStyle.None;settings.Margin=new Padding(2,0,0,0);settings.Size=new Size(52,27);
   dockHeaderTools.Controls.Add(settings);
   chat.Dock=DockStyle.None;chat.Text="채팅";chat.FitLabel=true;chat.Margin=new Padding(2,0,0,0);dockHeaderTools.Controls.Add(chat);dock66Chat=chat;
   var pin=new SoftButton{Text="고정",FitLabel=true,Margin=new Padding(2,0,0,0),AccessibleName="항상 위에 표시"};Theme.Button(pin);pin.Margin=new Padding(2,0,0,0);pin.Click+=(s,e)=>{if(options==null)return;TopMost=!TopMost;options.DockTopMost=TopMost;Storage.Save(options);RefreshDockHeader();};dockHeaderTools.Controls.Add(pin);dock66Pin=pin;
   selector.Dock=DockStyle.None;selector.Size=new Size(30,27);selector.Margin=new Padding(2,0,0,0);dockHeaderTools.Controls.Add(selector);dock66Mode=selector;
   dockFlowOpen=new SoftButton{Name="flow",Text="FLOW 전체 화면 ↗",FitLabel=true,AccessibleName="FLOW 전체 화면 열기"};
   Theme.Button(dockFlowOpen);dockFlowOpen.Margin=new Padding(2,0,0,0);
   dockFlowOpen.Click+=(s,e)=>{if(ActionRequested!=null)ActionRequested("flow",null);};
   dockHeaderTools.Controls.Add(dockFlowOpen);
   QuickTip(dockFlowOpen,"플로우 전체 화면 열기");
   settings.Text="⚙";chat.Text="";chat.IconKey="message";pin.Text="";pin.IconKey="pin";
   menu.Items.Add("오늘 예약",null,(s,e)=>{if(ActionRequested!=null)ActionRequested("today-bookings",null);});
   callHeader.Controls.Add(row);
   BuildOverview();
   var navigation=new TableLayoutPanel{Dock=DockStyle.Fill,Margin=Padding.Empty,ColumnCount=1,RowCount=2};
   navigation.RowStyles.Add(new RowStyle(SizeType.Absolute,32));
   navigation.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   navigation.Controls.Add(callHeader,0,0);navigation.Controls.Add(overviewBar,0,1);dock66Navigation=navigation;
   dockShell.Controls.Add(navigation,0,2);

  }

  void BuildDockSummaries(){
   summaries.Dock=DockStyle.Fill;summaries.ColumnCount=1;summaries.RowCount=1;
   summaries.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   summaries.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   summaries.Controls.Add(overviewSplit,0,0);
   foreach(var title in new[]{waitingTitle,bedTitle}){
    title.Dock=DockStyle.Fill;title.TextAlign=ContentAlignment.MiddleLeft;title.Margin=new Padding(0);title.Padding=new Padding(10,0,10,0);
    title.ForeColor=Theme.Slate;title.Font=new Font(Font.FontFamily,10,FontStyle.Bold);title.AutoEllipsis=true;
   }
   waitingTitle.Dock=DockStyle.Top;waitingTitle.Height=24;bedTitle.Dock=DockStyle.Top;bedTitle.Height=24;
   waitingTitle.Cursor=bedTitle.Cursor=Cursors.Hand;
   waitingTitle.AccessibleName="대기현황 접기";bedTitle.AccessibleName="베드현황 접기";
   waitingTitle.Click+=(sender,args)=>ToggleSummarySection(true);bedTitle.Click+=(sender,args)=>ToggleSummarySection(false);
   QuickTip(waitingTitle,"대기현황 접기 · 보기 메뉴에서 다시 펼치기");QuickTip(bedTitle,"베드현황 접기 · 보기 메뉴에서 다시 펼치기");
   waitingSummary.Dock=DockStyle.Top;waitingSummary.Margin=new Padding(1,0,1,0);
   waitingSummary.BorderStyle=BorderStyle.None;waitingSummary.BackColor=Theme.WorkspacePaper;
   waitingSummary.IntegralHeight=false;waitingSummary.DrawMode=DrawMode.OwnerDrawFixed;waitingSummary.AccessibleName="대기 환자 목록";
   waitingSummary.DrawItem+=(s,e)=>{
    if(e.Index<0||e.Index>=waitingSummary.Items.Count)return;
    if(e.Index<summaryQueue.Count){
     new DockWaitingRow(summaryQueue[e.Index],e.Index,dockNow,options.Privacy).Draw(e.Graphics,e.Bounds,waitingSummary.Font,(e.State&DrawItemState.Selected)!=0,e.Index==hoveredWaiting,Density);
     PaintChangeMark(e.Graphics,e.Bounds,"queue",summaryQueue[e.Index]);
    }else{
     e.DrawBackground();var bounds=e.Bounds;bounds.Inflate(-DockScale(7),0);
     TextRenderer.DrawText(e.Graphics,(string)waitingSummary.Items[e.Index],waitingSummary.Font,bounds,e.ForeColor,TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine|TextFormatFlags.VerticalCenter);
    }
    e.DrawFocusRectangle();
   };
   waitingSummary.MouseMove+=(s,e)=>{
    int index=waitingSummary.IndexFromPoint(e.Location);
    if(index!=hoveredWaiting){hoveredWaiting=index;waitingSummary.Invalidate();}
    string tip=index>=0&&index<waitingSummary.Items.Count?(string)waitingSummary.Items[index]:"";
    if(waitingTips.GetToolTip(waitingSummary)!=tip)waitingTips.SetToolTip(waitingSummary,tip);
   };
   waitingSummary.MouseLeave+=(s,e)=>{hoveredWaiting=-1;waitingSummary.Invalidate();waitingTips.SetToolTip(waitingSummary,"");};
   waitingSummary.MouseUp+=(sender,args)=>{
    int i=waitingSummary.IndexFromPoint(args.Location);
    if(i<0||i>=summaryQueue.Count)return;
    waitingSummary.SelectedIndex=i;
    QuickPointer("queue",summaryQueue[i],waitingSummary.PointToScreen(args.Location),args.Button);
   };
   overviewSplit.Panel1.Controls.Add(waitingSummary);overviewSplit.Panel1.Controls.Add(waitingTitle);
   bedStrip.Dock=DockStyle.Fill;bedStrip.BackColor=Theme.Background;bedStrip.Margin=new Padding(0);bedStrip.AutoScroll=true;
   bedStrip.AccessibleName="베드 현황 요약, 스크롤";
   overviewSplit.Panel2.Controls.Add(bedStrip);overviewSplit.Panel2.Controls.Add(bedTitle);
   bedStrip.SizeChanged+=(s,e)=>{if(options!=null&&summaries.Visible&&!IsFullView)RenderDockSummaries();};
   summaries.Visible=false;dockViewport.Controls.Add(summaries);
   Disposed+=(s,e)=>{waitingTips.Dispose();};
  }

  Dictionary<string,object> SummarySelection(){
   int index=waitingSummary.SelectedIndex;
   return index>=0&&index<summaryQueue.Count?summaryQueue[index]:null;
  }

  bool CanCancelWaiting(Dictionary<string,object> row){
   return row!=null&&Protocol.Str(row,"status")=="waiting"&&connected&&fresh&&!busy&&!LegacyMode&&(QuickCancelEdit||!String.IsNullOrEmpty(QuickUser)&&Protocol.Str(row,"createdBy")==QuickUser);
  }

  void UpdateCancelButton(){
   if(cancelWaiting!=null)cancelWaiting.Enabled=IsFullView&&fullView==0&&CanCancelWaiting(Selected());
  }

  void ApplySummaryLayout(){
   bool showWaiting=ShowWaitingSummary;
   bool showBeds=ShowBedsSummary;
   summaries.Visible=showWaiting||showBeds;
   summaries.Padding=new Padding(DockScale(12),0,DockScale(12),showWaiting?DockScale(8):0);
   waitingSummary.ItemHeight=QueueHeight(false);
   if(showWaiting||showBeds)LayoutSplit();
  }

  void RenderDockSummaries(){
   if(!HasOverview)return;
   bool current=connected&&fresh;
   var waiting=queues.Where(row=>Protocol.Str(row,"status")=="waiting").ToList();
   waitingTitle.Text=current?"대기현황  "+waiting.Count+"명  ▴":"대기현황 · 연결 확인 필요 ▴";
   var selected=SummarySelection();
   string selectedId=selected==null?"":Protocol.Str(selected,"id");
   summaryQueue=current?waiting.Where(QuickMatches).ToList():new List<Dictionary<string,object>>();
   var labels=summaryQueue.Select((row,index)=>new DockWaitingRow(row,index,dockNow,options.Privacy).Description).ToArray();
   waitingSummary.Height=Math.Min(Math.Max(waitingSummary.ItemHeight,overviewSplit.Panel1.ClientSize.Height-waitingTitle.Height),waitingSummary.ItemHeight*Math.Max(1,labels.Length));
   var serializer=new JavaScriptSerializer();
   string queueKey=serializer.Serialize(new {ids=summaryQueue.Select(q=>Protocol.Str(q,"id")).ToArray(),labels=labels,current=current});
   if(queueKey!=queueSummarySignature){
    queueSummarySignature=queueKey;int top=waitingSummary.TopIndex;waitingSummary.BeginUpdate();
    try{
     waitingSummary.Items.Clear();
     if(labels.Length==0)waitingSummary.Items.Add(current?"대기 환자가 없습니다.":"최신 현황을 기다리는 중입니다.");
     else{
      waitingSummary.Items.AddRange(labels);
      waitingSummary.SelectedIndex=summaryQueue.FindIndex(row=>Protocol.Str(row,"id")==selectedId);
      waitingSummary.TopIndex=Math.Max(0,Math.Min(top,labels.Length-1));
     }
    }finally{waitingSummary.EndUpdate();}
   }
   if(!ShowBedsSummary)return;
   bedTitle.Text=!current?"베드현황 · 연결 확인 필요 ▴":"대기 "+waiting.Count+" · 사용 "+beds.Count(b=>Protocol.Str(b,"visitId").Length>0)+" · 입실 "+beds.Count(b=>BedState(b)=="입실 중")+" · 종료 "+beds.Count(b=>BedState(b)=="종료 확인")+" · 가능 "+beds.Count(b=>BedState(b)=="사용 가능")+"  ▴";
   RenderBedCards(false);
  }

  bool paintingBeds;
  void RenderBedCards(bool occupiedOnly){
   if(paintingBeds)return;
   paintingBeds=true;
   try{RenderBedCardsCore(occupiedOnly);}finally{paintingBeds=false;}
  }
  void RenderBedCardsCore(bool occupiedOnly){
   bool current=connected&&fresh;
   var serializer=new JavaScriptSerializer();
   string selectedId=selectedBed==null?"":Protocol.Str(selectedBed,"id");
   string selectedVisit=selectedBed==null?"":Protocol.Str(selectedBed,"visitId");
   selectedBed=beds.FirstOrDefault(b=>Protocol.Str(b,"id")==selectedId&&Protocol.Str(b,"visitId")==selectedVisit&&QuickMatches(b));
   var items=beds.Where(b=>QuickMatches(b)&&(!occupiedOnly||Protocol.Str(b,"visitId").Length>0)).OrderBy(b=>Protocol.Str(b,"station")=="manual"?1:0)
    .ThenBy(b=>BedCoordinate(b,"y")).ThenBy(b=>BedCoordinate(b,"x")).ThenBy(b=>BedCoordinate(b,"number"))
    .Select(b=>new {id=Protocol.Str(b,"id"),visit=Protocol.Str(b,"visitId"),label=Protocol.Str(b,"label"),state=BedState(b),name=options.Privacy?(Protocol.Str(b,"visitId").Length>0?"환자":""):Protocol.Str(b,"name"),treatments=TherapyRows(b).Select(t=>new DockTreatmentChip(t)).ToArray(),finish=Protocol.Str(b,"finishCaption"),shortFinish=Protocol.Str(b,"finishShort"),near=NearFinish(b),extra=WorkBedExtra(b)}).ToArray();
   string bedKey=current?DeviceDpi+"|"+bedStrip.ClientSize.Width+"|"+DisplaySettings.Zoom+"|"+DisplaySettings.TextSize+"|"+DisplaySettings.Inset+"|"+occupiedOnly+"|"+Density+serializer.Serialize(items):"offline";
   if(bedKey==bedSummarySignature){
    foreach(var tile in bedStrip.Controls.OfType<DockBedTile>())tile.UpdateClock(dockNow);
    return;
   }
   bedSummarySignature=bedKey;
   int scrollY=-bedStrip.AutoScrollPosition.Y;
   var focusId=bedStrip.Controls.OfType<DockBedTile>().Where(x=>x.Focused).Select(x=>Convert.ToString(x.Tag)).FirstOrDefault();
   bedStrip.SuspendLayout();
   try{
    
    while(bedStrip.Controls.Count>0)bedStrip.Controls[0].Dispose();
    bedStrip.AutoScrollMinSize=Size.Empty;
    bedStrip.AutoScrollPosition=Point.Empty;
    if(current){
     int gap=DockScale(5);
     int minimum=Math.Max(DockScale(128),BedDimension(Density==DockDensity.Compact?132:Density==DockDensity.Detailed?174:158));
     int available=Math.Max(1,bedStrip.ClientSize.Width-SystemInformation.VerticalScrollBarWidth);
     int cols=Math.Min(2,DockLayout.Columns(available,minimum));
     int width=Math.Max(1,available/cols);
     int lineHeight;
     using(var graphics=bedStrip.CreateGraphics())lineHeight=DockBedCard.MeasureLineHeight(graphics,Font,DisplaySettings.TextSize);
     int y=0;
     for(int start=0;start<items.Length;start+=cols){
      int count=Math.Min(cols,items.Length-start);
      int rowHeight=0;
      for(int index=0;index<count;index++){
       var item=items[start+index];
       bool compact=Density==DockDensity.Compact;
       string finish=compact&&!item.near?"":item.shortFinish;
       int lines=DockBedCard.Lines(item.name,finish,item.extra)+(item.treatments.Length>0?1:0);
       int height=Math.Max(BedDimension(30),DockScale(2*DisplaySettings.Inset+5)+lines*lineHeight);
       var tile=new DockBedTile(item.label,item.state,item.name,selectedBed!=null&&item.id==selectedId,item.shortFinish,item.finish,item.near,item.extra,item.treatments){
        Bounds=new Rectangle(index*width,y,Math.Max(1,width-gap),height),TextPercent=DisplaySettings.TextSize,CardInset=DisplaySettings.Inset,Compact=compact
       };
       tile.UpdateClock(dockNow);
       BindQuickBed(tile,item.id,item.visit);
       bedStrip.Controls.Add(tile);
       if(item.id==focusId)tile.Focus();
       rowHeight=Math.Max(rowHeight,height);
      }
      for(int index=0;index<count;index++){
       var tile=bedStrip.Controls[start+index];
       if(tile.Height!=rowHeight)tile.Height=rowHeight;
      }
      y+=rowHeight+gap;
     }
     bedStrip.AutoScrollMinSize=new Size(0,y);

    }
   }finally{bedStrip.ResumeLayout();}
   if(current)bedStrip.AutoScrollPosition=new Point(0,scrollY);
  }

  void ClearDockSummaries(){
   summaryQueue.Clear();waitingSummary.Items.Clear();queueSummarySignature=bedSummarySignature="";
   
   while(bedStrip.Controls.Count>0)bedStrip.Controls[0].Dispose();
   bedStrip.AutoScrollMinSize=Size.Empty;
  }
 }

}
