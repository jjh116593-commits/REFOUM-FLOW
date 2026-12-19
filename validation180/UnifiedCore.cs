using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Collections.Generic;
using System.Security.Cryptography;
namespace RefoumReceiver {
 public static class UnifiedCore {
  public static string InstalledBuild {get{return System.Diagnostics.FileVersionInfo.GetVersionInfo(typeof(UnifiedCore).Assembly.Location).FileVersion;}}
  public const string Version="0.1.2";
  public static bool SameOrigin(Uri expected,string candidate){Uri u;return expected!=null&&Uri.TryCreate(candidate,UriKind.Absolute,out u)&&String.IsNullOrEmpty(u.UserInfo)&&(u.Scheme=="https"||u.Scheme=="http")&&u.Scheme==expected.Scheme&&String.Equals(u.Host,expected.Host,StringComparison.OrdinalIgnoreCase)&&u.Port==expected.Port;}
  public static string ProfileKey(Uri origin,string user){using(var hash=SHA256.Create())return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(origin.GetLeftPart(UriPartial.Authority)+"|"+user))).Replace("-","").ToLowerInvariant();}
  public static string EntryPath(string station){return station=="reception"?"/reception.html":station=="radiology"?"/radiology.html":station=="frontdesk"?"/?view=frontdesk":station=="manual"?"/?view=manual":"/?view=board";}
  public static string InitialScript(string device,string station,bool privacy=true){Guid id;if(!Guid.TryParse(device,out id))throw new ArgumentException("기기 코드 오류");return "window.__REFOUM_UNIFIED_CONTEXT__="+new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {modes180=true,mode180="flow",installedBuild=InstalledBuild,version=Version,device=id.ToString(),station=station,privacy=privacy})+";\n"+ReadBridge();}
  public static string ChatHostScript(string station,bool notes,Options options,bool topMost=false){
   return "window.__REFOUM_UNIFIED_CONTEXT__="+new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new {
    modes180=true,installedBuild=InstalledBuild,chatHost=true,station=station,notes=notes,topMost=topMost,privacy=options.Privacy,
    phrases=(options.PatientPhrases??new List<CallPhrase>()).Where(p=>p!=null).Take(20).Select(p=>new {label=p.Title,template=p.Template,targetStation=p.Target,display=p.DisplayMode,placement=p.IconPlacement,key=p.IconKey,background=p.Background,foreground=p.Foreground,border=p.Border}).ToArray(),
    template=options.PatientPrimary==null?options.PatientTemplate:options.PatientPrimary.Template,
    configured=options.PatientPrimary!=null,
    target=options.PatientPrimary==null||String.IsNullOrEmpty(options.PatientPrimary.Target)?options.PatientTarget:options.PatientPrimary.Target
   })+";";
  }
  static string ReadBridge(){using(var stream=System.Reflection.Assembly.GetExecutingAssembly().GetManifestResourceStream("unified-bridge.js")){if(stream==null)throw new InvalidOperationException("통합 화면 연결 파일이 없습니다.");using(var reader=new StreamReader(stream,Encoding.UTF8))return reader.ReadToEnd();}}
  public static bool AllowedMessage(string message){return new[]{"settings","sound-settings","mini","logout","flow","radiology","chat","privacy-on","privacy-off","privacy-toggle"}.Contains(message);}
 }
 // Native-only layout preferences. No workflow data or navigation history is serialized.
 internal static class Desktop180 {
  static string File180(string key,string name){return Path.Combine(Storage.Dir,"desk180-"+key+"-"+name+".txt");}
  internal static string Read(string key,string name){
   if(String.IsNullOrEmpty(key))return "";
   try{var p=File180(key,name);return File.Exists(p)&&new FileInfo(p).Length<1024?File.ReadAllText(p):"";}
   catch(Exception ex){Program.Record("LAYOUT180_READ",ex);return "";}
  }
  internal static void Write(string key,string name,string value){
   if(String.IsNullOrEmpty(key))return;
   try{Directory.CreateDirectory(Storage.Dir);string p=File180(key,name);File.WriteAllText(p+".tmp",value);if(File.Exists(p))File.Replace(p+".tmp",p,null);else File.Move(p+".tmp",p);}
   catch(Exception ex){Program.Record("LAYOUT180_WRITE",ex);}
  }
  static string Display180(System.Windows.Forms.Screen screen){return new string(screen.DeviceName.Where(Char.IsLetterOrDigit).ToArray());}
  internal static void SaveBounds(string key,string mode,System.Drawing.Rectangle bounds){
   if(bounds.Width<100||bounds.Height<50)return;
   var screen=System.Windows.Forms.Screen.FromRectangle(bounds);var a=screen.WorkingArea;
   string id=Display180(screen);
   Write(key,mode+"-"+id,String.Join(",",new[]{bounds.X-a.X,bounds.Y-a.Y,bounds.Width,bounds.Height}));
   Write(key,mode+"-last",id);
  }
  internal static bool GetBounds(string key,string mode,out System.Drawing.Rectangle bounds){
   bounds=System.Drawing.Rectangle.Empty;
   string id=Read(key,mode+"-last");
   var screen=System.Windows.Forms.Screen.AllScreens.FirstOrDefault(s=>Display180(s)==id)??System.Windows.Forms.Screen.FromPoint(System.Windows.Forms.Cursor.Position);
   var a=screen.WorkingArea;
   var p=Read(key,mode+"-"+Display180(screen)).Split(',');
   int x,y,w,h;
   if(p.Length!=4||!Int32.TryParse(p[0],out x)||!Int32.TryParse(p[1],out y)||!Int32.TryParse(p[2],out w)||!Int32.TryParse(p[3],out h)||w<100||h<50||w>32000||h>32000||x< -32000||x>32000||y< -32000||y>32000)return false;
   bounds=new System.Drawing.Rectangle(a.Left+x,a.Top+y,w,h);return true;
  }
 }

 public static class UnifiedMigration {
  public static string LegacyDir {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"REFOUM-Receiver");}}
  public static void ImportOnce(){CaptureLegacyCode();CaptureStartup();Import(LegacyDir,Storage.Dir);}
  static void CaptureLegacyCode(){string root=Directory.GetParent(Storage.Dir).FullName,folder=Path.Combine(root,"Baseline_Code"),manifest=Path.Combine(folder,"SHA256SUMS.json");if(File.Exists(manifest))return;Directory.CreateDirectory(folder);var rows=new List<Dictionary<string,string>>();foreach(string name in new[]{"REFOUM-Receiver.exe","REFOUM-Receiver.exe.config"}){string path=Path.Combine(LegacyDir,name);if(!File.Exists(path))continue;string target=Path.Combine(folder,name);File.Copy(path,target,true);using(var hash=SHA256.Create())rows.Add(new Dictionary<string,string>{{"name",name},{"sha256",BitConverter.ToString(hash.ComputeHash(File.ReadAllBytes(target))).Replace("-","").ToLowerInvariant()}});}File.WriteAllText(manifest,new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(rows),Encoding.UTF8);}
  static void CaptureStartup(){string folder=Directory.GetParent(Storage.Dir).FullName;Directory.CreateDirectory(folder);string path=Path.Combine(folder,"rollback-state.json");if(File.Exists(path))return;string previous=null;using(var key=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run")){if(key!=null)previous=key.GetValue("REFOUMReceiver") as string;}var value=new {checkpoint="REFOUM_PRE_INTEGRATION_20261030",checkpointLibraryId="libfile_cd24e5577c44819197da0590d2c87c38",hadStartup=!String.IsNullOrEmpty(previous),previousStartup=previous,createdAt=DateTime.UtcNow.ToString("o")};File.WriteAllText(path,new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(value),Encoding.UTF8);}

  public static bool Import(string source,string target){
   Directory.CreateDirectory(target);string marker=Path.Combine(target,"legacy-import.done");if(File.Exists(marker)||File.Exists(Path.Combine(target,"settings.json")))return false;
   if(!Directory.Exists(source)){File.WriteAllText(marker,"No legacy settings present.");return false;}
   var staged=new List<string>();try{
    foreach(string name in new[]{"settings.json","session.bin","credentials.bin"}){string input=Path.Combine(source,name);if(!File.Exists(input))continue;if(new FileInfo(input).Length>2*1024*1024)throw new InvalidDataException("기존 설정 크기를 확인하세요.");string dest=Path.Combine(target,name);if(File.Exists(dest))throw new IOException("새 앱의 기존 설정을 덮어쓰지 않습니다.");File.Copy(input,dest);staged.Add(dest);}
    string sounds=Path.Combine(source,"sounds");if(Directory.Exists(sounds)){string dest=Path.Combine(target,"sounds");Directory.CreateDirectory(dest);foreach(string f in Directory.GetFiles(sounds,"*.wav")){string name=Path.GetFileName(f);if(!System.Text.RegularExpressions.Regex.IsMatch(name,@"\A[a-f0-9]{64}\.wav\z"))continue;if(new FileInfo(f).Length>10*1024*1024)throw new InvalidDataException("기존 음원 크기를 확인하세요.");byte[] bytes=File.ReadAllBytes(f);int offset,length;CustomSound.Validate(bytes,out offset,out length);string output=Path.Combine(dest,name);if(!File.Exists(output)){File.WriteAllBytes(output,bytes);staged.Add(output);}}}
    File.WriteAllText(marker,DateTime.UtcNow.ToString("o")+" | imported legacy settings without changing originals");return staged.Count>0;
   }catch{foreach(string f in staged)if(File.Exists(f))File.Delete(f);throw;}
  }
 }
}
