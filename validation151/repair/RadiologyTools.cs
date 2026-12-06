using System;
using System.Drawing;
using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class MainWindow {
  string radiologySummary="";bool radioPolling;DateTime radioLast=DateTime.MinValue;
  async void RadiologyPulse(){if(radioPolling||api==null||connection==null||locked||DateTime.UtcNow-radioLast<TimeSpan.FromSeconds(10))return;radioPolling=true;radioLast=DateTime.UtcNow;try{var active=api;var token=connection.Token;if(options.Station=="radiology")await active.Json("/api/radiology/status",new {device=options.Device,status=options.RadiologyStatus},token);var result=await active.Json("/api/radiology/status",null,token);object devices;if(result.TryGetValue("devices",out devices)){var labels=new System.Collections.Generic.List<string>();foreach(var row in DictRows(devices))labels.Add(Protocol.Str(row,"label"));radiologySummary=" · 방사선실 "+(labels.Count>0?String.Join(" / ",labels):"연결 확인 필요");}}catch{radiologySummary=" · 방사선실 연결 확인 필요";}finally{radioPolling=false;}}
  void BuildRadiologyTools(FlowLayoutPanel root){
   var open=new SoftButton{Text="방사선실 · X-RAY / C-ARM 호출·상태",Width=420};Theme.Button(open);open.Width=420;root.Controls.Add(open);
   open.Click+=(s,e)=>{
    if(api==null||connection==null){MessageBox.Show(this,"먼저 서버에 로그인하세요.");return;}
    var active=api;var token=connection.Token;
    var form=new BrandWindow{UseCompactHeader=true,Text="방사선실 호출·상태",Size=new Size(470,570),MinimumSize=new Size(440,550),BackColor=Theme.Background,Font=new Font("Malgun Gothic",10)};
    var panel=new FlowLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(16),FlowDirection=FlowDirection.TopDown,WrapContents=false};form.Controls.Add(panel);
    var name=new TextBox{Width=390};panel.Controls.Add(new Label{Text="환자 이름",AutoSize=true});panel.Controls.Add(name);
    var target=new ComboBox{Width=390,DropDownStyle=ComboBoxStyle.DropDownList};target.Items.AddRange(new object[]{"물리치료실","안내데스크","도수치료실","방사선실"});target.SelectedIndex=options.Station=="radiology"?0:3;panel.Controls.Add(target);
    var text=new TextBox{Width=390,Text="{name}님 X-RAY 촬영을 위해 보내주세요."};panel.Controls.Add(text);
    var presets=new ComboBox{Width=390,DropDownStyle=ComboBoxStyle.DropDownList};presets.Items.AddRange(new object[]{"X-RAY 촬영","C-ARM 치료","촬영·치료 종료 후 복귀"});presets.SelectedIndex=0;presets.SelectedIndexChanged+=(a,b)=>text.Text=presets.SelectedIndex==1?"{name}님 C-ARM 치료를 위해 보내주세요.":presets.SelectedIndex==2?"{name}님 촬영·치료가 완료되어 복귀합니다.":"{name}님 X-RAY 촬영을 위해 보내주세요.";panel.Controls.Add(presets);
    var send=new SoftButton{Text="호출 보내기",Width=390};Theme.Button(send,true);send.Width=390;panel.Controls.Add(send);
    var feedback=new Label{Width=390,Height=52,Text="호출 문구를 직접 수정할 수 있습니다."};panel.Controls.Add(feedback);
    System.Collections.Generic.Dictionary<string,object> pendingCall=null;
    int epoch=generation;
    send.Click+=async(a,b)=>{
     send.Enabled=false;
     try{
      if(epoch!=generation||locked||token.IsCancellationRequested)throw new InvalidOperationException("연결이 변경되었습니다. 호출 창을 다시 열어주세요.");
      if(pendingCall==null){
       string patient=name.Text.Trim();
       if(patient.Length==0)throw new ArgumentException("환자 이름을 입력하세요.");
       string dest=new[]{"therapy","frontdesk","manual","radiology"}[target.SelectedIndex];
       pendingCall=new System.Collections.Generic.Dictionary<string,object>{
        {"name",patient},{"template",text.Text.Trim()},{"targetStation",dest},{"sourceMode",options.Station},
        {"callKind","patient"},{"identityStatus","unresolved"},{"requestId",Guid.NewGuid().ToString()}
       };
      }
      await SubmitPatientCall(active,epoch,token,pendingCall);
      pendingCall=null;feedback.Text="호출 전송 완료";
     }catch(ArgumentException ex){pendingCall=null;feedback.Text=ex.Message;}
     catch(ApiException ex){if(ex.Status>=400&&ex.Status<500&&ex.Status!=429)pendingCall=null;feedback.Text=ex.Message;}
     catch(Exception ex){feedback.Text=ex.Message;}
     finally{if(!send.IsDisposed){
      bool editable=pendingCall==null;
      name.Enabled=target.Enabled=text.Enabled=presets.Enabled=editable;
      send.Text=editable?"호출 보내기":"같은 호출 재확인";send.Enabled=epoch==generation&&!locked;
     }}
    };
    var status=new ComboBox{Width=390,DropDownStyle=ComboBoxStyle.DropDownList};status.Items.AddRange(new object[]{"근무 가능","사용 중","화장실","외출 중"});status.SelectedIndex=0;panel.Controls.Add(status);
    var save=new SoftButton{Text="담당자 상태 적용",Width=390};Theme.Button(save);save.Width=390;panel.Controls.Add(save);
    save.Click+=async(a,b)=>{save.Enabled=false;try{if(options.Station!="radiology")throw new Exception("방사선실 수신 모드에서 상태를 변경하세요.");string next=new[]{"available","busy","restroom","out"}[status.SelectedIndex];await active.Json("/api/radiology/status",new {device=options.Device,status=next},token);options.RadiologyStatus=next;Storage.Save(options);feedback.Text="상태 적용 완료";}catch(Exception ex){feedback.Text=ex.Message;}finally{if(!save.IsDisposed)save.Enabled=true;}};
    form.Show(this);
   };
  }
 }
}
