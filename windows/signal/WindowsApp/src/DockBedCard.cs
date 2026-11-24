using System;
using System.Drawing;
using System.Linq;
using System.Globalization;
using System.Collections.Generic;
using System.Windows.Forms;

namespace RefoumReceiver {
 static class DockPalette {
  public static Color Paper {get{return SystemInformation.HighContrast?SystemColors.Window:Color.FromArgb(250,252,255);}}
  public static Color Edge {get{return Color.FromArgb(220,230,239);}}
  public static Color BedDot(string state){
   switch(state){
    case "사용 가능":return Color.FromArgb(34,179,109);
    case "종료 확인":return Color.FromArgb(255,165,31);
    case "입실 중":return Color.FromArgb(22,138,245);
    case "정리 필요":return Color.FromArgb(255,165,31);
    case "사용 중지":return Color.FromArgb(148,166,184);
    default:return Color.FromArgb(240,68,68);
   }
  }
 }
 sealed class DockTreatmentChip {
  public string Label {get;private set;}
  public string State {get;private set;}
  public string Mode {get;private set;}
  public long Deadline {get;private set;}
  public long Remaining {get;private set;}
  public DockTreatmentChip(Dictionary<string,object> row){
   Label=Protocol.Str(row,"label");
   State=Protocol.Str(row,"status");
   Mode=Protocol.Str(row,"mode");
   Deadline=MainWindow.Number(row,"deadlineAt");
   Remaining=MainWindow.Number(row,"remainingMs");
  }
  public string Value(long now){
   if(State=="completed")return Mode=="check"?"완료":"종료";
   if(State=="checked")return "완료";
   if(State=="stopped")return "중단";
   if(State=="ready")return "대기";
   if(State!="running"&&State!="paused")return "—";
   if(Mode=="check")return "체크";
   if(State=="running"&&(Deadline<=0||now<=0))return "—";
   long ms=State=="paused"?Remaining:Deadline-now;
   if(State=="running"&&ms<=0)return "종료";
   var seconds=(Math.Max(0,ms)+999)/1000;
   string display=(seconds/60)+":"+(seconds%60).ToString("00");
   return State=="paused"?"정지 "+display:display;
  }
  public static void Draw(Graphics g,DockTreatmentChip[] chips,long now,Font font,Rectangle area,Color ink,bool high){
   const TextFormatFlags flags=TextFormatFlags.SingleLine|TextFormatFlags.NoPrefix|TextFormatFlags.NoPadding|TextFormatFlags.VerticalCenter|TextFormatFlags.HorizontalCenter;
   int gap=(int)Math.Ceiling(4*g.DpiX/96),x=area.X;
   for(int i=0;i<chips.Length;i++){
    var chip=chips[i];
    string glyph=chip.Label.Length==0?"–":StringInfo.GetNextTextElement(chip.Label);
    string text=glyph+" "+chip.Value(now);
    int needed=TextRenderer.MeasureText(g,text,font,Size.Empty,flags).Width+2*gap;
    string overflow="+"+(chips.Length-i);
    string nextOverflow="+"+(chips.Length-i-1);
    int overflowWidth=TextRenderer.MeasureText(g,overflow,font,Size.Empty,flags).Width+2*gap;
    bool last=i==chips.Length-1;
    int reserve=last?0:gap+TextRenderer.MeasureText(g,nextOverflow,font,Size.Empty,flags).Width+2*gap;
    if(needed+reserve>area.Right-x){
     if(overflowWidth<=area.Right-x)TextRenderer.DrawText(g,overflow,font,new Rectangle(x,area.Y,overflowWidth,area.Height),ink,flags);
     break;
    }
    var rect=new Rectangle(x,area.Y,needed,area.Height);
    if(!high){
     Color fill=chip.State=="running"?Color.FromArgb(224,241,251):chip.State=="completed"||chip.State=="checked"?Color.FromArgb(228,244,237):Color.FromArgb(235,240,246);
     CompactTheme.Surface(g,rect,fill,DockPalette.Edge,6,false);
    }
    TextRenderer.DrawText(g,text,font,rect,ink,flags);
    x+=needed+gap;
   }
  }
 }
 static class DockBedCard {
  internal static string StateLabel(string state,bool near){
   return state=="사용 가능"?"":near&&state=="치료 중"?"종료 임박":state;
  }
  internal static int MeasureLineHeight(Graphics graphics,Font font,int textPercent){
   using(var title=new Font(font.FontFamily,9.5f*textPercent/100,FontStyle.Bold))
   using(var body=new Font(font.FontFamily,10f*textPercent/100,FontStyle.Bold))
   using(var meta=new Font(font.FontFamily,8.5f*textPercent/100))
    return LineHeight(graphics,title,body,meta);
  }
  static int LineHeight(Graphics graphics,Font title,Font body,Font meta){
   return (int)Math.Ceiling(Math.Max(title.GetHeight(graphics),Math.Max(body.GetHeight(graphics),meta.GetHeight(graphics)))+3*graphics.DpiY/96f);
  }
  internal static int Lines(string name,string finish,string detail){
   return 2+(name.Length>0?1:0)+(finish.Length>0?1:0)+(detail.Length>0?1:0);
  }

