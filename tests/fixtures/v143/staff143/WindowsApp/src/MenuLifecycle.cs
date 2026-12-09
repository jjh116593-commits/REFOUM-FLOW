using System;
using System.ComponentModel;
using System.Threading;
using System.Windows.Forms;
namespace RefoumReceiver {
 // One-shot menus must outlive ToolStripDropDown's current click/close dispatch.
 // Posting to the UI synchronization context does not depend on the launching
 // button surviving (tab selection can rebuild and dispose that button).
 public sealed class DeferredContextMenu : ContextMenuStrip {
  bool cleanupQueued;int dispatchDepth;
  EventHandler idleCleanup,threadCleanup;System.Windows.Forms.Timer retry;
  readonly int uiThread=Thread.CurrentThread.ManagedThreadId;
  protected override void WndProc(ref Message message){
   dispatchDepth++;
   try{base.WndProc(ref message);}finally{dispatchDepth--;}
  }
  protected override void OnItemClicked(ToolStripItemClickedEventArgs e){
   dispatchDepth++;
   try{base.OnItemClicked(e);}finally{dispatchDepth--;}
  }
  protected override void OnClosed(ToolStripDropDownClosedEventArgs e){
   try{base.OnClosed(e);}finally{QueueCleanup();}
  }
  void QueueCleanup(){
   if(cleanupQueued||IsDisposed)return;
   cleanupQueued=true;
   var context=SynchronizationContext.Current as WindowsFormsSynchronizationContext;
   if(context!=null){
    try{context.Post(state=>FinishCleanup(),null);return;}
    catch(InvalidAsynchronousStateException){}
    catch(InvalidOperationException){}
   }
   // During owner/thread shutdown the UI context may no longer accept posts.
   // Do not fall back to synchronous disposal inside Closed.
   WaitForIdle();
  }
  void WaitForIdle(){
   if(idleCleanup!=null)return;
   idleCleanup=(s,e)=>{if(Thread.CurrentThread.ManagedThreadId==uiThread)FinishCleanup();};
   threadCleanup=(s,e)=>{if(Thread.CurrentThread.ManagedThreadId==uiThread)FinishCleanup();};
   Application.Idle+=idleCleanup;Application.ThreadExit+=threadCleanup;
   // A nested dialog/message pump can process the posted callback before the
   // outer click returns. Retry on a later UI tick without disposing mid-dispatch.
   retry=new System.Windows.Forms.Timer{Interval=15};retry.Tick+=(s,e)=>FinishCleanup();retry.Start();
  }
  void FinishCleanup(){if(IsDisposed)return;if(dispatchDepth>0){WaitForIdle();return;}Dispose();}
  protected override void Dispose(bool disposing){
   if(disposing){
    if(retry!=null){retry.Stop();retry.Dispose();retry=null;}
    if(idleCleanup!=null){Application.Idle-=idleCleanup;idleCleanup=null;}
    if(threadCleanup!=null){Application.ThreadExit-=threadCleanup;threadCleanup=null;}
   }
   base.Dispose(disposing);
  }
 }
}
