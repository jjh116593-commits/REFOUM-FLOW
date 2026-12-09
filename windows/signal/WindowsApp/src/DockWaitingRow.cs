using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;

namespace RefoumReceiver {
 sealed class DockWaitingRow {
  public readonly string Order,Name,Treatment,Time,State;
  readonly string chart;
  readonly bool alternating;
  public readonly bool LongWait;
  public string Description {get{return String.Join(" · ",new[]{Order,Name+(chart.Length>0?" · "+chart:""),Treatment,Time,State});}}
  public DockWaitingRow(Dictionary<string,object> row,int index,long now,bool privacy){
   alternating=index%2==1;
   Order=(index+1).ToString("00");Name=privacy?"환자":Protocol.Str(row,"name");chart=privacy?"":Protocol.Str(row,"chart");
   Treatment=Protocol.Str(row,"plannedTreatmentLabel");if(Treatment.Length==0)Treatment="—";
   if(!privacy&&Protocol.Str(row,"workMemo").Length>0)Treatment+=" · "+Protocol.Str(row,"workMemo");
   object raw;long start=0,warning;
   if(!row.TryGetValue("waitWarningMinutes",out raw)||!Int64.TryParse(Convert.ToString(raw),out warning)||warning<1)warning=20;
   bool timed=row.TryGetValue("createdAt",out raw)&&Int64.TryParse(Convert.ToString(raw),out start)&&start>0;
   long minutes=timed?Math.Max(0,(now-start)/60000):0;
   Time=timed?(minutes>=60?minutes/60+"시간 "+minutes%60+"분":minutes+"분"):"—";
   LongWait=timed&&minutes>=warning;
   State=row.TryGetValue("away",out raw)&&raw is Dictionary<string,object>?"자리 비움":
    Protocol.Str(row,"response")=="ready"?"입실 가능":Protocol.Str(row,"response")=="hold"?"보류":"대기";
  }
  public void Draw(Graphics g,Rectangle box,Font font,bool selected,bool hover,DockDensity density){
   float dpi=g.DpiX/96f;
   int inset=(int)Math.Ceiling(8*dpi),gap=(int)Math.Ceiling(10*dpi);
   int order=Width(g,Order,font)+gap;
   int status=Width(g,"자리 비움",font)+gap;
   int time=Math.Min(Width(g,"12시간 34분",font)+gap,Math.Max(Width(g,Time,font)+gap,(int)(65*dpi)));
   var ink=SystemInformation.HighContrast?(selected?SystemColors.HighlightText:SystemColors.WindowText):Theme.Ink;
   var muted=SystemInformation.HighContrast?ink:Theme.WorkspaceMuted;
   bool high=SystemInformation.HighContrast;
   var fill=high?(selected?SystemColors.Highlight:SystemColors.Window):alternating?DockPalette.Paper:Theme.WorkspacePaper;
   var emphasis=high?fill:selected?CompactTheme.Selected:CompactTheme.Hover;
   using(var brush=new SolidBrush(fill))g.FillRectangle(brush,box);
   if(!high&&(selected||hover)){
    var highlight=Rectangle.Inflate(box,-2,-1);
    CompactTheme.Surface(g,highlight,emphasis,selected?CompactTheme.SelectionEdge:emphasis,7,false);
   }else{
    using(var pen=new Pen(high?SystemColors.WindowText:CompactTheme.Edge))g.DrawLine(pen,box.Left+inset,box.Bottom-1,box.Right-inset,box.Bottom-1);
   }
   
   int x=box.Left+inset,remaining=Math.Max(0,box.Width-2*inset-order-time-status),nameWidth=remaining*52/100,treatmentWidth=remaining-nameWidth;
   if(remaining<(density==DockDensity.Compact?145:112)*dpi){nameWidth=remaining;treatmentWidth=0;}
   string name=box.Width>=340*dpi&&chart.Length>0?Name+" · "+chart:Name;
   Cell(g,Order,font,muted,x,box,order);x+=order;
   Cell(g,name,font,ink,x,box,nameWidth);x+=nameWidth;
   Cell(g,Treatment,font,muted,x,box,treatmentWidth);x+=treatmentWidth;
   Cell(g,Time,font,LongWait&&!high?CompactTheme.Caution:ink,x,box,time,true);x+=time;
   if(!high&&status>=Width(g,State,font)+gap){
    var badge=new Rectangle(x+gap/2,box.Y+2,status-gap,Math.Max(1,box.Height-4));
    CompactTheme.Surface(g,badge,State=="입실 가능"?CompactTheme.Selected:DockPalette.Paper,DockPalette.Edge,6,false);
   }
   Cell(g,State,font,!high&&State=="입실 가능"?Theme.Green:!high&&(State=="보류"||State=="자리 비움")?CompactTheme.Caution:muted,x,box,status,true);
  }
  static int Width(Graphics graphics,string text,Font font){
   return TextRenderer.MeasureText(graphics,text,font,Size.Empty,TextFormatFlags.SingleLine|TextFormatFlags.NoPadding|TextFormatFlags.NoPrefix).Width;
  }
  static void Cell(Graphics g,string text,Font font,Color ink,int x,Rectangle row,int width,bool right=false){
   if(width<5)return;
   var flags=TextFormatFlags.SingleLine|TextFormatFlags.VerticalCenter|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPrefix;
   if(right)flags|=TextFormatFlags.Right;
   TextRenderer.DrawText(g,text,font,new Rectangle(x,row.Top,width-4,row.Height),ink,flags);
  }
 }
}
