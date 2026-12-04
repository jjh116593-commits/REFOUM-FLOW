using System;
using System.Collections.Generic;
using System.Drawing;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace RefoumReceiver {
 public sealed class NameCallBar : UserControl {
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]
  static extern IntPtr SendMessage(IntPtr window,int message,IntPtr parameter,string text);
  sealed class CallInput : TextBox {
   [DllImport("user32.dll")] static extern short GetKeyState(int key);
   bool composing,commitEnter;
   public bool Composing {get{return composing||commitEnter;}}
   protected override void WndProc(ref Message m){if(m.Msg==0x010D){composing=true;commitEnter=false;}if(m.Msg==0x010E){composing=false;commitEnter=GetKeyState((int)Keys.Enter)<0;}if(m.Msg==0x0101&&m.WParam.ToInt32()==(int)Keys.Enter)commitEnter=false;base.WndProc(ref m);}
   protected override void OnLostFocus(EventArgs e){composing=false;commitEnter=false;base.OnLostFocus(e);}
   protected override bool ProcessCmdKey(ref Message m,Keys keyData){if(keyData==Keys.Enter&&commitEnter)return true;return base.ProcessCmdKey(ref m,keyData);}
  }
  readonly CallInput input=new CallInput();readonly ComboBox phrase=new ComboBox();readonly SoftButton send=new SoftButton(),settings=new SoftButton();readonly Label hint=new Label();bool working,available;
  readonly bool useShortcuts;
  readonly TableLayoutPanel grid;
  readonly FlowLayoutPanel shortcutPanel=new FlowLayoutPanel();
  readonly TableLayoutPanel shortcutTools=new TableLayoutPanel();
  readonly SoftButton presetToggle=new SoftButton();
  public bool KeepInput;
  public void SetInputColor(Color color){input.BackColor=SystemInformation.HighContrast?SystemColors.Window:color;input.ForeColor=SystemInformation.HighContrast?SystemColors.WindowText:color.GetBrightness()<0.45f?Color.White:Theme.Ink;if(input.Parent!=null)input.Parent.BackColor=input.BackColor;}
  Color baseAccent=Theme.Teal;
  int presetColumns=0,presetGap=3,presetRows=3;
  public void SetPresetLayout(int columns,int gap,int rows){presetColumns=Math.Max(0,Math.Min(6,columns));presetGap=Math.Max(1,Math.Min(8,gap));presetRows=Math.Max(1,Math.Min(6,rows));SizeShortcuts();}
  static Color ReadColor(string value){try{return String.IsNullOrWhiteSpace(value)?Color.Empty:ColorTranslator.FromHtml(value);}catch{return Color.Empty;}}
  void ApplyPhraseStyle(SoftButton button,CallPhrase item){if(item==null)return;var fill=ReadColor(item.Background);if(!fill.IsEmpty)button.Accent=fill;var ink=ReadColor(item.Foreground);if(!ink.IsEmpty)button.CustomInk=ink;button.CustomEdge=ReadColor(item.Border);button.Invalidate();}
  public void ApplyCallAppearance(Color background,Color accent){BackColor=background;grid.BackColor=background;baseAccent=accent;send.Accent=accent;send.CustomInk=Color.Empty;send.CustomEdge=Color.Empty;if(GetPhrases!=null)ApplyPhraseStyle(send,GetPhrases().FirstOrDefault());send.Invalidate();}
  bool callOnly,presetsExpanded=true,sizingShortcuts,compactPresets;
  public event Action<bool> PresetsExpandedChanged;
  readonly ToolTip shortcutHints=CompactTheme.Tip();
  public Func<string,string,Task<bool>> SendName;public Func<string,CallPhrase,Task<bool>> SendPhrase;
  public void ClearPatient(){input.Clear();}
  public void FocusPatient(){if(input.Enabled)input.Focus();}
  public void SetPatient(string name){if(!working)input.Text=(name??"").Trim();}public Func<string> GetDirection;public Func<List<CallPhrase>> GetPhrases;public Action<IWin32Window> OpenSettings;
  public NameCallBar(bool useShortcuts=false){this.useShortcuts=useShortcuts;Height=110;MinimumSize=new Size(280,110);BackColor=Theme.Background;Font=new Font("Malgun Gothic",9);
   Height=118;MinimumSize=new Size(300,118);Padding=new Padding(8,2,8,2);grid=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=3,Padding=new Padding(2)};grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,112));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,46));grid.RowStyles.Add(new RowStyle(SizeType.Absolute,44));grid.RowStyles.Add(new RowStyle(SizeType.Percent,100));Controls.Add(grid);
   var entry=new Panel{Dock=DockStyle.Fill,Padding=new Padding(14,12,14,8),Margin=new Padding(3)};Theme.Card(entry);input.BorderStyle=BorderStyle.None;input.BackColor=Theme.Background;input.ForeColor=Theme.Ink;input.Font=new Font("Malgun Gothic",10,FontStyle.Regular);input.Dock=DockStyle.Fill;input.MaxLength=40;input.AccessibleName="환자 이름";entry.Controls.Add(input);grid.Controls.Add(entry,0,0);send.Text="바로 호출";settings.Text="문구 관리";Theme.Button(send,true);Theme.Button(settings);if(useShortcuts){send.Accent=Theme.Teal;settings.Accent=Theme.Slate;entry.Padding=new Padding(12,10,12,2);input.BackColor=CompactTheme.Paper;}send.Dock=settings.Dock=DockStyle.Fill;send.Margin=settings.Margin=new Padding(3);grid.Controls.Add(send,1,0);grid.Controls.Add(settings,1,1);
   phrase.Dock=DockStyle.Fill;phrase.Margin=new Padding(8,8,8,4);phrase.BackColor=Theme.Background;phrase.ForeColor=Theme.Ink;phrase.AccessibleName="호출 문구 선택";phrase.DropDownStyle=ComboBoxStyle.DropDownList;phrase.DisplayMember="Title";grid.Controls.Add(phrase,0,1);hint.Text="이름과 호출 문구를 확인하세요";hint.Dock=DockStyle.Fill;hint.Padding=new Padding(8,3,0,0);hint.ForeColor=Color.FromArgb(85,102,105);hint.AutoEllipsis=true;grid.Controls.Add(hint,0,2);grid.SetColumnSpan(hint,2);
   if(useShortcuts){
    grid.Controls.Remove(phrase);grid.Controls.Remove(settings);grid.Controls.Remove(hint);
    grid.RowCount=4;grid.RowStyles.Clear();
    for(int row=0;row<4;row++)grid.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
    input.HandleCreated+=(sender,args)=>SendMessage(input.Handle,0x1501,new IntPtr(1),"이름 또는 차트번호");
    send.Text="호출";send.FitLabel=true;
    shortcutTools.Dock=DockStyle.Fill;shortcutTools.Margin=new Padding(0);shortcutTools.RowCount=1;shortcutTools.ColumnCount=2;
    shortcutTools.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));shortcutTools.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,38));settings.Text="✎";settings.AccessibleName="호출 문구 관리";shortcutHints.SetToolTip(settings,"호출 문구 관리");
    presetToggle.Dock=DockStyle.Fill;presetToggle.Margin=new Padding(3);presetToggle.FitLabel=true;Theme.Button(presetToggle);
    presetToggle.Click+=(sender,args)=>{
     SetDockLayout(false,!presetsExpanded);
     if(PresetsExpandedChanged!=null)PresetsExpandedChanged(presetsExpanded);
    };
    shortcutTools.Controls.Add(presetToggle,0,0);shortcutTools.Controls.Add(settings,1,0);
    grid.Controls.Add(shortcutTools,0,1);grid.SetColumnSpan(shortcutTools,2);
    shortcutPanel.Dock=DockStyle.Fill;shortcutPanel.Margin=new Padding(3);shortcutPanel.AutoScroll=true;
    grid.Controls.Add(shortcutPanel,0,2);grid.SetColumnSpan(shortcutPanel,2);
    grid.Controls.Add(hint,0,3);grid.SetColumnSpan(hint,2);
    grid.SizeChanged+=(sender,args)=>SizeShortcuts();
    DpiChangedAfterParent+=(sender,args)=>SizeShortcuts();
    Disposed+=(sender,args)=>{shortcutHints.Dispose();phrase.Dispose();};
    SetDockLayout(false,true);
   }
   send.Click+=async(sender,args)=>await Submit();
   input.KeyDown+=async(sender,args)=>{if(args.KeyCode==Keys.Enter&&!input.Composing){args.Handled=true;args.SuppressKeyPress=true;await Submit();}};
   settings.Click+=(sender,args)=>{if(!working&&OpenSettings!=null)OpenSettings(FindForm());ReloadPhrases();};
   phrase.DropDown+=(sender,args)=>ReloadPhrases();
   SetAvailable(false);
  }
  public void SetDockLayout(bool only,bool showPresets,bool oneRow=false){
   if(!useShortcuts)return;
   bool rebuild=compactPresets!=oneRow;
   callOnly=only;presetsExpanded=showPresets;compactPresets=oneRow;
   shortcutTools.Visible=!only&&!oneRow;
   shortcutPanel.AutoScroll=!oneRow;
   shortcutPanel.WrapContents=!oneRow;
   shortcutPanel.Visible=!only&&showPresets;
   presetToggle.Text=showPresets?"자주 쓰는 호출  ▴":"자주 쓰는 호출  ▾";presetToggle.AccessibleName=showPresets?"호출 문구 접기":"호출 문구 펼치기";
   if(rebuild)ReloadPhrases();
   SizeShortcuts();
  }
  int Scaled(int pixels){return (int)Math.Ceiling(pixels*DeviceDpi/96.0);}
  void SizeShortcuts(){
   if(!useShortcuts||sizingShortcuts)return;
   sizingShortcuts=true;
   grid.SuspendLayout();
   shortcutPanel.SuspendLayout();
   try{
    int count=shortcutPanel.Controls.Count, minimum=Scaled(72), gap=Scaled(presetGap);
    int usable=Math.Max(minimum,grid.ClientSize.Width-grid.Padding.Horizontal-shortcutPanel.Margin.Horizontal-SystemInformation.VerticalScrollBarWidth);
    int columns=compactPresets?4:Math.Max(1,Math.Min(count,usable/(minimum+2*gap)));
    if(!compactPresets&&presetColumns>0)columns=Math.Max(1,Math.Min(columns,presetColumns));
    int width=compactPresets?Math.Max(1,usable/4-2*gap):Math.Min(Scaled(110),Math.Max(minimum,usable/columns-2*gap));
    int rows=Math.Min(presetRows,(count+columns-1)/columns), buttonHeight=Scaled(compactPresets?32:40);
    foreach(Control button in shortcutPanel.Controls){button.Size=new Size(width,buttonHeight);button.Margin=new Padding(gap);}
    grid.ColumnStyles[1].Width=Scaled(76);
    int entryHeight=Scaled(40), toolsHeight=callOnly||compactPresets?0:Scaled(24);
    int presetHeight=!callOnly&&presetsExpanded&&rows>0?rows*(buttonHeight+2*gap)+shortcutPanel.Margin.Vertical:0;
    int hintHeight=Scaled(18);
    grid.RowStyles[0].Height=entryHeight;
    grid.RowStyles[1].Height=toolsHeight;
    grid.RowStyles[2].Height=presetHeight;
    grid.RowStyles[3].Height=hintHeight;
    int height=entryHeight+toolsHeight+presetHeight+hintHeight+Padding.Vertical+grid.Padding.Vertical;
    MinimumSize=new Size(MinimumSize.Width,height);Height=height;
   }finally{shortcutPanel.ResumeLayout();grid.ResumeLayout();sizingShortcuts=false;}
  }
  public void ReloadPhrases(){
   if(GetPhrases==null)return;
   if(!working&&GetDirection!=null&&(!useShortcuts||hint.Text=="이름과 호출 문구를 확인하세요"))hint.Text=GetDirection();
   var items=GetPhrases().Where(item=>item!=null).ToList();
   if(useShortcuts&&items.Count>0){var primary=items[0];send.Accent=baseAccent;send.CustomInk=Color.Empty;send.CustomEdge=Color.Empty;send.Text=String.IsNullOrWhiteSpace(primary.Title)?"호출":primary.Title;send.IconKey=primary.DisplayMode=="icon"||primary.DisplayMode=="both"?CallIcons.Normalize(primary.IconKey):"";send.ShowIconAndText=primary.DisplayMode=="both";ApplyPhraseStyle(send,primary);}
   if(useShortcuts){
    shortcutPanel.SuspendLayout();
    while(shortcutPanel.Controls.Count>0)shortcutPanel.Controls[0].Dispose();
    int index=0;
    foreach(var item in (compactPresets?items.Skip(1).Take(4):items.Skip(1))){
     var template=item.Template;
     var button=new SoftButton{Text=item.Title,FitLabel=true,IconKey=item.DisplayMode=="icon"||item.DisplayMode=="both"?CallIcons.Normalize(item.IconKey):"",ShowIconAndText=item.DisplayMode=="both",IconAboveText=item.DisplayMode=="both"&&item.IconPlacement!="left",AccessibleName=item.Title+" · "+item.Template};
     Theme.Button(button,index==0);
     button.Accent=index%3==0?Color.FromArgb(223,242,233):index%3==1?Color.FromArgb(225,237,250):Color.FromArgb(238,230,250);
     button.CustomInk=index%3==0?Color.FromArgb(32,105,83):index%3==1?Color.FromArgb(42,88,146):Color.FromArgb(103,66,151);
     ApplyPhraseStyle(button,item);
     button.Font=new Font("Malgun Gothic",10,FontStyle.Bold);
     index++;
     button.Height=(int)Math.Ceiling(42*DeviceDpi/96.0);button.Margin=new Padding(3);
     shortcutHints.SetToolTip(button,(String.IsNullOrEmpty(item.Target)?(GetDirection==null?"":GetDirection()):item.Target)+"\n"+template);
     button.Click+=async(sender,args)=>await Submit(template,item);
     shortcutPanel.Controls.Add(button);
    }
    while(compactPresets&&shortcutPanel.Controls.Count<4){
     int slot=shortcutPanel.Controls.Count+1;
     var add=new SoftButton{Text="+ 설정",FitLabel=true,AccessibleName="호출 문구 "+slot+" 설정"};
     Theme.Button(add);
     shortcutHints.SetToolTip(add,"문구 관리에서 호출 프리셋을 추가합니다.");
     add.Click+=(sender,args)=>{if(!working&&OpenSettings!=null){OpenSettings(FindForm());ReloadPhrases();}};
     add.Tag="preset-settings";shortcutPanel.Controls.Add(add);
    }
    SizeShortcuts();shortcutPanel.ResumeLayout();SetAvailable(available);
    return;
   }
   var selected=phrase.SelectedItem as CallPhrase;
   string prior=selected==null?"":selected.Template;
   phrase.Items.Clear();int selection=0;
   foreach(var item in items){phrase.Items.Add(item);if(item.Template==prior)selection=phrase.Items.Count-1;}
   if(phrase.Items.Count>0)phrase.SelectedIndex=selection;
  }
  public void SetAvailable(bool enabled){
   available=enabled;
   input.Enabled=send.Enabled=phrase.Enabled=enabled&&!working;
   foreach(Control button in shortcutPanel.Controls)button.Enabled=!working&&(enabled||Object.Equals(button.Tag,"preset-settings"));
   settings.Enabled=!working;
  }
  async Task Submit(string template=null,CallPhrase chosen=null){
   if(working||!available||SendName==null)return;
   string value=input.Text.Normalize().Trim();
   if(value.Length==0){hint.Text="환자 이름을 입력하세요.";input.Focus();return;}
   working=true;SetAvailable(available);hint.Text="환자 확인·호출 전송 중…";
   try{
    var selected=phrase.SelectedItem as CallPhrase;
    if(useShortcuts&&chosen==null&&template==null&&GetPhrases!=null)
     chosen=GetPhrases().FirstOrDefault(item=>item!=null);
    bool sent=chosen!=null&&SendPhrase!=null?await SendPhrase(value,chosen):await SendName(value,template??(selected==null?null:selected.Template));
    if(IsDisposed)return;
    if(sent){if(!KeepInput)input.Clear();hint.Text="호출 완료 · 다음 환자 이름을 입력하세요.";}
    else hint.Text="호출을 취소했습니다. 환자 이름과 문구를 확인하세요.";
   }catch(Exception ex){if(!IsDisposed)hint.Text=ex.Message;}
   finally{working=false;if(!IsDisposed){SetAvailable(available);input.Focus();}}
  }
 }
 public sealed class QuickCall {
  public bool Enabled; public string Label="",Template="{name}님 잠시만 기다려 주세요.",Target="frontdesk",Status="none";
  public static void Validate(QuickCall q){
   if(q==null)throw new ArgumentException("응답 버튼 설정이 올바르지 않습니다.");if(!q.Enabled)return;
   if(q.Status!="none"&&q.Status!="acknowledged"&&q.Status!="hold"&&q.Status!="ready"&&q.Status!="waiting_ready")throw new ArgumentException("버튼 처리 상태를 확인하세요.");
   if(String.IsNullOrWhiteSpace(q.Label)||q.Label.Length>14)throw new ArgumentException("버튼 이름은 1~14자로 입력하세요.");
   string t=q.Template??"";
   if(t.Length<9||t.Length>120||t.Split(new[]{"{name}"},StringSplitOptions.None).Length!=2||t.Any(c=>Char.IsControl(c)||c=='<'||c=='>'))throw new ArgumentException("호출 문구는 {name}을 정확히 한 번 포함한 9~120자 한 줄로 입력하세요.");
   if(q.Target!="radiology"&&q.Target!="frontdesk"&&q.Target!="therapy"&&q.Target!="manual")throw new ArgumentException("호출 수신 구역을 선택하세요.");
  }
 }
 public sealed class Popup : BrandWindow {
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern IntPtr SendMessage(IntPtr h,int message,IntPtr w,IntPtr l);
  [DllImport("user32.dll",SetLastError=true)]static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int cx,int cy,uint flags);
  protected override bool ShowWithoutActivation {get{return true;}}
  public readonly NameCallBar NameEntry=new NameCallBar();
  readonly Label heading=new Label(),state=new Label(),detail=new Label();
  readonly TextBox message=new TextBox{Multiline=true,ReadOnly=true,ScrollBars=ScrollBars.Vertical,BorderStyle=BorderStyle.None,BackColor=Theme.Background,TabStop=true,AccessibleName="전체 호출 메시지"};
  readonly TableLayoutPanel grid=new TableLayoutPanel(),responses=new TableLayoutPanel(),replyLine144=new TableLayoutPanel();readonly Panel toggles144=new Panel();
  readonly SoftButton directToggle144=new SoftButton{Text="직접 답신 ▾",FitLabel=true},manage144=new SoftButton{Text="답신 관리·기록",FitLabel=true};
  readonly FlowLayoutPanel footer=new FlowLayoutPanel(),tools=new FlowLayoutPanel();
  readonly SoftButton toolsToggle=new SoftButton(),repliesToggle=new SoftButton();
  readonly Panel optionsViewport=new Panel{Dock=DockStyle.Fill,AutoScroll=true,Margin=Padding.Empty};
  readonly TableLayoutPanel optionsLayout=new TableLayoutPanel{Dock=DockStyle.Top,AutoSize=false,ColumnCount=1,RowCount=4,Margin=Padding.Empty,Padding=Padding.Empty};
  bool repliesExpanded,directExpanded;PopupView144 view144;string rawMessage144="",lastWrapped144="";int wrappedWidth144=-1;float wrappedPoints144=-1;
  int desiredClientHeight;
  readonly Button claim=new SoftButton();
  Options popupOptions;
  bool placing,resizing,layoutActive,actionable,showTools,showRegister,showNext,showAll;
  int appliedWidth;
  public event Action Claim,OpenFlow;public event Action<string> WorkReply;public event Action<Rectangle,string> SavePlacement;
  readonly Button register=new SoftButton(),close=new SoftButton(),next=new SoftButton(),all=new SoftButton();
  readonly TableLayoutPanel popupLayout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3,Margin=Padding.Empty};
  readonly Panel acknowledge=new Panel{Dock=DockStyle.Fill,Margin=Padding.Empty};
  readonly TableLayoutPanel common=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1,Margin=new Padding(0)};
  readonly Button forceOne=new SoftButton(),forceAll=new SoftButton(),replyButton=new SoftButton();
  readonly StaffChatInput replyInput=new StaffChatInput{Multiline=true,AcceptsReturn=true,MaxLength=200,Dock=DockStyle.Fill,AccessibleName="업무 답신"};
  static readonly string[] defaultReplies={"물리치료실로 들어오세요","잠시만 기다려주세요","지금 가능해요","곧 호출드릴게요","직접 와주세요","확인했습니다"};
  readonly TableLayoutPanel replyChoices=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=6,Margin=new Padding(0)};
  readonly Label defaultHint=new Label{Dock=DockStyle.Fill,AutoEllipsis=true,ForeColor=Theme.WorkspaceMuted,TextAlign=ContentAlignment.MiddleLeft};
  readonly SoftButton treatmentRead=new SoftButton{Text="읽음 표시",Dock=DockStyle.Fill,FitLabel=true};
  string selectedPhrase="",managedDefault="";
  int replyColumns,replyCount,replyDpi,replyVisible144=-1;
  bool autoSizedTreatment;
  string EffectiveDefault {
   get{
    if(managedPhrases!=null)return managedDefault.Length>0?managedDefault:managedPhrases.FirstOrDefault()??"";
    if(displayedNotice==null||!displayedNotice.Demo)return "";
    string mode=popupOptions==null?"":popupOptions.Station;
    return mode=="therapy"?defaultReplies[0]:mode=="frontdesk"?defaultReplies[1]:defaultReplies[5];
   }
  }
  void SelectReply(string phrase){
   selectedPhrase=phrase;
   if(displayedNotice!=null)displayedNotice.WorkReplySelection=phrase;
   foreach(SoftButton pick in replyChoices.Controls){pick.Accent=pick.Text==phrase?Theme.Teal:Color.Empty;pick.Invalidate();}
  }
  string ReplyText145(){if(displayedNotice!=null&&displayedNotice.WorkReplyRequest145!=null)return Protocol.Str(displayedNotice.WorkReplyRequest145,"replyText");string text=replyInput.Text.Trim().Length>0?replyInput.Text.Trim():selectedPhrase.Length>0?selectedPhrase:EffectiveDefault;return System.Text.RegularExpressions.Regex.Replace(text,@"[\r\n\t]+"," ").Normalize();}
  void SendReply(string exact){
   if(!replyButton.Enabled||!actionable||WorkReply==null)return;
   if(!String.IsNullOrEmpty(exact))SelectReply(exact);
   string text=ReplyText145();if(text.Length==0)return;
   WorkReply(System.Text.RegularExpressions.Regex.Replace(text,@"[\r\n\t]+"," "));
  }
  string[] managedPhrases;
  static readonly Color NoticePaper=Color.FromArgb(235,240,243),NoticeWell=Color.FromArgb(221,233,233),NoticeEdge=Color.FromArgb(205,217,221);
  readonly SoftButton noticeClose=new SoftButton{Text="×",AccessibleName="이 PC에서 알림 닫기",Dock=DockStyle.Fill,FitLabel=true};
  readonly SoftButton readNotice=new SoftButton{Text="읽음 표시",Dock=DockStyle.Fill,FitLabel=true};
  public event Action ReadNotice,ManageReplies;
  Notice displayedNotice;
  public Notice CurrentNotice {get{return displayedNotice;}}
  readonly Font sectionFont145=new Font("Malgun Gothic",10,FontStyle.Regular);
  readonly ToolTip replyPreview145=new ToolTip();
  void LayoutMenus145(){var controls=actionable?new[]{repliesToggle,directToggle144,toolsToggle}:new[]{toolsToggle};int slot=toggles144.ClientSize.Width/controls.Length,gap=Scaled(2),left=(toggles144.ClientSize.Width-slot*controls.Length)/2;for(int i=0;i<controls.Length;i++)controls[i].SetBounds(left+i*slot+gap,gap,Math.Max(0,slot-gap*2),Math.Max(0,toggles144.ClientSize.Height-gap*2));}
  void RememberSections145(){if(displayedNotice!=null){displayedNotice.PopupReplies145=repliesExpanded;displayedNotice.PopupDirect145=directExpanded;displayedNotice.PopupTools145=popupOptions.PopupToolsExpanded;}}
  public event Action Register,Dismiss,Next,ReadTreatment,DismissTreatments,ForceDismiss,ForceDismissAll;
  public Popup(){
   CompactViewportManaged=true;InlineWindowClose=true;
   WorkspaceFrame=true;Text="리포움 시그널 · 알림";TopMost=true;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;FormBorderStyle=FormBorderStyle.SizableToolWindow;MinimumSize=new Size(410,290);MaximizeBox=false;MinimizeBox=false;BackColor=SystemInformation.HighContrast?SystemColors.Window:NoticePaper;ForeColor=Theme.Ink;Font=new Font("Malgun Gothic",10);AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
   grid.Dock=DockStyle.Fill;grid.ColumnCount=1;grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));grid.RowCount=8;grid.AutoScroll=false;grid.Margin=Padding.Empty;
   popupLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   popupLayout.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   popupLayout.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   popupLayout.RowStyles.Add(new RowStyle(SizeType.Absolute,56));
   optionsLayout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   for(int i=0;i<4;i++)optionsLayout.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   optionsLayout.Controls.Add(NameEntry,0,1);
   optionsViewport.Controls.Add(optionsLayout);
   grid.Controls.Add(optionsViewport,0,4);
   popupLayout.Controls.Add(grid,0,1);
   popupLayout.Controls.Add(acknowledge,0,2);
   Controls.Add(popupLayout);
   for(int i=0;i<grid.RowCount;i++)grid.RowStyles.Add(new RowStyle(i==1?SizeType.Percent:SizeType.Absolute,i==1?100:0));
   var top=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=4,RowCount=1,Margin=new Padding(0),Padding=new Padding(5,0,5,0)};
   top.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));top.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));top.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,82));top.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,35));
   heading.Dock=DockStyle.Fill;heading.Font=new Font("Malgun Gothic",12,FontStyle.Bold);heading.AutoEllipsis=true;heading.TextAlign=ContentAlignment.MiddleLeft;
   detail.Dock=DockStyle.Fill;detail.AutoSize=true;detail.ForeColor=Theme.WorkspaceMuted;detail.Font=new Font("Malgun Gothic",9);detail.TextAlign=ContentAlignment.MiddleRight;
   top.Controls.Add(heading,0,0);top.Controls.Add(detail,1,0);
   Theme.Button(readNotice);readNotice.Margin=new Padding(0);
   readNotice.Click+=(sender,args)=>{if(ReadNotice!=null)ReadNotice();};
   Theme.Button(noticeClose);noticeClose.CompactChrome=true;noticeClose.Margin=new Padding(2,0,0,0);
   noticeClose.Click+=(sender,args)=>{if(Dismiss!=null)Dismiss();else Hide();};
   top.Controls.Add(readNotice,2,0);top.Controls.Add(noticeClose,3,0);grid.Controls.Add(top,0,0);
   var card=new Panel{Dock=DockStyle.Fill,Margin=new Padding(0,2,0,4)};
   card.BackColor=BackColor;
   card.Paint+=(sender,args)=>{
    if(SystemInformation.HighContrast)return;
    float scale=args.Graphics.DpiX/96f;
    var surface=new RectangleF(scale,scale,Math.Max(1,card.ClientSize.Width-2*scale),Math.Max(1,card.ClientSize.Height-2*scale));
    CompactTheme.Surface(args.Graphics,surface,NoticeWell,NoticeEdge,12,false);
   };
   message.WordWrap=true;message.BackColor=SystemInformation.HighContrast?SystemColors.Window:NoticeWell;message.BorderStyle=BorderStyle.None;message.Dock=DockStyle.Fill;message.Font=new Font("Malgun Gothic",11,FontStyle.Regular);card.Controls.Add(message);grid.Controls.Add(card,0,1);
   responses.Dock=DockStyle.Fill;responses.Margin=new Padding(0);responses.ColumnCount=1;responses.RowCount=4;
   responses.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
   for(int i=0;i<4;i++)responses.RowStyles.Add(new RowStyle(SizeType.Absolute,0));
   for(int i=0;i<2;i++)replyChoices.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));
   for(int i=0;i<6;i++)replyChoices.RowStyles.Add(new RowStyle(SizeType.Percent,100f/6));
   for(int i=0;i<12;i++){
    string phrase=i<defaultReplies.Length?defaultReplies[i]:"";var pick=new SoftButton{Text=phrase,Dock=DockStyle.Fill,WrapLabel=true};
    Theme.Button(pick);pick.Margin=new Padding(3);
    pick.Click+=(sender,args)=>{SelectReply(pick.Text);ArrangePopup();};
    Point lastPoint=Point.Empty;
    long lastClick=0;
    Notice lastNotice=null;
    string lastPhrase=null;
    pick.MouseDown+=(sender,args)=>{
     if(args.Button!=MouseButtons.Left)return;
     long now=System.Diagnostics.Stopwatch.GetTimestamp();
     var size=SystemInformation.DoubleClickSize;
     bool twice=lastClick>0&&Object.ReferenceEquals(lastNotice,displayedNotice)&&lastPhrase==pick.Text
      &&(now-lastClick)*1000/System.Diagnostics.Stopwatch.Frequency<=SystemInformation.DoubleClickTime
      &&Math.Abs(args.X-lastPoint.X)<=size.Width/2&&Math.Abs(args.Y-lastPoint.Y)<=size.Height/2;
     lastNotice=displayedNotice;
     lastPhrase=pick.Text;
     lastPoint=args.Location;
     lastClick=twice?0:now;
     if(twice)SendReply(pick.Text);
    };
    replyChoices.Controls.Add(pick,i%2,i/2);
   }
   replyInput.BackColor=SystemInformation.HighContrast?SystemColors.Window:CompactTheme.Paper;replyInput.Margin=new Padding(0,4,0,0);
   replyInput.TextChanged+=(sender,args)=>{
    if(displayedNotice!=null)displayedNotice.WorkReplyDraft=replyInput.Text;
    ArrangePopup();
   };
   responses.Controls.Add(replyChoices,0,0);Theme.Button(manage144);manage144.CompactChrome=true;manage144.Margin=new Padding(2);manage144.Dock=DockStyle.Fill;manage144.Click+=(s,e)=>{if(ManageReplies!=null)ManageReplies();};responses.Controls.Add(manage144,0,1);responses.Controls.Add(defaultHint,0,3);
   replyLine144.Dock=DockStyle.Fill;replyLine144.ColumnCount=2;replyLine144.RowCount=1;replyLine144.Margin=Padding.Empty;replyLine144.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));replyLine144.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,105));replyLine144.Controls.Add(replyInput,0,0);grid.Controls.Add(replyLine144,0,5);
   replyInput.SubmitRequested+=()=>SendReply(null);
   optionsLayout.Controls.Add(responses,0,0);
   Theme.Button(repliesToggle);repliesToggle.FitLabel=true;repliesToggle.Dock=DockStyle.Fill;repliesToggle.Margin=Padding.Empty;
   repliesToggle.Click+=(s,e)=>{
    if(popupOptions==null)return;
    repliesExpanded=!repliesExpanded;RememberSections145();
    ArrangePopup();SizePopup(Screen.FromControl(this).WorkingArea,false);
   };
   toggles144.Dock=DockStyle.Fill;toggles144.Margin=Padding.Empty;toggles144.Controls.Add(repliesToggle);Theme.Button(directToggle144);directToggle144.Dock=DockStyle.Fill;directToggle144.Click+=(s,e)=>{directExpanded=!directExpanded;RememberSections145();ArrangePopup();SizePopup(Screen.FromControl(this).WorkingArea,false);};toggles144.Controls.Add(directToggle144);
   Theme.Button(toolsToggle);toolsToggle.FitLabel=true;toolsToggle.Dock=DockStyle.Fill;toolsToggle.Margin=new Padding(0);
   toolsToggle.Click+=(s,e)=>{
    if(popupOptions==null)return;
    popupOptions.PopupToolsExpanded=!popupOptions.PopupToolsExpanded;RememberSections145();
    ArrangePopup();SizePopup(Screen.FromControl(this).WorkingArea,false);
   };
   toggles144.Controls.Add(toolsToggle);grid.Controls.Add(toggles144,0,3);
   toggles144.Padding=Padding.Empty;toggles144.Resize+=(s,e)=>LayoutMenus145();
   foreach(var toggle in new[]{repliesToggle,directToggle144,toolsToggle}){toggle.CustomEdge=NoticeEdge;toggle.Dock=DockStyle.None;toggle.Anchor=AnchorStyles.Top|AnchorStyles.Left;toggle.CompactChrome=true;toggle.Font=sectionFont145;toggle.AutoSize=false;toggle.FitLabel=false;toggle.WrapLabel=false;toggle.Margin=new Padding(Scaled(2));toggle.Padding=new Padding(Scaled(4),0,Scaled(4),0);toggle.TextAlign=ContentAlignment.MiddleCenter;}
   responses.Controls.Remove(defaultHint);grid.Controls.Add(defaultHint,0,6);defaultHint.Margin=new Padding(Scaled(4),0,Scaled(4),0);
   foreach(var row in new[]{tools,footer}){row.Dock=DockStyle.Fill;row.Margin=new Padding(0);}
   optionsLayout.Controls.Add(tools,0,2);optionsLayout.Controls.Add(footer,0,3);
   register.Text="대기등록 확인";register.Click+=(s,e)=>{if(Register!=null)Register();};
   close.Text="이 PC에서 닫기";close.Click+=(s,e)=>{if(Dismiss!=null)Dismiss();};
   next.Text="알림 목록";next.Click+=(s,e)=>{if(Next!=null)Next();};
   all.Text="종료 전체 확인";all.Click+=(s,e)=>{if(DismissTreatments!=null)DismissTreatments();};
   forceOne.Text="이 알람 강제 닫기";forceAll.Text="전체 강제 닫기";
   foreach(var b in new[]{register,next,all,forceOne,forceAll}){Theme.Button(b);((SoftButton)b).FitLabel=true;footer.Controls.Add(b);}
   forceOne.Click+=(s,e)=>{if(ForceDismiss!=null)ForceDismiss();};forceAll.Click+=(s,e)=>{if(ForceDismissAll!=null)ForceDismissAll();};
   claim.Text="제가 처리할게요";claim.Click+=(s,e)=>{if(Claim!=null)Claim();};Theme.Button(claim);((SoftButton)claim).FitLabel=true;
   var flow=Make("플로우 열기",false);flow.Click+=(s,e)=>{if(OpenFlow!=null)OpenFlow();};
   foreach(var b in new[]{claim,flow})tools.Controls.Add(b);
   close.Dock=DockStyle.Fill;Theme.Button(close);((SoftButton)close).FitLabel=true;
   replyButton.Text="답신 보내기";Theme.Button(replyButton,true);((SoftButton)replyButton).Accent=Color.FromArgb(32,107,93);((SoftButton)replyButton).CompactChrome=true;((SoftButton)close).CompactChrome=true;((SoftButton)replyButton).FitLabel=true;
   replyButton.Click+=(s,e)=>SendReply(null);
   Theme.Button(treatmentRead,true);treatmentRead.Click+=(s,e)=>{if(ReadTreatment!=null)ReadTreatment();};
   common.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,55));common.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,45));
   replyButton.Dock=DockStyle.Fill;common.Controls.Add(close,0,0);common.Controls.Add(replyButton,1,0);treatmentRead.Visible=false;
   acknowledge.Controls.Add(common);
   NameEntry.Dock=DockStyle.Fill;NameEntry.Margin=Padding.Empty;
   NameEntry.SizeChanged+=(s,e)=>ArrangePopup();
   foreach(Control action in new Control[]{close,replyButton,treatmentRead})action.Margin=new Padding(3);

   state.Dock=DockStyle.Fill;state.Font=new Font("Malgun Gothic",9);state.ForeColor=Theme.Green;state.AutoEllipsis=true;grid.Controls.Add(state,0,7);
   Resize+=(s,e)=>ArrangePopup();DpiChanged+=(s,e)=>ArrangePopup();
   ResizeBegin+=(s,e)=>resizing=true;
   ResizeEnd+=(s,e)=>{
    resizing=false;if(view144!=null){float dpi=DeviceDpi/96f;view144.Width=(int)Math.Round(ClientSize.Width/dpi);view144.Height=(int)Math.Round(ClientSize.Height/dpi);if(view144.Mode=="fit")view144.Mode="fixed";}ArrangePopup();if(view144!=null&&view144.Mode=="fit"&&WindowState==FormWindowState.Normal)SizePopup(Screen.FromControl(this).WorkingArea,false);
    if(placing||popupOptions==null||SavePlacement==null)return;
    float scale=DeviceDpi/96f;
    SavePlacement(new Rectangle(Location.X,Location.Y,(int)Math.Round(ClientSize.Width/scale),(int)Math.Round(ClientSize.Height/scale)),Screen.FromControl(this).DeviceName);
   };
   FormClosing+=(s,e)=>{if(e.CloseReason==CloseReason.UserClosing){e.Cancel=true;if(Dismiss!=null)Dismiss();else Hide();}};
   EnableCompactCaption();ApplyCompactCaptionColor(NoticePaper);
   Disposed+=(s,e)=>{sectionFont145.Dispose();replyPreview145.Dispose();if(replyButton.Parent==null)replyButton.Dispose();if(treatmentRead.Parent==null)treatmentRead.Dispose();};
  }
  static Button Make(string label,bool primary){
   var button=new SoftButton{Text=label,FitLabel=true};Theme.Button(button,primary);return button;
  }
  int Scaled(int pixels){return (int)Math.Ceiling(pixels*DeviceDpi/96.0);}
  void ArrangePopup(){
   if(layoutActive||popupOptions==null)return;
   layoutActive=true;popupLayout.SuspendLayout();grid.SuspendLayout();optionsLayout.SuspendLayout();responses.SuspendLayout();
   try{
    bool treatment=displayedNotice!=null&&displayedNotice.Treatment;
    view144=PopupView144.For(popupOptions);bool expanded=popupOptions.PopupToolsExpanded;
    bool narrow=ClientSize.Width<Scaled(620);
    int pad=view144.Density=="roomy"?12:view144.Density=="standard"?8:4;grid.Padding=new Padding(Scaled(pad),Scaled(pad),Scaled(pad),Scaled(pad));
    float points=view144.Points;
    if(view144.Mode=="zoom"){int width=Math.Max(1,ClientSize.Width-grid.Padding.Horizontal-SystemInformation.VerticalScrollBarWidth-Scaled(14));int budget=Math.Max(Scaled(40),ClientSize.Height-Scaled(170)-CompactCaptionHeight);for(int p=view144.MaxPoints;p>=view144.Points;p--){using(var f=new Font("Malgun Gothic",p,FontStyle.Bold)){string wrapped=KoreanWrap144.Wrap(rawMessage144,f,width);if(wrapped.Split('\n').Length*f.Height<=budget){points=p;break;}}}}
    if(message.Font.SizeInPoints!=points){var previous=message.Font;message.Font=new Font("Malgun Gothic",points,FontStyle.Bold);previous.Dispose();}
    heading.Height=Scaled(27);detail.Height=Scaled(20);
    message.Parent.Padding=new Padding(Scaled(10),Scaled(8),Scaled(10),Scaled(8));
    int visibleReplies=actionable?(repliesExpanded?replyCount:view144.Primary?Math.Min(replyCount,view144.PrimaryCount):0):0;
    bool showReply=visibleReplies>0||actionable&&repliesExpanded;
    bool showInput=actionable&&directExpanded;
    int available=Math.Max(1,ClientSize.Width-grid.Padding.Horizontal-SystemInformation.VerticalScrollBarWidth);
    int columns=view144.Columns==1?1:available>=Scaled(260)?2:1;
    HorizontalAlignment align144=view144.Align=="left"?HorizontalAlignment.Left:HorizontalAlignment.Center;if(message.TextAlign!=align144)message.TextAlign=align144;
    int wrapWidth=Math.Max(1,available-Scaled(24));if(wrapWidth!=wrappedWidth144||points!=wrappedPoints144||lastWrapped144!=rawMessage144){int oldSelection=message.SelectionStart,oldLength=message.SelectionLength,oldLine=message.IsHandleCreated?(int)SendMessage(message.Handle,0xCE,IntPtr.Zero,IntPtr.Zero):0;bool same=lastWrapped144==rawMessage144;message.Text=KoreanWrap144.Wrap(rawMessage144,message.Font,wrapWidth);message.Select(same?Math.Min(oldSelection,message.TextLength):0,same?Math.Min(oldLength,Math.Max(0,message.TextLength-oldSelection)):0);if(same&&message.IsHandleCreated){int currentLine=(int)SendMessage(message.Handle,0xCE,IntPtr.Zero,IntPtr.Zero);SendMessage(message.Handle,0xB6,IntPtr.Zero,new IntPtr(oldLine-currentLine));}else message.ScrollToCaret();wrappedWidth144=wrapWidth;wrappedPoints144=points;lastWrapped144=rawMessage144;}
    if(replyColumns!=columns||replyDpi!=DeviceDpi||replyVisible144!=visibleReplies){
     replyColumns=columns;replyDpi=DeviceDpi;replyVisible144=visibleReplies;replyChoices.SuspendLayout();
     replyChoices.RowCount=12;replyChoices.ColumnCount=columns;replyChoices.ColumnStyles.Clear();replyChoices.RowStyles.Clear();
     for(int i=0;i<columns;i++)replyChoices.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100f/columns));
     var picks=replyChoices.Controls.Cast<Control>().ToArray();
     for(int i=0;i<picks.Length;i++){replyChoices.SetColumnSpan(picks[i],1);replyChoices.SetCellPosition(picks[i],new TableLayoutPanelCellPosition(i%columns,i/columns));}

     int rows=(visibleReplies+columns-1)/columns;for(int i=0;i<picks.Length;i++)picks[i].Visible=i<visibleReplies;
     for(int i=0;i<12;i++)replyChoices.RowStyles.Add(new RowStyle(SizeType.Absolute,i<rows?Scaled(40):0));
     replyChoices.ResumeLayout();
    }
    // The message owns the flexible row. Optional controls have their own scroll viewport.
    int measured=TextRenderer.MeasureText(message.Text,message.Font,new Size(Math.Max(1,available-Scaled(24)),32767),TextFormatFlags.WordBreak|TextFormatFlags.TextBoxControl|TextFormatFlags.NoPrefix).Height;
    int desiredMessage=Math.Max(Scaled(44),measured+Scaled(12));
    if(message.IsHandleCreated&&message.ClientSize.Width>Scaled(100)&&message.TextLength>0){
     int actualLines=message.GetLineFromCharIndex(message.TextLength-1)+1;
     desiredMessage=Math.Max(desiredMessage,actualLines*message.Font.Height+Scaled(12));
    }
    message.ScrollBars=ScrollBars.Vertical;
    grid.RowStyles[1].SizeType=SizeType.Percent;grid.RowStyles[1].Height=100;
    string pendingText145=ReplyText145();defaultHint.Text=pendingText145.Length>0?"보낼 답신: "+pendingText145:managedPhrases==null?"답신 문구를 불러오는 중…":"보낼 답신이 없습니다. 답신 관리에서 문구를 설정하세요.";defaultHint.AccessibleName=defaultHint.Text;replyPreview145.SetToolTip(defaultHint,defaultHint.Text);
    responses.Visible=showReply;
    replyChoices.Visible=showReply;
    replyInput.Visible=showInput;
    defaultHint.Visible=actionable;manage144.Visible=repliesExpanded&&showReply;
    responses.RowStyles[0].Height=showReply?Scaled(40)*((visibleReplies+columns-1)/columns):0;
    responses.RowStyles[1].Height=repliesExpanded&&showReply?Scaled(44):0;
    int inputLines=replyInput.IsHandleCreated?replyInput.GetLineFromCharIndex(replyInput.TextLength)+1:1;
    responses.RowStyles[2].Height=0;int replyHeight=showInput?Math.Min(Scaled(100),Math.Max(Scaled(42),inputLines*replyInput.Font.Height+Scaled(14))):0;replyLine144.Visible=showInput;replyLine144.ColumnStyles[1].Width=0;replyLine144.SetColumnSpan(replyInput,2);
    replyInput.ScrollBars=inputLines>3?ScrollBars.Vertical:ScrollBars.None;
    responses.RowStyles[3].Height=0;
    repliesToggle.Text=repliesExpanded?"답신 목록 ▴":"답신 목록 ▾";directToggle144.Text=directExpanded?"직접 답신 ▴":"직접 답신 ▾";
    repliesToggle.AccessibleName=repliesToggle.Text;
    toolsToggle.Text=expanded?"기타 기능 ▴":"기타 기능 ▾";
    toolsToggle.AccessibleName=toolsToggle.Text;
    NameEntry.Visible=expanded&&!treatment;
    tools.Visible=expanded&&!treatment&&showTools;
    footer.Visible=expanded;
    register.Visible=!treatment&&showRegister;next.Visible=showNext;all.Visible=showAll;forceOne.Visible=forceAll.Visible=!treatment;
    grid.RowStyles[0].Height=Scaled(32);
    repliesToggle.Visible=actionable;directToggle144.Visible=actionable;grid.RowStyles[2].Height=0;
    bool hasTools=!treatment||showNext||showAll;
    toolsToggle.Visible=hasTools;grid.RowStyles[3].Height=hasTools||actionable?Scaled(44):0;
    grid.RowStyles[5].Height=replyHeight;grid.RowStyles[6].Height=actionable?Scaled(30):0;
    grid.RowStyles[7].Height=state.Text.Length>0?Scaled(24):0;
    bool showSend=actionable;
    replyButton.Visible=showSend;replyButton.Enabled=responses.Enabled&&pendingText145.Length>0;
    replyInput.ReadOnly=!responses.Enabled||(displayedNotice!=null&&displayedNotice.WorkReplyRequest145!=null);replyChoices.Enabled=!replyInput.ReadOnly;
    if(actionable&&replyButton.Parent!=common){if(replyButton.Parent!=null)replyButton.Parent.Controls.Remove(replyButton);common.Controls.Add(replyButton,1,0);}
    common.ColumnStyles[0].Width=showSend||treatment?40:100;common.ColumnStyles[1].Width=showSend||treatment?60:0;
    int actionHeight=Scaled(50);
    popupLayout.RowStyles[0].Height=0;popupLayout.RowStyles[2].Height=actionHeight;
    acknowledge.Padding=new Padding(grid.Padding.Left,Scaled(3),grid.Padding.Right,Scaled(5));
    int footerCount=2+(showRegister?1:0)+(showNext?1:0)+(showAll?1:0);
    optionsLayout.RowStyles[0].Height=showReply?(int)responses.RowStyles.Cast<RowStyle>().Sum(row=>row.Height)+Scaled(5):0;
    optionsLayout.RowStyles[1].Height=expanded&&!treatment?Scaled(118):0;
    optionsLayout.RowStyles[2].Height=expanded&&!treatment&&showTools?SizeButtons(tools,2,2):0;
    optionsLayout.RowStyles[3].Height=expanded?SizeButtons(footer,narrow?2:3,treatment?(showNext?1:0)+(showAll?1:0):footerCount):0;
    int optionContent=(int)optionsLayout.RowStyles.Cast<RowStyle>().Sum(row=>row.Height);
    int fixedHeight=CompactCaptionHeight+grid.Padding.Vertical+actionHeight+Padding.Vertical+Scaled(12)+(int)(grid.RowStyles[0].Height+grid.RowStyles[2].Height+grid.RowStyles[3].Height+grid.RowStyles[5].Height+grid.RowStyles[6].Height+grid.RowStyles[7].Height);
    int remaining=Math.Max(0,ClientSize.Height-fixedHeight);
    // Leave room for the message even when both sections are open; scroll optional controls independently.
    int minimumMessage=Math.Max(Scaled(36),message.Font.Height+Scaled(16));int reserveOptions=Math.Min(optionContent,Math.Min(Scaled(100),Math.Max(0,remaining-minimumMessage)/3));
    int optionHeight=optionContent==0?0:Math.Min(optionContent,Math.Max(0,remaining-Math.Min(desiredMessage,Math.Max(minimumMessage,remaining-reserveOptions))));
    optionsLayout.Height=optionContent;
    optionsViewport.AutoScrollMinSize=new Size(0,optionContent);
    optionsViewport.Visible=optionContent>0;
    grid.RowStyles[4].Height=optionHeight;
    var screen=Screen.FromControl(this).WorkingArea;
    int screenClient=Math.Max(1,screen.Height-(Height-ClientSize.Height)-Scaled(16));
    int targetOptions=optionContent;
    desiredClientHeight=Math.Min(screenClient,view144.Mode=="fit"?Math.Max(fixedHeight+minimumMessage,Math.Min(Scaled(view144.Height),Math.Max(Scaled(205),fixedHeight+desiredMessage+targetOptions))):Scaled(view144.Height));
    var required=SizeFromClientSize(new Size(Scaled(304),Math.Min(screenClient,Math.Max(Scaled(205),fixedHeight+message.Font.Height+Scaled(24)+(optionContent>0?Scaled(60):0)))));
    MinimumSize=new Size(Math.Min(screen.Width,required.Width),Math.Min(screen.Height,required.Height));LayoutMenus145();
   }finally{responses.ResumeLayout();optionsLayout.ResumeLayout();grid.ResumeLayout();popupLayout.ResumeLayout();layoutActive=false;}
  }
  int SizeButtons(FlowLayoutPanel row,int columns,int count){
   if(count==0)return 0;
   int gap=Scaled(2),height=Scaled(39),visibleWidth=ClientSize.Width-grid.Padding.Horizontal-SystemInformation.VerticalScrollBarWidth;
   int width=Math.Max(Scaled(72),visibleWidth/columns-2*gap);
   foreach(Control button in row.Controls){button.Size=new Size(width,height);button.Margin=new Padding(gap);}
   return ((count+columns-1)/columns)*(height+2*gap);
  }
  void SizePopup(Rectangle area,bool setWidth){
   if(setWidth){
    int width=Scaled(Math.Max(304,Math.Min(1600,PopupView144.For(popupOptions).Width)));
    ClientSize=new Size(Math.Min(width,area.Width-16),ClientSize.Height);
    ArrangePopup();
   }
   ArrangePopup();
   int height=Math.Max(1,desiredClientHeight);
   ClientSize=new Size(ClientSize.Width,Math.Min(height,Math.Max(1,area.Height-(Height-ClientSize.Height)-16)));
   ArrangePopup();
   Location=new Point(Math.Max(area.Left,Math.Min(Left,area.Right-Width)),Math.Max(area.Top,Math.Min(Top,area.Bottom-Height)));
  }
  public void Present(Notice n,int total,Options o,string status,bool connected,bool busy,int pendingCalls=0){
   popupOptions=o;view144=PopupView144.For(o);
   if(Owner!=null)Owner=null;
   if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;

   NameEntry.SetAvailable(connected&&!busy);TopMost=o.DockTopMost;
   actionable=!n.PatientInactive&&!n.SystemNotice&&!n.ResponseOnly&&!n.Treatment;
   bool can=actionable&&!busy&&(connected||n.Demo);
   heading.Text=n.Treatment?"치료 종료 알림":NoticeStyle.Sender(n,o);heading.ForeColor=NoticeStyle.Color(n,o);
   detail.Text=NoticeStyle.Time(n)+(total>1?"  ·  "+total+"건":"");
   bool newNotice=displayedNotice!=n;if(newNotice&&displayedNotice!=null){displayedNotice.ReplyCaret145=replyInput.SelectionStart;displayedNotice.ReplyLength145=replyInput.SelectionLength;displayedNotice.MessageLine145=message.IsHandleCreated?(int)SendMessage(message.Handle,0xCE,IntPtr.Zero,IntPtr.Zero):0;}
   string nextMessage=n.Text??"";
   bool changedMessage=rawMessage144!=nextMessage;
   if(newNotice){repliesExpanded=n.PopupReplies145??view144.Replies;directExpanded=n.PopupDirect145??view144.Direct;o.PopupToolsExpanded=n.PopupTools145??view144.Tools;optionsViewport.AutoScrollPosition=Point.Empty;}
   if(changedMessage||newNotice){rawMessage144=nextMessage;wrappedWidth144=-1;}
   message.ForeColor=Theme.Ink;
   state.Text=busy?status:n.WorkReplyError??status;claim.Text=String.IsNullOrEmpty(n.ClaimName)?"제가 처리할게요":"담당: "+n.ClaimName;
   claim.Enabled=can;tools.Enabled=!busy;showTools=!n.SystemNotice;tools.Controls[1].Enabled=actionable;
   readNotice.Text=n.WorkReadSaved?"읽음":"읽음 표시";
   readNotice.Enabled=connected&&!n.Demo&&!n.Treatment&&!n.SystemNotice&&!n.WorkReadSaved;
   readNotice.Visible=!n.Treatment;
   var previous=common.GetControlFromPosition(1,0);
   if(n.Treatment){if(previous!=treatmentRead){if(previous!=null)common.Controls.Remove(previous);common.Controls.Add(treatmentRead,1,0);}}else if(previous==treatmentRead)common.Controls.Remove(treatmentRead);
   replyButton.Visible=actionable;replyButton.Enabled=can;
   treatmentRead.Visible=n.Treatment;treatmentRead.Enabled=!busy&&(connected||n.Demo);
   common.ColumnStyles[0].Width=actionable||n.Treatment?40:100;common.ColumnStyles[1].Width=actionable||n.Treatment?60:0;
   responses.Enabled=can;showRegister=actionable&&String.IsNullOrEmpty(n.QueueId)&&!String.IsNullOrEmpty(n.Name);
   register.Enabled=can&&!n.RegistrationDone;register.Text=n.RegistrationDone?"대기 확인 완료":"대기등록 확인";
   close.Text="닫기";close.Enabled=!busy;next.Enabled=all.Enabled=!busy;showNext=total>1;showAll=n.Treatment;
   if(displayedNotice!=n){
    displayedNotice=n;replyInput.Text=n.WorkReplyDraft??"";SelectReply(n.WorkReplySelection??"");
    replyInput.Select(Math.Min(n.ReplyCaret145,replyInput.TextLength),Math.Min(n.ReplyLength145,Math.Max(0,replyInput.TextLength-n.ReplyCaret145)));PaintReplyPhrases(o);
   }
   if(!resizing){
    ArrangePopup();
    if(!Visible){
     placing=true;
     try{
      var screen=Screen.AllScreens.FirstOrDefault(x=>x.DeviceName==o.Monitor)??Screen.FromHandle(GetForegroundWindow());
      var area=screen.WorkingArea;
      Location=area.Location;SizePopup(area,true);
      var target=o.HasPlacement?new Point(o.PopupX,o.PopupY):o.Position=="right"?new Point(area.Right-Width-16,area.Top+16):new Point(area.Left+(area.Width-Width)/2,area.Top+(area.Height-Height)/2);
      Location=new Point(Math.Max(area.Left,Math.Min(target.X,area.Right-Width)),Math.Max(area.Top,Math.Min(target.Y,area.Bottom-Height)));
      Show();
      SizePopup(area,false);
     }finally{placing=false;}
    }else if(newNotice||changedMessage||(!o.HasPlacement&&appliedWidth!=o.Width)||autoSizedTreatment!=n.Treatment)SizePopup(Screen.FromControl(this).WorkingArea,!o.HasPlacement&&appliedWidth!=o.Width);
    autoSizedTreatment=n.Treatment;
    appliedWidth=o.Width;
   }
   if(newNotice&&n.MessageLine145>0&&message.IsHandleCreated)SendMessage(message.Handle,0xB6,IntPtr.Zero,new IntPtr(n.MessageLine145-(int)SendMessage(message.Handle,0xCE,IntPtr.Zero,IntPtr.Zero)));
   SetWindowPos(Handle,new IntPtr(o.DockTopMost?-1:-2),0,0,0,0,0x0010|0x0001|0x0002|0x0040);
  }
  public void SetReplyCatalog(string[] phrases,string modeDefault=""){
   managedPhrases=phrases;managedDefault=modeDefault??"";if(popupOptions==null||displayedNotice==null)return;
   PaintReplyPhrases(popupOptions);ArrangePopup();
  }
  void PaintReplyPhrases(Options o){
   var saved=(o.QuickCalls??new List<QuickCall>()).Where(x=>x.Enabled&&!String.IsNullOrEmpty(x.Template))
    .Select(x=>x.Template.Replace("{name}","환자분")).Where(x=>x.Length<=200);
   var phrases=(managedPhrases??defaultReplies.Concat(saved).Distinct().Take(12).ToArray()).Distinct().Take(12).ToArray();
   var ordered=(PopupView144.For(o).PrimaryPhrases??"").Split(new[]{'\r','\n'},StringSplitOptions.RemoveEmptyEntries).Where(p=>phrases.Contains(p)).Distinct().ToArray();phrases=ordered.Concat(phrases.Where(p=>!ordered.Contains(p))).ToArray();
   int index=0;
   foreach(SoftButton pick in replyChoices.Controls){
    bool exists=index<phrases.Length;pick.Tag=exists?phrases[index]:null;pick.Visible=exists;pick.Text=exists?phrases[index]:"";
    pick.Accent=exists&&pick.Text==selectedPhrase?Theme.Teal:Color.Empty;pick.Invalidate();index++;
   }
   replyCount=Math.Min(12,phrases.Length);replyColumns=0;

  }
  public void Clear(){Hide();displayedNotice=null;repliesExpanded=false;if(popupOptions!=null)popupOptions.PopupToolsExpanded=false;replyInput.Clear();rawMessage144="";wrappedWidth144=-1;message.Clear();heading.Text="";}
 }
 public sealed partial class MainWindow {
  readonly List<CheckBox> quickEnabled=new List<CheckBox>();readonly List<TextBox> quickLabels=new List<TextBox>(),quickTemplates=new List<TextBox>();readonly List<ComboBox> quickTargets=new List<ComboBox>(),quickStatuses=new List<ComboBox>();
  void BuildQuickCalls(FlowLayoutPanel root){
   Theme.Heading(root,"우리 병원 응답 버튼","기본 상태 버튼은 유지됩니다. 추가 호출 버튼은 최대 4개까지 설정할 수 있습니다.");
   root.Controls.Add(new Label{Text="버튼마다 전달 문구·수신 구역·변경할 상태를 선택하세요.\n{name}은 환자 이름으로 바뀝니다. 전송 전 문구와 수신 구역을 확인합니다.",Size=new Size(630,56),Margin=new Padding(4,0,4,16)});
   for(int i=0;i<4;i++){
    var q=options.QuickCalls!=null&&i<options.QuickCalls.Count?options.QuickCalls[i]:new QuickCall{Label=new[]{"5분 후 입실","접수 확인","치료실 문의","준비 후 호출"}[i],Template=new[]{"{name}님 5분 후 입실해 주세요.","{name}님 접수 내용을 확인해 주세요.","{name}님 관련하여 치료실로 연락해 주세요.","{name}님 준비가 완료되면 다시 호출하겠습니다."}[i]};
    var card=new Panel{Width=650,Height=286,Margin=new Padding(2,4,2,16)};Theme.Card(card);root.Controls.Add(card);
    var enabled=new CheckBox{Text="추가 버튼 "+(i+1)+" 사용",Checked=q.Enabled,Location=new Point(24,20),AutoSize=true};card.Controls.Add(enabled);quickEnabled.Add(enabled);
    var label=new TextBox{Text=q.Label,MaxLength=14,Location=new Point(24,82),Width=280};var target=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(330,82),Width=290};target.Items.AddRange(new object[]{"안내데스크","물리치료실","도수치료실"});target.SelectedIndex=q.Target=="therapy"?1:q.Target=="manual"?2:0;
    card.Controls.Add(new Label{Text="버튼 이름 · 최대 14자",Location=new Point(24,56),Size=new Size(280,24)});card.Controls.Add(new Label{Text="호출을 받을 구역",Location=new Point(330,56),Size=new Size(290,24)});
    var template=new TextBox{Text=q.Template,MaxLength=120,Location=new Point(24,154),Width=596};card.Controls.Add(new Label{Text="전달할 문구 · 예: {name}님 5분 후 입실해 주세요.",Location=new Point(24,128),Size=new Size(596,24)});
    card.Controls.Add(label);card.Controls.Add(target);card.Controls.Add(template);quickLabels.Add(label);quickTargets.Add(target);quickTemplates.Add(template);
    card.Controls.Add(new Label{Text="버튼을 눌렀을 때 처리할 상태",Location=new Point(24,202),Size=new Size(596,24)});var action=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Location=new Point(24,230),Width=596};action.Items.AddRange(new object[]{"문구만 전송 · 원래 상태 유지","확인으로 변경 + 문구 전송","잠시 대기로 변경 + 문구 전송","입실 가능으로 변경 + 문구 전송"});action.SelectedIndex=q.Status=="acknowledged"?1:q.Status=="hold"?2:q.Status=="ready"?3:0;card.Controls.Add(action);quickStatuses.Add(action);
   }
   var save=new SoftButton{Text="응답 버튼 저장",Width=240};Theme.Button(save,true);save.Click+=(s,e)=>{try{SaveOptions();SetStatus("응답 버튼을 저장했습니다.");}catch(Exception ex){Problem(ex);}};root.Controls.Add(save);
  }
  List<QuickCall> ReadQuickCalls(){var items=new List<QuickCall>();for(int i=0;i<quickEnabled.Count;i++){var q=new QuickCall{Enabled=quickEnabled[i].Checked,Label=quickLabels[i].Text.Trim(),Template=quickTemplates[i].Text.Trim(),Status=new[]{"none","acknowledged","hold","ready"}[quickStatuses[i].SelectedIndex],Target=quickTargets[i].SelectedIndex==1?"therapy":quickTargets[i].SelectedIndex==2?"manual":"frontdesk"};QuickCall.Validate(q);items.Add(q);}return items;}
  async Task SendQuickCall(QuickCall q){
   if(responding||pending.Count==0||locked)return;var n=pending[selected];if(String.IsNullOrEmpty(n.Name))return;int epoch=generation;responding=true;SafePresent();
   try{if(!n.Demo)RequireWorkflowServer();QuickCall.Validate(q);bool atomic=true;string behavior=atomic?"처리 상태: "+NoticeStyle.Status(q.Status):"원래 호출 상태 유지";
    if(n.ActionRequest!=null){if(MessageBox.Show(popup,"이전 상태 변경 요청의 결과가 확인되지 않았습니다.\n선택한 새 버튼 대신 이전 요청을 재확인할까요?","전송 재확인",MessageBoxButtons.YesNo)!=DialogResult.Yes)return;atomic=true;}
    else{string preview=q.Template.Replace("{name}",options.Privacy?"환자":n.Name);if(MessageBox.Show(popup,"수신: "+StationName(q.Target)+"\n"+behavior+"\n\n"+preview,"호출 내용 확인",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;}
    if(epoch!=generation||locked)return;if(n.Demo){MessageBox.Show(popup,"테스트입니다. 서버에 전송하지 않았습니다.");return;}if(api==null||!connected)throw new Exception("서버 연결 후 다시 시도하세요.");
    var active=api;var token=connection.Token;Dictionary<string,object> result;
    if(atomic){
     Dictionary<string,object> capability;try{capability=await active.Json("/api/signal/capabilities",null,token);}catch(ApiException ex){if(ex.Status==404)throw new Exception("서버에 동봉된 시그널 확장을 먼저 적용하세요. 상태나 문구는 아직 전송하지 않았습니다.");throw;}
     if(epoch!=generation||locked)return;object v;if(!capability.TryGetValue("atomicAction",out v)||Convert.ToInt32(v)!=1)throw new Exception("서버 시그널 확장 버전을 확인하세요.");
     if(n.ActionRequest==null){var body=n.Response(q.Status=="none"?"acknowledged":q.Status);body["status"]=q.Status;body["calledAt"]=n.At;body["requestId"]=Guid.NewGuid().ToString();body["template"]=q.Template;body["targetStation"]=q.Target;n.ActionRequest=body;}
     result=await active.Json("/api/signal/action",n.ActionRequest,token);object ok;if(!result.TryGetValue("atomic",out ok)||!Object.Equals(ok,true))throw new Exception("서버 저장 결과를 확인하지 못했습니다.");
     if(epoch==generation){string savedStatus=Protocol.Str(n.ActionRequest,"status");n.ActionRequest=null;if(savedStatus!="none")DismissLocally(new[]{n});bell.Stop();}
    }else result=await active.Json("/api/desk/announce",new {name=n.Name,template=q.Template,targetStation=q.Target,callKind="general"},token);
    if(epoch!=generation)return;object replay;bool replayed=result.TryGetValue("replayed",out replay)&&Object.Equals(replay,true);
    MessageBox.Show(popup,replayed?"이전 요청이 정상 저장된 것을 확인했습니다. 중복 호출하지 않았습니다.":atomic?"처리 상태와 호출 문구를 함께 저장했습니다.":"추가 호출을 저장했습니다. 원래 호출 상태는 유지됩니다.","처리 완료");
   }catch(Exception ex){if(epoch==generation){var a=ex as ApiException;if(a!=null&&a.Status>=400&&a.Status<500)n.ActionRequest=null;MessageBox.Show(popup,ex.Message+"\n결과가 불명확한 상태 변경은 같은 요청으로 재확인합니다. 자동 전송하지 않습니다.","호출 전송 확인");}}
   finally{responding=false;if(epoch==generation)SafePresent();}
  }
  void RequireWorkflowServer(){Version v;if(api==null||!Version.TryParse(api.Version,out v)||v<new Version(1,9,101))throw new Exception("이 기능은 병원 서버 v1.9.101 이상이 필요합니다. 서버를 먼저 업데이트하세요.");}
  async Task RegisterWaiting(){
   if(responding||pending.Count==0||locked)return;var n=pending[selected];if(n.Demo){MessageBox.Show(popup,"테스트 알림은 환자를 등록하지 않습니다.");return;}if(api==null||!connected||String.IsNullOrEmpty(n.Name))return;
   var active=api;var token=connection.Token;int epoch=generation;responding=true;SafePresent();
   try{
    RequireWorkflowServer();var matches=await active.Json("/api/desk/patient-match",new {name=n.Name},token);if(epoch!=generation||locked)return;
    using(var dialog=new WaitingDialog(n,matches,options.Privacy)){
     dialog.Submit=async body=>{var result=await active.Json("/api/desk/register-waiting",body,token);if(epoch!=generation||locked)throw new Exception("연결 상태가 변경되었습니다. 현황판에서 등록 결과를 확인하세요.");n.RegistrationDone=true;return result;};dialog.ShowDialog(popup);
    }
   }catch(Exception ex){if(epoch==generation)MessageBox.Show(popup,ex.Message+"\n서버에 대기등록 기능이 없으면 서버 업데이트가 필요합니다.","대기등록 확인");}
   finally{responding=false;if(epoch==generation)SafePresent();}
  }
 }
 public sealed class WaitingDialog : BrandWindow {
  sealed class Candidate {public string Id,Chart;public bool Queue;public override string ToString(){return (Queue?"기존 대기":"환자 차트")+" · "+(String.IsNullOrEmpty(Chart)?"차트번호 없음":Chart);}}
  public Func<Dictionary<string,object>,Task<Dictionary<string,object>>> Submit;
  public WaitingDialog(Notice notice,Dictionary<string,object> matches,bool privacy,bool standalone=false,List<QuickCall> templates=null,string initialTemplate=null,string initialTarget=null){
   UseCompactHeader=true;Text="대기등록 · 환자 확인";Size=new Size(640,740);MinimumSize=Size;StartPosition=FormStartPosition.CenterParent;BackColor=Theme.Background;Font=new Font("Malgun Gothic",10);AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;MaximizeBox=false;MinimizeBox=false;
   var root=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(24),AutoScroll=true};Controls.Add(root);
   root.Controls.Add(new Label{Text=(privacy?"환자":notice.Name)+" · 대기등록 확인",AutoSize=true,Font=new Font(Font.FontFamily,15,FontStyle.Bold),Margin=new Padding(4,4,4,16)});
   root.Controls.Add(new Label{Text="동명이인은 차트번호로 확인하세요. 기존 대기·입실 상태는 서버가 재확인합니다.\n"+(standalone?"아래에서 대기등록만 / 호출만 / 등록 후 호출을 선택하세요.":"등록하면 해당 치료실로 대기 호출도 전송됩니다."),Size=new Size(540,54)});
   var choices=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=530,Margin=new Padding(4,12,4,12)};var patientIds=new List<string>();var queueIds=new List<string>();
   foreach(string key in new[]{"matches","queueMatches"}){object rows;if(matches.TryGetValue(key,out rows)&&rows is System.Collections.IEnumerable)foreach(var item in (System.Collections.IEnumerable)rows){var d=item as Dictionary<string,object>;if(d==null)continue;string id=Protocol.Str(d,"id");if(id.Length==0)continue;choices.Items.Add(new Candidate{Id=id,Chart=Protocol.Str(d,"chart"),Queue=key=="queueMatches"});(key=="matches"?patientIds:queueIds).Add(id);}}
   choices.Items.Add("위 목록과 다른 환자 · 이름으로 신규 대기등록");root.Controls.Add(choices);if(choices.Items.Count==1)choices.SelectedIndex=0;
   var confirm=new CheckBox{Text="차트번호 또는 다른 환자임을 직접 확인했습니다.",AutoSize=true,Margin=new Padding(4,12,4,12)};root.Controls.Add(confirm);
   var target=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=530};target.Items.AddRange(new object[]{"물리치료실 대기 호출","도수치료실 대기 호출"});target.SelectedIndex=notice.TargetStation=="manual"?1:0;root.Controls.Add(target);
   var mode=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=530};mode.Items.AddRange(new object[]{"대기등록 후 호출","대기등록만","호출만 · 대기등록하지 않음"});mode.SelectedIndex=0;if(standalone)root.Controls.Add(mode);
   var callTemplate=new TextBox{Width=530,MaxLength=120,Text=String.IsNullOrWhiteSpace(initialTemplate)?"{name}님 물리치료 대기 중입니다.":initialTemplate};
   if(standalone){root.Controls.Add(new Label{Text="호출 문구 · {name}은 입력한 이름으로 바뀝니다",AutoSize=true});var saved=new ComboBox{Width=530,DropDownStyle=ComboBoxStyle.DropDownList};var presets=new List<QuickCall>{new QuickCall{Label="물리치료 대기",Template="{name}님 물리치료 대기 중입니다."},new QuickCall{Label="수액 + 물리치료",Template="{name}님 수액과 물리치료 있습니다."},new QuickCall{Label="체외충격파 대기",Template="{name}님 체외충격파 대기 중입니다."},new QuickCall{Label="환복 중",Template="{name}님 옷 갈아입으러 갔습니다."}};if(templates!=null)presets.AddRange(templates.Where(x=>x.Enabled));foreach(var item in presets)saved.Items.Add(item.Label);saved.SelectedIndexChanged+=(s,e)=>{if(saved.SelectedIndex>=0)callTemplate.Text=presets[saved.SelectedIndex].Template;};root.Controls.Add(saved);root.Controls.Add(callTemplate);root.Controls.Add(new Label{Text="응답 버튼 설정에 저장한 문구도 위 목록에서 선택할 수 있습니다.",AutoSize=true});}
   var info=new Label{Text="확인 후 등록하세요. 환자 정보는 임의로 추정하지 않습니다.",Size=new Size(530,64),Margin=new Padding(4,16,4,8)};root.Controls.Add(info);
   var button=new SoftButton{Text="확인 후 대기등록 · 호출",Width=320};Theme.Button(button,true);root.Controls.Add(button);bool sending=false;mode.SelectedIndexChanged+=(s,e)=>{button.Text=new[]{"확인 후 대기등록 · 호출","확인 후 대기등록만","확인 후 호출만"}[mode.SelectedIndex];};
   if(notice.RegistrationRequest!=null){choices.Enabled=confirm.Enabled=target.Enabled=mode.Enabled=false;callTemplate.Enabled=false;info.Text="이전 요청의 결과를 확인하지 못했습니다. 같은 요청으로 재확인합니다.";button.Text="이전 등록 요청 재확인";}
   FormClosing+=(s,e)=>{if(sending)e.Cancel=true;};
   button.Click+=async(s,e)=>{
    if(sending)return;
    string custom=callTemplate.Text.Trim();if(standalone&&(custom.Length<9||custom.Length>120||custom.Split(new[]{"{name}"},StringSplitOptions.None).Length!=2||custom.Any(c=>Char.IsControl(c)||c=='<'||c=='>'))){info.Text="문구에 {name}을 한 번 포함하여 9~120자 한 줄로 작성하세요.";return;}
    if(notice.RegistrationRequest==null){if(choices.SelectedIndex<0||!confirm.Checked){info.Text="환자를 선택하고 확인 항목을 체크하세요.";return;}
     var c=choices.SelectedItem as Candidate;var body=new Dictionary<string,object>{{"requestId",Guid.NewGuid().ToString()},{"name",notice.Name},{"targetStation",target.SelectedIndex==2?"frontdesk":target.SelectedIndex==1?"manual":"therapy"},{"sourceMode","staff"},{"identityStatus",c!=null&&!c.Queue?"confirmed":"unresolved"}};
     if(c!=null){if(c.Queue){body["queueId"]=c.Id;body["queueChart"]=c.Chart;}else{body["patientId"]=c.Id;body["chart"]=c.Chart;}}else{body["differentPatientIds"]=patientIds.ToArray();body["differentQueueIds"]=queueIds.ToArray();}if(standalone){body["template"]=custom;body["op"]="dispatch";body["mode"]=mode.SelectedIndex==1?"register":mode.SelectedIndex==2?"call":"both";}notice.RegistrationRequest=body;
    }
    sending=true;button.Enabled=false;choices.Enabled=confirm.Enabled=target.Enabled=mode.Enabled=false;callTemplate.Enabled=false;info.Text="서버에서 대기 상태를 확인하고 있습니다…";
    try{var result=await Submit(notice.RegistrationRequest);object raw;var registration=result.TryGetValue("registration",out raw)?raw as Dictionary<string,object>:null;string status=registration==null?"":Protocol.Str(registration,"status");MessageBox.Show(this,standalone&&status=="bed"?"이미 입실한 환자입니다. 중복 대기는 등록하지 않았습니다."+(Convert.ToString(notice.RegistrationRequest["mode"])=="register"?" 호출은 전송하지 않았습니다.":" 치료실에 확인 호출을 전송했습니다."):standalone?(Convert.ToString(notice.RegistrationRequest["mode"])=="call"?"호출을 전송했습니다. 대기는 등록하지 않았습니다.":Convert.ToString(notice.RegistrationRequest["mode"])=="register"?"대기 상태를 확인·등록했습니다. 호출은 전송하지 않았습니다.":"대기 상태 확인·등록과 호출을 완료했습니다."):status=="bed"?"이미 입실한 환자입니다. 중복 대기는 등록하지 않았으며 치료실에 확인 호출을 보냈습니다.":status=="waiting"?"기존 대기를 확인했습니다. 중복 등록 없이 대기 호출을 보냈습니다.":"대기등록과 호출을 완료했습니다.");sending=false;DialogResult=DialogResult.OK;Close();}
    catch(Exception ex){var error=ex as ApiException;if(error!=null&&error.Status>=400&&error.Status<500){notice.RegistrationRequest=null;choices.Enabled=confirm.Enabled=target.Enabled=mode.Enabled=true;callTemplate.Enabled=true;confirm.Checked=false;info.Text=ex.Message+"\n선택을 다시 확인하세요. 환자 정보가 바뀌었다면 창을 닫고 다시 여세요.";button.Text="확인 후 대기등록 · 호출";}else{info.Text=ex.Message+"\n결과가 불명확하면 같은 요청으로 재확인하세요.";button.Text="같은 요청으로 재확인";}}
    finally{sending=false;button.Enabled=true;}
   };
  }
 }
}

