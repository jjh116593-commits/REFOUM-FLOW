using System;
using System.IO;
using RefoumReceiver;

// Optional synthetic tone only. Run with --play on a verified test workstation, never a clinic host.
internal static class WindowsAudioDispatchProbe {
 static int Main(string[] args) {
  if(Environment.OSVersion.Platform!=PlatformID.Win32NT || args.Length<1 || args[0]!="--play") {
   Console.WriteLine("NOT_RUN: Windows test workstation and explicit --play required.");
   return 2;
  }
  try {
   var devices=AudioOutput.Names();
   if(devices.Count==0) {
    Console.WriteLine("NO_AUDIO_ENDPOINT: physical output and Windows dispatch not verified.");
    return 2;
   }
   string device=args.Length==2?args[1]:"";
   int writes=0;
   AudioOutput.Play(Tone(),device,()=>false,-1,()=>writes++);
   Console.WriteLine(writes==1?"WINDOWS_DISPATCH_CONFIRMED: physical audibility not measured.":"WINDOWS_DISPATCH_FAILED");
   return writes==1?0:1;
  } catch(Exception e) {
   Console.WriteLine("WINDOWS_DISPATCH_FAILED: "+e.GetType().Name+" "+e.Message);
   return 1;
  }
 }
 static byte[] Tone() {
  const int rate=8000,count=1600;
  using(var stream=new MemoryStream())using(var w=new BinaryWriter(stream)){
   w.Write(new[]{'R','I','F','F'});w.Write(36+count*2);w.Write(new[]{'W','A','V','E'});
   w.Write(new[]{'f','m','t',' '});w.Write(16);w.Write((short)1);w.Write((short)1);
   w.Write(rate);w.Write(rate*2);w.Write((short)2);w.Write((short)16);
   w.Write(new[]{'d','a','t','a'});w.Write(count*2);
   for(int i=0;i<count;i++){
    double window=Math.Min(1.0,Math.Min(i,count-1-i)/80.0);
    w.Write((short)(Math.Sin(2*Math.PI*440*i/rate)*2600*window));
   }
   w.Flush();return stream.ToArray();
  }
 }
}
