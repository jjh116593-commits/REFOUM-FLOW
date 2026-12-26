using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class LiveDock {
  Dictionary<string,object> patientWork=new Dictionary<string,object>();
  readonly FlowLayoutPanel workRail=new FlowLayoutPanel{Dock=DockStyle.Top,WrapContents=false,AutoScroll=true,Visible=false,Padding=new Padding(8,0,8,0)};
  readonly Label workFeedback=new Label{Dock=DockStyle.Top,Visible=false,AutoEllipsis=true,ForeColor=Theme.Teal,Padding=new Padding(9,0,0,0)};
  readonly Timer workFeedbackTimer=new Timer{Interval=4400};
  string workRailSignature="";
  Form patientWorkDialog;
  string patientWorkActor="";bool patientWorkMask;
  public Func<string,Dictionary<string,object>,Task<Dictionary<string,object>>> PatientWorkRequest;
  static DateTimeOffset WorkTime(long at){return new DateTimeOffset(1970,1,1,0,0,0,TimeSpan.Zero).AddMilliseconds(at);}
  static long Number(Dictionary<string,object> d,string key){return MainWindow.Number(d,key);}
  static bool Flag(Dictionary<string,object> value,string key){object result;return value!=null&&value.TryGetValue(key,out result)&&Object.Equals(result,true);}
  static Dictionary<string,object> WorkObject(Dictionary<string,object> value,string key){object result;return value.TryGetValue(key,out result)?result as Dictionary<string,object>:null;}
  static IEnumerable<Dictionary<string,object>> WorkRows(Dictionary<string,object> value,string key){
   object result;
   if(value.TryGetValue(key,out result)&&result is System.Collections.IEnumerable)
    return ((System.Collections.IEnumerable)result).Cast<object>().OfType<Dictionary<string,object>>();
   return Enumerable.Empty<Dictionary<string,object>>();
  }
  bool PatientWorkEnabled {get{return Flag(patientWork,"enabled")&&connected&&fresh&&!LegacyMode;}}
  string WorkBedExtra(Dictionary<string,object> row){
   if(!ShowBedExtra)return "";
   string memo=options.Privacy?"":Protocol.Str(row,"workMemo");
   var detail=Protocol.Str(row,"detailLine");
   string staff=Density==DockDensity.Detailed?Protocol.Str(row,"staffName"):"";
   if(staff.Length>0)detail=staff+(detail.Length>0?" · "+detail:"");
   return memo.Length>0?"메모 · "+memo+(detail.Length>0?" / "+detail:""):detail;
  }
  bool PatientWorkMatches(Dictionary<string,object> row){return !Flag(patientWork,"mine")||!row.ContainsKey("workMine")||Flag(row,"workMine");}
  static readonly Dictionary<string,string> patientWorkLabels=new Dictionary<string,string>{
   {"work-memo","한 줄 업무 메모"},{"work-pin","환자 고정 전환"},{"work-pin-bed","베드 고정 전환"},{"work-track","환자 추적 전환"},
   {"work-copy","환자정보 복사"},{"work-reminder","일회성 확인 알림"},{"work-sync","이 항목만 새로고침"}
  };
  void BuildPatientWork(){
   workStack.Controls.Add(workFeedback);workStack.Controls.Add(workRail);
   workRail.VisibleChanged+=(s,e)=>LayoutWorkStack();workRail.SizeChanged+=(s,e)=>LayoutWorkStack();
   workFeedback.VisibleChanged+=(s,e)=>LayoutWorkStack();
   workFeedbackTimer.Tick+=(s,e)=>{workFeedbackTimer.Stop();workFeedback.Hide();};
   Disposed+=(s,e)=>workFeedbackTimer.Dispose();
   VisibleChanged+=(s,e)=>{if(!Visible&&patientWorkDialog!=null)patientWorkDialog.Close();};
  }
  internal void SetPatientWork(Dictionary<string,object> data){patientWork=data??new Dictionary<string,object>();}
  void WorkFeedback(string text){
   workFeedback.Text=text;workFeedback.Height=DockScale(21);workFeedback.Visible=true;workFeedbackTimer.Stop();workFeedbackTimer.Start();
  }
  void DrawWorkRail(){
   if(patientWorkDialog!=null&&(!PatientWorkEnabled||patientWorkActor!=QuickAccount||patientWorkMask!=options.Privacy))patientWorkDialog.Close();
   var pins=PatientWorkEnabled?WorkRows(patientWork,"pins").ToArray():new Dictionary<string,object>[0];
   var due=PatientWorkEnabled?WorkRows(patientWork,"due").ToArray():new Dictionary<string,object>[0];
   bool visible=HasOverview&&pins.Length+due.Length>0;
   workRail.Visible=visible;if(!visible)return;
   string signature=String.Join("|",pins.Select(p=>Protocol.Str(p,"kind")+Protocol.Str(p,"id")+Protocol.Str(p,"visit")+Protocol.Str(p,"name")+Protocol.Str(p,"label")))+"#"+String.Join("|",due.Select(p=>Protocol.Str(p,"id")))+"#"+options.Privacy;
   if(signature==workRailSignature)return;
   workRailSignature=signature;workRail.SuspendLayout();
   try{
    while(workRail.Controls.Count>0)workRail.Controls[0].Dispose();
    workRail.Height=DockScale(46);
    foreach(var p in pins){
     string text="★ "+(Flag(p,"patient")?(options.Privacy?"환자":Protocol.Str(p,"name"))+" · ":"")+Protocol.Str(p,"label");
     AddRailButton(text,()=>{var row=QuickCurrent(Protocol.Str(p,"kind"),Protocol.Str(p,"id"),Protocol.Str(p,"visit"));if(row!=null)ShowQuickMenu(Protocol.Str(p,"kind"),Protocol.Str(p,"id"),Protocol.Str(p,"visit"),workRail.PointToScreen(new Point(8,workRail.Height)));});
    }
    foreach(var r in due){
     var at=WorkTime(Number(r,"at")).ToLocalTime();
     AddRailButton("확인 알림 "+at.ToString("HH:mm"),()=>OpenDueWork(r));
    }
   }finally{workRail.ResumeLayout();}
  }
  void AddRailButton(string text,Action run){
   var b=new SoftButton{Text=text,Width=DockScale(123),Height=DockScale(29),FitLabel=true,Margin=new Padding(2)};
   Theme.Button(b);b.Click+=(s,e)=>run();workRail.Controls.Add(b);
  }
  async void OpenDueWork(Dictionary<string,object> reminder){
   if(!PatientWorkEnabled||PatientWorkRequest==null)return;
   string key=Protocol.Str(reminder,"key");
   var bed=beds.FirstOrDefault(b=>Protocol.Str(b,"workKey")==key);
   var row=bed??queues.FirstOrDefault(q=>Protocol.Str(q,"workKey")==key);
   var label=options.Privacy||row==null?"환자":Protocol.Str(row,"name");
   if(MessageBox.Show(this,label+" 확인 알림입니다. 확인 처리할까요?","일회성 확인 알림",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
   try{
    await PatientWorkRequest("save",new Dictionary<string,object>{{"op","dismiss"},{"reminderId",Protocol.Str(reminder,"id")}});
    if(row!=null&&QuickCurrent(bed!=null?"bed":"queue",Protocol.Str(row,"id"),Protocol.Str(row,"visitId"))!=null)OpenDetail(bed!=null?"bed":"queue",row);
   }catch(Exception e){WorkFeedback(e.Message);}
  }
  void AddPatientWorkTools(ContextMenuStrip menu){
   var mine=new ToolStripMenuItem("내 담당 환자만 보기");
   menu.Opening+=(s,e)=>{
    mine.Visible=PatientWorkEnabled;mine.Checked=Flag(patientWork,"mine");
    var source=beds.Where(b=>Protocol.Str(b,"visitId").Length>0).Concat(queues.Where(q=>Protocol.Str(q,"status")=="waiting"));
    mine.Text="내 담당 "+source.Count(q=>Flag(q,"workMine"))+"명 / 전체 "+source.Count()+"명";
   };
   mine.Click+=async(s,e)=>{
    if(!PatientWorkEnabled||PatientWorkRequest==null)return;
    try{await PatientWorkRequest("save",new Dictionary<string,object>{{"op","mine"},{"value",!Flag(patientWork,"mine")}});}
    catch(Exception ex){WorkFeedback(ex.Message);}
   };
   menu.Items.Add(mine);
  }
  IEnumerable<string> PatientActions(string kind,Dictionary<string,object> row){
   if(!PatientWorkEnabled)yield break;
   yield return "work-sync";
   if(kind=="bed")yield return "work-pin-bed";
   if(Protocol.Str(row,"workKey").Length==0)yield break;
   yield return "work-pin";yield return "work-track";
   if(options.Privacy)yield break;
   yield return "work-memo";yield return "work-reminder";
   if(Flag(patientWork,"copyAllowed"))yield return "work-copy";
  }
  Dictionary<string,object> WorkTarget(string kind,Dictionary<string,object> row){
   return new Dictionary<string,object>{{"kind",kind},{"id",Protocol.Str(row,"id")},{"visit",Protocol.Str(row,"visitId")},{"key",Protocol.Str(row,"workKey")}};
  }
  async void OpenPatientWork(string kind,Dictionary<string,object> row,string action){
   if(PatientWorkRequest==null||!PatientWorkEnabled)return;
   string actor=QuickAccount;bool masked=options.Privacy;
   var target=WorkTarget(kind,row);
   Func<bool> current=()=>!IsDisposed&&actor==QuickAccount&&masked==options.Privacy&&PatientWorkEnabled;
   Func<string,object[],Task> send=async(op,args)=>{
    var input=new Dictionary<string,object>(target){{"op",op}};
    for(int i=0;i<args.Length;i+=2)input.Add((string)args[i],args[i+1]);
    await PatientWorkRequest("save",input);
   };
   try{
    if(action=="work-pin"||action=="work-track"||action=="work-pin-bed"){
     string flag=action=="work-pin"?"workPinned":action=="work-track"?"workTracked":"workBedPinned";
     await send(action.Substring(5),new object[]{"value",!Flag(row,flag)});return;
    }
    if(action=="work-sync"){var update=await PatientWorkRequest("sync",target);if(current())WorkFeedback(Flag(update,"keptLive187")?"새 응답을 이미 받아 현재 표시를 유지했습니다.":"이 항목을 갱신했습니다.");return;}
    if(masked)return;
    var data=await PatientWorkRequest("read",target);
    if(!current())return;
    if(Flag(data,"conflict")){WorkFeedback("현황이 변경되었습니다. 다시 선택하세요.");return;}
    if(patientWorkDialog!=null)patientWorkDialog.Close();
    using(var dialog=new BrandWindow{UseCompactHeader=true,Text=patientWorkLabels[action],Size=new Size(350,250),StartPosition=FormStartPosition.CenterParent,BackColor=Theme.Background}){
     patientWorkDialog=dialog;patientWorkActor=actor;patientWorkMask=masked;
     var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,AutoScroll=true,Padding=new Padding(10),WrapContents=true};dialog.Controls.Add(panel);
     var heading=new Label{Text=Protocol.Str(row,"name"),Width=300,Height=23,ForeColor=Theme.Ink};panel.Controls.Add(heading);
     var note=new Label{Width=300,Height=35,ForeColor=Theme.Slate};panel.Controls.Add(note);
     Action<string,Func<Task>> button=(text,run)=>{
      var b=new SoftButton{Text=text,Width=text.Length>7?150:91,Height=30,FitLabel=true};
      Theme.Button(b);panel.Controls.Add(b);
      b.Click+=async(s,e)=>{b.Enabled=false;try{if(!current())throw new InvalidOperationException("계정 또는 가림 설정이 변경되었습니다.");await run();}catch(Exception error){if(!dialog.IsDisposed)note.Text=error.Message;}finally{if(!b.IsDisposed)b.Enabled=true;}};
     };
     if(action=="work-memo"){
      var memo=WorkObject(data,"memo");long at=Number(memo,"at");
      note.Text=at>0?Protocol.Str(memo,"by")+" · "+WorkTime(at).ToLocalTime().ToString("yyyy-MM-dd HH:mm"):"방문별 한 줄 업무 메모";
      string legacy=Protocol.Str(data,"legacyNote");
      if(legacy.Length>0)panel.Controls.Add(new Label{Text="기존 방문 메모 · "+legacy,Width=300,Height=25,AutoEllipsis=true});
      var field=new TextBox{Width=300,MaxLength=200,Text=Protocol.Str(memo,"text"),ReadOnly=!Flag(patientWork,"canEdit"),AccessibleName="한 줄 업무 메모"};panel.Controls.Add(field);
      if(!field.ReadOnly)button("저장",async()=>{await send("memo",new object[]{"text",field.Text,"stamp",Number(memo,"stamp")});dialog.Close();});
     }
     if(action=="work-copy"){
      var name=new CheckBox{Text="환자명",Checked=true};var bed=new CheckBox{Text="베드",Checked=kind=="bed"};var therapy=new CheckBox{Text="치료",Checked=true};
      panel.Controls.Add(name);panel.Controls.Add(bed);panel.Controls.Add(therapy);
      button("선택 항목 복사",async()=>{
       var fresh=await PatientWorkRequest("read",target);
       if(!current()||Flag(fresh,"conflict")||!Flag(WorkObject(fresh,"profile"),"copyAllowed"))throw new InvalidOperationException("환자 상태 또는 복사 정책이 변경되었습니다.");
       var r=WorkObject(fresh,"row");
       var treatment=String.Join(" · ",WorkRows(r,"therapies").Select(t=>{long sec=Number(t,"plannedSec");return Protocol.Str(t,"label")+(sec>0&&sec%60==0?" "+(sec/60)+"분":"");}));
       if(treatment.Length==0)treatment=Protocol.Str(r,"plannedTreatmentLabel");
       var text=String.Join(" / ",new[]{name.Checked?Protocol.Str(r,"name"):"",bed.Checked?Protocol.Str(r,"label"):"",therapy.Checked?treatment:""}.Where(x=>x.Length>0));
       if(text.Length==0)throw new InvalidOperationException("복사할 항목을 선택하세요.");
       Clipboard.SetText(text);note.Text="복사했습니다.";
      });
     }
     if(action=="work-reminder"){
      var reminder=WorkObject(data,"reminder");string id=reminder==null?"":Protocol.Str(reminder,"id");
      note.Text=id.Length==0?"내 계정에 한 번 알립니다.":"예약 "+WorkTime(Number(reminder,"at")).ToLocalTime().ToString("MM-dd HH:mm");
      Func<int,Task> schedule=async minutes=>{await send("reminder",new object[]{"minutes",minutes,"reminderId",id});dialog.Close();};
      foreach(int value in new[]{3,5,10}){int minutes=value;button(minutes+"분",()=>schedule(minutes));}
      var custom=new NumericUpDown{Minimum=1,Maximum=1440,Value=5,Width=69,AccessibleName="직접 설정 분"};panel.Controls.Add(custom);
      button("직접 설정",()=>schedule((int)custom.Value));if(id.Length>0)button("예약 취소",()=>schedule(0));
     }
     dialog.ShowDialog(this);
     if(patientWorkDialog==dialog)patientWorkDialog=null;
    }
   }catch(Exception e){if(current())WorkFeedback(e.Message);}
  }
 }

 public sealed partial class MainWindow {
  Dictionary<string,object> livePatientWork=new Dictionary<string,object>();
  readonly HashSet<string> shownPatientReminders=new HashSet<string>();
  void PresentPatientReminders(){
   object raw;
   if(locked||!options.SmallNotifications||!livePatientWork.TryGetValue("due",out raw)||!(raw is System.Collections.IEnumerable))return;
   var current=((System.Collections.IEnumerable)raw).Cast<object>().OfType<Dictionary<string,object>>().Select(row=>Protocol.Str(row,"id")).ToArray();
   shownPatientReminders.IntersectWith(current);
   if(current.Count(id=>shownPatientReminders.Add(id))>0)
    tray.ShowBalloonTip(4000,"환자 확인 알림","간편 업무에서 예약한 확인 알림을 열 수 있습니다.",ToolTipIcon.Info);
  }
  async Task<Dictionary<string,object>> DoPatientWork(string action,Dictionary<string,object> target){
   if(api==null||connection==null||locked)throw new InvalidOperationException("서버 연결을 확인하세요.");
   var active=api;var token=connection.Token;int epoch=generation;
   const string path="/api/signal/dock-work";
   var result=await active.Json(action=="save"?path:path+"?"+String.Join("&",target.Select(p=>Uri.EscapeDataString(p.Key)+"="+Uri.EscapeDataString(Convert.ToString(p.Value)))),action=="save"?target:null,token);
   if(epoch!=generation||locked)throw new InvalidOperationException("연결 계정이 변경되었습니다.");
   if(action=="save"){await SyncTeam(active,epoch,token);return result;}
   if(action!="sync")return result;
   var items=Protocol.Str(target,"kind")=="bed"?liveBeds:liveQueues;
   if(MergePatientRefresh187(target,result,items,liveRevision,liveServerAt,Number(livePatientWork,"serial")))PaintLiveDock();
   else result["keptLive187"]=true;
   return result;
  }
  // Called only for read-only manual refresh, on the UI thread. A full
  // background refresh may already have installed a newer snapshot.
  static bool MergePatientRefresh187(Dictionary<string,object> target,Dictionary<string,object> result,List<Dictionary<string,object>> items,long revision,long serverAt,long workSerial){
   object conflict;
   if(result.TryGetValue("conflict",out conflict)&&Object.Equals(conflict,true))
    throw new InvalidOperationException("환자 또는 베드가 변경되었습니다. 이 항목을 다시 선택하세요.");
   var kind=Protocol.Str(target,"kind");var id=Protocol.Str(target,"id");
   var visit=Protocol.Str(target,"visit");var key=Protocol.Str(target,"key");
   Func<Dictionary<string,object>,bool> same=r=>Protocol.Str(r,"id")==id&&Protocol.Str(r,"visitId")==visit&&Protocol.Str(r,"workKey")==key;
   int i=items.FindIndex(r=>same(r));
   object raw;
   if(i<0||id.Length==0||Protocol.Str(result,"kind")!=kind||Protocol.Str(result,"id")!=id||Protocol.Str(result,"visit")!=visit||Protocol.Str(result,"key")!=key||
      !result.TryGetValue("row",out raw)||!(raw is Dictionary<string,object>)||!same((Dictionary<string,object>)raw))
    throw new InvalidOperationException("대상이 이동하거나 종료되었습니다. 현황을 다시 확인하세요.");
   long responseRevision=Number(result,"revision");
   if(responseRevision<revision||responseRevision==revision&&Number(result,"serverAt")<serverAt||Number(result,"workSerial")<workSerial)return false;
   foreach(var field in (Dictionary<string,object>)raw)items[i][field.Key]=field.Value;
   return true;
  }
 }
}