namespace RefoumReceiver {
 public static class QuickPatientRequest {
  public static List<Dictionary<string,object>> Choices(Dictionary<string,object> matches){var list=new List<Dictionary<string,object>>();foreach(string key in new[]{"matches","queueMatches"}){object raw;if(!matches.TryGetValue(key,out raw)||!(raw is System.Collections.IEnumerable))continue;foreach(var item in (System.Collections.IEnumerable)raw){var row=item as Dictionary<string,object>;if(row==null||Protocol.Str(row,"id").Length==0)continue;var choice=new Dictionary<string,object>(row);choice["queue"]=key=="queueMatches";list.Add(choice);}}return list;}
  public static Dictionary<string,object> Build(string name,string template,string target,string source,Dictionary<string,object> matches,int index,string requestId){
   name=(name??"").Normalize().Trim();if(name.Length==0||name.Length>40)throw new ArgumentException("환자 이름을 입력하세요.");if(target!="therapy"&&target!="manual"&&target!="frontdesk")throw new ArgumentException("호출할 치료실을 설정하세요.");QuickCall.Validate(new QuickCall{Enabled=true,Label="기본 호출",Template=template,Target=target});Guid guid;if(!Guid.TryParse(requestId,out guid))throw new ArgumentException("요청 번호가 올바르지 않습니다.");
   var choices=Choices(matches);if(index<0||index>choices.Count)throw new ArgumentException("차트번호를 선택하거나 다른 환자임을 확인하세요.");
   var body=new Dictionary<string,object>{{"name",name},{"template",template},{"targetStation",target},{"sourceMode",source},{"callKind","patient"},{"requestId",requestId},{"identityStatus","unresolved"}};
   if(index<choices.Count){var c=choices[index];if(Object.Equals(c["queue"],true)){body["queueId"]=Protocol.Str(c,"id");body["queueChart"]=Protocol.Str(c,"chart");}else{body["identityStatus"]="confirmed";body["patientId"]=Protocol.Str(c,"id");body["chart"]=Protocol.Str(c,"chart");}}
   else{body["differentPatientIds"]=choices.Where(c=>!Object.Equals(c["queue"],true)).Select(c=>Protocol.Str(c,"id")).ToArray();body["differentQueueIds"]=choices.Where(c=>Object.Equals(c["queue"],true)).Select(c=>Protocol.Str(c,"id")).ToArray();}return body;
  }
 }
 public sealed class CallPhrase {
  public string IconPlacement {get;set;} public string Title {get;set;} public string Template {get;set;} public string DisplayMode {get;set;} public string IconKey {get;set;} public string Target {get;set;} public string Background {get;set;} public string Foreground {get;set;} public string Border {get;set;}
  public CallPhrase(){Title="";Template="";DisplayMode="text";IconKey="call";Target="";}
  public static string Compact(string text){text=(text??"").Replace(" ","");var info=new System.Globalization.StringInfo(text);return info.LengthInTextElements>3?info.SubstringByTextElements(0,3):text;}
  public static void Validate(CallPhrase p,string fallback){var length=new System.Globalization.StringInfo(p.Title??"").LengthInTextElements;if(p.DisplayMode!="icon"&&(length<1||length>12))throw new ArgumentException("버튼 이름은 1~12글자로 입력하세요.");if(p.DisplayMode!="text"&&p.DisplayMode!="icon"&&p.DisplayMode!="both")throw new ArgumentException("문자 또는 아이콘을 선택하세요.");if(!CallIcons.Keys.Contains(p.IconKey))throw new ArgumentException("아이콘을 선택하세요.");QuickCall.Validate(new QuickCall{Enabled=true,Label="문구",Template=p.Template,Target=String.IsNullOrEmpty(p.Target)?fallback:p.Target});}
 }
 public static class CallIcons {
  public static readonly string[] Keys={"call","wait","enter","change","desk","check","bed","help","message","xray","walk","pin"};
  public static readonly string[] Labels={"종 · 호출","시계 · 대기","문 · 입실","화살표 · 변경","안내데스크","체크 · 준비","베드","도움","말풍선","방사선","이동","위치"};
  public static string Normalize(string key){return Keys.Contains(key) ? key : "call";}
  public static string Label(string key){return Labels[Array.IndexOf(Keys,Normalize(key))];}
  public static void Draw(Graphics g,Rectangle bounds,string key,Color color){float x=bounds.X+bounds.Width/2f,y=bounds.Y+bounds.Height/2f,z=Math.Min(bounds.Width,bounds.Height)*.19f;using(var pen=new Pen(color,2f)){g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
   if(key=="wait"){g.DrawEllipse(pen,x-z,y-z,z*2,z*2);g.DrawLines(pen,new[]{new PointF(x,y-z*.6f),new PointF(x,y),new PointF(x+z*.6f,y)});}
   else if(key=="enter"){g.DrawRectangle(pen,x,y-z,z,z*2);g.DrawLine(pen,x-z,y,x+z*.5f,y);g.DrawLines(pen,new[]{new PointF(x,y-z*.5f),new PointF(x+z*.5f,y),new PointF(x,y+z*.5f)});}
   else if(key=="change"){g.DrawArc(pen,x-z,y-z,z*2,z*2,30,290);g.DrawLines(pen,new[]{new PointF(x+z*.9f,y-z*.8f),new PointF(x+z,y),new PointF(x+z*.2f,y-z*.2f)});}
   else if(key=="desk"){g.DrawRectangle(pen,x-z,y-z*.3f,z*2,z*1.3f);g.DrawEllipse(pen,x-z*.35f,y-z*1.2f,z*.7f,z*.7f);}
   else if(key=="check"){g.DrawLines(pen,new[]{new PointF(x-z,y),new PointF(x-z*.25f,y+z*.7f),new PointF(x+z,y-z*.8f)});}
   else if(key=="bed"){g.DrawLine(pen,x-z,y-z,x-z,y+z);g.DrawRectangle(pen,x-z,y-z*.35f,z*2,z*.85f);g.DrawLine(pen,x+z,y+z*.5f,x+z,y+z);}
   else if(key=="help"){g.DrawEllipse(pen,x-z,y-z,z*2,z*2);g.DrawArc(pen,x-z*.4f,y-z*.55f,z*.8f,z*.8f,190,240);g.DrawLine(pen,x,y+z*.25f,x,y+z*.55f);}
   else if(key=="message"){g.DrawRectangle(pen,x-z,y-z*.85f,z*2,z*1.45f);g.DrawLine(pen,x-z*.45f,y+z*.6f,x-z*.75f,y+z);}
   else if(key=="xray"){g.DrawRectangle(pen,x-z,y-z,z*2,z*2);g.DrawLine(pen,x-z*.55f,y-z*.55f,x+z*.55f,y+z*.55f);g.DrawLine(pen,x+z*.55f,y-z*.55f,x-z*.55f,y+z*.55f);}
   else if(key=="walk"){g.DrawEllipse(pen,x-z*.3f,y-z,z*.6f,z*.6f);g.DrawLines(pen,new[]{new PointF(x,y-z*.25f),new PointF(x-z*.12f,y+z*.3f),new PointF(x-z*.65f,y+z)});g.DrawLine(pen,x-z*.12f,y+z*.3f,x+z*.65f,y+z);}
   else if(key=="pin"){g.DrawEllipse(pen,x-z*.7f,y-z,z*1.4f,z*1.4f);g.DrawLine(pen,x,y+z*.4f,x,y+z);}
   else{g.DrawArc(pen,x-z,y-z,z*2,z*2,180,180);g.DrawLine(pen,x-z,y,x-z,y+z*.6f);g.DrawLine(pen,x+z,y,x+z,y+z*.6f);g.DrawLine(pen,x-z*1.3f,y+z*.6f,x+z*1.3f,y+z*.6f);g.DrawArc(pen,x-z*.3f,y+z*.6f,z*.6f,z*.5f,0,180);}
  }}
 }
 public sealed class CallModeDialog : BrandWindow {
  public CallModeDialog(bool top){UseCompactHeader=true;Text="새 대기 · 호출";ClientSize=new Size(520,230);MinimumSize=new Size(480,220);StartPosition=FormStartPosition.CenterParent;BackColor=Theme.Background;Font=new Font("Malgun Gothic",10);TopMost=top;MaximizeBox=MinimizeBox=false;
   var root=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(20),RowCount=2,ColumnCount=1};root.RowStyles.Add(new RowStyle(SizeType.Absolute,45));root.RowStyles.Add(new RowStyle(SizeType.Percent,100));Controls.Add(root);root.Controls.Add(new Label{Text="어떤 방식으로 호출할까요?",ForeColor=Theme.Green,Font=new Font("Malgun Gothic",12,FontStyle.Regular),Dock=DockStyle.Fill});
   var cards=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2};cards.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));cards.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,50));root.Controls.Add(cards);
   foreach(bool detailed in new[]{false,true}){bool choice=detailed;var card=new Panel{Dock=DockStyle.Fill,Margin=new Padding(6),Padding=new Padding(14)};Theme.Card(card);cards.Controls.Add(card);var label=new Label{Text=choice?"전송 대상과 등록 방식까지 선택":"저장한 문구를 선택해 빠르게 호출",Dock=DockStyle.Top,Height=48,TextAlign=ContentAlignment.MiddleCenter,ForeColor=Theme.Ink};var button=new SoftButton{Text=choice?"상세 호출":"간편 호출",Dock=DockStyle.Bottom,Height=48};Theme.Button(button,!choice);card.Controls.Add(label);card.Controls.Add(button);button.Click+=(s,e)=>{DialogResult=choice?DialogResult.No:DialogResult.Yes;Close();};}
  }
 }
 public sealed class PatientCallSettingsDialog : BrandWindow {
  readonly Options options;readonly DataGridView phrases=new DataGridView();
  public PatientCallSettingsDialog(Options value){UseCompactHeader=true;options=value;Text="호출 문구 관리";ClientSize=new Size(1080,540);MinimumSize=new Size(720,440);StartPosition=FormStartPosition.CenterParent;BackColor=Theme.Background;Font=new Font("Malgun Gothic",10);MaximizeBox=MinimizeBox=false;
   var root=new TableLayoutPanel{Dock=DockStyle.Fill,Padding=new Padding(20),ColumnCount=1,RowCount=3};root.RowStyles.Add(new RowStyle(SizeType.Absolute,65));root.RowStyles.Add(new RowStyle(SizeType.Percent,100));root.RowStyles.Add(new RowStyle(SizeType.Absolute,60));Controls.Add(root);root.Controls.Add(new Label{Text="버튼: 1~12글자 또는 아이콘 · 마우스를 올리면 전체 문구를 확인합니다.\n첫 줄은 기본 호출입니다. 전체 문구에는 {name}을 한 번 포함하세요.",Dock=DockStyle.Fill,ForeColor=Theme.Green});
   phrases.Dock=DockStyle.Fill;phrases.AllowUserToAddRows=phrases.AllowUserToDeleteRows=phrases.AllowUserToResizeRows=false;phrases.RowHeadersVisible=false;phrases.SelectionMode=DataGridViewSelectionMode.FullRowSelect;phrases.MultiSelect=false;phrases.RowTemplate.Height=44;phrases.AutoSizeColumnsMode=DataGridViewAutoSizeColumnsMode.Fill;phrases.BackgroundColor=Theme.Background;
   phrases.Columns.Add(new DataGridViewTextBoxColumn{HeaderText="짧은 이름",MaxInputLength=12,FillWeight=14});var mode=new DataGridViewComboBoxColumn{HeaderText="표시",FillWeight=14};mode.Items.AddRange("문자","아이콘","함께","함께 (좌우)");phrases.Columns.Add(mode);var icon=new DataGridViewComboBoxColumn{HeaderText="아이콘 선택",FillWeight=23};icon.Items.AddRange(CallIcons.Labels);phrases.Columns.Add(icon);var target=new DataGridViewComboBoxColumn{HeaderText="수신 구역",FillWeight=20};target.Items.AddRange("물리치료실","도수치료실","안내데스크");phrases.Columns.Add(target);phrases.Columns.Add(new DataGridViewTextBoxColumn{HeaderText="저장된 전체 호출 문구",MaxInputLength=120,FillWeight=64});foreach(string heading in new[]{"배경 #RRGGBB","글자 #RRGGBB","테두리 #RRGGBB"})phrases.Columns.Add(new DataGridViewTextBoxColumn{HeaderText=heading,MaxInputLength=7,FillWeight=19});root.Controls.Add(phrases);
   var all=new List<CallPhrase>{options.PatientPrimary??new CallPhrase{Title="호출",Template=options.PatientTemplate,Target=options.PatientTarget}};all.AddRange(options.PatientPhrases??new List<CallPhrase>());foreach(var p in all)if(p!=null){string dest=String.IsNullOrEmpty(p.Target)?(!String.IsNullOrEmpty(options.PatientTarget)?options.PatientTarget:options.Station=="manual"?"manual":"therapy"):p.Target;phrases.Rows.Add(p.Title,p.DisplayMode=="icon"?"아이콘":p.DisplayMode=="both"?(p.IconPlacement=="left"?"함께 (좌우)":"함께"):"문자",CallIcons.Label(p.IconKey),dest=="frontdesk"?"안내데스크":dest=="manual"?"도수치료실":"물리치료실",p.Template,p.Background,p.Foreground,p.Border);}
   var actions=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=false};root.Controls.Add(actions);foreach(string text in new[]{"추가","삭제","위로","아래로","설정 저장"}){var b=new SoftButton{Text=text,Width=text=="설정 저장"?140:105};Theme.Button(b,text=="설정 저장");actions.Controls.Add(b);b.Click+=(s,e)=>{phrases.EndEdit();int i=phrases.CurrentRow==null?-1:phrases.CurrentRow.Index;if(text=="추가"){if(phrases.Rows.Count>=13){MessageBox.Show(this,"추가 문구는 최대 12개입니다.");return;}phrases.Rows.Add("대기","문자",CallIcons.Label("wait"),"물리치료실","{name}님 잠시만 기다려 주세요.");}else if(text=="삭제"){if(i>0)phrases.Rows.RemoveAt(i);}else if(text=="설정 저장")Save();else if(i>0){int to=i+(text=="위로"?-1:1);if(to<1||to>=phrases.Rows.Count)return;for(int c=0;c<phrases.Columns.Count;c++){object old=phrases.Rows[i].Cells[c].Value;phrases.Rows[i].Cells[c].Value=phrases.Rows[to].Cells[c].Value;phrases.Rows[to].Cells[c].Value=old;}phrases.CurrentCell=phrases.Rows[to].Cells[0];}};}
   phrases.CurrentCellDirtyStateChanged+=(s,e)=>{
    if(phrases.IsCurrentCellDirty&&phrases.CurrentCell is DataGridViewComboBoxCell)phrases.CommitEdit(DataGridViewDataErrorContexts.Commit);
   };
   phrases.CellValueChanged+=(s,e)=>{
    if(e.RowIndex<0||e.ColumnIndex!=1||!IsHandleCreated||Convert.ToString(phrases.Rows[e.RowIndex].Cells[1].Value)!="아이콘")return;
    var row=phrases.Rows[e.RowIndex];
    BeginInvoke(new Action(()=>{
     if(IsDisposed||row.Index<0||phrases.CurrentRow!=row)return;
     phrases.CurrentCell=row.Cells[2];
     phrases.BeginEdit(true);
     var dropdown=phrases.EditingControl as ComboBox;
     if(dropdown!=null)dropdown.DroppedDown=true;
    }));
   };
   var preview=new SoftButton{Width=68,Text="미리보기",FitLabel=true,Accent=Theme.Indigo,TabStop=false};
   Theme.Button(preview,true);actions.Controls.Add(preview);
   Action repaint=()=>{
    var row=phrases.CurrentRow;
    int index=row==null?-1:Array.IndexOf(CallIcons.Labels,Convert.ToString(row.Cells[2].Value));
    string display=row==null?"":Convert.ToString(row.Cells[1].Value);preview.IconKey=row!=null&&(display=="아이콘"||display.StartsWith("함께",StringComparison.Ordinal))&&index>=0?CallIcons.Keys[index]:"";preview.ShowIconAndText=display.StartsWith("함께",StringComparison.Ordinal);preview.IconAboveText=display=="함께";preview.Accent=Theme.Indigo;preview.CustomInk=Color.Empty;preview.CustomEdge=Color.Empty; if(row!=null){try{if(!String.IsNullOrWhiteSpace(Convert.ToString(row.Cells[5].Value)))preview.Accent=ColorTranslator.FromHtml(ValidateButtonColor(row.Cells[5].Value));if(!String.IsNullOrWhiteSpace(Convert.ToString(row.Cells[6].Value)))preview.CustomInk=ColorTranslator.FromHtml(ValidateButtonColor(row.Cells[6].Value));if(!String.IsNullOrWhiteSpace(Convert.ToString(row.Cells[7].Value)))preview.CustomEdge=ColorTranslator.FromHtml(ValidateButtonColor(row.Cells[7].Value));}catch(ArgumentException){}}
    preview.Text=row==null?"":CallPhrase.Compact(Convert.ToString(row.Cells[0].Value));
    preview.Invalidate();
   };
   phrases.SelectionChanged+=(s,e)=>repaint();
   phrases.CellValueChanged+=(s,e)=>repaint();
   repaint();
  }
  static string ValidateButtonColor(object raw){string value=Convert.ToString(raw).Trim();if(value.Length==0)return "";if(!System.Text.RegularExpressions.Regex.IsMatch(value,"^#[0-9a-fA-F]{6}$"))throw new ArgumentException("색상은 #RRGGBB 또는 빈 칸으로 입력하세요.");return value;}
  void Save(){try{phrases.EndEdit();var list=new List<CallPhrase>();foreach(DataGridViewRow row in phrases.Rows){string dest=Convert.ToString(row.Cells[3].Value);int icon=Array.IndexOf(CallIcons.Labels,Convert.ToString(row.Cells[2].Value));var p=new CallPhrase{Title=Convert.ToString(row.Cells[0].Value).Trim(),DisplayMode=Convert.ToString(row.Cells[1].Value)=="아이콘"?"icon":Convert.ToString(row.Cells[1].Value).StartsWith("함께",StringComparison.Ordinal)?"both":"text",IconPlacement=Convert.ToString(row.Cells[1].Value)=="함께 (좌우)"?"left":"top",IconKey=CallIcons.Keys[Math.Max(0,icon)],Target=dest=="안내데스크"?"frontdesk":dest=="도수치료실"?"manual":"therapy",Template=Convert.ToString(row.Cells[4].Value).Trim(),Background=ValidateButtonColor(row.Cells[5].Value),Foreground=ValidateButtonColor(row.Cells[6].Value),Border=ValidateButtonColor(row.Cells[7].Value)};CallPhrase.Validate(p,"therapy");list.Add(p);}var oldList=options.PatientPhrases;var oldPrimary=options.PatientPrimary;string oldText=options.PatientTemplate,oldTarget=options.PatientTarget;options.PatientPrimary=list[0];options.PatientPhrases=list.Skip(1).ToList();options.PatientTemplate=list[0].Template;options.PatientTarget=list[0].Target;try{Storage.Save(options);}catch{options.PatientPhrases=oldList;options.PatientPrimary=oldPrimary;options.PatientTemplate=oldText;options.PatientTarget=oldTarget;throw;}DialogResult=DialogResult.OK;Close();}catch(Exception ex){MessageBox.Show(this,ex.Message,"설정 확인");}}
 }
 public sealed class QuickPatientDialog : BrandWindow {
  readonly TextBox name=new TextBox(),custom=new TextBox();readonly ListBox choices=new ListBox();readonly ComboBox phrases=new ComboBox(),target=new ComboBox(),mode=new ComboBox();readonly Label info=new Label(),preview=new Label();readonly SoftButton send=new SoftButton(),settings=new SoftButton();readonly System.Windows.Forms.Timer debounce=new System.Windows.Forms.Timer();
  readonly Options options;readonly Func<string,Task<Dictionary<string,object>>> lookup;readonly Func<Dictionary<string,object>,Task<Dictionary<string,object>>> submit;readonly Action<IWin32Window> configure;readonly bool detailed;readonly string targetOverride;bool phraseChanged;
  Dictionary<string,object> matches,request;string matchedName="";int lookupEpoch;bool sending,refreshing;
  string CurrentName {get{return name.Text.Normalize().Trim();}}
  string SavedTarget {get{var p=phrases.SelectedItem as CallPhrase;return !phraseChanged&&!String.IsNullOrEmpty(targetOverride)?targetOverride:p!=null&&!String.IsNullOrEmpty(p.Target)?p.Target:!String.IsNullOrEmpty(options.PatientTarget)?options.PatientTarget:options.Station=="manual"?"manual":"therapy";}}
  string Target {get{return detailed?(target.SelectedIndex==2?"frontdesk":target.SelectedIndex==1?"manual":"therapy"):SavedTarget;}}
  string Template {get{var phrase=phrases.SelectedItem as CallPhrase;return detailed?custom.Text.Trim():phrase==null?options.PatientTemplate:phrase.Template;}}
  static Label Caption(string text){return new Label{Text=text,Size=new Size(490,24),ForeColor=Theme.Green,Margin=new Padding(4,7,4,2)};}
  public QuickPatientDialog(Options o,Func<string,Task<Dictionary<string,object>>> find,Func<Dictionary<string,object>,Task<Dictionary<string,object>>> post,Action<IWin32Window> settingsAction,string initialName=null,bool showDetails=false,string initialTemplate=null,string initialTarget=null){
   UseCompactHeader=true;targetOverride=initialTarget;options=o;lookup=find;submit=post;configure=settingsAction;detailed=showDetails;Text=detailed?"상세 호출":"간편 호출";ClientSize=new Size(560,detailed?690:585);MinimumSize=new Size(510,500);StartPosition=FormStartPosition.CenterParent;Font=new Font("Malgun Gothic",10);BackColor=Theme.Background;ForeColor=Theme.Ink;MinimizeBox=MaximizeBox=false;AutoScaleDimensions=new SizeF(96,96);AutoScaleMode=AutoScaleMode.Dpi;
   var footer=new Panel{Dock=DockStyle.Bottom,Height=68,Padding=new Padding(18,4,18,10)};send.Text="확인 후 대기등록 · 호출";send.Dock=DockStyle.Fill;Theme.Button(send,true);send.Enabled=false;footer.Controls.Add(send);Controls.Add(footer);
   var root=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,Padding=new Padding(18,10,18,10),AutoScroll=true};Controls.Add(root);root.BringToFront();
   root.Controls.Add(new Label{Text=detailed?"상세 호출 · 한 화면에서 설정":"간편 호출 · 이름과 문구를 확인하세요",Font=new Font("Malgun Gothic",12,FontStyle.Regular),ForeColor=Theme.Green,Size=new Size(490,30),Margin=new Padding(4)});
   root.Controls.Add(Caption("환자 이름"));name.Width=490;name.MaxLength=40;name.Margin=new Padding(4,2,4,3);root.Controls.Add(name);root.Controls.Add(Caption("차트번호 · 해당 환자를 선택하세요"));
   var card=new Panel{Size=new Size(490,118),Padding=new Padding(13),Margin=new Padding(4,2,4,3)};Theme.Card(card);choices.Dock=DockStyle.Fill;choices.BorderStyle=BorderStyle.None;choices.BackColor=Theme.Background;choices.ForeColor=Theme.Ink;choices.ItemHeight=30;choices.DrawMode=DrawMode.OwnerDrawFixed;choices.DrawItem+=(s,e)=>{if(e.Index<0)return;e.DrawBackground();var rect=e.Bounds;rect.Inflate(-8,0);TextRenderer.DrawText(e.Graphics,Convert.ToString(choices.Items[e.Index]),choices.Font,rect,(e.State&DrawItemState.Selected)!=0?SystemColors.HighlightText:Theme.Ink,TextFormatFlags.Left|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis);};card.Controls.Add(choices);root.Controls.Add(card);
   root.Controls.Add(Caption("자주 쓰는 문구"));phrases.Width=490;phrases.DropDownStyle=ComboBoxStyle.DropDownList;root.Controls.Add(phrases);
   if(detailed){root.Controls.Add(Caption("이번 호출 문구 · 직접 수정 가능"));custom.Width=490;custom.MaxLength=120;root.Controls.Add(custom);root.Controls.Add(Caption("수신 치료실"));target.Width=490;target.DropDownStyle=ComboBoxStyle.DropDownList;target.Items.AddRange(new object[]{"물리치료실","도수치료실","안내데스크"});target.SelectedIndex=(!String.IsNullOrEmpty(options.PatientTarget)?options.PatientTarget:options.Station=="manual"?"manual":"therapy")=="frontdesk"?2:(!String.IsNullOrEmpty(options.PatientTarget)?options.PatientTarget:options.Station=="manual"?"manual":"therapy")=="manual"?1:0;root.Controls.Add(target);root.Controls.Add(Caption("처리 방식"));mode.Width=490;mode.DropDownStyle=ComboBoxStyle.DropDownList;mode.Items.AddRange(new object[]{"대기등록 후 호출","대기등록만","호출만"});mode.SelectedIndex=0;root.Controls.Add(mode);}
   preview.Size=new Size(490,48);preview.ForeColor=Theme.Ink;preview.Padding=new Padding(6,5,0,0);root.Controls.Add(preview);settings.Text="자주 쓰는 문구 설정";settings.Width=200;Theme.Button(settings);root.Controls.Add(settings);info.Size=new Size(490,50);info.Padding=new Padding(4,6,0,0);info.Text="이름을 입력하면 차트번호를 조회합니다.";root.Controls.Add(info);
   phrases.SelectedIndexChanged+=(s,e)=>{if(refreshing)return;phraseChanged=true;var item=phrases.SelectedItem as CallPhrase;if(detailed&&item!=null)custom.Text=item.Template;Preview();};custom.TextChanged+=(s,e)=>Preview();target.SelectedIndexChanged+=(s,e)=>Preview();mode.SelectedIndexChanged+=(s,e)=>UpdateSend();
   debounce.Interval=450;debounce.Tick+=async(s,e)=>{debounce.Stop();await Find();};name.TextChanged+=(s,e)=>{lookupEpoch++;matchedName="";matches=null;choices.Items.Clear();send.Enabled=false;info.Text=CurrentName.Length==0?"환자 이름을 입력하세요.":"차트 조회 대기 중…";debounce.Stop();if(CurrentName.Length>0)debounce.Start();Preview();};choices.SelectedIndexChanged+=(s,e)=>UpdateSend();
   settings.Click+=(s,e)=>{configure(this);ReloadPhrases();UpdateSend();};send.Click+=async(s,e)=>await Send();FormClosing+=(s,e)=>{if(sending)e.Cancel=true;else{lookupEpoch++;debounce.Stop();}};ReloadPhrases();if(!String.IsNullOrEmpty(initialTemplate)){int found=-1;for(int i=0;i<phrases.Items.Count;i++){var selected=phrases.Items[i] as CallPhrase;if(selected!=null&&selected.Template==initialTemplate){found=i;break;}}if(found<0)found=phrases.Items.Add(new CallPhrase{Title="이번 간이 호출",Template=initialTemplate,Target=options.PatientTarget});phrases.SelectedIndex=found;}phraseChanged=false;Preview();if(!String.IsNullOrWhiteSpace(initialName))name.Text=initialName;
  }
  void ReloadPhrases(){string selected=phrases.SelectedIndex>0&&phrases.SelectedItem is CallPhrase?((CallPhrase)phrases.SelectedItem).Title:"";refreshing=true;phrases.Items.Clear();phrases.Items.Add(options.PatientPrimary??new CallPhrase{Title="기본 문구",Template=options.PatientTemplate,Target=options.PatientTarget});int index=0;foreach(var phrase in options.PatientPhrases??new List<CallPhrase>())if(phrase!=null){phrases.Items.Add(phrase);if(phrase.Title==selected)index=phrases.Items.Count-1;}phrases.DisplayMember="Title";phrases.SelectedIndex=index;refreshing=false;var chosen=(CallPhrase)phrases.SelectedItem;if(detailed)custom.Text=chosen.Template;Preview();}
  void UpdateSend(){send.Enabled=!sending&&matches!=null&&matchedName==CurrentName&&choices.SelectedIndex>=0;send.Text=!detailed||mode.SelectedIndex==0?"확인 후 대기등록 · 호출":mode.SelectedIndex==1?"확인 후 대기등록":"확인 후 호출";}
  void Preview(){preview.Text="→ "+(Target=="frontdesk"?"안내데스크":Target=="manual"?"도수치료실":"물리치료실")+"  ·  "+(Template??"").Replace("{name}",matches!=null&&Protocol.Str(matches,"resolvedName").Length>0?Protocol.Str(matches,"resolvedName"):CurrentName.Length>0?CurrentName:"환자 이름");}
  async Task Find(){int epoch=++lookupEpoch;string query=CurrentName;if(query.Length==0)return;info.Text="차트번호 확인 중…";try{var found=await lookup(query);if(IsDisposed||Disposing||epoch!=lookupEpoch||query!=CurrentName)return;matches=found;matchedName=query;var list=QuickPatientRequest.Choices(found);choices.Items.Clear();foreach(var c in list)choices.Items.Add((Object.Equals(c["queue"],true)?"기존 대기":"기존 환자")+" · 차트 "+(Protocol.Str(c,"chart").Length>0?Protocol.Str(c,"chart"):"번호 없음"));choices.Items.Add(list.Count>0?"위 차트와 다름 · 신규 환자":"기존 기록 없음 · 이름으로 등록");string resolved=Protocol.Str(found,"resolvedName");if(resolved.Length>0){choices.Items.Clear();choices.Items.Add(resolved+" · 차트 "+query);choices.SelectedIndex=0;info.Text="환자 이름을 확인한 뒤 호출하세요.";Preview();UpdateSend();return;}if(list.Count==0)choices.SelectedIndex=0;info.Text=list.Count>0?"차트번호 또는 다른 환자를 직접 선택하세요.":"기존 기록이 없어 이름으로 등록합니다.";UpdateSend();}catch(Exception ex){if(!IsDisposed&&!Disposing&&epoch==lookupEpoch){info.Text=ex.Message+" 이름을 다시 입력해 조회하세요.";send.Enabled=false;}}}
  void Inputs(bool enable){name.Enabled=choices.Enabled=phrases.Enabled=settings.Enabled=enable;if(detailed)custom.Enabled=target.Enabled=mode.Enabled=enable;}
  async Task Send(){if(sending)return;try{if(request==null){if(matches==null||matchedName!=CurrentName)throw new Exception("이름에 맞는 차트 조회를 완료하세요.");string resolved=Protocol.Str(matches,"resolvedName");request=QuickPatientRequest.Build(resolved.Length>0?resolved:CurrentName,Template,Target,options.Station,matches,choices.SelectedIndex,Guid.NewGuid().ToString());if(Target=="frontdesk"){request["op"]="dispatch";request["mode"]="call";}else if(detailed&&mode.SelectedIndex!=0){request["op"]="dispatch";request["mode"]=mode.SelectedIndex==1?"register":"call";}}
   sending=true;send.Enabled=false;Inputs(false);info.Text="서버에 처리 요청 중…";var result=await submit(request);object ok;if(!result.TryGetValue("ok",out ok)||!Object.Equals(ok,true))throw new Exception("전송 완료를 확인하지 못했습니다.");sending=false;DialogResult=DialogResult.OK;Close();
  }catch(Exception ex){if(IsDisposed)return;var api=ex as ApiException;if(api!=null&&api.Status>=400&&api.Status<500&&api.Status!=429){request=null;matchedName="";matches=null;Inputs(true);info.Text=ex.Message+" 차트를 다시 조회합니다.";debounce.Stop();debounce.Start();send.Enabled=false;}else if(request==null){Inputs(true);info.Text=ex.Message;UpdateSend();}else{info.Text=ex.Message+" 같은 요청으로 재확인하세요.";send.Text="이전 전송 결과 재확인";send.Enabled=true;}}finally{sending=false;}}
  protected override void Dispose(bool disposing){if(disposing){lookupEpoch++;debounce.Stop();debounce.Dispose();}base.Dispose(disposing);}
 }
}
