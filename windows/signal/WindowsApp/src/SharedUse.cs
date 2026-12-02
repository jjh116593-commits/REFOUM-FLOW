using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RefoumReceiver {
 public static class ChatProfileDialog {
  public static string Display(Dictionary<string,object> row) {
   string id=Protocol.Str(row,"sender"), nickname=Protocol.Str(row,"nickname");
   return String.IsNullOrWhiteSpace(nickname)||nickname==id?id:nickname+" ("+id+")";
  }

  public static async Task Edit(Form owner, ReceiverApi api, CancellationToken token) {
   try {
    var profile=await api.Json("/api/me",null,token);
    if(token.IsCancellationRequested||owner.IsDisposed)return;
    using(var window=new BrandWindow {UseCompactHeader=true,
     Text="내 채팅 닉네임",ClientSize=new Size(450,230),StartPosition=FormStartPosition.CenterParent,
     FormBorderStyle=FormBorderStyle.FixedDialog,BackColor=Theme.Background,Font=new Font("Malgun Gothic",10)
    }) {
     var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(14)};
     window.Controls.Add(panel);
     panel.Controls.Add(new Label{Text="아이디: "+Protocol.Str(profile,"username"),Size=new Size(410,27)});
     var input=new TextBox{Width=410,MaxLength=48,Text=Protocol.Str(profile,"nickname"),AccessibleName="닉네임"};
     panel.Controls.Add(input);
     panel.Controls.Add(new Label{Text="최대 24자 · 비우면 이후 채팅에 아이디만 표시됩니다.",Size=new Size(410,38)});
     var status=new Label{Size=new Size(410,46),ForeColor=Color.Firebrick};
     var save=new SoftButton{Text="닉네임 저장",Width=165};
     Theme.Button(save,true);
     panel.Controls.Add(save);
     panel.Controls.Add(status);
     window.AcceptButton=save;
     bool saving=false;
     window.FormClosing+=(s,e)=>{if(saving)e.Cancel=true;};
     save.Click+=async(s,e)=>{
      if(saving||token.IsCancellationRequested)return;
      saving=true;save.Enabled=false;input.ReadOnly=true;
      try {
       await api.Json("/api/profile/nickname",new {nickname=input.Text.Trim()},token);
       saving=false;window.DialogResult=DialogResult.OK;window.Close();
      } catch(Exception error) { status.Text=error.Message; }
      finally {saving=false;if(!window.IsDisposed){save.Enabled=true;input.ReadOnly=false;}}
     };
     window.ShowDialog(owner);
    }
   } catch(Exception error) {
    if(!owner.IsDisposed&&!token.IsCancellationRequested)MessageBox.Show(owner,error.Message,"닉네임 설정");
   }
  }
 }

 public sealed partial class LiveDock {
  SoftButton taskCalls, taskQueue;
  Control BuildTaskStrip() {
   var strip=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=3,RowCount=1};
   for(int i=0;i<3;i++)strip.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100f/3));
   taskCalls=new SoftButton{Text="미확인 호출",Dock=DockStyle.Fill,FitLabel=true};
   taskQueue=new SoftButton{Text="배정 대기",Dock=DockStyle.Fill,FitLabel=true};
   var record=new SoftButton{Text="전송 확인 ↗",Dock=DockStyle.Fill,FitLabel=true};
   foreach(var button in new[]{taskCalls,taskQueue,record}){Theme.Button(button);button.Margin=new Padding(3);strip.Controls.Add(button);}
   taskCalls.Click+=(s,e)=>{if(ActionRequested!=null)ActionRequested("incoming-list",null);};
   taskQueue.Click+=(s,e)=>{if(HasFocusView){SetFocus("queue");waitingSummary.Focus();}else{SetFullView(0);rows.Focus();}};
   record.Click+=(s,e)=>{if(ActionRequested!=null)ActionRequested("record-review",null);};
   record.Visible=!StationPackage.Reception;
   return strip;
  }

  public void SetTaskCounts(int calls,int waiting) {
   taskCalls.Text="미확인 호출 "+calls;
   taskQueue.Text="배정 대기 "+waiting;
  }
 }

 public sealed partial class MainWindow {
  static bool IsIncomingCall(Notice n) {return !n.Treatment&&!n.SystemNotice&&!n.ResponseOnly&&!n.Demo;}

  Notice[] lastDismissedCalls;
  string lastDismissedScope;
  long undoDismissUntil;
  bool undoDismissBusy;

  bool CanUndoDismiss {
   get {return lastDismissedCalls!=null&&!locked&&!responding&&!undoDismissBusy&&api!=null&&
    DismissScope==lastDismissedScope&&DismissNow<undoDismissUntil;}
  }

  void ClearDismissUndo() {
   lastDismissedCalls=null;
   lastDismissedScope=null;
   undoDismissUntil=0;
   if(alertList!=null&&!alertList.IsDisposed)alertList.SetUndoAvailable(false);
  }

  void UpdateDismissUndo() {
   if(lastDismissedCalls==null)return;
   if(DismissNow>=undoDismissUntil||DismissScope!=lastDismissedScope)ClearDismissUndo();
   else if(alertList!=null&&!alertList.IsDisposed)alertList.SetUndoAvailable(CanUndoDismiss);
  }

  async Task UndoIncomingDismiss() {
   if(!CanUndoDismiss)return;
   var batch=lastDismissedCalls;
   var scope=lastDismissedScope;
   var client=api;
   var token=connection.Token;
   int epoch=generation;
   undoDismissBusy=true;
   UpdateDismissUndo();
   try {
    var latest=await client.Json("/api/signal/sync?station="+Uri.EscapeDataString(options.Station),null,token);
    if(epoch!=generation||locked||responding||DismissScope!=scope||lastDismissedCalls!=batch||DismissNow>=undoDismissUntil)return;
    object events;
    if(!latest.TryGetValue("events",out events))throw new InvalidOperationException("미확인 호출 상태를 확인할 수 없습니다.");
    var outstanding=new HashSet<string>(StringComparer.Ordinal);
    foreach(var entry in DictRows(events)){
     var type=Protocol.Str(entry,"type");
     object raw;
     if((type!="queue-call"&&type!="desk-call")||!entry.TryGetValue("data",out raw))continue;
     var row=raw as Dictionary<string,object>;
     if(row==null)continue;
     object info;
     if(row.TryGetValue("responseOnly",out info)&&Object.Equals(info,true))continue;
     outstanding.Add(Protocol.Str(row,"id"));
    }
    int restored=0;
    LoadDismissals();
    foreach(var notice in batch) {
     if(pending.Count>=200)break;
     if(!outstanding.Contains(notice.Id)||pending.Any(n=>n.Id==notice.Id))continue;
     Dictionary<string,object> change;
     if(teamChanges.TryGetValue(notice.Id,out change)&&Protocol.Str(change,"closed").Length>0)continue;
     ApplyClinical(notice);
     if(notice.CancelledIn(liveCalls,liveQueues))continue;
     var key=DismissalLedger.Key(scope,notice.Id);
     localDismissals.Items.Remove(key);
     temporaryDismissals.Remove(key);
     // Keep the original request identifiers and do not replay call audio or write a server receipt.
     if(options.Privacy)notice.Text="호출 안내가 도착했습니다. 현황판에서 확인하세요.";
     pending.Add(notice);
     restored++;
    }
    ClearDismissUndo();
    if(restored>0){SaveDismissals();SafePresent();}
    SetStatus(restored>0?"호출 "+restored+"건을 이 PC에서 되돌렸습니다.":"아직 처리할 수 있는 호출이 없습니다.");
    if(alertList!=null&&!alertList.IsDisposed)alertList.SetUndoMessage(restored>0?"되돌림 "+restored+"건":"되돌릴 미확인 호출 없음");
   } catch(Exception error) {
    if(epoch==generation&&!locked&&alertList!=null&&!alertList.IsDisposed)alertList.SetUndoMessage("서버 확인 실패 · 잠시 후 다시 시도");
    Program.Record("CALL_DISMISS_UNDO_FAILED",error);
   } finally {
    undoDismissBusy=false;
    UpdateDismissUndo();
   }
  }

  void DismissIncomingCalls(IWin32Window owner) {
   if(locked||responding||undoDismissBusy)return;
   int epoch=generation;
   string scope=DismissScope;
   var calls=pending.Where(IsIncomingCall).ToArray();
   if(calls.Length==0){MessageBox.Show(owner,"끄려는 미확인 호출이 없습니다.");return;}
   if(MessageBox.Show(owner,"미확인 호출 "+calls.Length+"건을 이 PC에서 숨기고 소리를 끌까요?\n다른 PC의 확인 상태와 치료 종료 알림은 유지됩니다.",
      "호출 모두 끄기",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;
   if(locked||responding||epoch!=generation||scope!=DismissScope)return;
   calls=calls.Where(n=>pending.Contains(n)).ToArray();
   if(calls.Length==0)return;
   lastDismissedCalls=calls;
   lastDismissedScope=scope;
   undoDismissUntil=DismissNow+30000;
   DismissLocally(calls,false);
   if(pending.Count>0)SafePresent();
   PaintLiveDock();
  }

  void BuildDeviceOverview(FlowLayoutPanel root) {
   Theme.Heading(root,"이 PC의 업무 설정","저장된 주소, 현재 플로우 화면, 시그널 수신 구역을 함께 확인합니다.");
   var summary=new Label{Size=new Size(620,82),AutoEllipsis=true};
   var check=new SoftButton{Text="PC 설정 · 연결 확인",Width=220};
   var nickname=new SoftButton{Text="내 채팅 닉네임",Width=180};
   var bar=new FlowLayoutPanel{Width=620,Height=53,WrapContents=false};
   Theme.Button(check,true);
   Theme.Button(nickname);
   bar.Controls.Add(check);
   bar.Controls.Add(nickname);
   root.Controls.Add(summary);
   root.Controls.Add(bar);
   Func<string,string,string> describe=(view,result)=>
     "서버: "+(String.IsNullOrWhiteSpace(options.Server)?"미설정":options.Server)
      +"\n화면: "+view+"  ·  수신: "+StationName(options.Station)+"\n"+result;
   Action paint=()=>summary.Text=describe("확인 버튼으로 조회",api==null?"직원 로그인 필요":connected?"호출 수신 연결":"수신 연결 확인 필요");
   VisibleChanged+=(s,e)=>{if(Visible)paint();};
   check.Click+=async(s,e)=>{
    if(locked)return;
    var client=api;
    int epoch=generation;
    check.Enabled=false;
    try {
     string view=unified==null?"플로우 창 닫힘":await unified.CurrentWorkView();
     if(epoch!=generation||locked)return;
     if(client==null){summary.Text=describe(view,"직원 로그인 필요");return;}
     await client.Verify(connection.Token);
     if(epoch==generation&&!locked)summary.Text=describe(view,connected?"서버·직원 권한 확인 · 수신 연결됨":"서버·직원 권한 확인 · 수신 연결 확인 필요");
    }catch(Exception error){if(epoch==generation&&!locked)summary.Text=describe("확인 필요",error.Message);}
    finally{check.Enabled=true;}
   };
   nickname.Click+=async(s,e)=>{if(!locked&&api!=null)await ChatProfileDialog.Edit(this,api,connection.Token);else if(!locked)MessageBox.Show(this,"직원 계정으로 로그인하세요.");};
   paint();
  }

  static string ExplainVisitChanges(Dictionary<string,object> prior,Dictionary<string,object> next,string visitId) {
   var before=DictRows(prior["sessions"]).Where(x=>Protocol.Str(x,"visitId")==visitId&&Protocol.Str(x,"status")!="removed").ToList();
   var after=DictRows(next["sessions"]).Where(x=>Protocol.Str(x,"visitId")==visitId&&Protocol.Str(x,"status")!="removed").ToList();
   Func<Dictionary<string,object>,string> id=x=>Protocol.Str(x,"id");
   var oldIds=new HashSet<string>(before.Select(id));var newIds=new HashSet<string>(after.Select(id));
   int added=newIds.Except(oldIds).Count(), removed=oldIds.Except(newIds).Count();
   var updated=new List<string>();
   foreach(var item in after.Where(x=>oldIds.Contains(id(x)))) {
    var old=before.First(x=>id(x)==id(item));
    if(new[]{"status","plannedSec","trackingMode","isFree","therapyId"}.Any(key=>Value(old,key)!=Value(item,key)))updated.Add(Protocol.Str(item,"label"));
   }
   if(added+removed+updated.Count==0)return "최신 상태를 확인했습니다.";
   var names=updated.Where(x=>x.Length>0).Distinct().Take(3).ToArray();
   return "치료 추가 "+added+" · 제외 "+removed+" · 변경 "+updated.Count+
    (names.Length==0?".":" ("+String.Join(", ",names)+").");
  }

  static string Value(Dictionary<string,object> row,string key) {
   object value;return row.TryGetValue(key,out value)?Convert.ToString(value):"";
  }

  static string ExplainQueueChanges(List<Dictionary<string,object>> before,List<Dictionary<string,object>> after,List<Dictionary<string,object>> oldCatalog,List<Dictionary<string,object>> catalog) {
   Func<Dictionary<string,object>,string> id=x=>Protocol.Str(x,"id");
   var previous=new HashSet<string>(before.Select(id));var current=new HashSet<string>(after.Select(id));
   var fields=new List<string>();
   int added=current.Except(previous).Count(),removed=previous.Except(current).Count();
   if(added>0||removed>0)fields.Add("대기 추가 "+added+" · 제외 "+removed);
   if(!new HashSet<string>(oldCatalog.Select(id)).SetEquals(catalog.Select(id)))fields.Add("선택 가능 치료 변경");
   return (fields.Count==0?"최신 상태를 불러왔습니다.":String.Join(" / ",fields)+".")+" 환자와 치료를 다시 선택하세요.";
  }
 }

 public sealed partial class UnifiedWindow {
  public async Task<string> CurrentWorkView() {
   if(web==null||web.CoreWebView2==null)return "플로우 창 닫힘";
   var value=await web.CoreWebView2.ExecuteScriptAsync(
     "location.pathname.startsWith('/radiology')?'방사선실':location.pathname.startsWith('/reception')?'안내데스크':document.body.classList.contains('frontdesk-mode')?'안내데스크':new URLSearchParams(location.search).get('view')==='manual'?'도수치료실':'치료실'");
   return new System.Web.Script.Serialization.JavaScriptSerializer().Deserialize<string>(value)??"확인 필요";
  }
 }
}
