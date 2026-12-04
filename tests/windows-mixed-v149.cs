using System;
using System.Threading;
using System.Threading.Tasks;
using RefoumReceiver;

class Mixed149 {
 static int Main(string[] args) {
  try { Run(args).GetAwaiter().GetResult(); return 0; }
  catch(Exception error) { Console.Error.WriteLine(error); return 1; }
 }
 static async Task Run(string[] args) {
  using(var client=new ReceiverApi(new Uri(args[0])))
  using(var timeout=new CancellationTokenSource(TimeSpan.FromSeconds(15))) {
   var token=timeout.Token;
   var user=await client.Authenticate("owner","Synthetic144-Only!",false,()=>null,token);
   if(Protocol.Str(user,"username")!="owner"||client.Version!=args[1])throw new Exception("Version negotiation failed");
   var chat=await client.Json("/api/signal/chat",null,token);
   if(!chat.ContainsKey("messages"))throw new Exception("Existing staff chat unavailable");
   using(var stream=CancellationTokenSource.CreateLinkedTokenSource(token)) {
    var connected=new TaskCompletionSource<bool>();
    var events=client.Events("therapy",(kind,data)=>{if(kind=="receiver-connected")connected.TrySetResult(true);},stream.Token);
    if(await Task.WhenAny(connected.Task,events,Task.Delay(8000,token))!=connected.Task)throw new Exception("Existing calls stream unavailable");
    stream.Cancel();
    try { await events; } catch(OperationCanceledException){} catch(System.Net.WebException ex){if(ex.Status!=System.Net.WebExceptionStatus.RequestCanceled)throw;}
   }
   Console.WriteLine("PASS mixed client on server "+client.Version);
  }
 }
}