  public static void Draw(Graphics g,Size size,Font font,string label,string state,string name,string finish,bool selected,bool hover,bool focus,bool near=false,bool enabled=true,bool pressed=false,string extra="",int textPercent=100,int cardInset=7,DockTreatmentChip[] treatments=null,long now=0){
   float d=g.DpiX/96f;
   g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
   var card=new RectangleF(1*d,1*d,Math.Max(1,size.Width-3*d),Math.Max(1,size.Height-3*d));
   bool high=SystemInformation.HighContrast;
   Color ink=high?(selected?SystemColors.HighlightText:SystemColors.WindowText):enabled?Theme.Ink:CompactTheme.DisabledInk;
   Color tone=high||!enabled?ink:state=="사용 중지"||state=="종료 확인"?CompactTheme.Danger:
    near||state=="정리 필요"||state=="일시정지"?CompactTheme.Caution:state=="치료 중"?Theme.Green:Theme.WorkspaceMuted;
   Color fill=high?(selected?SystemColors.Highlight:SystemColors.Window):
    pressed?CompactTheme.Pressed:selected?CompactTheme.Selected:hover?CompactTheme.Hover:DockPalette.Paper;
   CompactTheme.Surface(g,card,fill,high?ink:selected?CompactTheme.SelectionEdge:DockPalette.Edge,12,!high);
   int x=Math.Min((int)Math.Ceiling((cardInset+3)*d),Math.Max(2,(size.Width-(int)Math.Ceiling(100*d))/2)),y=(int)Math.Ceiling(cardInset*d),width=Math.Max(1,size.Width-2*x);
   var flags=TextFormatFlags.SingleLine|TextFormatFlags.NoPadding|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPrefix;
   using(var title=new Font(font.FontFamily,9.5f*textPercent/100,FontStyle.Bold))
   using(var body=new Font(font.FontFamily,10f*textPercent/100,FontStyle.Bold))
   using(var meta=new Font(font.FontFamily,8.5f*textPercent/100)){
    int line=LineHeight(g,title,body,meta);
    int marker=(int)Math.Ceiling(7*d);
    int gap=(int)Math.Ceiling(6*d), badgeInset=(int)Math.Ceiling(5*d);
    string badge=StateLabel(state,near);
    int badgeWidth=TextRenderer.MeasureText(g,badge,meta,new Size(Int32.MaxValue,line),flags).Width+2*badgeInset;
    int titleWidth=width-badgeWidth-gap-marker;
    bool stacked=titleWidth-gap<TextRenderer.MeasureText(g,label,title,new Size(Int32.MaxValue,line),flags).Width;
    if(!high)using(var dot=new SolidBrush(DockPalette.BedDot(state)))
     g.FillEllipse(dot,x+width-marker,y+(line-marker)/2,marker,marker);
    TextRenderer.DrawText(g,label,title,new Rectangle(x,y,Math.Max(1,stacked?width-marker-gap:titleWidth-gap),line),ink,flags|TextFormatFlags.EndEllipsis);
    int badgeX=stacked?x:Math.Max(x,x+width-badgeWidth-marker-gap);
    int badgeY=stacked?y+line:y;
    var badgeBounds=new Rectangle(badgeX,badgeY,Math.Min(width,badgeWidth),line);
    if(!high&&badge.Length>0)CompactTheme.Surface(g,badgeBounds,CompactTheme.Hover,CompactTheme.Edge,6,false);
    TextRenderer.DrawText(g,badge,meta,badgeBounds,tone,flags|TextFormatFlags.HorizontalCenter);
    y+=stacked?2*line:line;
    if(state=="사용 가능"&&name.Length==0)CallIcons.Draw(g,new Rectangle(x,y,width,line),"bed",Theme.WorkspaceMuted);
    if(name.Length>0){
     TextRenderer.DrawText(g,name,body,new Rectangle(x,y,width,line),ink,flags|TextFormatFlags.EndEllipsis);
     y+=line;
    }
    if(treatments!=null&&treatments.Length>0){
     DockTreatmentChip.Draw(g,treatments,now,meta,new Rectangle(x,y,width,line),ink,high);
     y+=line;
    }
    foreach(var value in new[]{finish,extra}){
     if(value.Length==0)continue;
     TextRenderer.DrawText(g,value,meta,new Rectangle(x,y,width,line),high?ink:Theme.WorkspaceMuted,flags|TextFormatFlags.EndEllipsis);
     y+=line;
    }
   }
   if(focus){var outline=Rectangle.Round(card);outline.Inflate(-4,-4);ControlPaint.DrawFocusRectangle(g,outline,ink,fill);}
  }
 }
 sealed class DockBedTile : Button {
  readonly string bedLabel,bedState,patient,finish,extra;
  readonly bool near;
  readonly DockTreatmentChip[] treatments;
  long serverNow;
  bool selected,hover,pressed;
  public DockBedTile(string label,string state,string name,bool isSelected,string finishText="",string fullFinish="",bool nearFinish=false,string detail="",DockTreatmentChip[] treatmentRows=null){
   bedLabel=label;bedState=state;patient=name;selected=isSelected;finish=finishText;near=nearFinish;extra=detail;treatments=treatmentRows??new DockTreatmentChip[0];
   AccessibleName=String.Join(" · ",new[]{label,DockBedCard.StateLabel(state,near),name,fullFinish.Length>0?fullFinish:finishText,detail,String.Join(" · ",treatments.Select(t=>t.Label))}.Where(x=>x.Length>0));
   SetStyle(ControlStyles.UserPaint|ControlStyles.OptimizedDoubleBuffer|ControlStyles.ResizeRedraw,true);
   FlatStyle=FlatStyle.Flat;FlatAppearance.BorderSize=0;UseVisualStyleBackColor=false;
  }
  protected override bool IsInputKey(Keys keyData){
   var key=keyData&Keys.KeyCode;
   return key==Keys.Left||key==Keys.Right||key==Keys.Up||key==Keys.Down||base.IsInputKey(keyData);
  }
  public string ExpectedVisit {get;set;}
  public int TextPercent=100,CardInset=7;
  public bool Tracked,Compact;
  bool marked;
  public void UpdateClock(long now){
   bool tick=treatments.Any(t=>t.Value(now)!=t.Value(serverNow));
   serverNow=now;
   if(tick)Invalidate();
  }
  public void Mark(bool value){if(marked==value)return;marked=value;Invalidate();}
  public void SelectTile(bool value){if(selected==value)return;selected=value;Invalidate();}
  protected override void OnMouseEnter(EventArgs e){hover=true;Invalidate();base.OnMouseEnter(e);}
  protected override void OnMouseLeave(EventArgs e){hover=false;pressed=false;Invalidate();base.OnMouseLeave(e);}
  protected override void OnMouseDown(MouseEventArgs e){pressed=e.Button==MouseButtons.Left;Invalidate();base.OnMouseDown(e);}
  protected override void OnMouseUp(MouseEventArgs e){pressed=false;Invalidate();base.OnMouseUp(e);}
  protected override void OnEnabledChanged(EventArgs e){pressed=false;Invalidate();base.OnEnabledChanged(e);}
  protected override void OnPaint(PaintEventArgs e){
   e.Graphics.Clear(Parent==null?Theme.Background:Parent.BackColor);
   DockBedCard.Draw(e.Graphics,ClientSize,Font,bedLabel,bedState,patient,Compact&&!near?"":finish,selected,hover&&Enabled,Focused&&ShowFocusCues,near,Enabled,pressed&&Enabled,extra,TextPercent,CardInset,treatments,serverNow);
   if(Tracked)using(var pen=new Pen(Theme.Teal,2)){e.Graphics.DrawRectangle(pen,4,4,Math.Max(1,Width-10),Math.Max(1,Height-10));e.Graphics.DrawEllipse(pen,3,Height/2-3,6,6);}
   if(marked)using(var brush=new SolidBrush(SystemInformation.HighContrast?SystemColors.Highlight:Theme.Teal))
    e.Graphics.FillRectangle(brush,5,9,3,Math.Max(1,Height-19));
  }
 }
}
