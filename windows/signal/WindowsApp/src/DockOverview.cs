using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class LiveDock {
  readonly SoftButton[] overviewButtons={new SoftButton(),new SoftButton(),new SoftButton()};
  TableLayoutPanel overviewBar;
  ImageList rowSpacing;
  int overview=2;
  string detailKind="",detailId="",detailVisit="",detailExtra="";
  int detailRequest;
  bool detailMasked;
  readonly Panel detailPanel=new Panel{Visible=false,BackColor=Theme.Background};
  readonly TextBox detailText=new TextBox{Multiline=true,ReadOnly=true,Dock=DockStyle.Fill,ScrollBars=ScrollBars.Vertical,BorderStyle=BorderStyle.None,BackColor=Theme.WorkspacePaper};
  public Func<string,string,string,Task<Dictionary<string,object>>> FetchDetail;
  DockDensity Density {get{return DockLayout.Density(DisplaySettings.Density);}}
  int LogicalWidth {get{return ClientSize.Width*96/Math.Max(1,DeviceDpi);}}
  bool ShowBedExtra {get{return DisplaySettings.Info==2||DisplaySettings.Info==0&&Density!=DockDensity.Compact;}}
  public bool IsOverviewMode {get{return !IsFullView&&HasOverview;}}
  bool HasOverview {get{return focusMode.Length>0||dockDetail==DockDetail.Waiting||dockDetail==DockDetail.Beds||dockDetail==DockDetail.Both||IsFullView;}}
  bool ShowWaitingSummary {get{return !IsFullView&&HasOverview&&EffectiveOverview!=1;}}
  bool ShowBedsSummary {get{return !IsFullView&&HasOverview&&EffectiveOverview!=0;}}
  int LastOverviewHeight {get{return options==null?0:options.DockOverviewHeight;}}

  void BuildOverview(){
   overviewBar=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=5,RowCount=1,Margin=new Padding(0)};
   for(int i=0;i<3;i++){
    int tab=i;
    overviewBar.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100f/3));
    var button=overviewButtons[i];button.Dock=DockStyle.Fill;button.FitLabel=true;button.AccessibleName=tab==0?"대기 현황":tab==1?"베드 현황":"함께 보기";
    Theme.Button(button);button.Margin=new Padding(0);
    button.Click+=(s,e)=>ChooseOverview(tab);
    overviewBar.Controls.Add(button,i,0);
   }
   InitPresentation();
   overviewBar.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,88));
   overviewBar.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,57));
   overviewBar.Controls.Add(nearCount,3,0);overviewBar.Controls.Add(focusButton,4,0);
  }
  void ChooseOverview(int tab){
   if(options==null)return;
   if(focusMode.Length>0)SetFocus("");
   CloseDetail();
   
   if(tab!=2)narrowOverview=tab;
   overview=options.DockOverview=tab;
   if(IsFullView){
    bedsExpanded=options.DockBedSidebar=tab==2;
    if(tab==2&&!SplitWide)SetFullView(narrowOverview);
    else SetFullView(tab==1?1:0);
    Render();
   }
   else{
    if(IsFullView)options.DockHeight=Height;
    options.DockDetail=(int)(tab==0?DockDetail.Waiting:tab==1?DockDetail.Beds:DockDetail.Both);
    SetDockDetail((DockDetail)options.DockDetail);
   }
   Storage.Save(options);
  }
  void PaintOverview(){
   if(overviewBar==null)return;
   bool shown=IsFullView;
   if(overviewBar.Visible!=shown)overviewBar.Visible=shown;
   if(callHeader.Visible!=shown)callHeader.Visible=shown;
   if(dock66Navigation!=null)dock66Navigation.Visible=shown;
   int height=DockScale(shown?64:0);
   if(dockShell.RowStyles[2].Height!=height)dockShell.RowStyles[2].Height=height;
   string[] labels={"대기 "+queues.Count(q=>Protocol.Str(q,"status")=="waiting")+"명",
    "베드 "+beds.Count(b=>Protocol.Str(b,"visitId").Length>0)+"/"+beds.Count,"함께"};
   if(!fresh||!connected){labels[0]="대기 —";labels[1]="베드 —";}
   string near=fresh&&connected?"종료 확인 "+beds.Count(b=>BedState(b)=="종료 확인")+"건":"종료 확인 —";
   if(nearCount.Text!=near)nearCount.Text=near;
   focusButton.Text=focusMode.Length==0?"집중":"해제";
   for(int i=0;i<3;i++){
    var b=overviewButtons[i];
    bool active=IsFullView?(fullView<3&&i==(bedsExpanded&&SplitWide&&fullView==0?2:fullView==0?0:1)):EffectiveOverview==i;
    if(b.Text!=labels[i])b.Text=labels[i];
    var accent=active?Theme.Teal:Color.Empty;
    if(b.Accent!=accent){b.Accent=accent;b.Invalidate();}
   }
  }
  void SetDensity(DockDensity density){
   if(options==null)return;
   if(previewSettings!=null){previewWindow.Activate();return;}
   options.DockDensityMode=(int)density;
   if(options.DockDisplay!=null)options.DockDisplay.Density=(int)density;
   RefreshDockGeometry();
   Storage.Save(options);
  }
  void RefreshDockGeometry(){
   if(options==null||placing||updatingDockSize||geometryUpdating)return;
   geometryUpdating=true;
   try{
    ApplyQueueTypography();
    if(rowSpacing!=null&&rowSpacing.ImageSize.Height!=QueueHeight(true)){
     var old=rowSpacing;
     rowSpacing=new ImageList{ImageSize=new Size(1,QueueHeight(true))};
     rows.SmallImageList=rowSpacing;old.Dispose();
    }
    PaintOverview();ApplySummaryLayout();UpdateDockMinimum();Render();RefreshMarks();PositionDetail();
   }finally{geometryUpdating=false;}
  }
  bool geometryUpdating;
  void BuildDetailPanel(){
   detailPanel.Padding=new Padding(8);
   Theme.WorkspaceCard(detailPanel,Theme.WorkspacePaper);
   var close=new SoftButton{Dock=DockStyle.Top,Text="상세 닫기",AccessibleName="상세 닫기"};
   Theme.Button(close);close.Height=32;
   close.Click+=(s,e)=>CloseDetail();
   detailText.AccessibleName="환자 또는 베드 상세 정보";detailText.ForeColor=Theme.Ink;
   var work=new SoftButton{Dock=DockStyle.Top,Text="환자 업무",Height=29};Theme.Button(work);
   work.Click+=(s,e)=>{var row=QuickCurrent(detailKind,detailId,detailVisit);if(row!=null)ShowQuickMenu(detailKind,detailId,detailVisit,work.PointToScreen(new Point(0,work.Height)));};
   detailPanel.VisibleChanged+=(s,e)=>work.Visible=detailPanel.Visible&&PatientWorkEnabled;
   detailPanel.Controls.Add(detailText);detailPanel.Controls.Add(work);detailPanel.Controls.Add(close);Controls.Add(detailPanel);
  }
  protected override bool ProcessCmdKey(ref Message msg,Keys keyData){
   if(HandleQuickKey(keyData))return true;
   return base.ProcessCmdKey(ref msg,keyData);
  }
  void PositionDetail(){
   if(!detailPanel.Visible)return;
   int inset=DockScale(12),height=Math.Min(DockScale(225),ClientSize.Height-CompactCaptionHeight-inset);
   if(height<DockScale(74)){CloseDetail();return;}
   detailPanel.Bounds=new Rectangle(inset,ClientSize.Height-height-inset,Math.Max(1,ClientSize.Width-2*inset),height);
   detailPanel.BringToFront();
  }
  void CloseDetail(){
   detailRequest++;detailId="";detailExtra="";detailText.Clear();detailPanel.Hide();
  }
  async void OpenDetail(string kind,Dictionary<string,object> row){
   if(row==null||options==null)return;
   var id=Protocol.Str(row,"id");if(id.Length==0)return;
   if(detailPanel.Visible&&detailId==id&&detailKind==kind){CloseDetail();return;}
   detailKind=kind;detailId=id;detailVisit=Protocol.Str(row,"visitId");detailMasked=options.Privacy;detailExtra="";
   int request=++detailRequest;
   detailPanel.Show();PositionDetail();PaintDetail();
   if(detailMasked||!connected||!fresh||FetchDetail==null||kind=="bed"&&detailVisit.Length==0)return;
   try{
    var data=await FetchDetail(kind,id,detailVisit);
    if(IsDisposed||request!=detailRequest||options.Privacy||!fresh||!connected)return;
    string staff=Protocol.Str(data,"staff"),note=Protocol.Str(data,"note");
    detailExtra="담당자  "+(staff.Length>0?staff:"미지정")+
     Environment.NewLine+"메모  "+(note.Length>0?note:"등록된 메모 없음");
   }catch{
    if(IsDisposed||request!=detailRequest)return;
    detailExtra="담당자·메모를 불러오지 못했습니다. 다시 열어 확인하세요.";
   }
   PaintDetail();
  }
  void PaintDetail(){
   if(!detailPanel.Visible)return;
   if(!connected||!fresh||options==null||detailMasked!=options.Privacy){CloseDetail();return;}
   bool bed=detailKind=="bed";
   var row=(bed?beds:queues).FirstOrDefault(x=>Protocol.Str(x,"id")==detailId&&
    (bed?Protocol.Str(x,"visitId")==detailVisit:Protocol.Str(x,"status")=="waiting"));
   if(row==null){CloseDetail();return;}
   string patient=detailMasked?"환자":Protocol.Str(row,"name");
   var lines=new List<string>();
   if(bed){
    lines.Add(Protocol.Str(row,"label")+" · "+BedState(row));
    if(detailVisit.Length>0){
     lines.Add(patient);
     lines.Add(Protocol.Str(row,"display"));
    }
   }else{
    lines.Add(patient+" · 대기 상세");
    string treatments=Protocol.Str(row,"plannedTreatmentLabel");
    if(treatments.Length>0)lines.Add("예정 치료  "+treatments);
    int index=queues.Where(q=>Protocol.Str(q,"status")=="waiting").ToList().IndexOf(row);
    var queue=new DockWaitingRow(row,Math.Max(0,index),dockNow,detailMasked);
    lines.Add("대기  "+queue.Time+" · "+queue.State);
   }
   if(!detailMasked&&Protocol.Str(row,"workMemo").Length>0)lines.Add("업무 메모  "+Protocol.Str(row,"workMemo"));
   if(!detailMasked&&detailExtra.Length>0)lines.Add(detailExtra);
   string text=String.Join(Environment.NewLine,lines.Where(line=>!String.IsNullOrWhiteSpace(line)));
   if(detailText.Text!=text){
    int start=detailText.SelectionStart;
    detailText.Text=text;detailText.SelectionStart=Math.Min(start,text.Length);
   }
  }
 }
}
