using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;

namespace RefoumReceiver {
 /* BELL */
 public static class Storage { public static string Dir=""; }
 public static class Program {
  [DllImport("winmm.dll")] public static extern int testWrites();
  [DllImport("winmm.dll")] public static extern void testReset(int failure);
  public static void Record(string unused,Exception error=null){}
  static int failures;
  static void Check(bool pass,string message) {
   if(!pass) { failures++; Console.Error.WriteLine("FAIL "+message); }
   else Console.WriteLine("PASS "+message);
  }
  static void Idle(Bell bell){
   if(!((Task)typeof(Bell).GetField("tail",BindingFlags.NonPublic|BindingFlags.Instance).GetValue(bell)).Wait(3000))
    throw new Exception("audio continuation did not complete");
  }
  static Bell MakeBell(bool hasVoice=false,bool brokenVoice=false){
   var b=new Bell();
   var speechField=typeof(Bell).GetField("speech",BindingFlags.NonPublic|BindingFlags.Instance);
   var installed=speechField.GetValue(b) as IDisposable;
   if(installed!=null)installed.Dispose();
   speechField.SetValue(b,null);
   if(hasVoice) {
    typeof(Bell).GetField("speech",BindingFlags.NonPublic|BindingFlags.Instance).SetValue(b,new FixtureSpeech(brokenVoice));
    typeof(Bell).GetField("speechType",BindingFlags.NonPublic|BindingFlags.Instance).SetValue(b,typeof(FixtureSpeech));
   }
   return b;
  }
  static void AudioResult(string name, Bell bell, int volume, bool voice, string kind, int failedWrite, string expected, int writes){
   using(bell){
    testReset(failedWrite);
    var seen=new List<string>();
    bell.Play("synthetic call",volume,voice,ok=>seen.Add(ok?"true@"+testWrites():"false"),kind);
    Idle(bell);
    Check(String.Join(",",seen)==expected&&testWrites()==writes,name+" (callbacks="+String.Join(",",seen)+", writes="+testWrites()+")");
   }
  }
  public static int Main(){
   AudioResult("speech-only must submit real PCM before success",MakeBell(true),100,true,"speech-only",0,"true@1",1);
   AudioResult("speech-only without a Korean voice is not a success",MakeBell(),100,true,"speech-only",0,"false",0);
   AudioResult("zero configured voice gain leaves speech-only silent",new Bell { SpeechPercent=0 },100,true,"speech-only",0,"false",0);
   AudioResult("zero effective speech gain cannot dispatch",new Bell { SpeechPercent=1 },1,true,"speech-only",0,"false",0);
   AudioResult("disabled tone or speech does not produce success",new Bell { TonePercent=0 },100,false,"call",0,"false",0);
   AudioResult("global mute does not produce success",MakeBell(),0,false,"call",0,"false",0);
   AudioResult("WinMM write rejection cannot acknowledge audio",MakeBell(),100,false,"call",1,"false",1);
   AudioResult("successful tone + failed speech reports success once",MakeBell(true,true),100,true,"call",0,"true@1",1);
   AudioResult("successful tone + rejected speech write reports success once",MakeBell(true),100,true,"call",2,"true@1",2);
   AudioResult("voice is still attempted if tone write fails",MakeBell(true),100,true,"call",1,"true@2",2);
   var cancelled=MakeBell();cancelled.Cancel("synthetic-cancelled");testReset(0);
   var results=new List<bool>();
   using(cancelled) {cancelled.Play("cancelled",100,false,results.Add,"call","","synthetic-cancelled");Idle(cancelled);}
   Check(results.Count==1&&!results[0]&&testWrites()==0,"cancel before dispatch reports no audio exactly once");

   testReset(0);
   var window=new MainWindow(MakeBell());window.PopupFault=true;
   var item=new Notice{Id="frontdesk-to-therapy",Text="synthetic call"};
   window.Arrive(item);Idle(window.Audio);
   Check(testWrites()==1 && window.HasReceipt("frontdesk-to-therapy",false,true),"popup failure cannot suppress transport or sound");
   window.Arrive(new Notice{Id=item.Id,Text=item.Text});Idle(window.Audio);
   Check(testWrites()==1,"duplicate call cannot replay a popup-failed call");
   window.PopupFault=false;window.RetryPopup();Idle(window.Audio);
   Check(item.PopupShown&&window.HasReceipt(item.Id,true,true)&&testWrites()==1,"a later visible popup updates evidence without replay");

   testReset(0);
   var replying=new MainWindow(MakeBell(true));replying.options.Sound=false;replying.options.Voice=true;replying.Replying=true;
   var inbound=new Notice{Id="therapy-to-frontdesk",Text="synthetic call"};
   replying.Arrive(inbound);Idle(replying.Audio);
   Check(testWrites()==1&&replying.HasReceipt(inbound.Id,false,true),"on an in-flight reply, another call still dispatches enabled voice-only audio");
   replying.Replying=false;replying.RetryPopup();Idle(replying.Audio);
   Check(replying.HasReceipt(inbound.Id,true,true)&&testWrites()==1,"reply completion restores the popup, not another voice attempt");

   testReset(1);
   var noEndpoint=new MainWindow(MakeBell());
   var failedAudio=new Notice{Id="endpoint-failed",Text="synthetic call"};noEndpoint.Arrive(failedAudio);Idle(noEndpoint.Audio);
   Check(failedAudio.PopupShown&&noEndpoint.HasReceipt(failedAudio.Id,true,false)&&!noEndpoint.HasReceipt(failedAudio.Id,true,true),"audio rejection keeps popup/actions available without claiming success");
   testReset(0);
   var lockedWindow=new MainWindow(MakeBell());lockedWindow.Locked=true;
   var duringLock=new Notice{Id="during-lock",Text="synthetic call"};lockedWindow.Arrive(duringLock);Idle(lockedWindow.Audio);
   Check(testWrites()==0&&!lockedWindow.HasReceipt(duringLock.Id,false,false),"locked session neither attempts audio nor emits receipt");
   lockedWindow.Locked=false;lockedWindow.RetryPopup();Idle(lockedWindow.Audio);
   Check(testWrites()==1&&lockedWindow.HasReceipt(duringLock.Id,true,true),"unlock makes the held call eligible exactly once");
   testReset(0);
   var overlapping=new MainWindow(MakeBell());
   using(var entered=new ManualResetEventSlim())using(var resume=new ManualResetEventSlim()){
    overlapping.Audio.Play("synthetic resource holder",100,false,ok=>{if(ok){entered.Set();resume.Wait(3000);}},"call","","resource-holder");
    if(!entered.Wait(2500))throw new Exception("fixture playback did not enter");
    var earlier=new Notice{Id="earlier-ack",Text="earlier"};var newer=new Notice{Id="newer-pending",Text="newer"};
    overlapping.Arrive(earlier);overlapping.Replying=true;overlapping.Arrive(newer);
    overlapping.Close(earlier);overlapping.Replying=false;resume.Set();Idle(overlapping.Audio);
    Check(testWrites()==2&&!overlapping.HasReceipt(earlier.Id,true,true)&&overlapping.HasReceipt(newer.Id,false,true),
      "closing one replied call must not cancel the next queued call before dispatch");
   }
   return failures==0?0:1;
  }
 }
 public sealed class FixtureSpeech {
  readonly bool broken;
  Stream output;
  public FixtureSpeech(bool fail){broken=fail;}
  public int Volume {get;set;}
  public void SetOutputToWaveStream(Stream value){output=value;}
  public void SetOutputToNull(){output=null;}
  public void SpeakAsyncCancelAll(){}
  public void Speak(string text){
   if(broken)throw new IOException("fixture: synthesis failed");
   using(var wav=Assembly.GetExecutingAssembly().GetManifestResourceStream("sound-call.wav"))wav.CopyTo(output);
  }
 }
 public sealed class Notice {
  public string Id,Name="",AnnouncedName="",Text="",Therapy="",ClaimId="",ClaimName="",ClinicalKey="";
  public bool Treatment,Estimated,ResponseOnly,NeedsPatientName,AwaitingPresentation,PopupShown,AudioAttempted;
  public bool CancelledIn(object calls,object queues){return false;}
 }
 public sealed class Options {
  public bool LargePopup=true,Privacy,EndSound=true,EndVoice,Sound=true,Voice;
  public int Volume=100,EndVolume=100,ManualVolume=-1;
  public string CallFile="",ManualFile="",GeneralFile="",ManualKeywords="";
 }
 public sealed class PopupStub {
  public Notice CurrentNotice;
  public bool OnDesktop,Visible;
  public void Present(Notice n,int count,Options options,string status,bool enabled,bool busy,int batch){CurrentNotice=n;OnDesktop=Visible=true;}
  public void Clear(){CurrentNotice=null;OnDesktop=Visible=false;}
 }
 public sealed class SessionStub { public bool Accept(string scope,Notice notice){return true;} }
 public static class Protocol {
  public static string Str(Dictionary<string,object> item,string k){return "";}
  public static bool ManualTherapy(string treatment,string keywords){return false;}
 }
 public sealed class DismissalLedger {
  public static string Key(string scope,string id){return scope+"/"+id;}
  public void Add(string scope,string id,long now){}
 }
 public sealed class MainWindow {
  public readonly Options options=new Options();
  readonly List<Notice> pending=new List<Notice>();
  readonly HashSet<string> seen=new HashSet<string>(),audioHandled=new HashSet<string>();
  readonly Queue<string> seenOrder=new Queue<string>();
  readonly Dictionary<string,Dictionary<string,object>> teamChanges=new Dictionary<string,Dictionary<string,object>>();
  readonly PopupStub popup=new PopupStub();
  readonly SessionStub noticeSession=new SessionStub();
  readonly object liveCalls=new object(),liveQueues=new object();
  readonly string DismissScope="test",connectionText="test";
  readonly int generation=1;
  readonly List<string> receipts=new List<string>();
  readonly DismissalLedger localDismissals=new DismissalLedger();
  readonly HashSet<string> temporaryDismissals=new HashSet<string>();
  readonly Dictionary<string,Notice> retryReceipts=new Dictionary<string,Notice>();
  readonly long DismissNow=0;
  void LoadDismissals(){}
  void SaveDismissals(){}
  readonly Bell bell;
  bool responding,locked,connected=true,LiveFresh=true;
  int selected,overflow;
  public bool PopupFault;
  public Bell Audio {get{return bell;}}
  public bool Replying {set{responding=value;}}
  public bool Locked {set{locked=value;}}
  public MainWindow(Bell audio){bell=audio;}
  public void Arrive(Notice n){AddNotice(n);}
  public void Close(Notice n){DismissLocally(new[]{n});}
  public void RetryPopup(){PresentWaitingCall();}
  public bool HasReceipt(string id,bool display,bool sound){lock(receipts)return receipts.Contains(id+"|"+display+"|"+sound);}
  void Receipt(Notice n,bool sound){lock(receipts)receipts.Add(n.Id+"|"+n.PopupShown+"|"+sound);}
  void RefreshAlertList(){}
  void PaintLiveDock(){}
  void SetStatus(string value){}
  void RefreshReplyPhrases(){if(PopupFault)throw new IOException("fixture: popup fails");}
  void Ui(Action next){next();}
  void ApplyClinical(Notice n){}
  bool CanBatchConfirm(Notice n){return true;}
  bool IsLocallyDismissed(string id){return false;}
 /* WINDOW */
 }
}
