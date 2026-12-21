using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class MainWindow {
  BrandWindow finishWindow,staffPopup;
  ListBox finishRows;
  TextBox finishFilter;
  string pinnedVisit;
  string work19ProblemCode="NO_ERROR_CAPTURED";
  DateTime? work19ProblemAt;
  readonly Queue<Dictionary<string,object>> staffPopupQueue=new Queue<Dictionary<string,object>>();
  string FinishText(Dictionary<string,object> bed){
   if(!connected||!LiveFresh)return "연결 지연 · 확인 필요";
   object away;
   if(bed.TryGetValue("away",out away)&&away is Dictionary<string,object>)return "자리 비움 · 복귀 확인";
   object raw;
   if(!bed.TryGetValue("finish",out raw))return "종료 예정 확인 필요";
   var f=raw as Dictionary<string,object>;
   if(f==null)return "종료 예정 확인 필요";
   var kind=Protocol.Str(f,"kind");long at=Number(f,"at");
   if(kind=="estimated"&&at>ServerNow)return "약 "+Math.Ceiling((at-ServerNow)/60000.0)+"분 남음"+(options.SimpleFinishDisplay?"":" · "+DateTimeOffset.FromUnixTimeMilliseconds(at).ToOffset(TimeSpan.FromHours(9)).ToString("HH:mm"));
   if(kind=="estimated")return "예정시간 경과 · 확인 필요";
   if(kind=="planned")return "미시작 · 설정 "+Math.Ceiling(Number(f,"remainingMs")/60000.0)+"분";
   return Protocol.Str(f,"reason");
  }
  string BedFinishCaption(Dictionary<string,object> bed){
   return Protocol.Str(bed,"visitId").Length==0?"":FinishText(bed);
  }
  bool BedFinishNear(Dictionary<string,object> bed,string caption){
   object raw;
   if(!caption.StartsWith("약 ",StringComparison.Ordinal)||!bed.TryGetValue("finish",out raw))return false;
   var finish=raw as Dictionary<string,object>;
   if(finish==null||Protocol.Str(finish,"kind")!="estimated")return false;
   long remaining=Number(finish,"at")-ServerNow;
   return remaining>0&&remaining<=5*60000;
  }
  string BedFinishShort(Dictionary<string,object> bed,string caption){
   if(caption.Length==0)return "";
   object value;
   if(connected&&LiveFresh&&bed.TryGetValue("finish",out value)){
    var finish=value as Dictionary<string,object>;
    if(finish!=null&&Protocol.Str(finish,"kind")=="estimated"&&caption.StartsWith("약 ",StringComparison.Ordinal)){
     long at=Number(finish,"at");
     if(at>ServerNow){
      if(options.SimpleFinishDisplay)return "약 "+Math.Ceiling((at-ServerNow)/60000.0)+"분";
      return DateTimeOffset.FromUnixTimeMilliseconds(at).ToOffset(TimeSpan.FromHours(9)).ToString("HH:mm");
     }
    }
   }
   int split=caption.IndexOf(" · ",StringComparison.Ordinal);
   return split<0?caption:caption.Substring(0,split);
  }
  void ShowFinishWindow(Dictionary<string,object> row,bool pin){
   if(pin&&(row==null||Protocol.Str(row,"visitId").Length==0)){MessageBox.Show("사용 중인 베드 목록에서 환자를 선택하세요.");return;}
   ClearFinishWindow();pinnedVisit=pin?Protocol.Str(row,"visitId"):null;
   finishWindow=new BrandWindow{UseCompactHeader=true,Text=pin?"리포움 · 베드 타이머":"리포움 · 치료 종료 예정",TopMost=pin,StartPosition=FormStartPosition.CenterScreen,Size=pin?new Size(465,145):new Size(625,410),MinimumSize=new Size(390,130),BackColor=Theme.Background,Font=new Font("Malgun Gothic",10)};
   finishRows=new ListBox{Dock=DockStyle.Fill,HorizontalScrollbar=true,BorderStyle=BorderStyle.None};
   finishWindow.Controls.Add(finishRows);
   if(!pin){
    var top=new Panel{Dock=DockStyle.Top,Height=38,Padding=new Padding(8,7,8,0)};
    finishFilter=new TextBox{Dock=DockStyle.Fill,AccessibleName="환자 이름 또는 베드 검색"};top.Controls.Add(finishFilter);finishWindow.Controls.Add(top);
    finishFilter.TextChanged+=(s,e)=>PaintFinishWindow();
   }
   PaintFinishWindow();finishWindow.Show();
  }
  void PaintFinishWindow(){
   if(finishWindow==null||finishWindow.IsDisposed||locked)return;
   string query=finishFilter==null?"":finishFilter.Text.Trim();
   var lines=new List<string>();
   if(!connected||!LiveFresh)lines.Add("연결 확인 필요 · 최신 종료 예정시간을 기다리는 중입니다.");
   else foreach(var b in liveBeds.Where(b=>Protocol.Str(b,"visitId").Length>0&&(pinnedVisit==null||Protocol.Str(b,"visitId")==pinnedVisit))){
    string name=options.Privacy?"환자":Protocol.Str(b,"name"),label=Protocol.Str(b,"label")+" · "+name;
    string search=label+(options.Privacy?"":" "+Protocol.Str(b,"chart"));
    if(query.Length>0&&!query.Split(',', '，').Any(term=>term.Trim().Length>0&&search.IndexOf(term.Trim(),StringComparison.CurrentCultureIgnoreCase)>=0))continue;
    lines.Add(label+" · "+FinishText(b));
    if(pinnedVisit!=null)lines.Add(BedText(b));
   }
   if(lines.Count==0)lines.Add(pinnedVisit==null?"표시할 입실 환자가 없습니다.":"해당 환자가 퇴실했거나 베드 연결이 끝났습니다.");
   if(finishRows.Items.Cast<string>().SequenceEqual(lines))return;
   finishRows.BeginUpdate();try{finishRows.Items.Clear();finishRows.Items.AddRange(lines.ToArray());}finally{finishRows.EndUpdate();}
  }
  void ClearFinishWindow(){
   if(finishWindow!=null&&!finishWindow.IsDisposed)finishWindow.Close();
   finishWindow=null;finishFilter=null;finishRows=null;pinnedVisit=null;
  }
  void CopySupportInfo(){
   string info="RE:FOUM FLOW v1.9.182"+Environment.NewLine+
    "UTC "+(work19ProblemAt??DateTime.UtcNow).ToString("o")+Environment.NewLine+work19ProblemCode+Environment.NewLine+
    "연결 "+(connected?"연결":"미연결")+" · "+(LiveFresh?"최신":"갱신 지연")+Environment.NewLine+
    "설치 "+((StationPackage.Reception||IsStaffInstallation())?"직원용":"통합 앱")+" · "+options.Station;
   try{Clipboard.SetText(info);SetStatus("지원용 정보를 복사했습니다.");}
   catch(Exception){SetStatus("클립보드에 지원 정보를 복사하지 못했습니다.");}
  }
  void ReceiveStaffPopup(string json){
   if(locked||options.Station!="frontdesk")return;
   var row=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
   string id=Protocol.Str(row,"id");if(id.Length==0||staffPopupQueue.Any(m=>Protocol.Str(m,"id")==id)||(staffPopup!=null&&!staffPopup.IsDisposed&&Object.Equals(staffPopup.Tag,id)))return;
   staffPopupQueue.Enqueue(row);ShowStaffPopup();
  }
  void ShowStaffPopup(){
   if(locked||staffPopupQueue.Count==0||staffPopup!=null&&!staffPopup.IsDisposed)return;
   var row=staffPopupQueue.Dequeue();string id=Protocol.Str(row,"id");
   var window=new BrandWindow{UseCompactHeader=true,Text="리포움 · 안내데스크 업무 메시지",Tag=id,Size=new Size(485,245),StartPosition=FormStartPosition.CenterScreen,TopMost=true,BackColor=Theme.Background,Font=new Font("Malgun Gothic",11)};
   staffPopup=window;
   var messageText=options.Privacy?"업무 메시지 도착 · 본문 가림":Protocol.Str(row,"message");
   var senderText=options.Privacy?"직원 메시지":Protocol.Str(row,"sender");
   long timestamp=Number(row,"at");string sentAt=timestamp>0&&timestamp<=253402300799999L?DateTimeOffset.FromUnixTimeMilliseconds(timestamp).ToLocalTime().ToString("HH:mm"):"";
   var header=new Label{Dock=DockStyle.Top,Height=30,Text=senderText+(sentAt.Length>0?" · "+sentAt:""),ForeColor=Theme.Green,Padding=new Padding(10,4,4,0),AutoEllipsis=true};
   window.Height=messageText.Length>140?300:220;
   var content=new TextBox{Dock=DockStyle.Fill,Multiline=true,ReadOnly=true,BorderStyle=BorderStyle.None,BackColor=Theme.WorkspacePaper,ForeColor=Theme.Ink,ScrollBars=ScrollBars.Vertical,Text=messageText};
   var check=new SoftButton{Text="읽음 확인",Dock=DockStyle.Bottom,Height=45};Theme.Button(check,true);
   window.Controls.Add(content);window.Controls.Add(check);window.Controls.Add(header);
   check.Click+=async(s,e)=>{
    if(api==null||connection==null||locked)return;
    check.Enabled=false;
    try{await api.Json("/api/staff/message/read",new {id=id},connection.Token);RefreshStaffNoteUnread();if(!window.IsDisposed)window.Close();}
    catch(Exception){if(!window.IsDisposed){check.Text="저장 확인 필요 · 다시 누르기";check.Enabled=true;}}
   };
   window.FormClosed+=(s,e)=>{staffPopup=null;ShowStaffPopup();};window.Show();
  }
  void ClearStaffPopup(){staffPopupQueue.Clear();if(staffPopup!=null&&!staffPopup.IsDisposed)staffPopup.Close();staffPopup=null;}
 }
}
