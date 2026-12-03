using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class LiveDock : BrandWindow {
  int lastSummaryMinimum=-1;
  public readonly NameCallBar NameEntry=new NameCallBar(true);
  int fullView;readonly ListView rows=new ListView();readonly Label status=new Label();readonly FlowLayoutPanel actions=new FlowLayoutPanel();bool actionsExpanded=true;SoftButton menuToggle;Dictionary<string,object> selectedBed;int expandedHeight=480;
  readonly Panel dockBody=new Panel();
  readonly TableLayoutPanel dockShell=new TableLayoutPanel();
  readonly Panel dockViewport=new Panel{Dock=DockStyle.Fill,Margin=Padding.Empty};
  readonly SplitContainer workspace=new SplitContainer{Dock=DockStyle.Fill,Orientation=Orientation.Vertical,SplitterWidth=6,Panel1MinSize=0,Panel2MinSize=0,Margin=Padding.Empty};
  bool sizingWorkspace;
  ToolStripMenuItem splitOption;
  SoftButton cancelWaiting;
  readonly Panel callHeader=new Panel();
  readonly Label emptyQueue=new Label{Text="대기 환자가 없습니다.",Dock=DockStyle.Top,Height=26,TextAlign=ContentAlignment.MiddleLeft,Padding=new Padding(9,0,0,0),Visible=false};
  bool updatingDockSize,dockResizing;
  TableLayoutPanel fullLayout;
  long dockNow;
  string rowSignature="";
  ListViewItem hoveredRow;
  readonly ToolTip rowTips=CompactTheme.Tip();
  public bool HasFocusView {get{return focusMode.Length>0;}}
  public bool IsFullView {get{return focusMode=="tasks"||focusMode.Length==0&&dockDetail==DockDetail.Full;}}
  bool bedsExpanded;
  List<Dictionary<string,object>> queues=new List<Dictionary<string,object>>(),beds=new List<Dictionary<string,object>>(),calls=new List<Dictionary<string,object>>();Options options;bool connected,fresh,busy,placing;
  public bool LegacyMode;public event Action<string,Dictionary<string,object>> ActionRequested;public event Action<Rectangle> Placement;
  protected override bool ShowWithoutActivation {get{return true;}}
  public LiveDock(){CompactViewportManaged=true;WorkspaceFrame=true;Padding=new Padding(4);Text="RE:FOUM 간편업무";FormBorderStyle=FormBorderStyle.SizableToolWindow;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;MinimumSize=new Size(380,300);BackColor=Theme.Background;Font=new Font("Malgun Gothic",9);AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
   BuildDockShell();
   var root=fullLayout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3,Margin=Padding.Empty};
   root.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   root.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   root.RowStyles.Add(new RowStyle(SizeType.Absolute,34));
   dockBody.Dock=DockStyle.Fill;dockBody.Controls.Add(root);
   dockViewport.Controls.Add(dockBody);
   dockBody.Visible=false;
   status.Dock=DockStyle.Fill;status.Margin=Padding.Empty;status.TextAlign=ContentAlignment.MiddleLeft;status.AutoEllipsis=true;dockShell.Controls.Add(status,0,5);
   rows.BorderStyle=BorderStyle.None;rows.BackColor=Theme.WorkspacePaper;rows.ForeColor=Theme.Ink;rows.Font=new Font("Malgun Gothic",9);rows.View=View.Details;rows.ShowItemToolTips=false;rows.FullRowSelect=true;rows.MultiSelect=false;rows.HideSelection=false;rows.Dock=DockStyle.Fill;rows.Columns.Add("대기 환자",140);rows.Columns.Add("입실 · 치료 현황",210);rows.Resize+=(s,e)=>SizeListColumns();workspace.Panel1.Controls.Add(rows);
   emptyQueue.ForeColor=Theme.WorkspaceMuted;
   workspace.Panel1.Controls.Add(emptyQueue);
   root.Controls.Add(workspace,0,0);
   workspace.SplitterMoved+=(s,e)=>{
    if(sizingWorkspace||options==null||workspace.Panel1Collapsed||workspace.Panel2Collapsed||workspace.Width<1)return;
    options.DockSplitPercent=Math.Max(25,Math.Min(75,workspace.SplitterDistance*100/workspace.Width));
    Storage.Save(options);RenderBedCards(false);
   };
   workspace.Panel2.SizeChanged+=(s,e)=>{if(!sizingWorkspace&&options!=null&&IsFullView&&!workspace.Panel2Collapsed)RenderBedCards(fullView==2);};
   var toggle=new SoftButton{Text="업무 메뉴",Dock=DockStyle.Fill,FitLabel=true,AccessibleName="업무 메뉴 펼치기 또는 접기"};menuToggle=toggle;Theme.Button(toggle);toggle.Margin=new Padding(2,0,0,0);
   toggle.Click+=(s,e)=>ToggleDockActions();
   actions.Dock=DockStyle.Fill;actions.AutoScroll=true;actions.Margin=Padding.Empty;actions.Padding=new Padding(3,2,3,0);
   root.Controls.Add(actions,0,1);
   actions.SizeChanged+=(s,e)=>{if(actions.ClientSize.Width>0)SizeActionButtons();};
   foreach(string key in new[]{"finish","new","rename","cancel","message"}){if(StationPackage.Reception&&key!="finish"&&key!="cancel"&&key!="message")continue;string action=key;var b=new SoftButton{Name=key,Text=key=="finish"?"치료 종료 예정":key=="new"?"새 대기·호출":key=="rename"?"이름 수정":key=="cancel"?"대기 취소":key=="message"?"맞춤 멘트":"큰 호출창",Width=155,Height=46,Margin=new Padding(6)};Theme.Button(b,key=="new");b.Accent=key=="new"?Theme.Blue:key=="message"?Theme.Indigo:Color.Empty;b.Height=30;b.Margin=new Padding(3,2,3,2);b.FitLabel=true;actions.Controls.Add(b);if(key=="cancel")cancelWaiting=b;b.Click+=(s,e)=>{if(ActionRequested!=null)ActionRequested(action,Selected());};}
   SizeActionButtons();
   var openFlow=new SoftButton{Name="flow",Text="FLOW 전체 화면",FitLabel=true,Height=30,Margin=new Padding(3,2,3,2)};
   Theme.Button(openFlow);openFlow.Height=30;
   openFlow.Click+=(sender,args)=>{if(ActionRequested!=null)ActionRequested("flow",null);};
   actions.Controls.Add(openFlow);SizeActionButtons();
   root.Controls.Add(BuildTaskStrip(),0,2);
   rowSpacing=new ImageList{ImageSize=new Size(1,27)};rows.SmallImageList=rowSpacing;Disposed+=(s,e)=>{rowSpacing.Dispose();rowTips.Dispose();};rows.OwnerDraw=true;
   rows.DrawColumnHeader+=(s,e)=>{using(var brush=new SolidBrush(Theme.WorkspacePaper))e.Graphics.FillRectangle(brush,e.Bounds);var box=e.Bounds;box.Inflate(-8,0);TextRenderer.DrawText(e.Graphics,e.Header.Text,rows.Font,box,Theme.WorkspaceMuted,TextFormatFlags.Left|TextFormatFlags.VerticalCenter);};
   rows.MouseMove+=(s,e)=>{
    var item=rows.GetItemAt(e.X,e.Y);
    if(item==hoveredRow)return;
    hoveredRow=item;rows.Invalidate();rowTips.SetToolTip(rows,item==null?"":item.ToolTipText);
   };
   rows.MouseLeave+=(s,e)=>{hoveredRow=null;rows.Invalidate();rowTips.SetToolTip(rows,"");};
   rows.DrawItem+=(s,e)=>{
    if(fullView==0){
     var row=e.Item.Tag as Dictionary<string,object>;
     if(row!=null)new DockWaitingRow(row,e.ItemIndex,dockNow,options.Privacy).Draw(e.Graphics,e.Bounds,rows.Font,e.Item.Selected,e.Item==hoveredRow,Density);
     PaintChangeMark(e.Graphics,e.Bounds,"queue",row);
     return;
    }
    var box=e.Bounds;
    var fill=SystemInformation.HighContrast?(e.Item.Selected?SystemColors.Highlight:SystemColors.Window):
     e.Item.Selected?CompactTheme.Selected:e.Item==hoveredRow?CompactTheme.Hover:CompactTheme.Paper;
    using(var brush=new SolidBrush(fill))e.Graphics.FillRectangle(brush,box);
    if(fullView==2)PaintChangeMark(e.Graphics,box,"bed",e.Item.Tag as Dictionary<string,object>);
   };
   rows.DrawSubItem+=(s,e)=>{
    if(fullView==0)return;
    var box=e.Bounds;box.Inflate(-8,-1);TextRenderer.DrawText(e.Graphics,e.SubItem.Text,rows.Font,box,SystemInformation.HighContrast?(e.Item.Selected?SystemColors.HighlightText:SystemColors.WindowText):Theme.Ink,TextFormatFlags.Left|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPrefix);
   };
   BuildQuickInteractions();
   QuickTip(openFlow,"플로우 전체 화면 열기");
   foreach(Control button in actions.Controls)QuickTip(button,button.Text);
   BuildDockSummaries();
   BuildPatientWork();
   NameEntry.Dock=DockStyle.Top;NameEntry.Margin=Padding.Empty;dockShell.Controls.Add(NameEntry,0,1);
   BuildViewSelector();
   BuildDetailPanel();
   EnableCompactCaption();
   if(!SetCompactCaptionAccessory(dockHeaderTools)){dockHeaderTools.Dock=DockStyle.Right;dockShell.Controls.Add(dockHeaderTools,0,0);}
   dockShell.RowStyles[1].Height=NameEntry.Height;
   SizeListColumns();
   DpiChanged+=(s,e)=>RefreshDockGeometry();
   ClientSizeChanged+=(s,e)=>RefreshDockGeometry();
   KeyPreview=true;KeyDown+=(sender,args)=>{if(args.Control&&args.KeyCode==Keys.L){args.SuppressKeyPress=true;NameEntry.FocusPatient();}};
   NameEntry.PresetsExpandedChanged+=expanded=>{if(options!=null){options.DockPresetsExpanded=expanded;Storage.Save(options);}};
   int priorCallHeight=NameEntry.Height;
   NameEntry.SizeChanged+=(sender,args)=>{
    int difference=NameEntry.Height-priorCallHeight;priorCallHeight=NameEntry.Height;
    dockShell.RowStyles[1].Height=NameEntry.Height;
    if(Visible&&!placing&&!dockResizing&&!changingFocus&&difference!=0){
     var area=Screen.FromControl(this).WorkingArea;
     if(IsFullView||DisplaySettings.ManualOverviewSize&&HasOverview)Height=Math.Min(area.Height,Math.Max(MinimumSize.Height,Height+difference));
     Top=Math.Max(area.Top,Math.Min(Top,area.Bottom-Height));
    }
    UpdateDockMinimum();
   };
   rows.SelectedIndexChanged+=(sender,args)=>UpdateCancelButton();
   rows.MouseUp+=(sender,args)=>{
    var item=rows.HitTest(args.Location).Item;
    var row=item==null?null:item.Tag as Dictionary<string,object>;
    if(row==null)return;
    if(fullView==3){if(args.Button==MouseButtons.Left&&!options.Privacy)NameEntry.SetPatient(Protocol.Str(row,"name"));return;}
    item.Selected=true;item.Focused=true;
    QuickPointer(fullView==0?"queue":"bed",row,rows.PointToScreen(args.Location),args.Button);
   };
   rows.KeyUp+=(s,e)=>{if((e.KeyCode==Keys.Up||e.KeyCode==Keys.Down)&&options!=null&&!options.Privacy){var current=Selected();if(current!=null)NameEntry.SetPatient(Protocol.Str(current,"name"));}};
   rows.MouseDoubleClick+=(s,e)=>{if(fullView==3&&e.Button==MouseButtons.Left&&ActionRequested!=null)ActionRequested("open",Selected());};
   ResizeBegin+=(s,e)=>dockResizing=true;
   ResizeEnd+=(s,e)=>{dockResizing=false;if(!placing&&Placement!=null)Placement(Bounds);RefreshDockGeometry();};FormClosing+=(s,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;if(!placing&&Placement!=null)Placement(Bounds);if(HasFocusView)SetFocus("");CloseDetail();Hide();}};
  }
  protected override void WndProc(ref Message message){
   bool displayChanged=message.Msg==0x007e;
   base.WndProc(ref message);
   if(displayChanged&&Visible&&IsHandleCreated&&!IsDisposed)BeginInvoke((Action)(()=>{
    if(IsDisposed||!Visible)return;
    var area=DockLayout.WorkArea(Bounds,true);
    MinimumSize=new Size(Math.Min(MinimumSize.Width,area.Width),Math.Min(MinimumSize.Height,area.Height));
    Bounds=CompactTheme.Fit(Bounds,area);
    RefreshDockGeometry();
   }));
  }
  void SetFullView(int value){
   if(fullView==value)return;
   fullView=value;
   CancelQuickClick();
   CloseDetail();
   SizeListColumns();
   if(options!=null&&!placing&&!changingFocus&&focusMode.Length==0){
    options.DockView=fullView;
    if(fullView<2)overview=options.DockOverview=fullView;
    Storage.Save(options);
   }
   if(!placing&&!changingFocus)Render();
  }
  Dictionary<string,object> Selected(){if(fullView==1||fullView==2)return selectedBed;return rows.SelectedItems.Count>0?rows.SelectedItems[0].Tag as Dictionary<string,object>:null;}
  void SizeActionButtons(){
   int available=Math.Max(0,actions.ClientSize.Width-actions.Padding.Horizontal-SystemInformation.VerticalScrollBarWidth);
   int columns=Math.Max(1,Math.Min(4,available/DockScale(104)));
   int width=Math.Max(DockScale(72),available/columns-DockScale(10));
   foreach(Control button in actions.Controls){
    int buttonHeight=DockScale(29);
    if(button.Width!=width||button.Height!=buttonHeight)button.Size=new Size(width,buttonHeight);
   }
   int rows=(actions.Controls.Count+columns-1)/columns;
   int height=actionsExpanded?Math.Min(3,rows)*DockScale(35)+DockScale(5):0;
   if(fullLayout.RowStyles[1].Height!=height)fullLayout.RowStyles[1].Height=height;
  }
  void SizeListColumns(){
   int width=Math.Max(0,rows.ClientSize.Width-SystemInformation.VerticalScrollBarWidth);
   bool waiting=fullView==0;
   var header=waiting?ColumnHeaderStyle.None:ColumnHeaderStyle.Nonclickable;
   if(rows.HeaderStyle!=header)rows.HeaderStyle=header;
   rows.Columns[0].Width=waiting?width:width*38/100;
   rows.Columns[1].Width=waiting?0:width-rows.Columns[0].Width;
  }
  int DockMinimumHeight {get{
   int content=IsFullView?fullLayout.RowStyles.Cast<RowStyle>().Where(x=>x.SizeType==SizeType.Absolute).Sum(x=>(int)x.Height)+DockScale(78)+fullLayout.Padding.Vertical:SummaryHeight;
   return SizeFromClientSize(new Size(100,CompactCaptionHeight+NameEntry.Height+(int)dockShell.RowStyles[0].Height+(int)dockShell.RowStyles[2].Height+content+(int)dockShell.RowStyles[5].Height+(int)dockShell.RowStyles[3].Height+dockShell.Padding.Vertical+Padding.Vertical)).Height;
  }}
  void UpdateDockMinimum(){
   if(updatingDockSize||fullLayout==null||fullLayout.RowStyles.Count<3)return;
   updatingDockSize=true;
   try{
    var area=Screen.FromControl(this).WorkingArea;
    MinimumSize=new Size(Math.Min(area.Width,DockScale(380)),Math.Min(area.Height,DockMinimumHeight));
    if(!IsFullView&&!dockResizing&&focusMode.Length==0){
     Height=Math.Min(area.Height,Math.Max(MinimumSize.Height,HasOverview&&DisplaySettings.ManualOverviewSize?LastOverviewHeight:0));
     if(Visible)Top=Math.Max(area.Top,Math.Min(Top,area.Bottom-Height));
    }
   }finally{updatingDockSize=false;}
  }
  void SetDockDetail(DockDetail detail){
   CancelQuickClick();
   CloseDetail();dockDetail=detail;
   if(detail==DockDetail.Both)overview=2;else if(detail==DockDetail.Beds)overview=1;else if(detail==DockDetail.Waiting)overview=0;
   PaintOverview();if(DockViewChanged!=null)DockViewChanged();
   dockBody.Visible=IsFullView;
   RefreshWorkMenu();
   NameEntry.SetDockLayout(detail==DockDetail.NameOnly,options.DockPresetsExpanded,false);
   ApplySummaryLayout();
   UpdateDockMinimum();
   Height=IsFullView?Math.Min(Screen.FromControl(this).WorkingArea.Height,Math.Max(MinimumSize.Height,options.DockHeight)):Math.Min(Screen.FromControl(this).WorkingArea.Height,Math.Max(MinimumSize.Height,HasOverview&&DisplaySettings.ManualOverviewSize?LastOverviewHeight:0));
   if(Visible){
    var area=Screen.FromControl(this).WorkingArea;
    Top=Math.Max(area.Top,Math.Min(Top,area.Bottom-Height));
   }
   Render();
  }
  public int CompactWidth {get{return Math.Max(MinimumSize.Width,Width);}}
  public void Present(Options o){
   options=o;TopMost=o.DockTopMost;RefreshDockHeader();ApplyFix66Appearance();
   if(Visible)return;
   placing=true;
   try{
    SetFullView(Math.Max(0,Math.Min(3,o.DockView)));
    bedsExpanded=o.DockBedSidebar;
    actionsExpanded=o.DockExpanded;actions.Visible=actionsExpanded;SizeActionButtons();
    bool positioned=o.DockHasPlacement||o.DockX>=0&&o.DockY>=0;
    var prior=new Rectangle(o.DockX,o.DockY,Math.Max(1,o.DockWidth),Math.Max(1,o.DockHeight));
    var area=DockLayout.WorkArea(prior,positioned);
    Location=area.Location;
    MinimumSize=new Size(Math.Min(DockScale(380),area.Width),0);
    Width=Math.Min(Math.Max(DockScale(380),o.DockWidth),area.Width);
    var saved=o.DockDetail>=0&&o.DockDetail<viewLabels.Length?(DockDetail)o.DockDetail:o.DockCallOnly?DockDetail.QuickCalls:DockDetail.Both;
    narrowOverview=o.DockNarrowTab==0?0:1;
    overview=o.DockOverview>=0&&o.DockOverview<=2?o.DockOverview:saved==DockDetail.Waiting?0:saved==DockDetail.Full?(o.DockView==1?1:0):2;
    SetDockDetail(saved);
    var target=new Rectangle(positioned?prior.X:area.Right-Width-DockScale(16),positioned?prior.Y:area.Top+DockScale(16),Width,Height);
    Bounds=CompactTheme.Fit(target,area);
    Show();
   }finally{placing=false;}
   RefreshDockGeometry();
  }
  public void SetData(List<Dictionary<string,object>> q,List<Dictionary<string,object>> b,List<Dictionary<string,object>> c,Options o,bool isConnected,bool isFresh,bool working,string label,long now){TrackChanges(isConnected&&isFresh,b,q);dockNow=now;queues=q;beds=b;calls=c;options=o;NameEntry.SetAvailable(isConnected&&isFresh&&!working);connected=isConnected;fresh=isFresh;busy=working;status.Text=label+(fresh&&connected?" · 최신":" · 갱신 지연, 현황 확인 필요");status.ForeColor=fresh&&connected?Theme.Green:Color.Firebrick;Render();RefreshMarks();}
  void Render(){
   if(options==null)return;
   RefreshDockHeader();PaintOverview();PaintDetail();DrawWorkRail();LayoutWorkStack();
   if(!IsFullView){if(bedStrip.Parent!=overviewSplit.Panel2){overviewSplit.Panel2.Controls.Add(bedStrip);bedTitle.SendToBack();bedStrip.Show();}RenderDockSummaries();int minimum=SummaryHeight;if(lastSummaryMinimum!=minimum){lastSummaryMinimum=minimum;UpdateDockMinimum();}return;}
   var old=Selected();string selected=old==null?"":Protocol.Str(old,"id")+Protocol.Str(old,"noticeId");
   int view=fullView;
   LayoutFullWorkspace(view);
   var source=(view==0?queues.Where(q=>Protocol.Str(q,"status")=="waiting"):view==3?calls:Enumerable.Empty<Dictionary<string,object>>()).Where(QuickMatches).ToList();
   bool noWaiting=view==0&&source.Count==0;
   rows.Visible=!workspace.Panel1Collapsed&&!noWaiting;
   emptyQueue.Visible=noWaiting&&!workspace.Panel1Collapsed;
   emptyQueue.Height=DockScale(26);
   emptyQueue.Text=!connected||!fresh?"최신 대기 현황을 기다리는 중입니다.":queues.Any(q=>Protocol.Str(q,"status")=="waiting")?"검색 결과가 없습니다.":"대기 환자가 없습니다.";
   
   var descriptions=source.Select((row,index)=>view==0?new DockWaitingRow(row,index,dockNow,options.Privacy).Description:
    (options.Privacy?"환자":Protocol.Str(row,"name"))+" · "+Protocol.Str(row,"display")).ToArray();
   string signature=view+"|"+String.Join("|",source.Select((row,index)=>Protocol.Str(row,"id")+Protocol.Str(row,"noticeId")+"~"+descriptions[index]));
   if(signature!=rowSignature){
    rowSignature=signature;var top=rows.Items.Count>0?rows.TopItem:null;int topIndex=top==null?0:top.Index;
    rows.BeginUpdate();try{
     hoveredRow=null;rowTips.SetToolTip(rows,"");rows.Items.Clear();
     for(int i=0;i<source.Count;i++){
      var d=source[i];string name=options.Privacy?"환자":Protocol.Str(d,"name"),chart=options.Privacy?"":Protocol.Str(d,"chart");
      var row=new ListViewItem(new[]{view==0?descriptions[i]:name+(chart.Length>0?" · "+chart:""),Protocol.Str(d,"display")}){Tag=d,ToolTipText=descriptions[i]};
      rows.Items.Add(row);if(Protocol.Str(d,"id")+Protocol.Str(d,"noticeId")==selected)row.Selected=true;
     }
     if(rows.Items.Count>0&&rows.IsHandleCreated)rows.TopItem=rows.Items[Math.Min(topIndex,rows.Items.Count-1)];
    }finally{rows.EndUpdate();}
   }else for(int i=0;i<source.Count;i++)rows.Items[i].Tag=source[i];
   actions.Enabled=true;
   foreach(Control button in actions.Controls)button.Enabled=button.Name=="finish"||button.Name=="flow"||connected&&fresh&&!busy&&(!LegacyMode||button.Name=="new"||button.Name=="open");
   UpdateCancelButton();
  }
  void LayoutFullWorkspace(int view){
   bool onlyBeds=view==1||view==2||view==0&&bedsExpanded&&SplitWide&&!queues.Any(q=>Protocol.Str(q,"status")=="waiting"&&QuickMatches(q));
   bool alongside=!onlyBeds&&bedsExpanded&&SplitWide&&focusMode.Length==0;
   bool showBeds=onlyBeds||alongside;
   splitOption.Checked=bedsExpanded;
   sizingWorkspace=true;
   workspace.SuspendLayout();
   try{
    if(bedStrip.Parent!=workspace.Panel2)workspace.Panel2.Controls.Add(bedStrip);
    if(!onlyBeds&&workspace.Panel1Collapsed)workspace.Panel1Collapsed=false;
    if(showBeds&&workspace.Panel2Collapsed)workspace.Panel2Collapsed=false;
    if(workspace.Panel1Collapsed!=onlyBeds)workspace.Panel1Collapsed=onlyBeds;
    if(workspace.Panel2Collapsed==showBeds)workspace.Panel2Collapsed=!showBeds;
    if(alongside&&workspace.Width>workspace.SplitterWidth){
     int distance=workspace.Width*Math.Max(25,Math.Min(75,options.DockSplitPercent))/100;
     distance=Math.Min(distance,workspace.Width-workspace.SplitterWidth);
     if(workspace.SplitterDistance!=distance)workspace.SplitterDistance=distance;
    }
    bedStrip.Visible=showBeds;
   }finally{workspace.ResumeLayout();sizingWorkspace=false;}
   if(showBeds){
    if(!connected||!fresh)status.Text="베드 현황 · 연결 확인 필요";
    else if(!beds.Any(b=>QuickMatches(b)&&(view!=2||Protocol.Str(b,"visitId").Length>0)))status.Text=view==2?"사용 중인 베드가 없습니다.":"표시할 베드가 없습니다.";
    RenderBedCards(view==2);
   }
  }
  static int BedCoordinate(Dictionary<string,object> bed,string key){
   object raw;int value;return bed.TryGetValue(key,out raw)&&Int32.TryParse(Convert.ToString(raw),out value)?value:0;
  }
  static bool NearFinish(Dictionary<string,object> bed){
   object value;return bed.TryGetValue("nearFinish",out value)&&Object.Equals(value,true);
  }
  static string BedState(Dictionary<string,object> bed){
   if(Protocol.Str(bed,"visitId").Length==0){
    string readiness=Protocol.Str(bed,"readiness");
    return readiness=="cleaning"?"정리 필요":readiness=="maintenance"?"사용 중지":"사용 가능";
   }
   object value;
   if(bed.TryGetValue("needsReview",out value)&&Object.Equals(value,true))return "종료 확인";
   if(bed.TryGetValue("therapies",out value)){
    var items=value as System.Collections.IEnumerable;
    if(items!=null){
     var states=items.Cast<object>().OfType<Dictionary<string,object>>().Select(t=>Protocol.Str(t,"status")).ToList();
     if(states.Contains("running"))return "치료 중";
     if(states.Contains("paused"))return "일시정지";
     if(states.Count>0&&states.All(status=>status=="completed"||status=="stopped"||status=="checked"))return "치료 종료";
    }
   }
   return "입실 중";
  }
  public void ClearAndHide(){priorChanges=null;marks.Clear();if(HasFocusView)SetFocus("");CancelQuickClick();quickFilter="";if(quickMenu!=null)quickMenu.Close();queues.Clear();beds.Clear();calls.Clear();rows.Items.Clear();rowSignature="";selectedBed=null;status.Text="연결 확인 필요";NameEntry.ClearPatient();CloseDetail();ClearDockSummaries();Hide();}
 }
 public sealed partial class MainWindow {
  LiveDock liveDock;long liveRevision=-1,liveServerAt;long liveStamp;readonly System.Windows.Forms.Timer liveTimer=new System.Windows.Forms.Timer();Dictionary<string,object> liveRetry;
  List<Dictionary<string,object>> liveQueues=new List<Dictionary<string,object>>(),liveBeds=new List<Dictionary<string,object>>(),liveCalls=new List<Dictionary<string,object>>();
  bool LiveFresh {get{return liveStamp>0&&(Stopwatch.GetTimestamp()-liveStamp)/(double)Stopwatch.Frequency<10;}}
  internal static long Number(Dictionary<string,object> d,string key){object value;long n;return d.TryGetValue(key,out value)&&Int64.TryParse(Convert.ToString(value),out n)?n:0;}
  long ServerNow {get{return liveServerAt+(long)((Stopwatch.GetTimestamp()-liveStamp)*1000.0/Stopwatch.Frequency);}}
  void BuildLiveSettings(FlowLayoutPanel root){BuildRadiologyTools(root);Theme.Heading(root,"호출창과 시그널 업무센터","큰 호출창은 입실 상태를 갱신합니다. 작은 알림은 따로 끌 수 있습니다. 상태 조회가 10초 이상 지연되면 갱신 지연으로 표시합니다.");
   var big=new CheckBox{Text="큰 호출 팝업 사용",Checked=options.LargePopup,AutoSize=true};var small=new CheckBox{Text="작은 업무 메시지 알림 사용",Checked=options.SmallNotifications,AutoSize=true};var top=new CheckBox{Text="호출창·시그널 업무센터 항상 위",Checked=options.DockTopMost,AutoSize=true};foreach(var c in new[]{big,small,top})root.Controls.Add(c);
   big.CheckedChanged+=(s,e)=>{options.LargePopup=big.Checked;SaveLiveOptions();if(!big.Checked)popup.Clear();SafePresent();};small.CheckedChanged+=(s,e)=>{options.SmallNotifications=small.Checked;SaveLiveOptions();};top.CheckedChanged+=(s,e)=>{options.DockTopMost=top.Checked;popup.TopMost=top.Checked;if(liveDock!=null)liveDock.TopMost=top.Checked;SaveLiveOptions();};
   var open=new SoftButton{Text="간편 업무 열기",Width=260};Theme.Button(open,true);root.Controls.Add(open);open.Click+=(s,e)=>OpenFix67Quick();liveTimer.Interval=1000;liveTimer.Tick+=(s,e)=>{UpdateDismissUndo();if(!locked){PaintLiveDock();PaintFinishWindow();foreach(var n in pending)ApplyClinical(n);if(popup.Visible)ShowPending();}};liveTimer.Start();
  }
  void SaveLiveOptions(){try{Storage.Save(options);}catch(Exception ex){Problem(new Exception("화면 설정을 저장하지 못했습니다. "+ex.Message));}}
  void OpenLiveDock(){if(locked)return;if(liveDock==null||liveDock.IsDisposed){liveDock=new LiveDock();liveDock.ProblemReport=ShowProblemReport;liveDock.FetchDetail=ReadDockDetail;liveDock.PatientWorkRequest=DoPatientWork;BindNameEntry(liveDock.NameEntry);liveDock.ActionRequested+=async(action,row)=>await LiveAction(action,row);liveDock.Placement+=b=>{options.DockHasPlacement=true;options.DockX=b.X;options.DockY=b.Y;options.DockWidth=liveDock.CompactWidth;if(!liveDock.HasFocusView){if(liveDock.IsFullView)options.DockHeight=b.Height;else if(liveDock.IsOverviewMode)options.DockOverviewHeight=b.Height;}SaveLiveOptions();};}liveDock.Present(options);liveDock.SetStaffNoteUnread(staffNoteUnread);PaintLiveDock();}
  async Task<Dictionary<string,object>> ReadDockDetail(string kind,string id,string visit){
   if(api==null||connection==null||locked||options.Privacy)throw new InvalidOperationException();
   return await api.Json("/api/signal/dock-detail?kind="+Uri.EscapeDataString(kind)+"&id="+Uri.EscapeDataString(id)+"&visit="+Uri.EscapeDataString(visit),null,connection.Token);
  }
  void ClearLiveData(){livePatientWork.Clear();shownPatientReminders.Clear();ClearFinishWindow();ClearStaffPopup();replyRevision=-1;replyPoll=0;legacyBoard=false;legacyPoll=0;liveProblem="";liveRevision=-1;liveStamp=0;liveQueues.Clear();liveBeds.Clear();liveCalls.Clear();retryReceipts.Clear();liveRetry=null;if(liveDock!=null)liveDock.ClearAndHide();}
  string BedText(Dictionary<string,object> b){object raw;var parts=new List<string>();if(b.TryGetValue("therapies",out raw))foreach(var t in DictRows(raw)){string value=Protocol.Str(t,"label"),state=Protocol.Str(t,"status");if(Protocol.Str(t,"mode")=="timer"&&(state=="running"||state=="paused"||state=="ready")){long left=state=="running"?Math.Max(0,Number(t,"deadlineAt")-ServerNow):Number(t,"remainingMs");value+=" "+(left/60000)+":"+((left/1000)%60).ToString("00")+(state=="paused"?" 정지":state=="ready"?" 대기":"");}else value+=state=="completed"||state=="checked"?" 완료":state=="stopped"?" 중도종료":" 미체크";parts.Add(value);}return Protocol.Str(b,"label")+" · "+FinishText(b)+" · "+String.Join(" / ",parts);}
  void PaintLiveDock(){RadiologyPulse();foreach(var c in liveCalls){string state=Protocol.Str(c,"status");c["display"]=state=="waiting"?"입실 전":state=="admitted"?"입실 완료 · "+Protocol.Str(c,"bedLabel"):state=="cancelled"?"대기 취소":state=="discharged"?"퇴실 완료":"대기 연결 없음";}foreach(var b in liveBeds){var caption=BedFinishCaption(b);b["finishCaption"]=caption;b["finishShort"]=BedFinishShort(b,caption);b["nearFinish"]=BedFinishNear(b,caption);b["display"]=BedText(b);object therapies;b["detailLine"]=b.TryGetValue("therapies",out therapies)?String.Join(" · ",DictRows(therapies).Select(t=>Protocol.Str(t,"label")).Where(t=>t.Length>0)):"";}foreach(var q in liveQueues){var b=liveBeds.FirstOrDefault(x=>Protocol.Str(q,"visitId").Length>0&&Protocol.Str(x,"visitId")==Protocol.Str(q,"visitId"));q["display"]=Protocol.Str(q,"status")=="waiting"?"입실 전":b==null?"퇴실":"입실 완료 · "+Protocol.Str(b,"label");}
   if(liveDock!=null&&!liveDock.IsDisposed&&!locked){liveDock.SetPatientWork(livePatientWork);liveDock.SetTaskCounts(pending.Count(IsIncomingCall),liveQueues.Count(q=>Protocol.Str(q,"status")=="waiting"));liveDock.LegacyMode=legacyBoard;liveDock.QuickAccount=(options.Server??"")+"|"+myId;liveDock.QuickUser=myId;liveDock.QuickCancelEdit=dockPermissionUser!=null&&(Protocol.Str(dockPermissionUser,"role")=="owner"||Protocol.Str(dockPermissionUser,"role")=="staff"&&Protocol.Can(dockPermissionUser,"edit"));liveDock.QuickEdit=!StationPackage.Reception&&dockPermissionUser!=null&&Protocol.Can(dockPermissionUser,"edit");liveDock.QuickMessage=dockPermissionUser!=null&&Protocol.Can(dockPermissionUser,"message");liveDock.SetData(liveQueues,liveBeds,liveCalls,options,connected,LiveFresh,responding,liveProblem.Length>0?liveProblem:!LiveFresh?"현황 갱신 지연 · 서버 연결을 확인하세요.":"서버 연결 · 대기 "+liveQueues.Count(q=>Protocol.Str(q,"status")=="waiting")+"명 · 사용 "+liveBeds.Count(b=>Protocol.Str(b,"visitId").Length>0)+"베드"+(legacyBoard?" · 호환 조회":"")+radiologySummary,ServerNow);}
  }
  void ApplyLiveData(Dictionary<string,object> d){if(Number(d,"revision")<liveRevision||Number(d,"revision")==liveRevision&&Number(d,"serverAt")<liveServerAt)return;object raw;if(d.TryGetValue("work",out raw)&&raw is Dictionary<string,object>){livePatientWork=(Dictionary<string,object>)raw;PresentPatientReminders();}liveServerAt=Number(d,"serverAt");liveStamp=Stopwatch.GetTimestamp();if(d.TryGetValue("revision",out raw))liveRevision=Number(d,"revision");if(d.TryGetValue("queues",out raw))liveQueues=DictRows(raw);if(d.TryGetValue("beds",out raw))liveBeds=DictRows(raw);if(d.TryGetValue("calls",out raw))liveCalls=DictRows(raw);foreach(var n in pending)ApplyClinical(n);var confirmed=pending.Where(n=>!n.Treatment&&(n.CancelledIn(liveCalls,liveQueues)||liveCalls.Any(c=>Protocol.Str(c,"noticeId")==n.Id&&Protocol.Str(c,"response")=="acknowledged")||liveQueues.Any(q=>Protocol.Str(q,"id")==n.QueueId&&Protocol.Str(q,"response")=="acknowledged"))).ToArray();if(confirmed.Length>0)DismissLocally(confirmed,false);PaintLiveDock();if(pending.Count>0)SafePresent();}
  void ApplyClinical(Notice n){if(n.Treatment||n.Demo)return;Dictionary<string,object> call=liveCalls.FirstOrDefault(x=>Protocol.Str(x,"noticeId")==n.Id),q=liveQueues.FirstOrDefault(x=>Protocol.Str(x,"id")==n.QueueId&&n.QueueId!=null);string state="",name="",chart="",bed="";if(call!=null){state=Protocol.Str(call,"status");name=Protocol.Str(call,"name");chart=Protocol.Str(call,"chart");bed=Protocol.Str(call,"bedLabel");n.BedId=Protocol.Str(call,"bedId");n.ClinicalKey=Protocol.Str(call,"queueId");}else if(q!=null){state=Protocol.Str(q,"status");name=Protocol.Str(q,"name");chart=Protocol.Str(q,"chart");var b=liveBeds.FirstOrDefault(x=>Protocol.Str(q,"visitId").Length>0&&Protocol.Str(x,"visitId")==Protocol.Str(q,"visitId"));if(state=="admitted"){state=b==null?"discharged":"admitted";bed=b==null?"":Protocol.Str(b,"label");n.BedId=b==null?"":Protocol.Str(b,"id");}n.ClinicalKey=Protocol.Str(q,"id");}else return;n.PatientInactive=state=="admitted"||state=="discharged"||state=="cancelled";n.ClinicalName=name;n.ClinicalChart=chart;n.ClinicalState=state=="waiting"?"입실 전":state=="admitted"?"입실 완료 · "+bed:state=="cancelled"?"대기 취소":state=="discharged"?"퇴실 완료":"대기 연결 없음";if(!options.Privacy&&name.Length>0)n.ClinicalState+="\n"+name+(chart.Length>0?" · 차트 "+chart:" · 차트 확인 필요");if(name.Length>0)n.Name=name;string response=call!=null?Protocol.Str(call,"response"):q!=null?Protocol.Str(q,"response"):"";if(response.Length>0&&response!="pending")n.ClinicalState+=" · "+NoticeStyle.Status(response);}
  static string AskText(IWin32Window owner,string title,string label,string initial,int limit){using(var f=new BrandWindow{UseCompactHeader=true,Text=title,Size=new Size(520,220),StartPosition=FormStartPosition.CenterParent,Font=new Font("Malgun Gothic",10),BackColor=Theme.Background}){var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(20),FlowDirection=FlowDirection.TopDown};panel.Controls.Add(new Label{Text=label,AutoSize=true});var input=new TextBox{Text=initial,Width=440,MaxLength=limit};panel.Controls.Add(input);var ok=new SoftButton{Text="확인",Width=180,DialogResult=DialogResult.OK};Theme.Button(ok,true);panel.Controls.Add(ok);f.Controls.Add(panel);f.AcceptButton=ok;return f.ShowDialog(owner)==DialogResult.OK?input.Text.Trim():null;}}
  Dictionary<string,object> dockPermissionUser;
  async Task LiveAction(string action,Dictionary<string,object> row){if(locked)return;
   if(new[]{"memo","messages","time","queue-assign"}.Contains(action)){
    if(row==null||!connected||!LiveFresh||dockPermissionUser==null||!Protocol.Can(dockPermissionUser,action=="messages"?"message":action=="time"||action=="queue-assign"?"edit":"view"))return;
    var id=Protocol.Str(row,"id");var visit=Protocol.Str(row,"visitId");
    if(action=="queue-assign"? !liveQueues.Any(q=>Protocol.Str(q,"id")==id&&Protocol.Str(q,"status")=="waiting"): !liveBeds.Any(b=>Protocol.Str(b,"id")==id&&Protocol.Str(b,"visitId")==visit))return;
    await ShowUnifiedFlow();
    if(unified!=null&&!unified.IsDisposed&&await unified.NavigateTarget(new Dictionary<string,object>{{"mode","board"}}))
     await unified.NavigateTarget(new Dictionary<string,object>{{"quickWork",new Dictionary<string,object>{{"kind",action=="queue-assign"?"queue":"bed"},{"id",id},{"visit",visit},{"action",action=="queue-assign"?"assign":action}}}});
    return;
   }
   if(action=="today-bookings"||action=="sheet-manage"){
    if(dockPermissionUser==null||!Protocol.Can(dockPermissionUser,"view"))return;
    await ShowUnifiedFlow();
    if(unified!=null&&!unified.IsDisposed)
     await unified.NavigateTarget(new Dictionary<string,object>{{"bookingPanel",action}});
    return;
   }
   if(action=="finish"||action=="pin"){ShowFinishWindow(action=="pin"?row:null,action=="pin");return;}
   if(action=="bed-admit"||action=="prescription"||action=="bed-move"){
    if(clinicalWindowBusy)return;
    clinicalWindowBusy=true;
    try{
     if(action=="bed-admit")await OpenBedAdmission(row);
     else await OpenClinicalDock(row,action=="bed-move");
    }finally{clinicalWindowBusy=false;}
    return;
   }
   if(action=="incoming-list"){OpenAlertList();return;}
   if(action=="record-review"){
    await ShowUnifiedFlow();
    if(unified!=null&&!unified.IsDisposed)await unified.NavigateTarget(new Dictionary<string,object>{{"recordReview",true}});
    return;
   }
   if(action=="flow"){await ShowUnifiedFlow();return;}if(action=="bed-open"){
   if(row==null||!connected||!LiveFresh||!liveBeds.Any(b=>Protocol.Str(b,"id")==Protocol.Str(row,"id")&&Protocol.Str(b,"visitId")==Protocol.Str(row,"visitId")))return;
   string id=Protocol.Str(row,"id");if(id.Length==0)return;
   await ShowUnifiedFlow();
   if(unified==null||unified.IsDisposed)return;
   string targetMode=Protocol.Str(row,"station")=="manual"?"manual":"board";
   if(await unified.NavigateTarget(new Dictionary<string,object>{{"mode",targetMode}}))
    await unified.NavigateTarget(new Dictionary<string,object>{{"quickWork",new Dictionary<string,object>{{"kind","bed"},{"id",id},{"visit",Protocol.Str(row,"visitId")},{"action","treatment"}}}});
   return;
  }if(action=="chat-toggle"){OpenLiveChat(false,true);return;}if(action=="chat"){OpenLiveChat();return;}if(action=="settings"){OpenPatientSettings(liveDock);return;}if(responding){Problem(new Exception("호출 처리가 진행 중입니다. 잠시 후 다시 시도하세요."));return;}if(action=="new"){await StartPatient();return;}if(row==null){Problem(new Exception("환자를 먼저 선택하세요."));return;}if(action=="open"){var n=pending.FirstOrDefault(x=>x.Id==Protocol.Str(row,"noticeId")||x.BedId==Protocol.Str(row,"id")&&!String.IsNullOrEmpty(x.BedId)||x.ClinicalKey==Protocol.Str(row,"id")&&x.ClinicalKey.Length>0);if(n!=null){selected=pending.IndexOf(n);ShowPending(true);}else MessageBox.Show(liveDock,(options.Privacy?"환자":Protocol.Str(row,"name"))+"\n"+Protocol.Str(row,"display")+"\n현재 미확인 호출은 없습니다.");return;}
   if(!LiveFresh||!connected){Problem(new Exception("서버 현황이 갱신된 후 다시 시도하세요."));return;}
   string queueId=Protocol.Str(row,"id");
   if(action=="cancel"&&(legacyBoard||Protocol.Str(row,"status")!="waiting"||!liveQueues.Any(q=>Protocol.Str(q,"id")==queueId&&Protocol.Str(q,"status")=="waiting"))){
    Problem(new Exception("현재 대기 중인 환자를 다시 선택하세요."));return;
   }
   int epoch=generation;responding=true;PaintLiveDock();try{await EnsureTeam();if(epoch!=generation)return;Dictionary<string,object> body=liveRetry;
    if(body!=null){
     if(action=="cancel"&&(Protocol.Str(body,"op")!="queue-cancel"||Protocol.Str(body,"queueId")!=queueId))
      throw new Exception("결과를 확인하지 못한 다른 요청이 있습니다. 해당 작업을 먼저 재확인하세요.");
     if(MessageBox.Show(liveDock,"이전 전송 결과가 미확인입니다. 새 작업 대신 같은 요청을 재확인할까요?","재확인",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;
    }
    else if(action=="rename"||action=="cancel"){
     var current=liveQueues.FirstOrDefault(q=>Protocol.Str(q,"id")==queueId&&Protocol.Str(q,"status")=="waiting");
     string expectedName=Protocol.Str(row,"name");
     if(current==null||Protocol.Str(row,"status")!="waiting"||Protocol.Str(current,"name")!=expectedName)
      throw new Exception("대기 상태가 바뀌었습니다. 환자를 다시 선택하세요.");
     bool cancel=action=="cancel";
     string target=options.Privacy?"선택한 환자":(Protocol.Str(row,"chart")+" "+expectedName).Trim();
     string value=AskText(liveDock,cancel?"대기 취소":"대기 이름 수정",
      cancel?target+" · 취소 사유를 입력하세요.":"이름 수정 후 차트·이전 치료 연결은 다시 확인합니다.",
      cancel?"":expectedName,cancel?200:40);
     if(String.IsNullOrWhiteSpace(value)||epoch!=generation||locked)return;
     body=new Dictionary<string,object>{{"op",cancel?"queue-cancel":"queue-rename"},{"queueId",queueId},{"expectedName",expectedName},{cancel?"reason":"name",value},{"requestId",Guid.NewGuid().ToString()}};
    }
    else{string text,target,status;if(!EditMessage(liveDock,"맞춤 호출 · 예: 옷 갈아입으러 갔습니다","{name}님 옷 갈아입으러 갔습니다.",out text,out target,out status,false))return;QuickCall.Validate(new QuickCall{Enabled=true,Label="맞춤 호출",Template=text,Target=target});body=new Dictionary<string,object>{{"op","dispatch"},{"mode","call"},{"name",Protocol.Str(row,"name")},{"template",text},{"targetStation",target},{"sourceMode",options.Station},{"requestId",Guid.NewGuid().ToString()}};if(liveQueues.Any(q=>Protocol.Str(q,"id")==Protocol.Str(row,"id"))){body["queueId"]=Protocol.Str(row,"id");body["queueChart"]=Protocol.Str(row,"chart");}else if(Protocol.Str(row,"patientId").Length>0){body["identityStatus"]="confirmed";body["patientId"]=Protocol.Str(row,"patientId");body["chart"]=Protocol.Str(row,"chart");}else throw new Exception("대기 환자 또는 베드 탭에서 환자를 선택하세요.");}
    liveRetry=body;await api.Json("/api/signal/team",body,connection.Token);if(epoch!=generation)return;liveRetry=null;liveRevision=-1;await SyncTeam(api,epoch,connection.Token);SetStatus("서버에 저장했습니다. 다른 PC에도 같은 처리 결과가 반영됩니다.");
   }catch(Exception ex){var a=ex as ApiException;if(epoch==generation){if(a!=null&&a.Status<500&&a.Status!=429)liveRetry=null;Problem(new Exception(ex.Message+"\n결과 미확인 요청은 같은 요청으로 재확인합니다."));}}finally{responding=false;if(epoch==generation)PaintLiveDock();}}
 }
}
