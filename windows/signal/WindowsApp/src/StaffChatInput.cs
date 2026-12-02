using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace RefoumReceiver {
 sealed class StaffChatInput : TextBox {
  const int ImeStart=0x010D,ImeEnd=0x010E,KeyUpMessage=0x0101;
  [DllImport("user32.dll")] static extern short GetKeyState(int key);
  bool composing,commitEnter;
  public event Action SubmitRequested;
  protected override void WndProc(ref Message message){
   if(message.Msg==ImeStart){composing=true;commitEnter=false;}
   if(message.Msg==ImeEnd){composing=false;commitEnter=GetKeyState((int)Keys.Enter)<0;}
   if(message.Msg==KeyUpMessage&&message.WParam.ToInt32()==(int)Keys.Enter)commitEnter=false;
   base.WndProc(ref message);
  }
  protected override void OnLostFocus(EventArgs e){composing=false;commitEnter=false;base.OnLostFocus(e);}
  protected override bool ProcessCmdKey(ref Message message,Keys keyData){
   if(keyData!=Keys.Enter&&keyData!=(Keys.Control|Keys.Enter))return base.ProcessCmdKey(ref message,keyData);
   bool repeat=(message.LParam.ToInt64()&(1L<<30))!=0;
   if(composing)return base.ProcessCmdKey(ref message,keyData);
   if(commitEnter){commitEnter=false;return true;}
   if(!repeat&&!ReadOnly&&SubmitRequested!=null)SubmitRequested();
   return true;
  }
 }
}
