using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed partial class MainWindow {
  bool clinicalWindowBusy;
  async Task OpenBedAdmission(Dictionary<string, object> selectedBed) {
   if (StationPackage.Reception || selectedBed == null || api == null || locked ||
       !connected || !LiveFresh || responding || legacyBoard) return;
   var client = api;
   var token = connection.Token;
   int epoch = generation;
   try {
    var result = await client.Json("/api/state", null, token);
    if (epoch != generation || locked || responding) return;
    var snapshot = result["state"] as Dictionary<string, object>;
    if (snapshot == null) throw new InvalidOperationException("서버 자료를 읽지 못했습니다.");
    var bedId = Protocol.Str(selectedBed, "id");
    var bed = DictRows(snapshot["beds"]).FirstOrDefault(item => Protocol.Str(item, "id") == bedId);
    if (bed == null || Protocol.Str(bed, "visitId").Length != 0 ||
        bed.ContainsKey("readiness") && Protocol.Str(bed, "readiness") != "ready")
     throw new InvalidOperationException("현재 사용할 수 있는 빈 베드를 다시 선택하세요.");
    Func<Dictionary<string,object>,List<Dictionary<string,object>>> waitingFrom = state => DictRows(state["queue"]).Where(item => Protocol.Str(item, "status") == "waiting" &&
      Protocol.Str(item, "identityStatus") != "unresolved" && (!item.ContainsKey("away") || item["away"] == null) &&
      Protocol.Str(item, "chart").Length > 0).OrderBy(item => Number(item, "createdAt")).ToList();
    var waiting = waitingFrom(snapshot);
    if (waiting.Count == 0) throw new InvalidOperationException("배정 가능한 대기 환자가 없습니다. 차트 확인이 필요한 환자는 전체 화면에서 확인하세요.");
    Func<Dictionary<string,object>,List<Dictionary<string,object>>> catalogFrom = state => DictRows(state["therapies"]).Where(item => item.ContainsKey("active") && Object.Equals(item["active"], true)).ToList();
    var catalog = catalogFrom(snapshot);
    using (var form = new BrandWindow {UseCompactHeader=true,
      Text = "대기 환자 배정 · " + Protocol.Str(bed, "label"), StartPosition = FormStartPosition.CenterParent,
      Size = new Size(560, 590), MinimumSize = new Size(480, 500), BackColor = Theme.Background, Font = new Font("Malgun Gothic", 10)
    }) {
     var layout = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1, RowCount = 7, Padding = new Padding(18) };
     foreach (int height in new[] { 34, 38, 48 }) layout.RowStyles.Add(new RowStyle(SizeType.Absolute, height));
     layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
     foreach (int height in new[] { 38, 52, 60 }) layout.RowStyles.Add(new RowStyle(SizeType.Absolute, height));
     form.Controls.Add(layout);
     layout.Controls.Add(new Label { Text = "배정할 대기 환자를 선택하세요.", Dock = DockStyle.Fill });
     var choose = new ComboBox { Dock = DockStyle.Fill, DropDownStyle = ComboBoxStyle.DropDownList, AccessibleName = "대기 환자" };
     for (int i = 0; i < waiting.Count; i++) {
      var row = waiting[i];
      choose.Items.Add(options.Privacy ? "대기 환자 " + (i + 1) : Protocol.Str(row, "name") + " · 차트 " + Protocol.Str(row, "chart"));
     }
     layout.Controls.Add(choose);
     var info = new Label { Dock = DockStyle.Fill, Text = "대기 목록의 치료를 확인한 뒤 배정하세요." };
     layout.Controls.Add(info);
     var therapies = new CheckedListBox { Dock = DockStyle.Fill, CheckOnClick = true, BorderStyle=BorderStyle.FixedSingle, BackColor=Color.White, ForeColor=Theme.Ink, AccessibleName = "오늘 등록할 치료" };
     foreach (var therapy in catalog) therapies.Items.Add(Protocol.Str(therapy, "name"));
     layout.Controls.Add(therapies);
     var confirmed = new CheckBox { Text = "환자 · 베드 · 오늘 치료를 확인했습니다.", Dock = DockStyle.Fill };
     layout.Controls.Add(confirmed);
     var save = new SoftButton { Text = "베드 배정 · 선택 치료 등록", Dock = DockStyle.Fill, Accent = Theme.Blue, Enabled = false };
     Theme.Button(save, true);
     var saveRow=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1};
     saveRow.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,57));
     saveRow.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,43));
     saveRow.Controls.Add(save);
     var reload=new SoftButton{Text="최신 상태 불러오기",Dock=DockStyle.Fill};
     Theme.Button(reload);
     saveRow.Controls.Add(reload);
     layout.Controls.Add(saveRow);
     var status = new Label { Dock = DockStyle.Fill, ForeColor = Color.Firebrick };
     layout.Controls.Add(status);
     var copied = new Dictionary<string, Dictionary<string, object>>();
     choose.SelectedIndexChanged += (sender, args) => {
      copied.Clear();
      if (choose.SelectedIndex < 0) return;
      var row = waiting[choose.SelectedIndex];
      object raw;
      var planned = new HashSet<string>(StringComparer.Ordinal);
      var list = row.TryGetValue("plannedTherapies", out raw) ? raw as System.Collections.IList : null;
      if (list != null) foreach (var item in list) planned.Add(Convert.ToString(item));
      else if (row.TryGetValue("previousTreatment", out raw)) {
       var previous = raw as Dictionary<string, object>;
       object items;
       if (previous != null && previous.TryGetValue("items", out items)) {
        foreach (var item in DictRows(items)) copied[Protocol.Str(item, "therapyId")] = item;
       }
      }
      for (int i = 0; i < catalog.Count; i++) {
       string id = Protocol.Str(catalog[i], "id");
       therapies.SetItemChecked(i, planned.Contains(id) || copied.ContainsKey(id));
      }
      confirmed.Checked = false;
      info.Text = (options.Privacy ? "" : "부위: " + Protocol.Str(row, "body") + "   ") +
        (copied.Count > 0 ? "이전 치료가 선택되어 있습니다." : "선택한 치료는 미시작 상태로 등록됩니다.");
     };
     confirmed.CheckedChanged += (sender, args) => save.Enabled = confirmed.Checked && choose.SelectedIndex >= 0;
     therapies.ItemCheck += (sender, args) => confirmed.Checked = false;
     bool sending = false, refreshRequired = false;
     reload.Click+=async(sender,args)=>{
      if(sending||locked||epoch!=generation)return;
      sending=true;
      layout.Enabled=false;
      confirmed.Checked=false;
      refreshRequired=true;
      try{
       var fresh=await client.Json("/api/state",null,token);
       if(epoch!=generation||locked)return;
       var updated=fresh["state"] as Dictionary<string,object>;
       if(updated==null)throw new InvalidOperationException("최신 자료를 확인할 수 없습니다.");
       var current=DictRows(updated["beds"]).FirstOrDefault(item=>Protocol.Str(item,"id")==bedId);
       if(current==null||Protocol.Str(current,"visitId").Length>0||
          current.ContainsKey("readiness")&&Protocol.Str(current,"readiness")!="ready")
        throw new InvalidOperationException("베드가 이미 사용 중이거나 배정할 수 없습니다.");
       var priorWaiting=waiting;
       var priorCatalog=catalog;
       choose.Items.Clear();
       therapies.Items.Clear();
       copied.Clear();
       snapshot=updated;
       waiting=waitingFrom(updated);
       catalog=catalogFrom(updated);
       for(int i=0;i<waiting.Count;i++){
        var row=waiting[i];
        choose.Items.Add(options.Privacy?"대기 환자 "+(i+1):Protocol.Str(row,"name")+" · 차트 "+Protocol.Str(row,"chart"));
       }
       foreach(var therapy in catalog)therapies.Items.Add(Protocol.Str(therapy,"name"));
       info.Text="환자와 치료를 다시 선택하세요.";
       status.Text=waiting.Count==0?"배정 가능한 대기 환자가 없습니다.":ExplainQueueChanges(priorWaiting,waiting,priorCatalog,catalog);
       refreshRequired=false;
      }catch(Exception error){status.Text=error.Message;}
      finally{sending=false;if(!form.IsDisposed)layout.Enabled=true;}
     };
     form.FormClosing += (sender, args) => { if (sending) args.Cancel = true; };
     save.Click += async (sender, args) => {
      if (sending || !confirmed.Checked || choose.SelectedIndex < 0 || locked || epoch != generation) return;
      if (refreshRequired) { status.Text="최신 상태를 불러온 뒤 다시 확인하세요."; return; }
      var row = waiting[choose.SelectedIndex];
      var selected = new List<Dictionary<string, object>>();
      foreach (int i in therapies.CheckedIndices) {
       string id = Protocol.Str(catalog[i], "id");
       var treatment = new Dictionary<string, object> { { "therapyId", id } };
       Dictionary<string, object> old;
       if (copied.TryGetValue(id, out old)) {
        treatment["seconds"] = old["seconds"];
        treatment["trackingMode"] = old["trackingMode"];
       }
       selected.Add(treatment);
      }
      if (selected.Count > 20) { status.Text = "한 번에 치료를 20개까지 선택하세요."; return; }
      var command = new Dictionary<string, object> {
       { "type", "ADMIT" }, { "expectedRevision", snapshot["revision"] }, { "bedId", bedId },
       { "queueId", Protocol.Str(row, "id") }, { "chart", Protocol.Str(row, "chart") }, { "name", Protocol.Str(row, "name") },
       { "body", Protocol.Str(row, "body") }, { "note", Protocol.Str(row, "note") }, { "therapies", selected }
      };
      sending = true;
      layout.Enabled = false;
      try {
       await client.Json("/api/command", new Dictionary<string, object> {
        { "revision", snapshot["revision"] }, { "command", command }, { "requestId", Guid.NewGuid().ToString() }
       }, token);
       liveRevision = -1;
       sending = false;
       form.Close();
      } catch (Exception ex) {
       refreshRequired=true;
       status.Text = ex.Message + " · 최신 상태를 불러오세요.";
       confirmed.Checked = false;
      } finally {
       sending = false;
       if (!form.IsDisposed) layout.Enabled = true;
      }
     };
     form.ShowDialog(liveDock);
    }
   } catch (Exception ex) { if (epoch == generation && !locked) Problem(ex); }
  }

  TabControl settingsTabs;
  TabPage flowSettingsTab, soundSettingsTab;
  Panel flowSettingsHost;
  bool loadingFlowSettings;

  void BuildFlowSettingsTab(TabControl tabs, TabPage sounds) {
   soundSettingsTab = sounds;
   if (StationPackage.Reception) return;
   flowSettingsTab = new TabPage("플로우 설정") { BackColor = Theme.Background };
   flowSettingsHost = new Panel { Dock = DockStyle.Fill };
   var contentArea = new Panel { Dock = DockStyle.Fill };
   var toolbar = new FlowLayoutPanel { Dock = DockStyle.Top, Height = 48, WrapContents = false };
   var intro = new Label {
    Text = "화면 배치 · 테마 · 미니 메뉴 · 기관 정보\n현재 로그인한 플로우의 설정을 이 창에서 엽니다.",
    Dock = DockStyle.Top, Height = 66, Padding = new Padding(14)
   };
   var button = new SoftButton { Text = "플로우 설정 열기", Width = 174, Accent = Theme.Blue };
   var back = new SoftButton { Text = "전체 현황으로", Width = 150 };
   Theme.Button(back);
   back.Click += (sender, args) => {
    if (unified == null || unified.IsDisposed) return;
    unified.RestoreFlowSettings();
    unified.Show();
    unified.Activate();
    Hide();
   };
   Theme.Button(button, true);
   toolbar.Controls.Add(button);
   toolbar.Controls.Add(back);
   contentArea.Controls.Add(intro);
   flowSettingsHost.Controls.Add(contentArea);
   flowSettingsHost.Controls.Add(toolbar);
   flowSettingsTab.Controls.Add(flowSettingsHost);
   tabs.TabPages.Insert(0, flowSettingsTab);
   tabs.SelectedIndex = 1;
   VisibleChanged += (sender, args) => { if (!Visible && unified != null) unified.RestoreFlowSettings(); };
   button.Click += async (sender, args) => {
    if (loadingFlowSettings || locked) return;
    if (api == null || unified == null || unified.IsDisposed) {
     MessageBox.Show(this, "플로우 전체 현황에 로그인한 뒤 통합 설정을 열어주세요.");
     return;
    }
    loadingFlowSettings = true;
    try {
     if (!await unified.ShowFlowSettingsIn(contentArea, () => Visible && !locked && tabs.SelectedTab == flowSettingsTab))
      MessageBox.Show(this, "플로우의 열린 창을 저장하거나 닫은 뒤 다시 시도하세요. Fix9 서버 화면 패치도 확인하세요.");
    } catch (Exception ex) { Problem(ex); }
    finally { loadingFlowSettings = false; }
   };
  }

  void OpenSoundSettings() {
   if (locked) return;
   OpenSettings();
   if (soundSettingsTab != null) settingsTabs.SelectedTab = soundSettingsTab;
  }
 }

 public sealed partial class UnifiedWindow {
  public async Task<bool> ShowFlowSettingsIn(Panel host, Func<bool> canAttach) {
   var view = web;
   if (view == null || view.CoreWebView2 == null || IsRadiology) return false;
   string opened = await view.CoreWebView2.ExecuteScriptAsync(
    "typeof window.refoumOpenFlowSettings==='function' && window.refoumUnifiedCanNavigate() && window.refoumOpenFlowSettings()");
   if (opened != "true" || web != view || view.IsDisposed) return false;
   if (!canAttach()) {
    await view.CoreWebView2.ExecuteScriptAsync("if(typeof modalKind!=='undefined' && modalKind==='unified-flow-settings') closeModal()");
    return false;
   }
   if (content.Parent == host) return true;
   RestoreFlowSettings();
   originalContentOwner = content.Parent;
   if (content.Parent is TableLayoutPanel) {
    var table = (TableLayoutPanel)content.Parent;
    flowContentRow = table.GetRow(content);
   }
   host.Controls.Add(content);
   content.BringToFront();
   host.FindForm().Activate();
   return true;
  }

  Control originalContentOwner;
  int flowContentRow;
  public void RestoreFlowSettings() {
   Control parent = originalContentOwner;
   if (parent == null) return;
   originalContentOwner = null;
   if (parent.IsDisposed) return;
   var table = parent as TableLayoutPanel;
   if (table != null) table.Controls.Add(content, 0, flowContentRow);
   else parent.Controls.Add(content);
  }
 }
}
