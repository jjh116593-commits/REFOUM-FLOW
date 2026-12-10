using System;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using RefoumReceiver;
internal static class RecoveryPulseTest {
 static void Check(bool ok,string message){if(!ok)throw new Exception(message);}
 public static int Main(){try{Run().GetAwaiter().GetResult();return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}}
 static async Task Run(){
  var pulse=new CallRecoveryPulse();
  using(var deadline=new CancellationTokenSource(5000)){
   var delayed=pulse.WaitAsync(2000,deadline.Token);
   Check(!delayed.IsCompleted,"normal interval should not poll continuously");
   pulse.Reconnected();
   Check(await delayed,"reconnecting must wake an idle monitor before its next scheduled poll");
   Parallel.For(0,16,i=>pulse.Reconnected());
   Check(await pulse.WaitAsync(0,deadline.Token),"busy monitor should keep one immediate wake");
   Check(!await pulse.WaitAsync(0,deadline.Token),"multiple signals must fold into a single pending wake");
   var cancelled=pulse.WaitAsync(2000,deadline.Token);
   deadline.Cancel();
   try{await cancelled;throw new Exception("logout left monitor waiting");}catch(OperationCanceledException){}
  }
  Console.WriteLine("PASS recovery monitor: immediate wake, coalesced concurrent signals, cancellation");
 }
}
