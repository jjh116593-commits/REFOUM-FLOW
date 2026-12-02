using System;using System.Drawing;using System.IO;using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class UnifiedWindow {
  TableLayoutPanel chromeLayout,chromeHeader,compactHeader;
  SoftButton headerToggle,headerMenu;Label compactScreen;bool headerCollapsed;
  string Header142File {get{return origin==null||String.IsNullOrEmpty(identity)?null:Path.Combine(Storage.Dir,"header-v142-"+UnifiedCore.ProfileKey(origin,identity)+".txt");}}
  void BuildHeader142(TableLayoutPanel layout){
   chromeLayout=layout;
   chromeHeader=new TableLayoutPanel{Dock=DockStyle.Fill,AutoSize=true,ColumnCount=2,RowCount=1,Margin=Padding.Empty,Padding=new Padding(2)};
   chromeHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));chromeHeader.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
   layout.Controls.Add(chromeHeader,0,0);chromeHeader.Controls.Add(commands,0,0);
   compactHeader=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=2,RowCount=1,Visible=false,Height=34,Margin=Padding.Empty};
   compactHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));compactHeader.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,110));
   compactScreen=new Label{Text="현재: 업무",Dock=DockStyle.Fill,AutoEllipsis=true,TextAlign=ContentAlignment.MiddleLeft,Padding=new Padding(8,0,4,0),ForeColor=Theme.Green};
   headerMenu=new SoftButton{Text="업무 · 탭 ▾",Dock=DockStyle.Fill,AccessibleName="접힌 상단의 업무 이동 및 탭 목록",Height=32};Theme.Button(headerMenu);headerMenu.CompactChrome=true;headerMenu.Height=32;
   headerMenu.Click+=(s,e)=>{var menu=new DeferredContextMenu();foreach(string key in new[]{"flow","mini","chat","settings","logout"}){string captured=key;menu.Items.Add(key=="flow"?"전체 현황":key=="mini"?"간편 업무":key=="chat"?"업무 채팅":key=="settings"?"통합 설정":"로그아웃",null,(sender,args)=>{if(Command!=null)Command(captured);});}if(r10Tabs!=null){menu.Items.Add("탭 전환",null,(sender,args)=>r10Tabs.ShowPageMenu(headerMenu));menu.Items.Add("웹 보기 열기",null,(sender,args)=>OpenR10Link("",true));}menu.Show(headerMenu,new Point(0,headerMenu.Height));};
   compactHeader.Controls.Add(compactScreen,0,0);compactHeader.Controls.Add(headerMenu,1,0);chromeHeader.Controls.Add(compactHeader,0,0);
   headerToggle=new SoftButton{Text="상단 접기 ▴",Width=114,Height=32,AccessibleName="상단 접기 / 펼치기"};Theme.Button(headerToggle);headerToggle.CompactChrome=true;headerToggle.Height=32;headerToggle.Margin=new Padding(4,1,2,1);headerToggle.Click+=(s,e)=>SetHeader142(!headerCollapsed,true);chromeHeader.Controls.Add(headerToggle,1,0);
  }
  void LoadHeader142(){bool folded=false;try{string file=Header142File;folded=file!=null&&File.Exists(file)&&File.ReadAllText(file)=="collapsed";}catch(Exception ex){Program.Record("HEADER142_LOAD",ex);}SetHeader142(folded,false);}
  void SetHeader142(bool folded,bool save){
   if(chromeLayout==null)return;chromeLayout.SuspendLayout();chromeHeader.SuspendLayout();
   try{headerCollapsed=folded;commands.Visible=!folded;compactHeader.Visible=folded;headerToggle.Text=folded?"상단 펼치기 ▾":"상단 접기 ▴";if(r10Tabs!=null)r10Tabs.SetHeaderCollapsed(folded);UpdateHeader142Title();}
   finally{chromeHeader.ResumeLayout(true);chromeLayout.ResumeLayout(true);content.PerformLayout();content.Invalidate(true);}
   if(save)try{string file=Header142File;if(file!=null){Directory.CreateDirectory(Path.GetDirectoryName(file));string tmp=file+".tmp";File.WriteAllText(tmp,folded?"collapsed":"expanded");if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);}}catch(Exception ex){Program.Record("HEADER142_SAVE",ex);}
  }
  void UpdateHeader142Title(){if(compactScreen==null)return;string title=r10Tabs!=null&&r10Tabs.SelectedTab!=null?r10Tabs.SelectedTab.Text:"업무";string document="";try{if(web!=null&&web.CoreWebView2!=null)document=web.CoreWebView2.DocumentTitle??"";}catch(InvalidOperationException){}bool practice=title.Contains("연습")||document.Contains("연습");compactScreen.Text=(practice?"연습 중 · ":"현재: ")+title;}
 }
}
