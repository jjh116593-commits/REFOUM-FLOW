using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed class PopupView144 {
  public string Preset="compact",Mode="fit",Align="center",Density="compact",PrimaryPhrases="";
  public int Width=0,Height=520,Points=0,MaxPoints=48,PrimaryCount=3,Columns=0;
  public bool Direct=true,Primary=false,Replies=false,Tools=false;
  public PopupView144 Copy(){return (PopupView144)MemberwiseClone();}
  public static string Key(Options o){return (o.Server??"").Trim().TrimEnd('/')+"|"+(o.User??"").Trim();}
  public static PopupView144 For(Options o){PopupView144 v;if(o.PopupViews144==null)o.PopupViews144=new Dictionary<string,PopupView144>();if(!o.PopupViews144.TryGetValue(Key(o),out v)||v==null){v=new PopupView144{Width=Math.Max(304,o.Width),Points=Math.Max(12,Math.Min(48,o.PopupMessagePoints))};o.PopupViews144[Key(o)]=v;}v.Width=Math.Max(304,Math.Min(1600,v.Width));v.Height=Math.Max(240,Math.Min(1800,v.Height));v.Points=Math.Max(12,Math.Min(48,v.Points));v.MaxPoints=Math.Max(v.Points,Math.Min(48,v.MaxPoints));v.PrimaryCount=Math.Max(0,Math.Min(12,v.PrimaryCount));return v;}
  public static void PresetDefaults(PopupView144 v,string name){v.Preset=name;v.Direct=name!="message";v.Primary=name=="quick";v.Replies=false;v.Tools=false;}
 }
 public static class KoreanWrap144 {
  static readonly Regex Tokens=new Regex(@"안내 부탁드립니다[.!?。]?|입실 부탁드립니다[.!?。]?|잠시만 기다려\s*주세요[.!?。]?|치료 (?:중입니다|종료 후)[.!?。]?|물리치료실로 이동해 주세요[.!?。]?|\d+번 베드|\d+분 후|[^\s]+|[^\S\r\n]+",RegexOptions.CultureInvariant);
  static int Measure(string s,Font f){return TextRenderer.MeasureText(s,f,new Size(32767,32767),TextFormatFlags.SingleLine|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix).Width;}
  public static string Wrap(string text,Font font,int width){
   width=Math.Max(1,width);var output=new List<string>();foreach(string line in Regex.Split(text??"",@"\r\n|\r|\n")){
    string row="",space="";foreach(Match match in Tokens.Matches(line)){string token=match.Value;if(String.IsNullOrWhiteSpace(token)){space+=token;continue;}
     if(Measure(row+space+token,font)<=width){row+=space+token;space="";continue;}
     if(row.Length>0){output.Add(row);row="";space="";}
     if(Measure(token,font)<=width){row=token;continue;}
     foreach(string word in token.Split(' ')){if(word.Length==0)continue;if(row.Length>0&&Measure(row+" "+word,font)<=width){row+=" "+word;continue;}if(row.Length>0){output.Add(row);row="";}
      if(Measure(word,font)<=width){row=word;continue;}var chars=StringInfo.GetTextElementEnumerator(word);while(chars.MoveNext()){string item=chars.GetTextElement();if(row.Length>0&&Measure(row+item,font)>width){output.Add(row);row="";}row+=item;}
     }
    }output.Add(row+space);
   }return String.Join(Environment.NewLine,output);
  }
 }
 public sealed class PopupViewDialog144:Form {
  readonly PopupView144 draft;readonly ComboBox preset=new ComboBox(),mode=new ComboBox(),align=new ComboBox(),density=new ComboBox(),columns=new ComboBox(),sample=new ComboBox();
  readonly NumericUpDown width=new NumericUpDown(),height=new NumericUpDown(),points=new NumericUpDown(),max=new NumericUpDown(),count=new NumericUpDown();
  readonly CheckBox direct=new CheckBox(),primary=new CheckBox(),replies=new CheckBox(),tools=new CheckBox();readonly TextBox phrases=new TextBox();
  readonly Options source;Popup preview;bool loading;readonly string[] presets={"compact","quick","message"},modes={"fit","zoom","fixed"},aligns={"center","left"},densities={"compact","standard","roomy"};
  public PopupViewDialog144(Options o){source=o;draft=PopupView144.For(o).Copy();Text="호출창 화면 설정";Size=new Size(520,720);MinimumSize=new Size(360,400);StartPosition=FormStartPosition.CenterParent;Font=new Font("Malgun Gothic",10);BackColor=Theme.Background;
   var root=new FlowLayoutPanel{Dock=DockStyle.Fill,FlowDirection=FlowDirection.TopDown,WrapContents=false,AutoScroll=true,Padding=new Padding(12)};Controls.Add(root);
   Combo(root,"화면 구성",preset,new[]{"초압축형","빠른 답신형","메시지 집중형"});Combo(root,"창 크기 방식",mode,new[]{"콘텐츠 자동 맞춤","메시지 확대","사용자 지정 고정"});Num(root,"창 너비",width,304,1600);Num(root,"높이 / 최대 높이",height,240,1800);Num(root,"기본 글자 (pt)",points,12,48);Num(root,"최대 글자 (pt)",max,12,48);Combo(root,"메시지 정렬",align,new[]{"가운데","왼쪽"});Combo(root,"밀도",density,new[]{"압축","표준","여유"});Combo(root,"빠른 답신 열 수",columns,new[]{"자동","1열","2열"});Num(root,"기본 노출 답신 개수",count,0,12);
   foreach(var c in new[]{direct,primary,replies,tools}){c.AutoSize=true;root.Controls.Add(c);}
   direct.Text="직접 답신 기본 표시";primary.Text="주요 답신 기본 노출";replies.Text="답신 목록 기본 펼침";tools.Text="기타 기능 기본 펼침";
   root.Controls.Add(new Label{Text="주요 답신 순서 (기존 문구, 한 줄에 하나)",AutoSize=true});phrases.Multiline=true;phrases.Width=410;phrases.Height=65;phrases.ScrollBars=ScrollBars.Vertical;root.Controls.Add(phrases);Combo(root,"미리보기 메시지",sample,new[]{"짧은 호출","일반 호출","긴 호출"});sample.SelectedIndex=1;
   var bar=new FlowLayoutPanel{Dock=DockStyle.Bottom,Height=48,FlowDirection=FlowDirection.RightToLeft};Controls.Add(bar);bar.BringToFront();Button save=Make("저장"),cancel=Make("취소"),reset=Make("기본값"),view=Make("미리보기");bar.Controls.AddRange(new Control[]{save,cancel,reset,view});cancel.Click+=(s,e)=>{DialogResult=DialogResult.Cancel;Close();};save.Click+=(s,e)=>{Read();DialogResult=DialogResult.OK;Close();};reset.Click+=(s,e)=>{var d=new PopupView144{Width=440,Points=22};LoadValues(d);RefreshPreview();};view.Click+=(s,e)=>{Read();ShowPreview();};
   preset.SelectedIndexChanged+=(s,e)=>{if(loading)return;PopupView144.PresetDefaults(draft,presets[Math.Max(0,preset.SelectedIndex)]);loading=true;direct.Checked=draft.Direct;primary.Checked=draft.Primary;replies.Checked=draft.Replies;tools.Checked=draft.Tools;loading=false;RefreshPreview();};
   foreach(var c in new[]{mode,align,density,columns,sample})c.SelectedIndexChanged+=(s,e)=>RefreshPreview();foreach(var c in new[]{width,height,points,max,count})c.ValueChanged+=(s,e)=>RefreshPreview();foreach(var c in new[]{direct,primary,replies,tools})c.CheckedChanged+=(s,e)=>RefreshPreview();phrases.TextChanged+=(s,e)=>RefreshPreview();LoadValues(draft);FormClosed+=(s,e)=>{if(preview!=null){preview.Dispose();preview=null;}};
  }
  static Button Make(string text){var b=new SoftButton{Text=text,Width=91,Height=35};Theme.Button(b);return b;}
  static void Combo(FlowLayoutPanel p,string text,ComboBox c,string[] items){c.DropDownStyle=ComboBoxStyle.DropDownList;c.Items.AddRange(items);Field(p,text,c);}
  static void Num(FlowLayoutPanel p,string text,NumericUpDown n,int lo,int hi){n.Minimum=lo;n.Maximum=hi;Field(p,text,n);}
  static void Field(FlowLayoutPanel p,string text,Control c){var row=new FlowLayoutPanel{Width=425,AutoSize=true,WrapContents=false,Margin=new Padding(0,2,0,2)};row.Controls.Add(new Label{Text=text,Width=175,Height=29,TextAlign=ContentAlignment.MiddleLeft});c.Width=220;row.Controls.Add(c);p.Controls.Add(row);}
  static int Index(string[] values,string val){return Math.Max(0,Array.IndexOf(values,val));}
  static void Value(NumericUpDown n,int v){n.Value=Math.Max(n.Minimum,Math.Min(n.Maximum,v));}
  void LoadValues(PopupView144 v){loading=true;preset.SelectedIndex=Index(presets,v.Preset);mode.SelectedIndex=Index(modes,v.Mode);align.SelectedIndex=Index(aligns,v.Align);density.SelectedIndex=Index(densities,v.Density);columns.SelectedIndex=Math.Max(0,Math.Min(2,v.Columns));Value(width,v.Width);Value(height,v.Height);Value(points,v.Points);Value(max,v.MaxPoints);Value(count,v.PrimaryCount);direct.Checked=v.Direct;primary.Checked=v.Primary;replies.Checked=v.Replies;tools.Checked=v.Tools;phrases.Text=v.PrimaryPhrases??"";loading=false;}
  void Read(){draft.Preset=presets[Math.Max(0,preset.SelectedIndex)];draft.Mode=modes[Math.Max(0,mode.SelectedIndex)];draft.Align=aligns[Math.Max(0,align.SelectedIndex)];draft.Density=densities[Math.Max(0,density.SelectedIndex)];draft.Columns=Math.Max(0,columns.SelectedIndex);draft.Width=(int)width.Value;draft.Height=(int)height.Value;draft.Points=(int)points.Value;draft.MaxPoints=Math.Max(draft.Points,(int)max.Value);draft.PrimaryCount=(int)count.Value;draft.Direct=direct.Checked;draft.Primary=primary.Checked;draft.Replies=replies.Checked;draft.Tools=tools.Checked;draft.PrimaryPhrases=phrases.Text;}
  void RefreshPreview(){if(loading||preview==null||preview.IsDisposed)return;Read();ShowPreview();}
  void ShowPreview(){if(preview!=null){preview.Dispose();preview=null;}var o=new Options{Width=draft.Width,PopupMessagePoints=draft.Points,Sound=false,Voice=false,Station=source.Station,DockTopMost=false};o.PopupViews144[PopupView144.Key(o)]=draft.Copy();preview=new Popup();var msg=sample.SelectedIndex==0?"가상환자님 입실 부탁드립니다.":sample.SelectedIndex==2?"가상환자님 현재 도수치료 중입니다.\r\n치료 종료 후 3번 베드로 안내 부탁드립니다. 10분 후 확인해 주세요.":"가상환자님 물리치료실로 안내 부탁드립니다.";preview.Dismiss+=()=>preview.Hide();preview.Present(new Notice{Id="popup-view-preview",Text=msg,Demo=true,SourceStation="frontdesk",At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()},1,o,"미리보기 · 실제 전송되지 않음",true,false);}
  public void Apply(Options o){Read();if(o.PopupViews144==null)o.PopupViews144=new Dictionary<string,PopupView144>();o.PopupViews144[PopupView144.Key(o)]=draft.Copy();o.PopupMessagePoints=draft.Points;}
 }
}
