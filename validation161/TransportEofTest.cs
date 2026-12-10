using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using RefoumReceiver;

internal static class TransportEofTest {
 static void Check(bool condition,string message){if(!condition)throw new Exception(message);}
 public static int Main(){try{Run().GetAwaiter().GetResult();return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}}
 static async Task Run(){
  var listener=new TcpListener(IPAddress.Loopback,0);listener.Start();
  var uri=new Uri("http://127.0.0.1:"+((IPEndPoint)listener.LocalEndpoint).Port);
  using(var deadline=new CancellationTokenSource(6000))
  using(var receiver=new ReceiverApi(uri)){
   var serving=Task.Run(async ()=>{
    using(var tcp=await listener.AcceptTcpClientAsync())
    using(var stream=tcp.GetStream())
    using(var reader=new StreamReader(stream,Encoding.ASCII)){
     var request=await reader.ReadLineAsync();Check(request=="GET /api/events?fix34=native&station=frontdesk HTTP/1.1","wrong path");
     while((await reader.ReadLineAsync())!=""){}
     var evt=Encoding.UTF8.GetBytes("event: call-response\ndata: {\"id\":\"synthetic\"}\n\n");
     var response=Encoding.ASCII.GetBytes("HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\nContent-Length: "+evt.Length+"\r\n\r\n");
     await stream.WriteAsync(response,0,response.Length);await stream.WriteAsync(evt,0,evt.Length);
    }
   });
   var events=new List<string>();
   bool reported=false;
   try {await receiver.Events("frontdesk",(kind,value)=>events.Add(kind),deadline.Token);}
   catch(IOException){reported=true;}
   finally {listener.Stop();}
   await serving;
   Check(events.SequenceEqual(new[]{"receiver-connected","call-response"}),"opening and notification must each occur once");
   Check(reported,"Clean EOF silently returned; status stays connected and the outage is not logged.");
   Console.WriteLine("PASS native ReceiverApi: receives one reply, clean stream close reports disconnect");
  }
 }
}
