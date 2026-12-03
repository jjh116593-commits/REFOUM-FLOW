using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class LiveDock {
  readonly Timer quickClickTimer=new Timer();
  readonly ToolTip quickTips=CompactTheme.Tip();
  ContextMenuStrip quickMenu;
  Action quickClick;
  string clickKey="",quickFilter="";
  Point clickPoint;
  public string QuickAccount {get;set;}
  public bool QuickEdit {get;set;}
  public bool QuickCancelEdit {get;set;}
  public string QuickUser {get;set;}
  public bool QuickMessage {get;set;}
  static readonly string[] quickDefaults={"detail","treatment","memo","messages"};
  static readonly string[] quickLabels={"환자·베드 상세","치료 현황","업무 메모","관련 메시지"};

  void BuildQuickInteractions(){
   quickClickTimer.Interval=SystemInformation.DoubleClickTime;
   quickClickTimer.Tick+=(s,e)=>{var run=quickClick;CancelQuickClick();if(run!=null)run();};
   Disposed+=(s,e)=>{quickClickTimer.Dispose();quickTips.Dispose();if(quickMenu!=null)quickMenu.Dispose();};
  }
  void CancelQuickClick(){quickClickTimer.Stop();quickClick=null;clickKey="";}
  void QuickTip(Control control,string description){
   quickTips.SetToolTip(control,description);
   control.AccessibleDescription=description;
   control.GotFocus+=(s,e)=>{if(control.Visible&&control.Focused&&Control.MouseButtons==MouseButtons.None)
    quickTips.Show(description,control,0,control.Height,1700);};
   control.LostFocus+=(s,e)=>quickTips.Hide(control);
  }
  string QuickDefault(){
   string value;
   return options!=null&&!String.IsNullOrEmpty(QuickAccount)&&options.DockClickByUser!=null&&options.DockClickByUser.TryGetValue(QuickAccount,out value)&&quickDefaults.Contains(value)?value:"detail";
  }
  public Func<System.Threading.Tasks.Task> ProblemReport;
  void AddQuickTools(ContextMenuStrip menu){
   if(ProblemReport!=null)menu.Items.Add("문제 기록",null,async(s,e)=>await ProblemReport());
   AddFocusOptions(menu.Items);
   menu.Items.Add("집중 해제",null,(s,e)=>SetFocus(""));
   AddPatientWorkTools(menu);
   menu.Items.Add("환자·베드 찾기…",null,(s,e)=>OpenQuickSearch());
   menu.Items.Add("조작 도움말 · F1",null,(s,e)=>QuickHelp());
  }
  void QuickHelp(){MessageBox.Show(this,"방향키: 선택 이동 · Enter: 기본 동작\nF2: 상세 · Shift+F10 또는 메뉴 키: 빠른 메뉴\nCtrl+F: 현재 보기 검색 · Esc: 상세 닫기 또는 검색 해제\n휠: 목록 이동, 베드 요약은 세로 이동","간편 업무 조작");}
  void OpenQuickSearch(){
   if(!HasOverview||options==null)return;
   using(var dialog=new BrandWindow{UseCompactHeader=true,Text="현재 보기에서 찾기",Size=new Size(330,145),StartPosition=FormStartPosition.CenterParent,BackColor=Theme.Background}){
    var panel=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(12),RowCount=2,ColumnCount=2};
    var input=new TextBox{Dock=DockStyle.Fill,Text=quickFilter,MaxLength=60,AccessibleName=options.Privacy?"베드 번호 검색":"환자명 · 차트번호 · 베드 검색"};
    var confirm=new SoftButton{Text="검색",DialogResult=DialogResult.OK,Dock=DockStyle.Fill};
    var clear=new SoftButton{Text="검색 해제",DialogResult=DialogResult.Retry,Dock=DockStyle.Fill};
    Theme.Button(confirm,true);Theme.Button(clear);panel.Controls.Add(input,0,0);panel.SetColumnSpan(input,2);panel.Controls.Add(confirm,0,1);panel.Controls.Add(clear,1,1);
    dialog.Controls.Add(panel);dialog.AcceptButton=confirm;dialog.KeyPreview=true;dialog.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Escape)dialog.Close();};
    var result=dialog.ShowDialog(this);
    if(result==DialogResult.OK||result==DialogResult.Retry){quickFilter=result==DialogResult.OK?input.Text.Trim():"";Render();}
   }
  }
  bool QuickMatches(Dictionary<string,object> row){
   if(!PatientWorkMatches(row))return false;
   if(String.IsNullOrEmpty(quickFilter))return true;
   var text=Protocol.Str(row,"label")+" "+Protocol.Str(row,"number");
   if(!options.Privacy)text+=" "+Protocol.Str(row,"name")+" "+Protocol.Str(row,"chart");
   return text.IndexOf(quickFilter,StringComparison.CurrentCultureIgnoreCase)>=0;
  }
  Dictionary<string,object> QuickCurrent(string kind,string id,string visit){
   if(!connected||!fresh||options==null)return null;
   return (kind=="bed"?beds:queues).FirstOrDefault(x=>Protocol.Str(x,"id")==id&&
    (kind=="bed"?Protocol.Str(x,"visitId")==visit:Protocol.Str(x,"status")=="waiting"));
  }
  bool HasQuickTimer(Dictionary<string,object> row){
   object data;
   if(!row.TryGetValue("therapies",out data))return false;
   var therapies=data as System.Collections.IEnumerable;
   return therapies!=null&&therapies.Cast<object>().OfType<Dictionary<string,object>>().Any(t=>
    Protocol.Str(t,"mode")=="timer"&&new[]{"ready","running","paused"}.Contains(Protocol.Str(t,"status"))&&(!t.ContainsKey("fixedDuration")||!Object.Equals(t["fixedDuration"],true)));
  }
  IEnumerable<string> QuickActions(string kind,Dictionary<string,object> row){
   yield return "detail";
   foreach(var action in PatientActions(kind,row))yield return action;
   if(kind=="queue"){if(QuickEdit&&!busy&&!LegacyMode&&(!row.ContainsKey("away")||row["away"]==null))yield return "queue-assign";if(CanCancelWaiting(row))yield return "cancel";yield break;}
   if(Protocol.Str(row,"visitId").Length==0){if(QuickEdit&&!busy&&!LegacyMode&&BedState(row)=="사용 가능")yield return "bed-admit";yield break;}
   yield return "treatment";yield return "pin";if(!PatientActions(kind,row).Contains("work-memo"))yield return "memo";if(QuickMessage)yield return "messages";
   if(QuickEdit&&!busy&&!LegacyMode){yield return "bed-move";if(HasQuickTimer(row))yield return "time";yield return "prescription";}
  }
  void RunQuick(string kind,string id,string visit,string action){
   var current=QuickCurrent(kind,id,visit);if(current==null)return;
   if(kind=="bed")selectedBed=current;
   if(action=="default"){var requested=QuickDefault();if(requested=="memo"&&PatientActions(kind,current).Contains("work-memo"))requested="work-memo";action=QuickActions(kind,current).Contains(requested)?requested:"detail";}
   if(!QuickActions(kind,current).Contains(action))return;
   if(action.StartsWith("work-",StringComparison.Ordinal)){OpenPatientWork(kind,current,action);return;}
   if(action=="detail"){if(!options.Privacy)NameEntry.SetPatient(Protocol.Str(current,"name"));OpenDetail(kind,current);return;}
   if(ActionRequested!=null)ActionRequested(action=="treatment"?"bed-open":action,current);
  }
  void QuickPointer(string kind,Dictionary<string,object> row,Point at,MouseButtons button){
   if(row==null)return;
   var id=Protocol.Str(row,"id");var visit=Protocol.Str(row,"visitId");
   if(button==MouseButtons.Right){CancelQuickClick();ShowQuickMenu(kind,id,visit,at);return;}
   if(button!=MouseButtons.Left)return;
   var key=kind+"|"+id+"|"+visit;var distance=SystemInformation.DoubleClickSize;
   if(clickKey==key&&Math.Abs(clickPoint.X-at.X)<=distance.Width/2&&Math.Abs(clickPoint.Y-at.Y)<=distance.Height/2){
    CancelQuickClick();RunQuick(kind,id,visit,"default");return;
   }
   CancelQuickClick();clickKey=key;clickPoint=at;quickClick=()=>RunQuick(kind,id,visit,"detail");quickClickTimer.Start();
  }
  void ShowQuickMenu(string kind,string id,string visit,Point location){
   if(quickMenu!=null)quickMenu.Close();
   var row=QuickCurrent(kind,id,visit);if(row==null)return;
   var menu=new DeferredContextMenu{ShowImageMargin=false,Padding=new Padding(4),Font=Font};
   CompactTheme.Menu(menu);quickMenu=menu;
   var labels=new Dictionary<string,string>{{"pin","베드 타이머 고정"},{"detail","환자·베드 상세"},{"treatment","치료 현황"},{"memo","업무 메모"},{"messages","관련 메시지"},{"bed-move","베드 이동…"},{"time","치료시간 조정…"},{"prescription","치료 추가 · 수정 · 삭제…"},{"bed-admit","대기 환자 배정…"},{"cancel","대기 취소…"},{"queue-assign","베드 배정…"}};
   foreach(var pair in patientWorkLabels)labels[pair.Key]=pair.Value;
   foreach(var value in QuickActions(kind,row)){
    string action=value;var item=menu.Items.Add(labels[action],null,(s,e)=>{menu.Close();RunQuick(kind,id,visit,action);});
    item.Padding=new Padding(6,4,6,4);
   }
   menu.Closed+=(s,e)=>{if(quickMenu==menu)quickMenu=null;};
   var size=menu.GetPreferredSize(Size.Empty);var area=Screen.FromPoint(location).WorkingArea;
   menu.Show(CompactTheme.Fit(new Rectangle(location,size),area).Location);
  }
  void BindQuickBed(DockBedTile tile,string id,string visit){
   tile.Tag=id;tile.ExpectedVisit=visit;tile.Compact=Density==DockDensity.Compact;tile.Mark(IsMarked("bed",id));tile.Enabled=connected&&fresh;QuickTip(tile,tile.AccessibleName+Environment.NewLine+"두 번 클릭/Enter: 기본 작업 · 우클릭: 빠른 메뉴");
   tile.MouseUp+=(s,e)=>{if(tile.ClientRectangle.Contains(e.Location))QuickPointer("bed",new Dictionary<string,object>{{"id",id},{"visitId",visit}},tile.PointToScreen(e.Location),e.Button);};
   tile.GotFocus+=(s,e)=>{if(tile.Parent==null)return;var current=QuickCurrent("bed",id,visit);if(current!=null)selectedBed=current;foreach(var other in tile.Parent.Controls.OfType<DockBedTile>())other.SelectTile(other==tile);};
   tile.KeyDown+=(s,e)=>{
    if(e.KeyCode==Keys.Space){e.Handled=e.SuppressKeyPress=true;RunQuick("bed",id,visit,"detail");}
    else if(HandleQuickKey(e.KeyData))e.Handled=e.SuppressKeyPress=true;
   };
  }
  bool HandleQuickKey(Keys keys){
   if(keys==Keys.Escape){if(quickMenu!=null){quickMenu.Close();return true;}if(detailPanel.Visible){CloseDetail();return true;}}
   Control active=ActiveControl;
   while(active is ContainerControl&&((ContainerControl)active).ActiveControl!=null)active=((ContainerControl)active).ActiveControl;
   if(active is TextBoxBase||active is ComboBox||active is UpDownBase)return false;
   if(keys==Keys.F1){QuickHelp();return true;}
   if(keys==(Keys.Control|Keys.F)&&HasOverview){OpenQuickSearch();return true;}
   if(keys==Keys.Escape&&focusMode.Length>0){SetFocus("");return true;}
   if(keys==Keys.Escape&&quickFilter.Length>0){quickFilter="";Render();return true;}
   var tile=active as DockBedTile;
   string kind=tile!=null||active==rows&&fullView==2?"bed":"queue";
   var row=tile!=null?beds.FirstOrDefault(x=>Protocol.Str(x,"id")==Convert.ToString(tile.Tag)):active==waitingSummary?SummarySelection():active==rows&&fullView!=3?Selected():null;
   if(row==null&&active==rows&&rows.Items.Count>0&&keys==Keys.Enter&&fullView!=3){rows.Items[0].Selected=true;row=Selected();}
   if(row==null&&active==waitingSummary&&summaryQueue.Count>0&&keys==Keys.Enter){waitingSummary.SelectedIndex=0;row=SummarySelection();}
   if(row==null)return false;
   var id=Protocol.Str(row,"id");var visit=tile!=null?tile.ExpectedVisit:Protocol.Str(row,"visitId");
   if(keys==Keys.Enter||keys==Keys.F2){CancelQuickClick();RunQuick(kind,id,visit,keys==Keys.F2?"detail":"default");return true;}
   if(keys==(Keys.Shift|Keys.F10)||keys==Keys.Apps){ShowQuickMenu(kind,id,visit,active.PointToScreen(new Point(8,Math.Min(active.Height,28))));return true;}
   if(tile==null&&(keys==Keys.Left||keys==Keys.Right)){
    int step=keys==Keys.Left?-1:1;
    if(active==waitingSummary&&summaryQueue.Count>0){waitingSummary.SelectedIndex=Math.Max(0,Math.Min(summaryQueue.Count-1,waitingSummary.SelectedIndex+step));return true;}
    if(active==rows&&rows.Items.Count>0&&fullView!=3){
     int old=rows.SelectedIndices.Count>0?rows.SelectedIndices[0]:0;var item=rows.Items[Math.Max(0,Math.Min(rows.Items.Count-1,old+step))];
     item.Selected=true;item.Focused=true;item.EnsureVisible();return true;
    }
   }
   if(tile==null||!new[]{Keys.Left,Keys.Right,Keys.Up,Keys.Down}.Contains(keys)||tile.Parent==null)return false;
   bool horizontal=keys==Keys.Left||keys==Keys.Right;int sign=keys==Keys.Left||keys==Keys.Up?-1:1;
   var next=tile.Parent.Controls.OfType<DockBedTile>().Where(x=>x!=tile&&x.Enabled).Select(x=>new{Tile=x,Along=(horizontal?x.Left-tile.Left:x.Top-tile.Top)*sign,Across=Math.Abs(horizontal?x.Top-tile.Top:x.Left-tile.Left)})
    .Where(x=>x.Along>1).OrderBy(x=>x.Along+3*x.Across).FirstOrDefault();
   if(next!=null){next.Tile.Focus();var scroller=tile.Parent as ScrollableControl;if(scroller!=null)scroller.ScrollControlIntoView(next.Tile);}
   return true;
  }
 }
}
