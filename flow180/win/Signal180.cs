using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

// The server runtime, credentials and clinical data are outside this patch.
// Each replacement is atomic. The prepared transaction can be resumed in
// either direction if the process or the workstation stops between files.
internal static class Installer {
    const string Exe = "REFOUM-Flow-Unified.exe";
    const string Old = "1.9.173.0", New = "1.9.173.1";
    static readonly string[] Receipts = {"fix67-staff-r10.json","cumulative-verified-fix66-r5.json"};
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "REFOUM-Flow-Integrated");
    static readonly string App = Path.Combine(Root,"App");
    static readonly string Backup = Path.Combine(Root,"Signal-before-FLOW-1.8.0");
    static readonly string[] RuntimeFiles = {"Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.WinForms.dll","WebView2Loader.dll"};
    public sealed class FileChange { public string Name, Before, After; }

    static void Require(bool ok, string message) { if(!ok) throw new InvalidOperationException(message); }
    static string Digest(Stream input) {
        using(var sha=SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
    }
    static string Digest(string path) { using(var f=File.OpenRead(path)) return Digest(f); }
    static void PlainPath(string path) {
        Require((File.GetAttributes(path)&FileAttributes.ReparsePoint)==0,"연결된 파일 또는 폴더는 업데이트할 수 없습니다. "+Path.GetFileName(path));
    }
    static string VersionOf(string file) { return FileVersionInfo.GetVersionInfo(file).FileVersion; }
    static Dictionary<string,object> ReadReceipt(string path) {
        return Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(path));
    }
    static string Value(Dictionary<string,object> r,string key) {
        object value; return r.TryGetValue(key,out value)?value as string:null;
    }
    static Stream Resource(string name) {
        var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if(s==null) throw new InvalidDataException("업데이트 파일이 불완전합니다.");
        return s;
    }
    static void WriteJson(string file,object data) { File.WriteAllText(file,Json.Serialize(data),new UTF8Encoding(true)); }
    static Dictionary<string,string> BuildHashes() {
        using(var r=new StreamReader(Resource("hashes.json"))) return Json.Deserialize<Dictionary<string,string>>(r.ReadToEnd());
    }
    static List<FileChange> Prepare(Dictionary<string,string> hashes,string edition,string controllerHash) {
        string src=Path.Combine(App,Exe);
        Require(VersionOf(src)==Old,"이 파일은 현재 Windows 앱 버전 1.9.173.0에 적용합니다. 설치 버전을 확인하세요.");
        string prior=Digest(src);
        var names=new List<string>{Exe};
        foreach(string name in Receipts) {
            string file=Path.Combine(App,name);
            if(!File.Exists(file)) continue;
            PlainPath(file);
            var r=ReadReceipt(file);
            if(Value(r,"exe")==prior && Value(r,"controller")==controllerHash &&
               Value(r,"nativeFileVersion")==Old && Value(r,"nativeRevision")=="workflow-173") names.Add(name);
        }
        Require(names.Count>1,"현재 앱과 일치하는 v1.9.173 설치 확인 파일을 찾지 못했습니다.");
        string stage=Path.Combine(Root,"Signal-staging-"+Guid.NewGuid().ToString("N"));
        string before=Path.Combine(stage,"original"),after=Path.Combine(stage,"fixed");
        Directory.CreateDirectory(before);Directory.CreateDirectory(after);
        var changes=new List<FileChange>();
        try {
            foreach(string name in names) {
                string orig=Path.Combine(before,name),next=Path.Combine(after,name);
                File.Copy(Path.Combine(App,name),orig);
                if(name==Exe) {
                    using(var embedded=Resource(edition))
                    using(var output=File.Create(next)) embedded.CopyTo(output);
                    Require(Digest(next)==hashes[edition] && VersionOf(next)==New,"새 실행 파일 검증에 실패했습니다.");
                } else {
                    var r=ReadReceipt(orig);
                    r["exe"]=hashes[edition];r["nativeFileVersion"]=New;r["nativeRevision"]="workflow-173-signal.1";
                    WriteJson(next,r);
                }
                changes.Add(new FileChange{Name=name,Before=Digest(orig),After=Digest(next)});
            }
            WriteJson(Path.Combine(stage,"files.json"),changes);
            Directory.Move(stage,Backup);
        } finally { if(Directory.Exists(stage)) Directory.Delete(stage,true); }
        return changes;
    }
    static void ReplaceKnown(string name,string source,string from,string to) {
        string dest=Path.Combine(App,name);
        if(Digest(dest)==to) return;
        string temp=Path.Combine(App,".signal-"+Guid.NewGuid().ToString("N")+".tmp");
        try {
            File.Copy(source,temp);
            Require(Digest(temp)==to && Digest(dest)==from,"복사 중 파일이 변경됐습니다. "+name);
            File.Replace(temp,dest,null);
            Require(Digest(dest)==to,"교체 후 확인이 실패했습니다. "+name);
        } finally { if(File.Exists(temp)) File.Delete(temp); }
    }
    static void CheckInstalled(Dictionary<string,string> hashes,string edition,string controller) {
        string live=Path.Combine(App,Exe);
        string digest=Digest(live);
        Require(digest==hashes[edition] && VersionOf(live)==New,"시그널 연결 수정본을 적용한 후 다시 확인하세요.");
        bool matched=false;
        foreach(string name in Receipts) {
            var file=Path.Combine(App,name);
            if(!File.Exists(file))continue;
            PlainPath(file);
            var r=ReadReceipt(file);
            if(Value(r,"controller")==controller && Value(r,"exe")==digest &&
                Value(r,"nativeFileVersion")==New && Value(r,"release")=="1.9.173")matched=true;
        }
        Require(matched,"1.8.0 호환 시그널의 설치 확인 파일이 다릅니다. 먼저 같은 업데이트로 다시 적용해 주세요.");
    }
    static void Update(bool rollback,bool check) {
        Require(Directory.Exists(App),"평소 앱을 실행하는 Windows 계정으로 업데이트 파일을 열어 주세요. 통합 앱 설치 폴더를 찾지 못했습니다.");
        PlainPath(Root);PlainPath(App);PlainPath(Path.Combine(App,Exe));
        var hashes=BuildHashes();
        PlainPath(Path.Combine(App,"server-start.cjs"));
        string controllerHash=Digest(Path.Combine(App,"server-start.cjs"));
        bool accepted=controllerHash==hashes["flowController"] || controllerHash==hashes["staffController"] ||
            hashes.Any(pair=>pair.Key.StartsWith("pin-",StringComparison.Ordinal) && pair.Value==controllerHash);
        Require(accepted,"지원하는 설치본이 아닙니다. 실행기 버전과 기존 업데이트 상태를 확인하세요.");
        foreach(var file in RuntimeFiles) Require(Digest(Path.Combine(App,file))==hashes[file],"설치된 WebView 구성 파일이 다릅니다. "+file);
        var edition=File.Exists(Path.Combine(App,"reception-profile.txt"))?"reception":"standard";
        if(check || (!rollback && !Directory.Exists(Backup) && VersionOf(Path.Combine(App,Exe))==New)){
            CheckInstalled(hashes,edition,controllerHash);
            Console.WriteLine("FLOW 1.8.0 · 시그널 연결 수정본 확인 완료 · 기존 앱 유지");
            return;
        }
        List<FileChange> changes;
        if(Directory.Exists(Backup)) {
            PlainPath(Backup);PlainPath(Path.Combine(Backup,"original"));PlainPath(Path.Combine(Backup,"fixed"));
            PlainPath(Path.Combine(Backup,"files.json"));
            changes=Json.Deserialize<List<FileChange>>(File.ReadAllText(Path.Combine(Backup,"files.json")));
        } else {
            Require(!rollback,"이 업데이트의 복원 기록이 없습니다.");
            changes=Prepare(hashes,edition,controllerHash);
        }
        Require(changes!=null && changes.Count>=2 && changes.Count<=3 &&
            changes.All(c=>c!=null && (c.Name==Exe || Receipts.Contains(c.Name))) &&
            changes.Select(c=>c.Name).Distinct().Count()==changes.Count && changes.Any(c=>c.Name==Exe),
            "앱 복원 목록이 올바르지 않습니다.");
        var executable=changes.Single(c=>c.Name==Exe);
        Require(executable.After==hashes[edition],"실행 파일 종류 또는 복원 기록이 다릅니다.");
        foreach(var c in changes) {
            string orig=Path.Combine(Backup,"original",c.Name),next=Path.Combine(Backup,"fixed",c.Name),live=Path.Combine(App,c.Name);
            PlainPath(orig);PlainPath(next);PlainPath(live);
            Require(Digest(orig)==c.Before && Digest(next)==c.After,"복원 파일 검증 실패. "+c.Name);
            string actual=Digest(live);
            Require(actual==c.Before || actual==c.After,"다른 업데이트가 적용된 파일입니다. "+c.Name);
            if(c.Name!=Exe) {
                var oldReceipt=ReadReceipt(orig);var newReceipt=ReadReceipt(next);
                Require(Value(oldReceipt,"exe")==executable.Before && Value(newReceipt,"exe")==executable.After &&
                        Value(oldReceipt,"controller")==controllerHash && Value(newReceipt,"controller")==controllerHash,
                        "설치 기록과 실행 파일이 일치하지 않습니다.");
            }
        }
        // Keep the executable swap last. Both normal launch mutexes are held.
        var initial=changes.ToDictionary(c=>c.Name,c=>Digest(Path.Combine(App,c.Name)));
        try {
            foreach(var c in changes.OrderBy(c=>c.Name==Exe)) {
                ReplaceKnown(c.Name,Path.Combine(Backup,rollback?"original":"fixed",c.Name),
                    rollback?c.After:c.Before,rollback?c.Before:c.After);
            }
            if(!rollback) CheckInstalled(hashes,edition,controllerHash);
            else {
                Require(VersionOf(Path.Combine(App,Exe))==Old,"복원된 앱 버전을 확인하세요.");
                Directory.Move(Backup,Backup+".restored-"+Guid.NewGuid().ToString("N"));
            }
        } catch {
            foreach(var c in changes){
                bool hadOriginal=initial[c.Name]==c.Before;
                ReplaceKnown(c.Name,Path.Combine(Backup,hadOriginal?"original":"fixed",c.Name),
                    hadOriginal?c.After:c.Before,initial[c.Name]);
            }
            throw;
        }
        Console.WriteLine(rollback?"복원 완료 · Windows 앱 1.9.173.0":"업데이트 완료 · Windows 앱 1.9.173.1");
        Console.WriteLine("평소 사용하던 바로가기로 앱을 열어 주세요.");
    }
    sealed class HeldMutex : IDisposable {
        readonly Mutex mutex;
        public HeldMutex(string name,string busy) {
            mutex=new Mutex(false,name);
            try { if(mutex.WaitOne(0)) return; }
            catch(AbandonedMutexException) { return; }
            mutex.Dispose();throw new InvalidOperationException(busy);
        }
        public void Dispose(){mutex.ReleaseMutex();mutex.Dispose();}
    }
    static int Main(string[] args) {
        int result=0;
        try {
            Console.OutputEncoding=Encoding.UTF8;
            Require(args.All(a=>a=="--rollback"||a=="--no-pause"||a=="--check"),"지원하지 않는 실행 옵션입니다.");
            bool rollback=args.Contains("--rollback");
            Require(!rollback || !args.Contains("--check"),"검사와 복원을 따로 실행하세요.");
            Console.WriteLine("RE:FOUM FLOW 1.8.0 · Windows 시그널 "+(rollback?"복원":args.Contains("--check")?"검사":"업데이트"));
            using(new HeldMutex(@"Local\REFOUM_OneClick_StartAll","기존 시작 또는 업데이트 작업이 끝난 뒤 다시 실행하세요."))
            using(new HeldMutex(@"Local\REFOUMReceiver_010","트레이의 RE:FOUM 아이콘을 우클릭해 ‘완전 종료’를 선택한 뒤 다시 실행하세요."))
                Update(rollback,args.Contains("--check"));
        } catch(Exception ex) { Console.Error.WriteLine(ex.Message);result=1; }
        if(!args.Contains("--no-pause") && !Console.IsInputRedirected){Console.WriteLine("Enter 키를 누르면 닫힙니다.");Console.ReadLine();}
        return result;
    }
}
