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

// Exercise the real receiver on its normal STA WinForms message loop.
class ConnectionTest {
    static volatile string phase;
    static string modalError;
    static System.Threading.Timer deadline;
    static readonly BindingFlags Fields = BindingFlags.Instance | BindingFlags.NonPublic | BindingFlags.Public;

    static void Step(string value) { phase=value; Console.WriteLine(value); }
    static object Field(object target, string name) { return target.GetType().GetField(name, Fields).GetValue(target); }
    static object Invoke(object target, string name, params object[] args) {
        return target.GetType().GetMethod(name, Fields).Invoke(target, args);
    }
    static void Require(bool ok, string message) { if (!ok) throw new Exception(message); }
    static async Task Until(Func<bool> ready, Func<string> describe) {
        var clock=Stopwatch.StartNew();
        while(!ready()) {
            if(modalError!=null) throw new Exception(modalError);
            if(clock.Elapsed.TotalSeconds>40) throw new TimeoutException(phase+" · "+describe());
            await Task.Delay(25);
        }
    }
    static string Describe(MainWindow main) {
        return ((Label)Field(main,"status")).Text+" · loggingIn="+Field(main,"loggingIn")+
            " · connected="+Field(main,"connected")+" · windows="+String.Join(", ",Application.OpenForms.Cast<Form>().Select(f=>f.Text));
    }
    [STAThread]
    static int Main(string[] args) {
        using(deadline=new System.Threading.Timer(_=>{
            Console.Error.WriteLine("Timed out: "+phase);
            Environment.Exit(2);
        },null,150000,Timeout.Infinite)) {
            try { if(args[0].StartsWith("process-")){RunProcess(args[0],args[1]).GetAwaiter().GetResult();return 0;} return Run(args[0],args[1],args[2]); }
            catch(Exception e) { Console.Error.WriteLine(e); return 1; }
        }
    }
    static int Run(string mode,string origin,string dir) {
        Step(mode+" opening native receiver");
        Directory.CreateDirectory(dir);
        typeof(Storage).GetField("Dir").SetValue(null,dir);
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        if(mode=="patched-staff") Directory.CreateDirectory(Path.Combine(dir,"session.bin"));
        Application.SetUnhandledExceptionMode(UnhandledExceptionMode.ThrowException);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);

