using System;using System.Drawing;using System.IO;using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class UnifiedWindow {
  TableLayoutPanel chromeLayout,chromeHeader,compactHeader;Panel headerContent144;
  SoftButton headerToggle,headerMenu;Label compactScreen;bool headerCollapsed,headerSizing144;
  bool captionReady181,integrated181;
  void Notify181(){
   if(webCaption183!=null)webCaption183.Controls["Max183"].Text=WindowState==FormWindowState.Maximized?"❐":"□";
   if(!captionReady181||web==null||web.IsDisposed||web.CoreWebView2==null)return;
   try{web.CoreWebView2.PostWebMessageAsString(WindowState==FormWindowState.Maximized?"rf181:full":"rf181:window");
    web.CoreWebView2.PostWebMessageAsString(WindowState==FormWindowState.Maximized?"rf184:max":"rf184:normal");}
   catch(Exception ex){Program.Record("CAPTION181_NOTIFY",ex);}
  }
  Panel webCaption183;
  Label webTitle183;
  bool webChrome183;
  Color titleColor183=Color.FromArgb(80,107,89);
  void Tint183(Color color){
   titleColor183=color;
   if(webCaption183==null)return;
   var ink=(color.R*299+color.G*587+color.B*114)>143000?Color.Black:Color.White;
   webCaption183.BackColor=color;
   foreach(Control child in webCaption183.Controls){child.ForeColor=ink;child.BackColor=color;}
  }
  void MakeWebCaption183(){
   var bar=webCaption183=new Panel{Dock=DockStyle.Fill,Margin=Padding.Empty,AccessibleName="업무 웹 제목 표시줄"};
   webTitle183=new Label{Text="RF   FLOW     |     업무 웹",AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,Dock=DockStyle.Fill,Padding=new Padding(16,0,6,0),Font=new Font("Malgun Gothic",11,FontStyle.Bold)};
   webTitle183.MouseDown+=(s,e)=>{if(e.Button==MouseButtons.Left){if(e.Clicks==2)Caption181("rf181:max");else DragCaption181();}};
   bar.Controls.Add(webTitle183);
   Action<string,string,string,Action,int> button=(txt,desc,id,act,width)=>{
    var b=new Button{Text=txt,Name=id,AccessibleName=desc,FlatStyle=FlatStyle.Flat,Dock=DockStyle.Right,Width=(int)(width*DeviceDpi/96f),UseVisualStyleBackColor=false,Font=new Font("Malgun Gothic",width>75?9:12,FontStyle.Bold),Padding=Padding.Empty};
    b.FlatAppearance.BorderSize=0;
    if(id=="Close183")b.FlatAppearance.MouseOverBackColor=Color.FromArgb(185,55,51);
    b.Click+=(a,e)=>act();bar.Controls.Add(b);
   };
   button("베드 현황","베드 현황으로","Board183",()=>{if(r10Tabs!=null)r10Tabs.SelectedIndex=0;},100);
   button("업무 · 탭 ▾","업무와 탭 목록","Tabs183",()=>r10Tabs.ShowPageMenu(bar.Controls["Tabs183"]),110);
   button("설정","통합 설정","Prefs183",()=>Caption181("rf181:settings"),80);
   button("−","최소화","Min183",()=>Caption181("rf181:min"),46);
   button("□","최대화 또는 복원","Max183",()=>Caption181("rf181:max"),46);
   button("×","창 닫기","Close183",()=>Caption181("rf181:close"),46);
   bar.Resize+=(s,e)=>{bar.Controls["Prefs183"].Visible=bar.Width>=640*DeviceDpi/96;bar.Controls["Board183"].Visible=bar.Width>=510*DeviceDpi/96;};
   headerContent144.Controls.Add(bar);Tint183(titleColor183);
  }
  void Layout181(){
   bool active=captionReady181&&UseCompactHeader&&r10Tabs!=null&&!r10Tabs.IsDisposed;
   bool outside=active&&r10Tabs.SelectedIndex>0;
   if(active==integrated181&&outside==webChrome183)return;
   integrated181=active;webChrome183=outside;
   chromeLayout.SuspendLayout();
   try{
    // Only the trusted hospital view negotiates frame ownership. An external site
    // never receives a WebMessage channel or control of native close/drag commands.
    DisplayCaption181(!active);
    if(outside&&webCaption183==null)MakeWebCaption183();
    if(webCaption183!=null)webCaption183.Visible=outside;
    chromeHeader.Visible=!active||outside;connectionLabel.Visible=!active;
    headerToggle.Visible=!outside;
    commands.Visible=!outside&&!headerCollapsed;compactHeader.Visible=!outside&&headerCollapsed;
    if(active){
     chromeLayout.RowStyles[0].Height=outside?(int)Math.Ceiling(50*DeviceDpi/96.0):0;
     chromeLayout.RowStyles[1].Height=0;
     if(outside){webCaption183.BringToFront();chromeHeader.BackColor=titleColor183;}
    }else MeasureHeader144();
   }finally{chromeLayout.ResumeLayout(true);}
  }
  void Caption181(string value){
   if(!UseCompactHeader)return;
   if(value=="rf181:ready"||value=="rf181:reset"){
    captionReady181=value=="rf181:ready";
    Layout181();Notify181();return;
   }
   if(!integrated181)return;
   if(value=="rf181:min")WindowState=FormWindowState.Minimized;
   if(value=="rf181:max")WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
   if(value=="rf181:close")Close();
   if(value=="rf181:resize184"&&!webChrome183)ResizeEdge184();
   if(value=="rf181:drag")DragCaption181();
   if(value=="rf181:settings"&&Command!=null)Command("settings");
   if(value=="rf181:logout"&&Command!=null)Command("logout");
   if(value=="rf181:menu")headerMenu.PerformClick();
  }
  string Header142File {get{return origin==null||String.IsNullOrEmpty(identity)?null:Path.Combine(Storage.Dir,"header-v142-"+UnifiedCore.ProfileKey(origin,identity)+".txt");}}
  void BuildHeader142(TableLayoutPanel layout){
   chromeLayout=layout;layout.Margin=Padding.Empty;layout.Padding=Padding.Empty;layout.RowStyles[0].SizeType=SizeType.Absolute;layout.RowStyles[0].Height=40;
   chromeHeader=new TableLayoutPanel{Dock=DockStyle.Fill,AutoSize=false,ColumnCount=2,RowCount=1,Margin=Padding.Empty,Padding=new Padding(2)};
   chromeHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));chromeHeader.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));chromeHeader.RowStyles.Add(new RowStyle(SizeType.Percent,100));
   layout.Controls.Add(chromeHeader,0,0);headerContent144=new Panel{Dock=DockStyle.Fill,Margin=Padding.Empty,Padding=Padding.Empty};chromeHeader.Controls.Add(headerContent144,0,0);commands.AutoSize=false;commands.Dock=DockStyle.Fill;headerContent144.Controls.Add(commands);
   compactHeader=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1,Visible=false,Height=34,Margin=Padding.Empty};
   compactHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));compactHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,110));
   compactScreen=new Label{Text="현재: 업무",Dock=DockStyle.Fill,AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,Padding=new Padding(8,0,4,0),ForeColor=Theme.Green};
   headerMenu=new SoftButton{Text="업무 · 탭 ▾",Dock=DockStyle.Fill,AccessibleName="접힌 상단의 업무 이동 및 탭 목록",Height=32};Theme.Button(headerMenu);headerMenu.CompactChrome=true;headerMenu.Height=32;headerMenu.Margin=Padding.Empty;
   headerMenu.Click+=(s,e)=>{var menu=new DeferredContextMenu();foreach(string key in new[]{"flow","mini","chat","settings","logout"}){string captured=key;menu.Items.Add(key=="flow"?"전체 현황":key=="mini"?"간편 업무":key=="chat"?"업무 채팅":key=="settings"?"통합 설정":"로그아웃",null,(sender,args)=>{if(Command!=null)Command(captured);});}if(CanOpen180){menu.Items.Add("탭 전환",null,(sender,args)=>r10Tabs.ShowPageMenu(headerMenu));menu.Items.Add("웹 보기 열기",null,(sender,args)=>OpenR10Link("",true));}menu.Show(headerMenu,new Point(0,headerMenu.Height));};
   compactHeader.Controls.Add(compactScreen,0,0);compactHeader.Controls.Add(headerMenu,1,0);headerContent144.Controls.Add(compactHeader);
   headerToggle=new SoftButton{Text="⌃",Width=36,Height=32,AccessibleName="상단 접기 / 펼치기"};Theme.Button(headerToggle);headerToggle.CompactChrome=true;headerToggle.Height=30;headerToggle.Margin=new Padding(4,1,2,1);headerToggle.Click+=(s,e)=>SetHeader142(!headerCollapsed,true);chromeHeader.Controls.Add(headerToggle,1,0);
   layout.SizeChanged+=(s,e)=>MeasureHeader144();commands.ControlAdded+=(s,e)=>MeasureHeader144();commands.ControlRemoved+=(s,e)=>MeasureHeader144();DpiChanged+=(s,e)=>MeasureHeader144();Shown+=(s,e)=>MeasureHeader144();
  }
  void LoadHeader142(){bool folded=false;try{string file=Header142File;folded=file!=null&&File.Exists(file)&&File.ReadAllText(file)=="collapsed";}catch(Exception ex){Program.Record("HEADER142_LOAD",ex);}SetHeader142(folded,false);}
  void SetHeader142(bool folded,bool save){
   if(chromeLayout==null)return;chromeLayout.SuspendLayout();chromeHeader.SuspendLayout();
   try{headerCollapsed=folded;commands.Visible=!folded;compactHeader.Visible=folded;headerMenu.Visible=folded;compactHeader.ColumnStyles[1].Width=folded?Math.Max(106,112*DeviceDpi/96):0;headerToggle.AccessibleName=folded?"상단 펼치기":"상단 접기";headerToggle.Text=folded?"⌄":"⌃";if(r10Tabs!=null)r10Tabs.SetHeaderCollapsed(folded&&!integrated181);UpdateHeader142Title();SyncHeader152();}
   finally{chromeHeader.ResumeLayout(true);chromeLayout.ResumeLayout(true);MeasureHeader144();content.PerformLayout();content.Invalidate(true);}
   if(save)try{string file=Header142File;if(file!=null){Directory.CreateDirectory(Path.GetDirectoryName(file));string tmp=file+".tmp";File.WriteAllText(tmp,folded?"collapsed":"expanded");if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);}}catch(Exception ex){Program.Record("HEADER142_SAVE",ex);}
  }
  async void SyncHeader152(){
   try{if(web!=null&&web.CoreWebView2!=null)await web.CoreWebView2.ExecuteScriptAsync("document.documentElement.classList.toggle('flow-header-folded',!document.querySelector('#stdCaption')&&"+(headerCollapsed?"true":"false")+")");}
   catch(Exception ex){Program.Record("HEADER152_SYNC",ex);}
  }
  void MeasureHeader144(){
   if(webChrome183&&chromeLayout!=null){chromeLayout.RowStyles[0].Height=(int)Math.Ceiling(50*DeviceDpi/96.0);return;}
   if(integrated181||chromeLayout==null||chromeHeader==null||headerToggle==null||headerSizing144)return;
   headerSizing144=true;
   try{
    int scaleHeight=(int)Math.Ceiling((headerCollapsed?32:36)*DeviceDpi/96.0),width=Math.Max(1,chromeLayout.ClientSize.Width-chromeHeader.Padding.Horizontal-headerToggle.Width-headerToggle.Margin.Horizontal-commands.Padding.Horizontal);
    int needed=Math.Max(scaleHeight,headerToggle.Height+headerToggle.Margin.Vertical);
    if(!headerCollapsed){int row=0,rowHeight=0,total=commands.Padding.Vertical;foreach(Control c in commands.Controls){if(!c.Visible&&Visible)continue;int cw=c.Width+c.Margin.Horizontal,ch=c.Height+c.Margin.Vertical;if(row>0&&row+cw>width){total+=rowHeight;row=0;rowHeight=0;}row+=cw;rowHeight=Math.Max(rowHeight,ch);}needed=Math.Max(needed,total+rowHeight);}
    int h=needed+chromeHeader.Padding.Vertical;int status=headerCollapsed||String.IsNullOrEmpty(connectionLabel.Text)?0:Math.Max((int)Math.Ceiling(18*DeviceDpi/96.0),connectionLabel.Font.Height+2);if(chromeLayout.RowStyles[1].Height!=status)chromeLayout.RowStyles[1].Height=status;
    if(Math.Abs(chromeLayout.RowStyles[0].Height-h)>0.5f){chromeLayout.RowStyles[0].Height=h;chromeLayout.PerformLayout();}
   }finally{headerSizing144=false;}
  }
  void UpdateHeader142Title(){Layout181();if(compactScreen==null)return;string title=r10Tabs!=null&&r10Tabs.SelectedTab!=null?r10Tabs.SelectedTab.Text:"업무";string document="";try{if(web!=null&&web.CoreWebView2!=null)document=web.CoreWebView2.DocumentTitle??"";}catch(InvalidOperationException){}bool practice=title.Contains("연습")||document.Contains("연습");if(webTitle183!=null&&!webTitle183.IsDisposed)webTitle183.Text="RF   FLOW     |     업무 웹      "+connectionLabel.Text;
   compactScreen.Text=(practice?"연습 중 · ":"현재: ")+title+(headerCollapsed?" · "+connectionLabel.Text:"");}
 }
}
