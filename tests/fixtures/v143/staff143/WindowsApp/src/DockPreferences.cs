using System;
using System.Drawing;
using System.Linq;
using System.Windows.Forms;

namespace RefoumReceiver {
 public enum DockDensity { Compact, Standard, Detailed }
 static class DockLayout {
  public static DockDensity Density(int value){
   return value>=0&&value<=2?(DockDensity)value:DockDensity.Standard;
  }
  public static int QueueHeight(DockDensity density,bool full){
   return (density==DockDensity.Compact?22:density==DockDensity.Detailed?28:24)+(full?3:0);
  }
  public static int Columns(int width,int minimum){return Math.Max(1,width/Math.Max(1,minimum));}
  public static Rectangle WorkArea(Rectangle saved,bool positioned){
   if(positioned){
    var best=Screen.AllScreens.Select(s=>new {s,overlap=Rectangle.Intersect(s.WorkingArea,saved)})
     .OrderByDescending(x=>(long)x.overlap.Width*x.overlap.Height).FirstOrDefault();
    if(best!=null&&best.overlap.Width>=32&&best.overlap.Height>=24)return best.s.WorkingArea;
   }
   return Screen.PrimaryScreen.WorkingArea;
  }
 }
}
