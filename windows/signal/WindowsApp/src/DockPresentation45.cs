using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed class DockDisplaySettings {
  public int Zoom=100, TextSize=100, Inset=7, Info=0, Density=1;
  public bool Quiet;
  public bool ManualOverviewSize;
  public int OverviewArrangement;
  public string HeaderColor="#F0F4F7",InputColor="#FFFFFF";
  public string Background="#F0F4F7",Accent="#236456";
  public int PresetColumns=0,PresetGap=3,PresetRows=3;
  public int OpacityPercent=100;public bool KeepCallInput;
  public DockDisplaySettings Copy(){return (DockDisplaySettings)MemberwiseClone();}
  public void Clamp(){
   Zoom=Math.Max(80,Math.Min(120,Zoom));TextSize=Math.Max(90,Math.Min(115,TextSize));
   PresetColumns=Math.Max(0,Math.Min(6,PresetColumns));PresetGap=Math.Max(1,Math.Min(8,PresetGap));PresetRows=Math.Max(1,Math.Min(6,PresetRows));
   OpacityPercent=Math.Max(85,Math.Min(100,OpacityPercent));Inset=Math.Max(4,Math.Min(12,Inset));Info=Math.Max(0,Math.Min(2,Info));Density=Math.Max(0,Math.Min(2,Density));
  }
 }
 public sealed class DockDesignFile {
  public string Format="REFOUM-DOCK-DESIGN";
  public int Version=1;
  public DockDisplaySettings Display;
  public static DockDisplaySettings Read(string path){
   if(new FileInfo(path).Length>65536)throw new ArgumentException("64KB 이하의 간편업무 디자인 파일만 지원합니다.");
   var data=new JavaScriptSerializer{MaxJsonLength=65536,RecursionLimit=16}.Deserialize<DockDesignFile>(File.ReadAllText(path,Encoding.UTF8));
   if(data==null||data.Format!="REFOUM-DOCK-DESIGN"||data.Version!=1||data.Display==null)throw new ArgumentException("지원하지 않는 디자인 파일입니다.");
   var d=data.Display.Copy();
   foreach(string color in new[]{d.Background,d.HeaderColor,d.InputColor,d.Accent})if(String.IsNullOrEmpty(color)||!System.Text.RegularExpressions.Regex.IsMatch(color,"^#[0-9a-fA-F]{6}$"))throw new ArgumentException("색상은 #RRGGBB 형식이어야 합니다.");
   d.Clamp();d.OverviewArrangement=Math.Max(0,Math.Min(2,d.OverviewArrangement));return d;
  }
  public static void Write(string path,DockDisplaySettings settings){
   var d=settings.Copy();d.KeepCallInput=false;d.ManualOverviewSize=false;d.Background=Hex(d.Background,"#F0F4F7");d.HeaderColor=Hex(d.HeaderColor,"#F0F4F7");d.InputColor=Hex(d.InputColor,"#FFFFFF");d.Accent=Hex(d.Accent,"#236456");
   string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{File.WriteAllText(temp,new JavaScriptSerializer().Serialize(new DockDesignFile{Display=d}),Encoding.UTF8);if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);}finally{if(File.Exists(temp))File.Delete(temp);}
  }
  static string Hex(string value,string fallback){try{var c=ColorTranslator.FromHtml(value);return c.IsEmpty?fallback:String.Format("#{0:X2}{1:X2}{2:X2}",c.R,c.G,c.B);}catch{return fallback;}}
 }
 public sealed partial class LiveDock {
  readonly SplitContainer overviewSplit=new SplitContainer{Dock=DockStyle.Fill,Orientation=Orientation.Vertical,SplitterWidth=7,Panel1MinSize=0,Panel2MinSize=0};
  readonly SoftButton focusButton=new SoftButton();
  readonly Label nearCount=new Label();
  DockDisplaySettings previewSettings;
  Form previewWindow;
  string focusMode="",changeAccount="";
  int priorMode,narrowOverview=1;
  bool changingFocus;
  bool layingOutSplit;
  Dictionary<string,string> priorChanges;
  readonly Dictionary<string,long> marks=new Dictionary<string,long>();
  readonly Timer markTimer=new Timer{Interval=250};
  bool SplitWide {get{return LogicalWidth>=660;}}
  bool SideBySide {get{return focusMode.Length==0&&overview==2&&!IsFullView&&DisplaySettings.OverviewArrangement!=1&&(DisplaySettings.OverviewArrangement==2?LogicalWidth>=560:SplitWide);}}
  int EffectiveOverview {get{return focusMode=="queue"?0:focusMode=="bed"?1:dockDetail==DockDetail.Both?2:overview;}}
  DockDisplaySettings DisplaySettings {get{return previewSettings??(options==null?null:options.DockDisplay)??new DockDisplaySettings{Density=options==null?1:options.DockDensityMode};}}
  int BedDimension(int logical){return DockScale((int)Math.Ceiling(logical*DisplaySettings.Zoom/100.0));}
  int QueueHeight(bool full){return DockScale(DockLayout.QueueHeight(Density,full)+Math.Max(0,(DisplaySettings.TextSize-100)/4)+DisplaySettings.Inset-7);}
  IEnumerable<Dictionary<string,object>> TherapyRows(Dictionary<string,object> row){
   object value;
   return row.TryGetValue("therapies",out value)&&value is System.Collections.IEnumerable?
    ((System.Collections.IEnumerable)value).Cast<object>().OfType<Dictionary<string,object>>():Enumerable.Empty<Dictionary<string,object>>();
  }
  static bool IsAway(Dictionary<string,object> row){object away;return row.TryGetValue("away",out away)&&away!=null&&!Object.Equals(away,false);}
  void TrackChanges(bool ready,IEnumerable<Dictionary<string,object>> incomingBeds,IEnumerable<Dictionary<string,object>> incomingQueue){
   if(!ready||changeAccount!=QuickAccount){changeAccount=QuickAccount;priorChanges=null;marks.Clear();}
   if(!ready)return;
   var snapshot=new Dictionary<string,string>();
   foreach(var bed in incomingBeds){
    string id=Protocol.Str(bed,"id");
    if(id.Length==0)continue;
    var therapies=TherapyRows(bed).Select(t=>Protocol.Str(t,"id")+":"+Protocol.Str(t,"label")+":"+Protocol.Str(t,"status")).OrderBy(x=>x,StringComparer.Ordinal);
    snapshot["bed:"+id]=Protocol.Str(bed,"visitId")+"|"+Protocol.Str(bed,"readiness")+"|"+BedState(bed)+"|"+IsAway(bed)+"|"+String.Join(",",therapies);
   }
   foreach(var row in incomingQueue.Where(q=>Protocol.Str(q,"status")=="waiting")){
    string id=Protocol.Str(row,"id");
    if(id.Length>0)snapshot["queue:"+id]=Protocol.Str(row,"status")+"|"+IsAway(row)+"|"+Protocol.Str(row,"response")+"|"+Protocol.Str(row,"plannedTreatmentLabel");
   }
   foreach(var key in marks.Keys.Where(key=>!snapshot.ContainsKey(key)).ToArray())marks.Remove(key);
   if(priorChanges!=null)foreach(var item in snapshot){
    string old;
    if(!priorChanges.TryGetValue(item.Key,out old)||old!=item.Value)marks[item.Key]=DateTime.UtcNow.AddMilliseconds(2500).Ticks;
   }
   priorChanges=snapshot;
  }
  bool IsMarked(string kind,string id){
   long until;
   return connected&&fresh&&!DisplaySettings.Quiet&&marks.TryGetValue(kind+":"+id,out until)&&until>DateTime.UtcNow.Ticks;
  }
  void PaintChangeMark(Graphics graphics,Rectangle bounds,string kind,Dictionary<string,object> row){
   if(row==null)return;
   if(PatientWorkEnabled&&Flag(row,"workTracked"))using(var pen=new Pen(Theme.Teal,2))graphics.DrawEllipse(pen,bounds.X+1,bounds.Y+bounds.Height/2-3,5,5);
   if(!IsMarked(kind,Protocol.Str(row,"id")))return;
   using(var brush=new SolidBrush(SystemInformation.HighContrast?SystemColors.Highlight:Theme.Teal))
    graphics.FillRectangle(brush,bounds.X+1,bounds.Y+3,DockScale(3),Math.Max(1,bounds.Height-6));
  }
  Font waitingFont;
  void ApplyQueueTypography(){
   float size=9f*DisplaySettings.TextSize/100;
   if(waitingFont!=null&&Math.Abs(waitingFont.Size-size)<.01f)return;
   var old=waitingFont;waitingFont=new Font("Malgun Gothic",size);
   rows.Font=waitingSummary.Font=waitingFont;
   if(old!=null)old.Dispose();
  }
  void RefreshMarks(){
   long now=DateTime.UtcNow.Ticks;
   foreach(var key in marks.Keys.Where(key=>marks[key]<=now).ToArray())marks.Remove(key);
   foreach(var tile in bedStrip.Controls.OfType<DockBedTile>()){
    tile.TextPercent=DisplaySettings.TextSize;tile.CardInset=DisplaySettings.Inset;
    var row=beds.FirstOrDefault(b=>Protocol.Str(b,"id")==Convert.ToString(tile.Tag));
    bool tracked=PatientWorkEnabled&&Flag(row,"workTracked");
    if(tile.Tracked!=tracked){tile.Tracked=tracked;tile.Invalidate();}
    tile.Mark(IsMarked("bed",Convert.ToString(tile.Tag)));
   }
   if(waitingSummary.Visible)waitingSummary.Invalidate();
   if(rows.Visible)rows.Invalidate();
  }
  void InitPresentation(){
   markTimer.Tick+=(s,e)=>{if(Visible&&marks.Count>0)RefreshMarks();};markTimer.Start();
   Disposed+=(s,e)=>{markTimer.Dispose();if(waitingFont!=null)waitingFont.Dispose();};
   VisibleChanged+=(s,e)=>{if(!Visible&&previewWindow!=null)previewWindow.Close();};
   focusButton.Text="집중";focusButton.Dock=DockStyle.Fill;focusButton.Margin=new Padding(2,0,0,0);focusButton.FitLabel=true;
   Theme.Button(focusButton);QuickTip(focusButton,"베드·대기·수신 업무 집중 보기");
   var focusMenu=new ContextMenuStrip{ShowImageMargin=false};CompactTheme.Menu(focusMenu);
   AddFocusOptions(focusMenu.Items);
   focusButton.Click+=(s,e)=>{if(focusMode.Length>0)SetFocus("");else focusMenu.Show(focusButton,new Point(0,focusButton.Height));};
   focusButton.Disposed+=(s,e)=>focusMenu.Dispose();
   nearCount.TextAlign=ContentAlignment.MiddleCenter;nearCount.Dock=DockStyle.Fill;nearCount.ForeColor=Theme.Slate;nearCount.AutoEllipsis=true;
   overviewSplit.SplitterMoved+=(s,e)=>{
    if(layingOutSplit||!SideBySide||options==null||overviewSplit.Width<1)return;
    options.DockSplitPercent=Math.Max(25,Math.Min(75,overviewSplit.SplitterDistance*100/overviewSplit.Width));
    LayoutSplit();Storage.Save(options);RenderDockSummaries();
   };
   overviewSplit.SizeChanged+=(s,e)=>LayoutSplit();
  }
  void AddFocusOptions(ToolStripItemCollection items){
   items.Add("베드 현황 집중",null,(s,e)=>SetFocus("bed"));
   items.Add("대기 현황 집중",null,(s,e)=>SetFocus("queue"));
   items.Add("수신 업무 집중",null,(s,e)=>SetFocus("tasks"));
  }
  void LayoutSplit(){
   if(layingOutSplit||!ShowWaitingSummary&&!ShowBedsSummary)return;
   layingOutSplit=true;
   try{
    if(ShowWaitingSummary&&overviewSplit.Panel1Collapsed)overviewSplit.Panel1Collapsed=false;
    if(ShowBedsSummary&&overviewSplit.Panel2Collapsed)overviewSplit.Panel2Collapsed=false;
    if(!ShowWaitingSummary&&!overviewSplit.Panel1Collapsed)overviewSplit.Panel1Collapsed=true;
    if(!ShowBedsSummary&&!overviewSplit.Panel2Collapsed)overviewSplit.Panel2Collapsed=true;
    if(!ShowWaitingSummary||!ShowBedsSummary||options==null)return;
    var orientation=SideBySide?Orientation.Vertical:Orientation.Horizontal;
    if(overviewSplit.Orientation!=orientation)overviewSplit.Orientation=orientation;
    int extent=orientation==Orientation.Vertical?overviewSplit.Width:overviewSplit.Height;
    if(extent<40)return;
    int distance=orientation==Orientation.Vertical?extent*Math.Max(25,Math.Min(75,options.DockSplitPercent))/100:Math.Min(extent-overviewSplit.SplitterWidth,DockScale(24)+QueueHeight(false)*Math.Min(4,Math.Max(1,queues.Count(q=>Protocol.Str(q,"status")=="waiting"))));
    distance=Math.Max(0,Math.Min(distance,extent-overviewSplit.SplitterWidth));
    if(overviewSplit.SplitterDistance!=distance)overviewSplit.SplitterDistance=distance;
   }finally{layingOutSplit=false;}
  }
  void SetFocus(string value){
   if(options==null||focusMode==value)return;
   CloseDetail();CancelQuickClick();
   if(focusMode.Length==0)priorMode=fullView;
   focusMode=value;
   changingFocus=true;
   try{SetFullView(value=="tasks"?3:priorMode);}finally{changingFocus=false;}
   dockBody.Visible=IsFullView;
   RefreshWorkMenu();
   if(value.Length==0)NameEntry.SetDockLayout(dockDetail==DockDetail.NameOnly,options.DockPresetsExpanded,false);
   else NameEntry.SetDockLayout(false,false,false);
   RefreshDockGeometry();
  }
  void ShowDisplaySettings(){
   if(options==null)return;
   if(previewWindow!=null){previewWindow.Activate();return;}
   string focusBefore=focusMode;
   bool previewOnBeds=false;
   previewSettings=DisplaySettings.Copy();previewSettings.Clamp();
   var window=new BrandWindow{UseCompactHeader=true,Text="간편업무 화면 설정",ClientSize=new Size(455,425),BackColor=Theme.Background,StartPosition=FormStartPosition.Manual,TopMost=TopMost,MinimumSize=new Size(365,280),Font=Font,AutoScaleDimensions=new SizeF(96,96),AutoScaleMode=AutoScaleMode.Dpi};
   previewWindow=window;
   var shell=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3,Padding=new Padding(10)};
   shell.RowStyles.Add(new RowStyle(SizeType.Absolute,28));
   shell.RowStyles.Add(new RowStyle(SizeType.Percent,100));shell.RowStyles.Add(new RowStyle(SizeType.Absolute,40));
   window.Controls.Add(shell);
   shell.Controls.Add(new Label{Text="변경 사항은 간편업무 창에 바로 표시됩니다.",Dock=DockStyle.Fill,ForeColor=Theme.WorkspaceMuted,TextAlign=ContentAlignment.MiddleLeft},0,0);
   var settingsCard=new Panel{Dock=DockStyle.Fill,Padding=new Padding(8),AutoScroll=true,Margin=Padding.Empty};
   Theme.WorkspaceCard(settingsCard,Theme.WorkspacePaper);shell.Controls.Add(settingsCard,0,1);
   var grid=new TableLayoutPanel{Dock=DockStyle.Top,ColumnCount=2,RowCount=21,AutoSize=true,AutoSizeMode=AutoSizeMode.GrowAndShrink,BackColor=Theme.WorkspacePaper};
   grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,42));grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,58));
   for(int i=0;i<21;i++)grid.RowStyles.Add(new RowStyle(SizeType.Absolute,37));
   settingsCard.Controls.Add(grid);
   Func<string,int,int,int,int,Action<int>,NumericUpDown> number=(label,row,min,max,step,changed)=>{
    grid.Controls.Add(new Label{Text=label,Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleLeft},0,row);
    var n=new NumericUpDown{Minimum=min,Maximum=max,Increment=step,Dock=DockStyle.Fill,AccessibleName=label,TextAlign=HorizontalAlignment.Center,BorderStyle=BorderStyle.FixedSingle};
    n.ValueChanged+=(s,e)=>{changed((int)n.Value);RefreshDockGeometry();};
    var pair=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1,Margin=Padding.Empty};
    pair.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));pair.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,60));
    var slider=new TrackBar{Dock=DockStyle.Fill,Minimum=min,Maximum=max,TickStyle=TickStyle.None,SmallChange=step,LargeChange=step,AccessibleName=label+" 슬라이더",Margin=Padding.Empty};
    QuickTip(slider,"조절하면 현재 창에 즉시 미리 표시됩니다.");
    n.BackColor=Theme.WorkspacePaper;n.ForeColor=Theme.Ink;
    slider.ValueChanged+=(s,e)=>{if(n.Value!=slider.Value)n.Value=slider.Value;};
    n.ValueChanged+=(s,e)=>{if(slider.Value!=(int)n.Value)slider.Value=(int)n.Value;};
    slider.Value=(int)n.Value;
    pair.Controls.Add(slider,0,0);pair.Controls.Add(n,1,0);
    grid.Controls.Add(pair,1,row);return n;
   };
   var zoom=number("베드 배율 (%)",0,80,120,5,x=>previewSettings.Zoom=x);
   var text=number("글자 크기 (%)",1,90,115,5,x=>previewSettings.TextSize=x);
   var inset=number("카드 여백",2,4,12,1,x=>previewSettings.Inset=x);
   Func<string,int,string[],Action<int>,ComboBox> list=(label,row,values,changed)=>{
    grid.Controls.Add(new Label{Text=label,Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleLeft},0,row);
    var box=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Dock=DockStyle.Fill,AccessibleName=label,FlatStyle=FlatStyle.Flat,BackColor=Theme.WorkspacePaper,ForeColor=Theme.Ink};
    box.Items.AddRange(values);box.SelectedIndexChanged+=(s,e)=>{if(box.SelectedIndex>=0){changed(box.SelectedIndex);RefreshDockGeometry();}};
    grid.Controls.Add(box,1,row);return box;
   };
   var density=list("표시 밀도",3,new[]{"압축형","표준형","상세형"},x=>previewSettings.Density=x);
   var info=list("부가 정보",4,new[]{"창 크기에 맞춤","핵심 정보","부가 정보 포함"},x=>previewSettings.Info=x);
   int doubleClick=Array.IndexOf(quickDefaults,QuickDefault());
   var click=list("카드 두 번 클릭",5,quickLabels,x=>doubleClick=x);
   click.SelectedIndex=Math.Max(0,doubleClick);
   click.Enabled=!String.IsNullOrEmpty(QuickAccount);
   var quiet=new CheckBox{Text="상태 변경 강조 끄기",Dock=DockStyle.Fill};
   quiet.CheckedChanged+=(s,e)=>{previewSettings.Quiet=quiet.Checked;RefreshDockGeometry();};
   grid.Controls.Add(quiet,0,6);grid.SetColumnSpan(quiet,2);
   var opacity=number("창 불투명도 (%)",7,85,100,5,x=>{previewSettings.OpacityPercent=x;ApplyFix66Appearance();});
   var bg=new SoftButton{Text="배경색 선택",Dock=DockStyle.Fill,FitLabel=true};Theme.Button(bg);grid.Controls.Add(bg,1,8);grid.Controls.Add(new Label{Text="배경",Dock=DockStyle.Fill},0,8);bg.Click+=(s,e)=>{using(var dialog=new ColorDialog{Color=Fix66Color(previewSettings.Background,Theme.Background)})if(dialog.ShowDialog(window)==DialogResult.OK){previewSettings.Background=ColorTranslator.ToHtml(dialog.Color);ApplyFix66Appearance();}};
   var ac=new SoftButton{Text="호출 버튼 색상",Dock=DockStyle.Fill,FitLabel=true};Theme.Button(ac);grid.Controls.Add(ac,1,9);grid.Controls.Add(new Label{Text="강조색",Dock=DockStyle.Fill},0,9);ac.Click+=(s,e)=>{using(var dialog=new ColorDialog{Color=Fix66Color(previewSettings.Accent,Theme.Teal)})if(dialog.ShowDialog(window)==DialogResult.OK){previewSettings.Accent=ColorTranslator.ToHtml(dialog.Color);ApplyFix66Appearance();}};
   var keep=new CheckBox{Text="호출 후 입력값 유지",Dock=DockStyle.Fill};grid.Controls.Add(keep,0,10);grid.SetColumnSpan(keep,2);keep.CheckedChanged+=(s,e)=>{previewSettings.KeepCallInput=keep.Checked;ApplyFix66Appearance();};
   var cols=number("호출 버튼 열 (0=자동)",11,0,6,1,x=>{previewSettings.PresetColumns=x;ApplyFix66Appearance();});
   var gap=number("호출 버튼 간격",12,1,8,1,x=>{previewSettings.PresetGap=x;ApplyFix66Appearance();});
   var rows=number("호출 최대 표시 행",13,1,6,1,x=>{previewSettings.PresetRows=x;ApplyFix66Appearance();});
   var arrangement=list("전체 보기 배치",14,new[]{"자동","상하","좌우"},x=>previewSettings.OverviewArrangement=x);
   var manual=new CheckBox{Text="현황 창 크기 기억",Dock=DockStyle.Fill};grid.Controls.Add(manual,0,15);grid.SetColumnSpan(manual,2);manual.CheckedChanged+=(s,e)=>{previewSettings.ManualOverviewSize=manual.Checked;RefreshDockGeometry();};
   Action<string,int,Func<string>,Action<string>> selectColor=(label,row,get,set)=>{var b=new SoftButton{Text="색상 선택",Dock=DockStyle.Fill,FitLabel=true};Theme.Button(b);grid.Controls.Add(new Label{Text=label,Dock=DockStyle.Fill},0,row);grid.Controls.Add(b,1,row);b.Click+=(s,e)=>{using(var d=new ColorDialog{Color=Fix66Color(get(),Theme.Background)})if(d.ShowDialog(window)==DialogResult.OK){set(ColorTranslator.ToHtml(d.Color));ApplyFix66Appearance();}};};
   selectColor("상단바",16,()=>previewSettings.HeaderColor,x=>previewSettings.HeaderColor=x);selectColor("입력창",17,()=>previewSettings.InputColor,x=>previewSettings.InputColor=x);
   var theme=list("테마 프리셋",18,new[]{"사용자 지정","FLOW 기본","iOS 라이트","아이보리","고대비 라이트"},x=>{
    if(x==0)return;
    previewSettings.Background=x==1?"#F0F4F7":x==2?"#F7F9FC":x==3?"#F6F2E9":"#FFFFFF";
    previewSettings.HeaderColor=previewSettings.Background;previewSettings.InputColor=x==4?"#FFFFFF":"#FFFFFF";
    previewSettings.Accent=x==4?"#126653":"#237F70";ApplyFix66Appearance();
   });theme.SelectedIndex=0;
   Action sync=()=>{var value=previewSettings.Copy();zoom.Value=value.Zoom;text.Value=value.TextSize;inset.Value=value.Inset;density.SelectedIndex=value.Density;info.SelectedIndex=value.Info;quiet.Checked=value.Quiet;opacity.Value=Math.Max(85,Math.Min(100,value.OpacityPercent));keep.Checked=value.KeepCallInput;cols.Value=value.PresetColumns;gap.Value=value.PresetGap;rows.Value=value.PresetRows;arrangement.SelectedIndex=Math.Max(0,Math.Min(2,value.OverviewArrangement));manual.Checked=value.ManualOverviewSize;ApplyFix66Appearance();RefreshDockGeometry();};
   var layoutPreset=list("업무 화면 추천",19,new[]{"현재 설정 유지","안내데스크 · 호출+대기","물리치료실 · 호출+베드","방사선실 · 호출 전용"},x=>{});layoutPreset.SelectedIndex=0;
   var exportDesign=new SoftButton{Text="디자인 내보내기",Dock=DockStyle.Fill,FitLabel=true};Theme.Button(exportDesign);
   var importDesign=new SoftButton{Text="디자인 가져오기",Dock=DockStyle.Fill,FitLabel=true};Theme.Button(importDesign);
   grid.Controls.Add(exportDesign,0,20);grid.Controls.Add(importDesign,1,20);
   exportDesign.Click+=(s,e)=>{using(var d=new SaveFileDialog{Filter="RE:FOUM 디자인 (*.json)|*.json",FileName="refoum-dock-design.json"})if(d.ShowDialog(window)==DialogResult.OK){try{DockDesignFile.Write(d.FileName,previewSettings);}catch(Exception ex){MessageBox.Show(window,ex.Message);}}};
   importDesign.Click+=(s,e)=>{using(var d=new OpenFileDialog{Filter="RE:FOUM 디자인 (*.json)|*.json"})if(d.ShowDialog(window)==DialogResult.OK){try{var next=DockDesignFile.Read(d.FileName);next.KeepCallInput=previewSettings.KeepCallInput;next.ManualOverviewSize=previewSettings.ManualOverviewSize;previewSettings=next;sync();}catch(Exception ex){MessageBox.Show(window,ex.Message);}}};
   var footer=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=3,RowCount=1,Margin=Padding.Empty};
   for(int i=0;i<3;i++)footer.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100f/3));
   Action<string,Action> button=(label,onClick)=>{var b=new SoftButton{Text=label,Dock=DockStyle.Fill,FitLabel=true};Theme.Button(b,label=="저장");b.Height=29;b.Margin=new Padding(3);b.Click+=(s,e)=>onClick();footer.Controls.Add(b,2-footer.Controls.Count,0);};
   button("저장",()=>{options.DockDisplay=previewSettings.Copy();options.DockDensityMode=previewSettings.Density;if(click.Enabled){if(options.DockClickByUser==null)options.DockClickByUser=new Dictionary<string,string>();options.DockClickByUser[QuickAccount]=quickDefaults[doubleClick];}int preset=layoutPreset.SelectedIndex;Storage.Save(options);window.Close();if(preset>0){if(HasFocusView)SetFocus("");options.DockPresetsExpanded=true;var mode=preset==1?DockDetail.Waiting:preset==2?DockDetail.Beds:DockDetail.QuickCalls;options.DockDetail=(int)mode;options.DockCallOnly=false;if(mode==DockDetail.Waiting)options.DockOverview=0;else if(mode==DockDetail.Beds)options.DockOverview=1;SetDockDetail(mode);Storage.Save(options);}});
   button("취소",()=>window.Close());
   button("기본값",()=>{previewSettings=new DockDisplaySettings();click.SelectedIndex=0;layoutPreset.SelectedIndex=0;sync();});
   shell.Controls.Add(footer,0,2);
   window.KeyPreview=true;window.KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Escape){e.SuppressKeyPress=true;window.Close();}};
   window.FormClosed+=(s,e)=>{previewSettings=null;previewWindow=null;ApplyFix66Appearance();if(previewOnBeds&&focusMode=="bed")SetFocus(focusBefore);RefreshDockGeometry();};
   var area=Screen.FromControl(this).WorkingArea;
   int left=Right+8+window.Width<=area.Right?Right+8:Left-window.Width-8;
   window.Bounds=CompactTheme.Fit(new Rectangle(left,Top,window.Width,window.Height),area);
   sync();window.Show(this);
  }
 }
}
