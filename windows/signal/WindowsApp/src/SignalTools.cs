using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
namespace RefoumReceiver {
 public static class NoticeStyle {
  public static string Kind(Notice n,Options o){return n.SystemNotice?"연결":n.Treatment?(Protocol.ManualTherapy(n.Therapy,o.ManualKeywords)?"도수 종료":"일반 종료"):n.ResponseOnly?"호출 응답":"환자 호출";}
  public static string Title(Notice n,Options o){return n.SystemNotice?"연결을 확인해 주세요":Kind(n,o)+" 안내";}
  public static Color Color(Notice n,Options o){return n.SystemNotice?System.Drawing.Color.Firebrick:n.Treatment?(Protocol.ManualTherapy(n.Therapy,o.ManualKeywords)?System.Drawing.Color.FromArgb(163,109,50):System.Drawing.Color.FromArgb(58,107,143)):Theme.Green;}
  public static string Sender(Notice n,Options o){
   switch(n.SourceStation){
    case "frontdesk":return "안내데스크";
    case "therapy":return "물리치료실";
    case "manual":return "도수치료실";
    case "radiology":return "방사선실";
    default:return Title(n,o);
   }
  }
  public static string Time(Notice n){try{return DateTimeOffset.FromUnixTimeMilliseconds(n.At).LocalDateTime.ToString("MM/dd HH:mm");}catch{return "시간 확인 필요";}}
  public static string Status(string status){return status=="waiting_ready"?"준비되면 알려주세요":status=="hold"?"잠시 대기":status=="ready"?"입실 가능":status=="acknowledged"?"확인":"변경 없음";}
 }
 public sealed class AlertList : BrandWindow {
  readonly ListView rows=new ListView();readonly ComboBox filter=new ComboBox();readonly Label count=new Label();List<Notice> source=new List<Notice>();Options options;public event Action<string> OpenNotice;public event Action DismissCalls, UndoDismiss;
  readonly SoftButton undoDismiss=new SoftButton{Text="되돌리기",Width=150,Enabled=false};
  public AlertList(){UseCompactHeader=true;Text="리포움 시그널 · 알림 목록";TopMost=true;Size=new Size(840,540);MinimumSize=new Size(660,400);StartPosition=FormStartPosition.CenterScreen;BackColor=Theme.Background;Font=new Font("Malgun Gothic",10);AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
   var root=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3,Padding=new Padding(24)};root.RowStyles.Add(new RowStyle(SizeType.Absolute,54));root.RowStyles.Add(new RowStyle(SizeType.Percent,100));root.RowStyles.Add(new RowStyle(SizeType.Absolute,64));Controls.Add(root);
   var header=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};filter.DropDownStyle=ComboBoxStyle.DropDownList;filter.Width=190;filter.Items.AddRange(new object[]{"전체 알림","환자 호출","일반 종료","도수 종료","호출 응답"});filter.SelectedIndex=0;header.Controls.Add(filter);count.Size=new Size(440,38);count.Padding=new Padding(12,4,0,0);header.Controls.Add(count);root.Controls.Add(header);
   rows.Dock=DockStyle.Fill;rows.View=View.Details;rows.FullRowSelect=true;rows.MultiSelect=false;rows.HideSelection=false;rows.BorderStyle=BorderStyle.None;rows.BackColor=System.Drawing.Color.FromArgb(242,246,246);rows.Columns.Add("유형",100);rows.Columns.Add("수신 시간",115);rows.Columns.Add("안내 내용",480);root.Controls.Add(rows);
   var footer=new FlowLayoutPanel{Dock=DockStyle.Fill};var open=new SoftButton{Text="선택한 알림 열기",Width=168};Theme.Button(open,true);footer.Controls.Add(open);var closeCalls=new SoftButton{Text="호출 모두 끄기 · 이 PC",Width=204};
   Theme.Button(closeCalls);
   footer.Controls.Add(closeCalls);
   Theme.Button(undoDismiss);
   footer.Controls.Add(undoDismiss);
   undoDismiss.Click+=(s,e)=>{if(UndoDismiss!=null)UndoDismiss();};
   closeCalls.Click+=(s,e)=>{if(DismissCalls!=null)DismissCalls();};root.Controls.Add(footer);open.Click+=(s,e)=>OpenSelected();rows.DoubleClick+=(s,e)=>OpenSelected();filter.SelectedIndexChanged+=(s,e)=>Render();
   FormClosing+=(s,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;Hide();}};
  }
  public void SetUndoAvailable(bool enabled){undoDismiss.Enabled=enabled;}
  public void SetUndoMessage(string text){count.Text=text;}
  void OpenSelected(){if(rows.SelectedItems.Count>0&&OpenNotice!=null)OpenNotice(Convert.ToString(rows.SelectedItems[0].Tag));}
  public void SetItems(IEnumerable<Notice> items,Options value){source=items.ToList();options=value;Render();}
  public void ClearItems(){source.Clear();rows.Items.Clear();count.Text="미확인 0건";}
  void Render(){if(options==null)return;string selected=rows.SelectedItems.Count>0?Convert.ToString(rows.SelectedItems[0].Tag):"";string category=Convert.ToString(filter.SelectedItem);rows.BeginUpdate();rows.Items.Clear();foreach(var n in source.OrderByDescending(x=>x.At)){string kind=NoticeStyle.Kind(n,options);if(filter.SelectedIndex>0&&category!=kind)continue;var row=new ListViewItem(new[]{kind,NoticeStyle.Time(n),n.Text}){Tag=n.Id,ForeColor=NoticeStyle.Color(n,options)};rows.Items.Add(row);if(n.Id==selected)row.Selected=true;}rows.EndUpdate();count.Text="미확인 "+source.Count+"건  ·  현재 표시 "+rows.Items.Count+"건";}
 }
 // Explicit allow-list: no account, password, cookie, server URL, device ID or patient records.
 public sealed class PortableSettings {
  public string Format="REFOUM-SIGNAL-SETTINGS";public int Version=1;public string CallPreset="call",PatientTarget="",PatientTemplate="";public int TonePercent=55,SpeechPercent=100;public CallPhrase PatientPrimary;public List<CallPhrase> PatientPhrases;
  public bool Sound,Voice,Privacy,TreatmentEnabled,EndSound,EndVoice,EndRepeat;
  public int Volume,EndVolume,ManualVolume,Width;public string Position,ManualKeywords;
  public Dictionary<string,List<QuickCall>> Profiles=new Dictionary<string,List<QuickCall>>();
  public List<QuickCall> QuickCalls=new List<QuickCall>();public List<PortableSound> Sounds=new List<PortableSound>();
 }
 public sealed class PortableSound {public string Kind,Name,Data;}
 public static class SettingsTransfer {
  public const int Limit=45*1024*1024;
  static JavaScriptSerializer Serializer(){return new JavaScriptSerializer{MaxJsonLength=Limit,RecursionLimit=32};}
  public static PortableSettings Export(Options o){var d=new PortableSettings{CallPreset=o.CallPreset,TonePercent=o.TonePercent,SpeechPercent=o.SpeechPercent,PatientPrimary=o.PatientPrimary,PatientPhrases=o.PatientPhrases,PatientTarget=o.PatientTarget,PatientTemplate=o.PatientTemplate,Profiles=o.Profiles??new Dictionary<string,List<QuickCall>>(),Sound=o.Sound,Voice=o.Voice,Privacy=o.Privacy,TreatmentEnabled=o.TreatmentEnabled,EndSound=o.EndSound,EndVoice=o.EndVoice,EndRepeat=o.EndRepeat,Volume=o.Volume,EndVolume=o.EndVolume,ManualVolume=o.ManualVolume<0?o.EndVolume:o.ManualVolume,Width=o.Width,Position=o.Position,ManualKeywords=o.ManualKeywords,QuickCalls=o.QuickCalls??new List<QuickCall>()};string[] kinds={"call","general","manual"},files={o.CallFile,o.GeneralFile,o.ManualFile},names={o.CallFileName,o.GeneralFileName,o.ManualFileName};for(int i=0;i<3;i++)if(!String.IsNullOrEmpty(files[i]))d.Sounds.Add(new PortableSound{Kind=kinds[i],Name=names[i],Data=Convert.ToBase64String(CustomSound.Read(files[i]))});return d;}
  public static void Write(string path,PortableSettings d){Validate(d);string text=Serializer().Serialize(d);if(Encoding.UTF8.GetByteCount(text)>Limit)throw new ArgumentException("설정 파일이 너무 큽니다.");string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{File.WriteAllText(tmp,text,Encoding.UTF8);if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);}finally{if(File.Exists(tmp))File.Delete(tmp);}}
  public static PortableSettings Read(string path){if(new FileInfo(path).Length>Limit)throw new ArgumentException("45MB 이하 설정 파일만 가져올 수 있습니다.");var d=Serializer().Deserialize<PortableSettings>(File.ReadAllText(path,Encoding.UTF8));Validate(d);return d;}
  public static void Validate(PortableSettings d){if(d==null||d.Format!="REFOUM-SIGNAL-SETTINGS"||d.Version!=1)throw new ArgumentException("지원하는 시그널 설정 파일이 아닙니다.");if(new[]{d.Volume,d.EndVolume,d.ManualVolume}.Any(x=>x<0||x>100)||(d.Width<500||d.Width>1600)||(d.Position!="center"&&d.Position!="right")||(d.ManualKeywords??"").Length>500)throw new ArgumentException("설정 값의 범위를 확인하세요.");if(d.QuickCalls==null||d.QuickCalls.Count>4||d.Sounds==null||d.Sounds.Count>3)throw new ArgumentException("설정 항목 수 오류");if(!new[]{"call","call-soft","call-ding"}.Contains(d.CallPreset)||d.TonePercent<0||d.TonePercent>100||d.SpeechPercent<0||d.SpeechPercent>100)throw new ArgumentException("호출음 설정 범위 오류");if(d.PatientPhrases!=null){if(d.PatientPhrases.Count>12)throw new ArgumentException("문구 수 오류");foreach(var phrase in d.PatientPhrases)QuickCall.Validate(new QuickCall{Enabled=true,Label="문구",Template=phrase.Template,Target=String.IsNullOrEmpty(phrase.Target)?"therapy":phrase.Target});}foreach(var q in d.QuickCalls){if(q==null||(q.Label??"").Length>14||(q.Template??"").Length>120)throw new ArgumentException("응답 버튼 내용 오류");QuickCall.Validate(q);}if(d.Profiles==null)d.Profiles=new Dictionary<string,List<QuickCall>>();if(d.Profiles.Count>3)throw new ArgumentException("업무 구성 수 오류");foreach(var pair in d.Profiles){if(!new[]{"안내데스크","물리치료실","도수치료실"}.Contains(pair.Key)||pair.Value==null||pair.Value.Count>4)throw new ArgumentException("업무 구성 오류");foreach(var q in pair.Value)QuickCall.Validate(q);}var kinds=new HashSet<string>();foreach(var a in d.Sounds){if(a==null||!new[]{"call","general","manual"}.Contains(a.Kind)||!kinds.Add(a.Kind)||(a.Name??"").Length>255||String.IsNullOrEmpty(a.Data)||a.Data.Length>14*1024*1024)throw new ArgumentException("음원 항목 오류");int offset,length;CustomSound.Validate(Convert.FromBase64String(a.Data),out offset,out length);}}
  public static Dictionary<string,string> ImportSounds(PortableSettings d){var result=new Dictionary<string,string>();foreach(var a in d.Sounds){string tmp=Path.Combine(Path.GetTempPath(),"refoum-"+Guid.NewGuid().ToString("N")+".wav");try{File.WriteAllBytes(tmp,Convert.FromBase64String(a.Data));result[a.Kind]=CustomSound.Import(tmp);}finally{if(File.Exists(tmp))File.Delete(tmp);}}return result;}
 }
 public sealed partial class MainWindow {
  AlertList alertList;
  void RefreshAlertList(){if(alertList!=null&&!alertList.IsDisposed&&!locked){alertList.SetItems(pending,options);alertList.SetUndoAvailable(CanUndoDismiss);}}
  void OpenAlertList(){if(locked)return;if(alertList==null||alertList.IsDisposed){alertList=new AlertList();alertList.DismissCalls+=()=>DismissIncomingCalls(alertList);alertList.UndoDismiss+=async()=>await UndoIncomingDismiss();alertList.OpenNotice+=id=>{if(responding)return;int index=pending.FindIndex(n=>n.Id==id);if(index>=0){selected=index;alertList.Hide();SafePresent();}};}RefreshAlertList();if(!alertList.Visible)alertList.Show(popup);alertList.WindowState=FormWindowState.Normal;alertList.Activate();}
  void BuildTransfer(FlowLayoutPanel root){Theme.Heading(root,"다른 PC에 같은 설정 적용","저장된 음원·음량·응답 버튼·화면 설정을 파일로 옮깁니다. 로그인 정보와 서버 주소는 제외됩니다.");var row=new FlowLayoutPanel{Width=650,Height=68};var export=new SoftButton{Text="설정 내보내기",Width=240};var import=new SoftButton{Text="설정 가져오기",Width=240};Theme.Button(export);Theme.Button(import);row.Controls.Add(export);row.Controls.Add(import);root.Controls.Add(row);
   export.Click+=(s,e)=>{try{using(var picker=new SaveFileDialog{Title="저장된 설정 내보내기",Filter="시그널 설정 (*.json)|*.json",FileName="REFOUM-Signal-settings.json",OverwritePrompt=true}){if(picker.ShowDialog(this)!=DialogResult.OK)return;SettingsTransfer.Write(picker.FileName,SettingsTransfer.Export(options));SetStatus("설정과 음원을 내보냈습니다.");}}catch(Exception ex){Problem(ex);}};
   import.Click+=(s,e)=>{try{if(responding)throw new Exception("진행 중인 응답을 마친 후 가져오세요.");using(var picker=new OpenFileDialog{Title="시그널 설정 가져오기",Filter="시그널 설정 (*.json)|*.json",CheckFileExists=true}){if(picker.ShowDialog(this)!=DialogResult.OK)return;var d=SettingsTransfer.Read(picker.FileName);if(MessageBox.Show(this,"이 PC의 음원·음량·응답 버튼·화면 설정을 가져온 설정으로 바꿀까요?\n사용 버튼 "+d.QuickCalls.Count(q=>q.Enabled)+"개 / 사용자 음원 "+d.Sounds.Count+"개\n로그인·서버 주소·수신 구역은 유지됩니다.","설정 가져오기",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;
     SettingsTransfer.Write(Path.Combine(Storage.Dir,"settings-before-import-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+"-"+Guid.NewGuid().ToString("N")+".json"),SettingsTransfer.Export(options));var files=SettingsTransfer.ImportSounds(d);foreach(string kind in new[]{"call","general","manual"}){string file;var a=d.Sounds.FirstOrDefault(x=>x.Kind==kind);ChooseSound(kind,files.TryGetValue(kind,out file)?file:"",a==null?"":Path.GetFileName(a.Name??"음원.wav"));}
     sound.Checked=d.Sound;voice.Checked=d.Voice&&bell.HasVoice;privacy.Checked=d.Privacy;treatment.Checked=d.TreatmentEnabled;endSound.Checked=d.EndSound;endVoice.Checked=d.EndVoice&&bell.HasVoice;endRepeat.Checked=d.EndRepeat;volume.Value=d.Volume;endVolume.Value=d.EndVolume;manualVolume.Value=d.ManualVolume;manualKeywords.Text=d.ManualKeywords??"";position.SelectedIndex=d.Position=="right"?1:0;size.SelectedIndex=PopupSizing.IndexFor(d.Width);
     for(int i=0;i<4;i++){var q=i<d.QuickCalls.Count?d.QuickCalls[i]:new QuickCall();quickEnabled[i].Checked=q.Enabled;quickLabels[i].Text=q.Label;quickTemplates[i].Text=q.Template;quickTargets[i].SelectedIndex=q.Target=="therapy"?1:q.Target=="manual"?2:0;quickStatuses[i].SelectedIndex=q.Status=="acknowledged"?1:q.Status=="hold"?2:q.Status=="ready"?3:0;}
     applyingSoundSettings=true;callPresetChoice.SelectedIndex=d.CallPreset=="call-soft"?1:d.CallPreset=="call-ding"?2:0;applyingSoundSettings=false;toneLevel.Value=d.TonePercent;speechLevel.Value=d.SpeechPercent;if(d.PatientPhrases!=null){options.PatientPhrases=d.PatientPhrases;options.PatientPrimary=d.PatientPrimary;options.PatientTemplate=d.PatientTemplate;options.PatientTarget=d.PatientTarget;}options.Profiles=d.Profiles;SaveOptions();foreach(var update in soundLabels)update();RefreshAlertList();SetStatus("설정을 가져와 저장했습니다. 미리듣기로 음량을 확인하세요.");
    }}catch(Exception ex){Problem(ex);}};
  }
 }
}
