using System;using System.Collections.Generic;using System.Drawing;using System.IO;using System.Linq;using System.Threading.Tasks;using System.Windows.Forms;
namespace RefoumReceiver {
 public static class StationPackage {public static bool Reception {get{
#if RECEPTION
 return true;
#else
 return false;
#endif
 }}}
 public sealed partial class MainWindow {
#if RECEPTION
  Task OpenClinicalDock(Dictionary<string,object> row,bool move){Problem(new Exception("호출·현황 전용 패키지입니다."));return Task.FromResult(0);}
#else
  async Task OpenClinicalDock(Dictionary<string,object> selectedRow,bool moveOnly){
   if(StationPackage.Reception){Problem(new Exception("이 패키지는 호출·현황 전용입니다."));return;}if(selectedRow==null||api==null||!connected||!LiveFresh||responding||legacyBoard){Problem(new Exception("최신 베드 현황에서 환자를 선택하세요."));return;}
   int epoch=generation;
   try{var result=await api.Json("/api/state",null,connection.Token);if(epoch!=generation||locked)return;object raw;var snapshot=result.TryGetValue("state",out raw)?raw as Dictionary<string,object>:null;if(snapshot==null)throw new Exception("서버 자료를 읽지 못했습니다.");var beds=DictRows(snapshot["beds"]);string selectedId=Protocol.Str(selectedRow,"id"),visit=Protocol.Str(selectedRow,"visitId");var bed=beds.FirstOrDefault(b=>Protocol.Str(b,"visitId").Length>0&&(Protocol.Str(b,"id")==selectedId||Protocol.Str(b,"id")==Protocol.Str(selectedRow,"bedId"))&&Protocol.Str(b,"visitId")==visit);if(bed==null)throw new Exception("입실 중인 환자의 베드를 선택하세요.");
    string bedId=Protocol.Str(bed,"id"),visitId=Protocol.Str(bed,"visitId");using(var form=new BrandWindow{UseCompactHeader=true,Text=moveOnly?"베드 변경":"처방 변경 · 입력 삭제",Size=new Size(700,600),MinimumSize=new Size(620,500),StartPosition=FormStartPosition.CenterParent,BackColor=Theme.Background,Font=new Font("Malgun Gothic",10)}){
     var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(22,18,22,14),AutoScroll=true,BackColor=Theme.Background};form.Controls.Add(panel);var identity=new Label{Text="환자·차트번호·처방을 확인하세요. 변경 결과는 서버에 저장됩니다.",Size=new Size(620,50),ForeColor=Theme.Green};panel.Controls.Add(identity);var list=new ListBox{Size=new Size(620,180),DisplayMember="Text"};panel.Controls.Add(list);var items=new List<Dictionary<string,object>>();var available=new List<Dictionary<string,object>>();var catalog=new List<Dictionary<string,object>>();var choice=new ComboBox{Width=620,DropDownStyle=ComboBoxStyle.DropDownList};panel.Controls.Add(choice);var reason=new TextBox{Width=620,MaxLength=200};panel.Controls.Add(new Label{Text="변경·삭제·이동 사유",AutoSize=true});panel.Controls.Add(reason);var status=new Label{Size=new Size(620,65),ForeColor=Color.Firebrick};
     Action render=()=>{beds=DictRows(snapshot["beds"]);var current=beds.FirstOrDefault(b=>Protocol.Str(b,"id")==bedId&&Protocol.Str(b,"visitId")==visitId);if(current==null)throw new Exception("환자가 이동하거나 퇴실했습니다. 창을 닫고 다시 선택하세요.");var patient=DictRows(snapshot["patients"]).FirstOrDefault(p=>Protocol.Str(p,"id")==Protocol.Str(current,"patientId"));identity.Text=(options.Privacy?"환자":patient==null?"환자 확인 필요":Protocol.Str(patient,"name")+" · 차트 "+Protocol.Str(patient,"chart"))+" · "+Number(current,"number")+"번 베드";items=DictRows(snapshot["sessions"]).Where(t=>Protocol.Str(t,"visitId")==visitId&&Protocol.Str(t,"status")!="removed").ToList();list.Items.Clear();foreach(var t in items)list.Items.Add(Protocol.Str(t,"label")+" · "+Protocol.Str(t,"status")+" · "+Number(t,"plannedSec")+"초");if(list.Items.Count>0)list.SelectedIndex=0;choice.Items.Clear();available=beds.Where(b=>Protocol.Str(b,"visitId").Length==0&&(!b.ContainsKey("readiness")||Protocol.Str(b,"readiness")=="ready")).ToList();catalog=DictRows(snapshot["therapies"]).Where(t=>t.ContainsKey("active")&&Object.Equals(t["active"],true)).ToList();foreach(var t in moveOnly?available:catalog)choice.Items.Add(moveOnly?Number(t,"number")+"번 · "+Protocol.Str(t,"label"):Protocol.Str(t,"name"));if(choice.Items.Count>0)choice.SelectedIndex=0;};
     bool sending=false,refreshRequired=false;
     var refreshButton=new SoftButton{Text="최신 상태 불러오기",Width=300};
     Theme.Button(refreshButton);
     panel.Controls.Add(refreshButton);
     refreshButton.Click+=async(sender,args)=>{
      if(sending||locked||epoch!=generation)return;
      sending=true;panel.Enabled=false;
      try{
       var fresh=await api.Json("/api/state",null,connection.Token);
       if(epoch!=generation||locked)return;
       var prior=snapshot;
       snapshot=fresh["state"] as Dictionary<string,object>;
       if(snapshot==null)throw new InvalidOperationException("최신 자료를 확인할 수 없습니다.");
       render();
       list.ClearSelected();
       choice.SelectedIndex=-1;
       refreshRequired=false;
       status.Text=ExplainVisitChanges(prior,snapshot,visitId)+" 대상을 다시 선택하세요.";
      }catch(Exception error){refreshRequired=true;status.Text=error.Message;}
      finally{sending=false;if(!form.IsDisposed)panel.Enabled=true;}
     };
     Func<Dictionary<string,object>,Task> save=async command=>{if(sending)return;if(refreshRequired){status.Text="최신 상태를 불러온 뒤 다시 확인하세요.";return;}try{if(epoch!=generation||locked||!connected||!LiveFresh)throw new Exception("연결 또는 계정 상태가 변경되었습니다. 다시 조회하세요.");if(Protocol.Str(command,"type")!="ADD_SESSION"&&String.IsNullOrWhiteSpace(reason.Text))throw new Exception("사유를 입력하세요.");if(MessageBox.Show(form,"선택한 환자와 변경 내용을 확인했습니까?\n"+reason.Text,"저장 확인",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;if(epoch!=generation||locked||!connected||!LiveFresh)return;sending=true;panel.Enabled=false;command["visitId"]=visitId;command["patientId"]=Protocol.Str(bed,"patientId");command["reason"]=reason.Text.Trim();command["expectedRevision"]=snapshot["revision"];await api.Json("/api/command",new Dictionary<string,object>{{"revision",snapshot["revision"]},{"command",command},{"requestId",Guid.NewGuid().ToString()}},connection.Token);if(epoch!=generation)return;var fresh=await api.Json("/api/state",null,connection.Token);snapshot=fresh["state"] as Dictionary<string,object>;liveRevision=-1;if(moveOnly){sending=false;form.Close();return;}render();status.Text="저장 완료 · 다른 PC에도 같은 기록을 사용합니다.";}catch(Exception ex){if(sending)refreshRequired=true;status.Text=ex.Message+"\n최신 상태 불러오기로 현재 저장 결과를 확인하세요.";}finally{sending=false;if(!form.IsDisposed)panel.Enabled=true;}};
     foreach(string action in moveOnly?new[]{"베드 이동"}:new[]{"선택 치료 추가","시간 수정","Free 변경","처방 삭제"}){string op=action;var button=new SoftButton{Text=action,Width=300,Height=44,FitLabel=true,Margin=new Padding(2,3,2,3)};Theme.Button(button,action=="베드 이동"||action=="선택 치료 추가");panel.Controls.Add(button);button.Click+=async(sender,args)=>{try{if(op=="베드 이동"){if(choice.SelectedIndex<0)throw new Exception("사용 가능한 빈 베드가 없습니다.");await save(new Dictionary<string,object>{{"type","TRANSFER_VISIT"},{"bedId",bedId},{"toBedId",Protocol.Str(available[choice.SelectedIndex],"id")}});return;}if(op=="선택 치료 추가"){if(choice.SelectedIndex<0)throw new Exception("치료를 선택하세요.");await save(new Dictionary<string,object>{{"type","ADD_SESSION"},{"bedId",bedId},{"therapyId",Protocol.Str(catalog[choice.SelectedIndex],"id")}});return;}if(list.SelectedIndex<0)throw new Exception("치료를 선택하세요.");var t=items[list.SelectedIndex];var command=new Dictionary<string,object>{{"sessionId",Protocol.Str(t,"id")}};if(op=="처방 삭제"){string prior=Protocol.Str(t,"status");if(prior!="ready"&&prior!="running"&&prior!="paused"&&prior!="stopped")throw new Exception("미시행·진행 중·일시정지·중도 종료 항목을 선택하세요.");if(prior!="ready"&&MessageBox.Show(form,"환자와 실제 장비 상태를 확인했습니까? 삭제하면 앱 타이머와 미확인 알림을 정리합니다.","잘못 시작한 치료 삭제",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;command["type"]="REMOVE_SESSION";command["expectedStatus"]=prior;command["confirmed"]=true;}else if(op=="Free 변경"){command["type"]="SET_SESSION_FREE";command["isFree"]=!Object.Equals(t.ContainsKey("isFree")?t["isFree"]:false,true);}else{if(Protocol.Str(t,"status")!="ready"||Protocol.Str(t,"trackingMode")=="check")throw new Exception("미시작 타이머 치료만 시간을 수정할 수 있습니다.");var value=AskText(form,"처방 시간 수정","미시작 타이머의 설정 시간(분). 시행 중·세부값 치료는 기존 안전 제한을 적용합니다.","10",6);double minutes;if(value==null)return;if(!Double.TryParse(value,out minutes)||minutes<=0||minutes>240)throw new Exception("0~240분 범위를 확인하세요.");command["type"]="SET_TIME";command["seconds"]=(int)Math.Round(minutes*60);}await save(command);}catch(Exception ex){status.Text=ex.Message;}};}
     panel.Controls.Add(new Label{Text="진행 중·일시정지·중도 종료 항목도 사유를 남겨 삭제합니다. 원래 시간과 변경 이력을 보존합니다.",Size=new Size(620,46)});panel.Controls.Add(status);form.FormClosing+=(sender,args)=>{if(sending)args.Cancel=true;};render();form.ShowDialog(liveDock);
    }
   }catch(Exception ex){Problem(ex);}
  }
#endif
 }
}
