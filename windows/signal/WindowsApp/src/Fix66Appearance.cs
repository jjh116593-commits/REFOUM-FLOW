using System;
using System.Drawing;
using System.Windows.Forms;
namespace RefoumReceiver {
 public sealed partial class LiveDock {
  static Color Fix66Color(string value,Color fallback){try{if(String.IsNullOrWhiteSpace(value))return fallback;return ColorTranslator.FromHtml(value);}catch{return fallback;}}
  void ApplyFix66Appearance(){
   if(options==null)return;
   var display=DisplaySettings;
   var background=SystemInformation.HighContrast?SystemColors.Window:Fix66Color(display.Background,Theme.Background);
   var accent=SystemInformation.HighContrast?SystemColors.Highlight:Fix66Color(display.Accent,Theme.Teal);
   BackColor=dockShell.BackColor=dockViewport.BackColor=bedStrip.BackColor=background;
   if(dockHeaderTools!=null)dockHeaderTools.BackColor=Fix66Color(display.HeaderColor,background);
   ApplyCompactCaptionColor(Fix66Color(display.HeaderColor,background));
   NameEntry.ApplyCallAppearance(background,accent);NameEntry.SetInputColor(Fix66Color(display.InputColor,Theme.WorkspacePaper));NameEntry.KeepInput=display.KeepCallInput;NameEntry.SetPresetLayout(display.PresetColumns,display.PresetGap,display.PresetRows);
   Opacity=SystemInformation.HighContrast?1.0:Math.Max(85,Math.Min(100,display.OpacityPercent))/100.0;
   Invalidate(true);
  }
 }
}