        int result=1;
        using(var main=new MainWindow(true))
        using(var modalMonitor=new System.Windows.Forms.Timer { Interval=250 }) {
            ((CheckBox)Field(main,"remember")).Checked=false;
            ((Options)Field(main,"options")).Remember=false;
            modalMonitor.Tick+=(s,e)=>{
                var dialog=Application.OpenForms.Cast<Form>().FirstOrDefault(f=>f.Modal);
                if(dialog==null)return;
                var detail=dialog.Controls.OfType<TextBox>().FirstOrDefault();
                modalError=dialog.Text+(detail==null?"":" · "+detail.Text);
                Console.Error.WriteLine("Unexpected modal: "+modalError);
                dialog.Close();
            };
            main.Shown+=(s,e)=>main.BeginInvoke(new Action(async ()=>{
                try {
                    modalMonitor.Start();
                    await Exercise(main,mode,origin,dir);
                    Require(modalError==null,modalError);
                    result=0;
                } catch(Exception ex) {
                    Console.Error.WriteLine(Describe(main));
                    Console.Error.WriteLine(ex);
                } finally {
                    main.BeginInvoke(new Action(()=>{
                        Step(mode+" closing the native receiver");
                        deadline.Change(35000,Timeout.Infinite);
                        Invoke(main,"CloseApp");
                        Step(mode+" closed the native receiver");
                    }));
                }
            }));
            Application.Run(main);
            modalMonitor.Stop();
            Step(mode+" exited the WinForms message loop");
        }
        return modalError==null?result:1;
    }
    static async Task Exercise(MainWindow main,string mode,string origin,string dir) {
        string login=mode.EndsWith("staff")?"fixture-staff":"fixture-owner";
        string password=Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD");
        ((TextBox)Field(main,"server")).Text=origin;
        ((TextBox)Field(main,"username")).Text=login;
        ((TextBox)Field(main,"password")).Text=password;
        ((CheckBox)Field(main,"remember")).Checked=mode=="patched-staff";
        ((CheckBox)Field(main,"sound")).Checked=false;
        ((CheckBox)Field(main,"voice")).Checked=false;
        ((ComboBox)Field(main,"station")).SelectedIndex=0;
        Step(mode+" signing in");
        if(mode.StartsWith("original")) {
            // Restore mode uses the same login and exposes the original generic error inline.
            await (Task)Invoke(main,"Login",true);
            Require(Field(main,"api")==null,"original unexpectedly connected");
            Require(((Label)Field(main,"status")).Text.Contains("연결 실패"),"unexpected original error");
            using(var control=new ReceiverApi(new Uri(origin))) {
                await control.Authenticate(login,password,false,()=>null,CancellationToken.None);
                try { await control.Json("/api/state",null,CancellationToken.None); throw new Exception("oversize read accepted"); }
                catch(InvalidDataException e) { Require(e.Message.Contains("크기"),"unexpected data error"); }
            }
            Console.WriteLine("REPRO "+mode+" authenticated, then rejected the real board at the 16 MiB limit");
            return;
        }

        var button=(Button)Field(main,"login");
        var tabPage=button.Parent;
        while(tabPage!=null && !(tabPage is TabPage)) tabPage=tabPage.Parent;
        Require(tabPage!=null,"login button has no connection tab");
        main.Show();main.Activate();
        ((TabControl)Field(main,"settingsTabs")).SelectedTab=(TabPage)tabPage;
        // Dispatch the real button Click event on the UI thread. The desktop
        // on hosted runners need not grant focus to a foreground window.
        typeof(Button).GetMethod("OnClick",BindingFlags.Instance|BindingFlags.NonPublic)
            .Invoke(button,new object[]{EventArgs.Empty});
        Func<string> describe=()=>Describe(main);
        Func<int> connections=()=>{
            string file=Path.Combine(dir,"startup.log");
            return File.Exists(file)?File.ReadAllLines(file).Count(line=>line.EndsWith(" | CALL_CONNECTED")):0;
        };
        await Until(()=>connections()>0 && (bool)Field(main,"connected"),describe);
        var api=(ReceiverApi)Field(main,"api");
        if(mode=="patched-staff") Require((bool)Field(main,"rememberWriteFailed"),"session save failure was not exercised");
        if(mode.StartsWith("patched-")) {
            Step(mode+" reopening live stream");
            HttpWebRequest stream;
            lock(Field(api,"gate")) stream=((HashSet<HttpWebRequest>)Field(api,"active")).Single(r=>r.RequestUri.AbsolutePath=="/api/events");
            stream.Abort();
            await Until(()=>connections()>=2 && (bool)Field(main,"connected"),describe);
        }
        using(var peer=await Peer(origin,mode)) {
        string id=await Send(peer,mode);
        Func<List<Notice>> pending=()=>(List<Notice>)Field(main,"pending");
        await Until(()=>pending().Any(n=>n.Id==id && n.PopupShown),describe);
        Require(pending().Count(n=>n.Id==id)==1,"duplicate native notice");
        if(mode=="patched-staff") {
            string initial=((Label)Field(main,"status")).Text;
            Invoke(main,"SetStatus",Field(main,"connectionText"));
            Require(((Label)Field(main,"status")).Text==initial,"repeated login preference warning");
        }
        await Until(()=>!(bool)Field(main,"loggingIn"),describe);
        await CheckStage(peer,id,1);
        Step(mode+" sending reply through the native popup handler");
        await (Task)Invoke(main,"SendWorkReply","확인했습니다");
        await CheckStage(peer,id,2);
        var sync=await peer.Json("/api/signal/sync?station=frontdesk&client="+Guid.NewGuid().ToString(),null,CancellationToken.None);
        var replies=Rows(sync,"events").Where(x=>Protocol.Str(x,"type")=="call-response")
            .Select(x=>(Dictionary<string,object>)x["data"]).Where(x=>Protocol.Str(x,"originalCallId")==id);
        Require(replies.Count()==1,"expected one matching reply on the sender");
        Require(!pending().Any(n=>n.Id==id),"answered call still visible");
        Console.WriteLine("PASS "+mode+" login button, reconnect, unique visible popup, server receipt and one reply to other account");
        }
    }
    static IEnumerable<Dictionary<string,object>> Rows(Dictionary<string,object> data,string key) {
        return ((System.Collections.IEnumerable)data[key]).Cast<Dictionary<string,object>>();
    }
    static async Task<ReceiverApi> Peer(string origin,string mode) {
        var sender=new ReceiverApi(new Uri(origin));
        await sender.Authenticate(mode.EndsWith("staff")?"fixture-owner":"fixture-staff",Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD"),false,()=>null,CancellationToken.None);
        return sender;
    }
    static async Task<string> Send(ReceiverApi peer,string mode) {
        Step(mode+" sending test call from a second login");
        string chart="T"+Guid.NewGuid().ToString("N").Substring(0,6);
        var sent=await peer.Json("/api/desk/announce",new {callKind="patient",requestId=Guid.NewGuid().ToString(),
            chart=chart,name="가상시험",template="{name}님 호출입니다.",sourceMode="frontdesk",targetStation="therapy"},CancellationToken.None);
        var id=Protocol.Str(sent,"id");
        Require(!String.IsNullOrEmpty(id),"missing call id");
        return id;
    }
    static async Task CheckStage(ReceiverApi peer,string id,int stage) {
        string device=Guid.NewGuid().ToString();
        int observed=-1;
        for(int i=0;i<25;i++) {
            var pulse=await peer.Json("/api/operations180",new {op="pulse",station="frontdesk",kind="web",device=device,version="1.8.0"},CancellationToken.None);
            Require(Protocol.Str(pulse,"build")=="1.8.0","wrong operations release");
            var row=Rows(pulse,"calls").FirstOrDefault(x=>Protocol.Str(x,"id")==id);
            if(row!=null) {
                observed=Convert.ToInt32(row["stage"]);
                if(observed==stage && row["receivedAt"]!=null)return;
            }
            await Task.Delay(400);
        }
        throw new Exception("call stage expected "+stage+" observed "+observed);
    }
    // Exercise the actual installed EXE entry point and the automatic login path
    // in a second process. Only temporary fixture credentials are stored by DPAPI.
    static async Task RunProcess(string mode,string origin) {
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        string login=mode.EndsWith("staff")?"fixture-staff":"fixture-owner";
        string exe=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"REFOUM-Flow-Unified.exe");
        string log=Path.Combine(Storage.Dir,"startup.log");
        Storage.Forget();
        Storage.Save(new Options{Remember=true,Server=new Uri(origin).AbsoluteUri,User=login,Station="therapy",Sound=false,Voice=false,EndSound=false});
        Storage.SaveCredential(new Uri(origin).AbsoluteUri,login,Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD"));
        int skip=File.Exists(log)?File.ReadAllLines(log).Length:0;
        Func<string[]> lines=()=>{try{return File.ReadAllLines(log).Skip(skip).ToArray();}catch(IOException){return new string[0];}};
        Func<string,int> count=k=>lines().Count(x=>x.EndsWith(" | "+k));
        using(var peer=await Peer(origin,mode))
        using(var app=Process.Start(new ProcessStartInfo(exe,"--tray"){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(exe)})){
            try{
                Step(mode+" launching installed executable");
                await Until(()=>!app.HasExited && count("CALL_CONNECTED")>0,()=>"no authenticated connection");
                string id=await Send(peer,mode);
                await Until(()=>count("CALL_POPUP_VISIBLE")>0&&count("RECEIPT_OK")>0,()=>"missing native popup or receipt");
                await CheckStage(peer,id,1);
                await Task.Delay(2000);
                Require(!app.HasExited&&count("CALL_POPUP_VISIBLE")==1&&count("CALL_QUEUED")==1,"duplicate popup or premature process exit");
                Console.WriteLine("PASS "+mode+" real EXE, automatic sign-in, single popup and server receipt");
            }catch{
                foreach(var line in lines().Where(x=>x.Contains(" | ")).Take(25))Console.WriteLine(line.Split('|')[1].Trim());
                throw;
            }finally{
                if(!app.HasExited){app.Kill();app.WaitForExit();}
                Storage.Forget();
            }
        }
    }
}
