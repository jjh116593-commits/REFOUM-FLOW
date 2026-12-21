using System;using System.Drawing;using System.IO;using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class UnifiedWindow {
  TableLayoutPanel chromeLayout,chromeHeader,compactHeader;Panel headerContent144;
  SoftButton headerToggle,headerMenu;Label compactScreen;bool headerCollapsed,headerSizing144;
  bool captionReady181,integrated181;
  void Notify181(){
   if(!captionReady181||web==null||web.IsDisposed||web.CoreWebView2==null)return;
   try{web.CoreWebView2.PostWebMessageAsString(WindowState==FormWindowState.Maximized?"rf181:full":"rf181:window");}
   catch(Exception ex){Program.Record("CAPTION181_NOTIFY",ex);}
  }
  void Layout181(){
   bool active=captionReady181&&UseCompactHeader&&r10Tabs!=null&&!r10Tabs.IsDisposed&&r10Tabs.SelectedIndex==0;
   if(active==integrated181)return;
   integrated181=active;
   chromeLayout.SuspendLayout();
   try{
    DisplayCaption181(!active);chromeHeader.Visible=connectionLabel.Visible=!active;
    if(active)chromeLayout.RowStyles[0].Height=chromeLayout.RowStyles[1].Height=0;
    else MeasureHeader144();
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
   try{headerCollapsed=folded;commands.Visible=!folded;compactHeader.Visible=folded;headerMenu.Visible=folded;compactHeader.ColumnStyles[1].Width=folded?Math.Max(106,112*DeviceDpi/96):0;headerToggle.AccessibleName=folded?"상단 펼치기":"상단 접기";headerToggle.Text=folded?"⌄":"⌃";if(r10Tabs!=null)r10Tabs.SetHeaderCollapsed(folded);UpdateHeader142Title();SyncHeader152();}
   finally{chromeHeader.ResumeLayout(true);chromeLayout.ResumeLayout(true);MeasureHeader144();content.PerformLayout();content.Invalidate(true);}
   if(save)try{string file=Header142File;if(file!=null){Directory.CreateDirectory(Path.GetDirectoryName(file));string tmp=file+".tmp";File.WriteAllText(tmp,folded?"collapsed":"expanded");if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);}}catch(Exception ex){Program.Record("HEADER142_SAVE",ex);}
  }
  async void SyncHeader152(){
   try{if(web!=null&&web.CoreWebView2!=null)await web.CoreWebView2.ExecuteScriptAsync("document.documentElement.classList.toggle('flow-header-folded',"+(headerCollapsed?"true":"false")+")");}
   catch(Exception ex){Program.Record("HEADER152_SYNC",ex);}
  }
  void MeasureHeader144(){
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
  void UpdateHeader142Title(){Layout181();if(compactScreen==null)return;string title=r10Tabs!=null&&r10Tabs.SelectedTab!=null?r10Tabs.SelectedTab.Text:"업무";string document="";try{if(web!=null&&web.CoreWebView2!=null)document=web.CoreWebView2.DocumentTitle??"";}catch(InvalidOperationException){}bool practice=title.Contains("연습")||document.Contains("연습");compactScreen.Text=(practice?"연습 중 · ":"현재: ")+title+(headerCollapsed?" · "+connectionLabel.Text:"");}
 }
}
