using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using RefoumReceiver;

// Run on an isolated Windows runner with the real, separately compiled receiver.
class ConnectionTest {
    static volatile string phase;
    static void Step(string value) { phase=value; Console.WriteLine(value); }
    static readonly BindingFlags Fields = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;
    static object Field(object target, string name) { return target.GetType().GetField(name, Fields).GetValue(target); }
    static object Invoke(object target, string name, params object[] args) {
        return target.GetType().GetMethod(name, Fields).Invoke(target, args);
    }
    static void Until(Func<bool> ready, string message) {
        var clock = Stopwatch.StartNew();
        while (!ready()) {
            if (clock.Elapsed.TotalSeconds > 60) throw new Exception(message);
            Application.DoEvents(); Thread.Sleep(12);
        }
    }
    static void Wait(Task task) {
        Until(() => task.IsCompleted, "task timed out"); task.GetAwaiter().GetResult();
    }
    static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
    [STAThread]
    static int Main(string[] args) {
        using(var deadline=new System.Threading.Timer(_=>{
            Console.Error.WriteLine("Timed out: "+phase);
            Environment.Exit(2);
        },null,120000,Timeout.Infinite)) {
            try { Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException); Run(args); return 0; }
            catch (Exception e) { Console.Error.WriteLine(e); return 1; }
        }
    }
    static void Run(string[] args) {
        string mode=args[0], origin=args[1], dir=args[2];
        Step(mode+" opening native receiver");
        Directory.CreateDirectory(dir);
        typeof(Storage).GetField("Dir").SetValue(null,dir);
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        string login=mode=="patched-staff"?"fixture-staff":"fixture-owner";
        string password=Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD");
        if (mode=="patched-staff") Directory.CreateDirectory(Path.Combine(dir,"session.bin"));
        Application.EnableVisualStyles();
        SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext());
        using (var main=new MainWindow(true)) {
            var remember=(CheckBox)Field(main,"remember");
            remember.Checked=false;
            var options=(Options)Field(main,"options");
            options.Remember=false; options.Sound=false; options.Voice=false;
            main.Show(); Application.DoEvents();
            ((TextBox)Field(main,"server")).Text=origin;
            ((TextBox)Field(main,"username")).Text=login;
            ((TextBox)Field(main,"password")).Text=password;
            remember.Checked=mode=="patched-staff";
            ((ComboBox)Field(main,"station")).SelectedIndex=0;
            Step(mode+" signing in");
            Wait((Task)Invoke(main,"Login",true));
            var api=Field(main,"api") as ReceiverApi;
            if(mode=="original"){
                Require(api==null,"original unexpectedly connected");
                Require(((Label)Field(main,"status")).Text.Contains("연결 실패"),"unexpected original error");
                // Prove which original read failed, independent of its generic dialog.
                using(var control=new ReceiverApi(new Uri(origin))) {
                    Step(mode+" verifying the rejected board");
                    Wait(control.Authenticate(login,password,false,()=>null,CancellationToken.None));
                    try { Wait(control.Json("/api/state",null,CancellationToken.None)); throw new Exception("oversize read accepted"); }
                    catch(InvalidDataException e){Require(e.Message.Contains("크기"),"unexpected data error");}
                }
                Console.WriteLine("PASS original authenticated, then rejected the real board at the 16 MiB limit");
                Invoke(main,"CloseApp");
                return;
            }
            Require(api!=null,"login failed: "+((Label)Field(main,"status")).Text);
            Step(mode+" waiting for live stream");
            Func<int> connections=()=>{
                var file=Path.Combine(dir,"startup.log");
                return File.Exists(file)?File.ReadAllLines(file).Count(line=>line.EndsWith(" | CALL_CONNECTED")):0;
            };
            Until(()=>connections()>0,"SSE did not open");
            if(mode=="patched-staff") Require((bool)Field(main,"rememberWriteFailed"),"session save failure was not exercised");
            if(mode=="patched-server"){
                Step(mode+" reopening live stream");
                // Simulate a lost transport, keeping the session and live server intact.
                var gate=Field(api,"gate");
                HttpWebRequest stream;
                lock(gate) stream=((HashSet<HttpWebRequest>)Field(api,"active")).Single(r=>r.RequestUri.AbsolutePath=="/api/events");
                stream.Abort();
                Until(()=>connections()>=2,"SSE did not reopen after disconnect");
            }
            Step(mode+" requesting a test call");
            var sent=api.Json("/api/desk/announce",new {callKind="patient",requestId=Guid.NewGuid().ToString(),
                chart=mode=="patched-server"?"TEST-A":"TEST-B",name="가상시험",template="{name}님 호출입니다.",
                sourceMode="frontdesk",targetStation="therapy"},CancellationToken.None);
            Wait(sent);string id=Protocol.Str(sent.Result,"id");
            Until(()=>((List<Notice>)Field(main,"pending")).Any(n=>n.Id==id),"test call was not received");
            Require(((List<Notice>)Field(main,"pending")).Count(n=>n.Id==id)==1,"duplicate native notice");
            Console.WriteLine("PASS "+mode+" actual login, authenticated stream and native notice");
            Invoke(main,"CloseApp");
        }
    }
}
