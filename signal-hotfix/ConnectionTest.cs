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
            try { return Run(args[0],args[1],args[2]); }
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
        string login=mode=="patched-staff"?"fixture-staff":"fixture-owner";
        string password=Environment.GetEnvironmentVariable("SIGNAL_FIXTURE_PASSWORD");
        ((TextBox)Field(main,"server")).Text=origin;
        ((TextBox)Field(main,"username")).Text=login;
        ((TextBox)Field(main,"password")).Text=password;
        ((CheckBox)Field(main,"remember")).Checked=mode=="patched-staff";
        ((CheckBox)Field(main,"sound")).Checked=false;
        ((CheckBox)Field(main,"voice")).Checked=false;
        ((ComboBox)Field(main,"station")).SelectedIndex=0;
        Step(mode+" signing in");
        if(mode=="original") {
            // Restore mode uses the same login and exposes the original generic error inline.
            await (Task)Invoke(main,"Login",true);
            Require(Field(main,"api")==null,"original unexpectedly connected");
            Require(((Label)Field(main,"status")).Text.Contains("연결 실패"),"unexpected original error");
            using(var control=new ReceiverApi(new Uri(origin))) {
                await control.Authenticate(login,password,false,()=>null,CancellationToken.None);
                try { await control.Json("/api/state",null,CancellationToken.None); throw new Exception("oversize read accepted"); }
                catch(InvalidDataException e) { Require(e.Message.Contains("크기"),"unexpected data error"); }
            }
            Console.WriteLine("PASS original authenticated, then rejected the real board at the 16 MiB limit");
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
        if(mode=="patched-server") {
            Step(mode+" reopening live stream");
            HttpWebRequest stream;
            lock(Field(api,"gate")) stream=((HashSet<HttpWebRequest>)Field(api,"active")).Single(r=>r.RequestUri.AbsolutePath=="/api/events");
            stream.Abort();
            await Until(()=>connections()>=2 && (bool)Field(main,"connected"),describe);
        }
        Step(mode+" requesting a test call");
        var sent=await api.Json("/api/desk/announce",new {callKind="patient",requestId=Guid.NewGuid().ToString(),
            chart=mode=="patched-server"?"TEST-A":"TEST-B",name="가상시험",template="{name}님 호출입니다.",
            sourceMode="frontdesk",targetStation="therapy"},CancellationToken.None);
        string id=Protocol.Str(sent,"id");
        Func<List<Notice>> pending=()=>(List<Notice>)Field(main,"pending");
        await Until(()=>pending().Any(n=>n.Id==id && n.PopupShown),describe);
        Require(pending().Count(n=>n.Id==id)==1,"duplicate native notice");
        if(mode=="patched-staff") {
            string initial=((Label)Field(main,"status")).Text;
            Invoke(main,"SetStatus",Field(main,"connectionText"));
            Require(((Label)Field(main,"status")).Text==initial,"repeated login preference warning");
        }
        await Until(()=>!(bool)Field(main,"loggingIn"),describe);
        Console.WriteLine("PASS "+mode+" login button, authenticated stream and native notice");
    }
}
