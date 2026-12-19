using System.Linq;
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace RefoumReceiver {
 public static class PopupSizing {
  public static int WidthAt(int index){return index==0?520:index==2?840:index==3?920:700;}
  public static int IndexFor(int width){return width<=600?0:width>=920?3:width>=840?2:1;}
  public static int DefaultHeight(bool compact,bool extras){return compact?(extras?568:472):(extras?718:594);}
 }
 // One boundary per signed-in scope for this process. Reconnects never advance it.
 public sealed class NoticeSession {
  readonly Dictionary<string,long> boundaries=new Dictionary<string,long>();
  public bool HasScope(string scope){return boundaries.ContainsKey(scope);}
  public void Begin(string scope,long serverAt){if(serverAt<=0)throw new InvalidDataException("서버 시각을 확인하지 못했습니다. 연결을 다시 시도하세요.");if(!HasScope(scope))boundaries.Add(scope,serverAt);}
  public bool Accept(string scope,Notice n){long start;return n!=null&&(n.Demo||n.SystemNotice||boundaries.TryGetValue(scope,out start)&&n.At>start);}
 }
 public sealed class DismissalLedger {
  public Dictionary<string,long> Items=new Dictionary<string,long>();
  public static string Key(string scope,string id){using(var sha=System.Security.Cryptography.SHA256.Create())return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(scope+"\n"+id)));}
  public bool Contains(string scope,string id,long at){long expiry;return Items.TryGetValue(Key(scope,id),out expiry)&&expiry>at;}
  public void Add(string scope,string id,long at){Prune(at);Items[Key(scope,id)]=at+86400000;while(Items.Count>5000){string oldest=null;long stamp=Int64.MaxValue;foreach(var x in Items)if(x.Value<stamp){stamp=x.Value;oldest=x.Key;}Items.Remove(oldest);}}
  public void Prune(long at){var remove=new List<string>();foreach(var x in Items)if(x.Value<=at)remove.Add(x.Key);foreach(string key in remove)Items.Remove(key);}
 }
 public sealed class ApiException : Exception { public int Status; public ApiException(int status,string message):base(message){Status=status;} }
 public static class ResponseCompatibility {
  public static async Task<Dictionary<string,object>> Send(Func<string,object,Task<Dictionary<string,object>>> send,Dictionary<string,object> request){
   bool modern=false;Dictionary<string,object> capabilities=null;
   try{capabilities=await send("/api/signal/capabilities",null);}catch(ApiException ex){if(ex.Status!=404)throw;}
   object team;if(capabilities!=null&&capabilities.TryGetValue("team",out team))modern=Convert.ToInt32(team)>=3;
   Dictionary<string,object> result=null;bool missing=false;
   if(modern){try{result=await send("/api/signal/team",request);}catch(ApiException ex){if(ex.Status!=404)throw;missing=true;}}
   if(!modern||missing){var legacy=new Dictionary<string,object>();foreach(string key in new[]{"callId","queueId","calledAt","status"}){object value;if(request.TryGetValue(key,out value))legacy[key]=value;}result=await send("/api/queue/respond",legacy);}
   object ok;if(result==null||!result.TryGetValue("ok",out ok)||!Object.Equals(ok,true))throw new InvalidDataException("서버의 응답 저장 완료를 확인하지 못했습니다.");return result;
  }
 }
 public sealed class Notice {
  public bool CanReplySender,ReplySenderOnly;
  public string Id, QueueId, Text, Therapy, Name, SourceStation,TargetStation,BedId,ClaimId="",ClaimName="",ClinicalState="",ClinicalKey="",ClinicalName="",ClinicalChart="";public string WorkReplyDraft,WorkReplySelection,WorkReplyError;public int ReplyCaret145,ReplyLength145,MessageLine145;public bool? PopupReplies145,PopupDirect145,PopupTools145;public Dictionary<string,object> WorkReplyRequest145;public bool WorkReadSaved,WorkReadPending;public string AnnouncedName=""; public bool NeedsPatientName; public bool PopupShown; public bool AwaitingPresentation,AudioAttempted; public bool PatientInactive; public Dictionary<string,object> RegistrationRequest,ActionRequest,ResponseRequest; public bool RegistrationDone; public long At; public bool Demo,SystemNotice,ResponseOnly,Treatment,Estimated;
  public bool CancelledIn(IEnumerable<Dictionary<string,object>> calls,IEnumerable<Dictionary<string,object>> queues) {
   if(Demo||SystemNotice||ResponseOnly||Treatment)return false;
   foreach(var call in calls)
    if(Protocol.Str(call,"noticeId")==Id&&Protocol.Str(call,"status")=="cancelled")return true;
   if(!String.IsNullOrEmpty(QueueId))
    foreach(var queue in queues)
     if(Protocol.Str(queue,"id")==QueueId&&Protocol.Str(queue,"status")=="cancelled")return true;
   return false;
  }
  public Dictionary<string,object> Response(string status) {
   if(status!="acknowledged"&&status!="hold"&&status!="ready"&&status!="waiting_ready")throw new ArgumentException("응답을 확인하세요.");
   var d=new Dictionary<string,object>();d["status"]=status;
   if(String.IsNullOrEmpty(QueueId))d["callId"]=Id;else {d["queueId"]=QueueId;d["calledAt"]=At;}return d;
  }
 }
 public static class Protocol {
  public static bool ManualTherapy(string label,string custom){string value=(label??" ").Trim();if(value.IndexOf("도수",StringComparison.OrdinalIgnoreCase)>=0||Regex.IsMatch(value,@"\bmanual(?:\s+therapy)?\b|\bMT\b",RegexOptions.IgnoreCase))return true;foreach(string term in (custom??"").Split(',')){string key=term.Trim();if(key.Length>0&&value.IndexOf(key,StringComparison.OrdinalIgnoreCase)>=0)return true;}return false;}
  public static string Str(Dictionary<string,object> d,string key){object v;return d.TryGetValue(key,out v)&&v is string?(string)v:"";}
  public static Uri Origin(string input) {
   Uri u;if(!Uri.TryCreate(input.Trim(),UriKind.Absolute,out u)||!String.IsNullOrEmpty(u.UserInfo))throw new ArgumentException("기존 현황판의 전체 주소를 입력하세요. 예: https://병원서버:포트");
   bool loop=u.Host=="localhost"||u.Host=="127.0.0.1"||u.Host=="[::1]";
   if(u.Scheme!="https"&&!(u.Scheme=="http"&&loop))throw new ArgumentException("직원 PC 연결에는 HTTPS 주소가 필요합니다.");
   return new Uri(u.GetLeftPart(UriPartial.Authority));
  }
  public static void CheckConfig(Dictionary<string,object> d) {
   Version v;if(Str(d,"mode")!="local-secure"||!Version.TryParse(Str(d,"version"),out v)||v<new Version(1,9,64)||v.Major!=1)throw new ArgumentException("병원 내부 암호화 서버 v1.9.64 이상(1.x)에 연결하세요. 데모·클라우드 모드는 지원하지 않습니다.");
  }
  public static bool Can(Dictionary<string,object> user,string scope) {
   if(Str(user,"role")=="owner")return true;
   object p;if(user.TryGetValue("permissions",out p)){var items=p as System.Collections.IEnumerable;if(items!=null)foreach(object x in items)if(Convert.ToString(x)==scope)return true;return false;}
   return Str(user,"role")=="staff"||Str(user,"role")=="caller";
  }
  public static Notice Parse(string kind,string json,string station,bool privacy) {
   if(kind!="queue-call"&&kind!="desk-call"&&kind!="call-response"&&kind!="treatment-end")return null;
   var d=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(json);
   string id=Str(d,"id"),text="",qid="";object stamp;long at;
   if(id.Length==0||id.Length>250||!d.TryGetValue("at",out stamp)||!Int64.TryParse(Convert.ToString(stamp),out at)||at<=0)return null;
   if(kind=="treatment-end"){if(Str(d,"targetStation")!=station)return null;object estimate;bool estimated=d.TryGetValue("estimated",out estimate)&&estimate is bool&&(bool)estimate;string name=Str(d,"name");string identity=String.Join(" · ",new[]{Str(d,"bedLabel"),name.Length==0?"":privacy?"환자":name+" 환자"}.Where(x=>x.Length>0));text=(identity.Length>0?identity+Environment.NewLine:"")+Str(d,"therapy")+(estimated?" · 종료 예정시간 도달":" · 타이머 종료");}
   else if(kind=="queue-call") {if((Str(d,"targetStation")==""?"therapy":Str(d,"targetStation"))!=station)return null;qid=Str(d,"queueId");string name=Str(d,"name");if(qid.Length==0||qid.Length>250||name.Length==0||name.Length>50)return null;text=Str(d,"ticket").Length>0?name+" 호출입니다.":privacy?"대기 환자 알림이 도착했습니다.":Str(d,"text").Length>0?Str(d,"text"):Str(d,"message").Length>0?Str(d,"message"):(name.EndsWith("님")?name:name+"님")+" "+(station=="manual"?"도수치료":"물리치료")+" 대기 중입니다.";}
   else if(kind=="call-response"){if((Str(d,"targetStation").Length>0&&Str(d,"targetStation")!=station)||Str(d,"status")!="reply")return null;text=Str(d,privacy?"maskedMessage":"message");if(text.Length==0)return null;}
   else {if(Str(d,"targetStation")!=station)return null;text=Str(d,"text");if(text.Length==0||text.Length>200)return null;if(privacy)text="직원 안내가 도착했습니다. 현황판에서 확인하세요.";}
   return new Notice{CanReplySender=d.ContainsKey("canReplySender")&&Object.Equals(d["canReplySender"],true)&&Str(d,"sourceStation").Length>0,AnnouncedName=Str(d,"name"),NeedsPatientName=kind=="desk-call"&&!(d.ContainsKey("responseOnly")&&Object.Equals(d["responseOnly"],true)),SourceStation=Str(d,"sourceStation"),BedId=Str(d,"bedId"),Name=Str(d,"name"),TargetStation=Str(d,"targetStation"),Id=id,QueueId=qid,Text=text,At=at,ResponseOnly=kind=="call-response"||kind=="treatment-end"||d.ContainsKey("responseOnly")&&Object.Equals(d["responseOnly"],true),Estimated=kind=="treatment-end"&&d.ContainsKey("estimated")&&Object.Equals(d["estimated"],true),Therapy=Str(d,"therapy"),Treatment=kind=="treatment-end"};
  }
 }
 public sealed class SseDecoder {
  string kind="message";StringBuilder data=new StringBuilder();
  public void Line(string line,Action<string,string> emit) {
   if(line.Length>16384||data.Length+line.Length>65536)throw new InvalidDataException("호출 데이터 크기 오류");
   if(line==""){if(data.Length>0)emit(kind,data.ToString().TrimEnd('\n'));kind="message";data.Clear();return;}
   if(line.StartsWith(":"))return;int i=line.IndexOf(':');string key=i<0?line:line.Substring(0,i),value=i<0?"":line.Substring(i+1);if(value.StartsWith(" "))value=value.Substring(1);
   if(key=="event")kind=value;else if(key=="data")data.Append(value).Append('\n');
  }
 }
 public sealed class ReceiverApi : IDisposable {
  readonly HashSet<HttpWebRequest> active=new HashSet<HttpWebRequest>();readonly object gate=new object();bool disposed;
  public Uri Server;public string Version="";public CookieContainer Cookies=new CookieContainer();
  public ReceiverApi(Uri server){Server=server;}
  HttpWebRequest Request(string path,bool post){var req=(HttpWebRequest)WebRequest.Create(new Uri(Server,path));req.Method=post?"POST":"GET";req.AllowAutoRedirect=false;req.Proxy=null;req.CookieContainer=Cookies;req.Headers["Origin"]=Server.GetLeftPart(UriPartial.Authority);req.UserAgent="REFOUM-Flow-Unified/1.9.180";req.ServicePoint.ConnectionLimit=8;req.Timeout=12000;req.ReadWriteTimeout=45000;if(!String.IsNullOrEmpty(Version))req.Headers["X-Care-Version"]=Version;lock(gate){if(disposed)throw new ObjectDisposedException("ReceiverApi");active.Add(req);}return req;}
  void Done(HttpWebRequest req){lock(gate)active.Remove(req);req.Abort();}
  static async Task<string> ReadBounded(Stream stream,CancellationToken token){using(var mem=new MemoryStream()){byte[] buf=new byte[4096];int n;while((n=await stream.ReadAsync(buf,0,buf.Length,token).ConfigureAwait(false))>0){if(mem.Length+n>16777216)throw new InvalidDataException("서버 응답 크기 오류");mem.Write(buf,0,n);}return Encoding.UTF8.GetString(mem.ToArray());}}
  public async Task<Dictionary<string,object>> Json(string path,object body,CancellationToken token){var req=Request(path,body!=null);try{using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(token))using(timeout.Token.Register(()=>req.Abort())){timeout.CancelAfter(12000);if(body!=null){req.ContentType="application/json; charset=utf-8";byte[] bytes=Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(body));req.ContentLength=bytes.Length;using(var output=await req.GetRequestStreamAsync().ConfigureAwait(false))await output.WriteAsync(bytes,0,bytes.Length,timeout.Token).ConfigureAwait(false);}
    HttpWebResponse response;bool failed=false;
    try{response=(HttpWebResponse)await req.GetResponseAsync().ConfigureAwait(false);}
    catch(WebException ex){response=ex.Response as HttpWebResponse;if(response==null)throw;failed=true;}
    using(var res=response)using(var stream=res.GetResponseStream()){
     if(failed){string msg="서버 응답 오류 ("+(int)res.StatusCode+")";
      try{var d=new JavaScriptSerializer{MaxJsonLength=16777216}.Deserialize<Dictionary<string,object>>(await ReadBounded(stream,timeout.Token).ConfigureAwait(false));if(Protocol.Str(d,"error").Length>0)msg=Protocol.Str(d,"error");}catch{}
      throw new ApiException((int)res.StatusCode,msg);
     }
     if((int)res.StatusCode>=300)throw new ApiException((int)res.StatusCode,"다른 주소로 이동하는 서버는 지원하지 않습니다.");
     return new JavaScriptSerializer{MaxJsonLength=16777216}.Deserialize<Dictionary<string,object>>(await ReadBounded(stream,timeout.Token).ConfigureAwait(false));
    }
   }}finally{Done(req);}}
  static bool CouldHaveStoredCall(Exception ex){var e=ex as ApiException;return e==null||e.Status==408||e.Status==500||e.Status==502||e.Status==503||e.Status==504;}
  static Dictionary<string,object> PreviouslyStoredCall(){return new Dictionary<string,object>{{"ok",true},{"replayed",true}};}
  public async Task<Dictionary<string,object>> PatientCall(string path,Dictionary<string,object> body,CancellationToken token){
   string id=Protocol.Str(body,"requestId"); Guid nonce;
   if(!Guid.TryParseExact(id,"D",out nonce))return await Json(path,body,token).ConfigureAwait(false);
   System.Runtime.ExceptionServices.ExceptionDispatchInfo failure;
   try{return await Json(path,body,token).ConfigureAwait(false);}
   catch(Exception original){
    token.ThrowIfCancellationRequested();
    if(!CouldHaveStoredCall(original))throw;
    failure=System.Runtime.ExceptionServices.ExceptionDispatchInfo.Capture(original);
   }
   string receipt="/api/desk/call-receipt?id="+Uri.EscapeDataString(id);
   var first=await TryCallReceipt(receipt,token).ConfigureAwait(false);
   object found;
   if(first==null||!first.TryGetValue("found",out found)||!(found is bool)){failure.Throw();return null;}
   if((bool)found)return PreviouslyStoredCall();
   token.ThrowIfCancellationRequested();
   try{return await Json(path,body,token).ConfigureAwait(false);}
   catch(Exception retry){
    token.ThrowIfCancellationRequested();
    if(!CouldHaveStoredCall(retry))throw;
    failure=System.Runtime.ExceptionServices.ExceptionDispatchInfo.Capture(retry);
   }
   var stored=await TryCallReceipt(receipt,token).ConfigureAwait(false);
   if(stored!=null&&stored.TryGetValue("found",out found)&&Object.Equals(found,true))return PreviouslyStoredCall();
   failure.Throw();return null;
  }
  async Task<Dictionary<string,object>> TryCallReceipt(string path,CancellationToken token){
   try{return await Json(path,null,token).ConfigureAwait(false);}
   catch{token.ThrowIfCancellationRequested();return null;}
  }
  public async Task<long> NoticeStartTime(CancellationToken token){
   // Only the server clock is needed before opening the stream. An accumulated
   // clinical board can exceed the receiver's JSON limit even on a healthy LAN.
   Dictionary<string,object> data=null;
   try{data=await Json("/api/diagnostics",null,token).ConfigureAwait(false);}
   catch(ApiException ex){if(ex.Status!=404&&ex.Status!=405)throw;}
   object value;
   if(data==null||!data.TryGetValue("serverTime",out value)){
    data=await Json("/api/state",null,token).ConfigureAwait(false);
    if(data==null||!data.TryGetValue("serverTime",out value))throw new InvalidDataException("서버 시각 응답이 없습니다.");
   }
   long stamp;
   if(!Int64.TryParse(Convert.ToString(value),out stamp)||stamp<=0)throw new InvalidDataException("서버 시각 응답이 올바르지 않습니다.");
   return stamp;
  }
  public async Task<Dictionary<string,object>> Verify(CancellationToken token){var cfg=await Json("/api/config",null,token).ConfigureAwait(false);Protocol.CheckConfig(cfg);Version=Protocol.Str(cfg,"version");var user=await Json("/api/me",null,token).ConfigureAwait(false);if(!Protocol.Can(user,"call")||!Protocol.Can(user,"view"))throw new ApiException(403,"직원 계정에 호출·조회 권한이 필요합니다.");return user;}
  public async Task<Dictionary<string,object>> Authenticate(string username,string suppliedPassword,bool restored,Func<string> readSaved,CancellationToken token){
   if(String.IsNullOrEmpty(suppliedPassword)&&restored){try{var prior=await Verify(token).ConfigureAwait(false);if(Protocol.Str(prior,"username")==username)return prior;}catch(ApiException ex){if(ex.Status!=401)throw;}Cookies=new CookieContainer();}
   string secret=String.IsNullOrEmpty(suppliedPassword)?readSaved():suppliedPassword;
   if(String.IsNullOrEmpty(secret))throw new ArgumentException("자동 로그인을 저장하려면 비밀번호를 한 번 입력하고 로그인하세요.");
   try{var cfg=await Json("/api/config",null,token).ConfigureAwait(false);Protocol.CheckConfig(cfg);Version=Protocol.Str(cfg,"version");await Json("/api/auth/login",new {email=username,password=secret},token).ConfigureAwait(false);}finally{secret=null;}
   var user=await Verify(token).ConfigureAwait(false);if(Protocol.Str(user,"username")!=username)throw new ApiException(401,"저장된 직원 계정을 확인하세요.");return user;
  }
  public async Task Events(string station,Action<string,string> emit,CancellationToken token){var req=Request("/api/events?fix34=native&station="+station,false);try{using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(token))using(timeout.Token.Register(()=>req.Abort())){timeout.CancelAfter(12000);HttpWebResponse response;
    try{response=(HttpWebResponse)await req.GetResponseAsync().ConfigureAwait(false);}catch(WebException ex){var failed=ex.Response as HttpWebResponse;if(failed==null)throw;int status=(int)failed.StatusCode;failed.Dispose();throw new ApiException(status,"호출 연결에 실패했습니다.");}
    using(var res=response){if(res.StatusCode!=HttpStatusCode.OK||!res.ContentType.StartsWith("text/event-stream"))throw new InvalidDataException("호출 스트림 형식 오류");timeout.CancelAfter(Timeout.Infinite);emit("receiver-connected","");
     using(var stream=res.GetResponseStream()){byte[] buf=new byte[4096];char[] chars=new char[4096];var decoder=Encoding.UTF8.GetDecoder();var line=new StringBuilder();var sse=new SseDecoder();while(!token.IsCancellationRequested){var read=stream.ReadAsync(buf,0,buf.Length,token);if(await Task.WhenAny(read,Task.Delay(45000,token)).ConfigureAwait(false)!=read){req.Abort();token.ThrowIfCancellationRequested();throw new IOException("호출 연결 응답이 지연됩니다.");}int n=await read.ConfigureAwait(false);if(n==0){token.ThrowIfCancellationRequested();throw new IOException("호출 알림 연결이 종료되었습니다.");}int count=decoder.GetChars(buf,0,n,chars,0);for(int i=0;i<count;i++){char c=chars[i];if(c=='\n'){sse.Line(line.ToString().TrimEnd('\r'),emit);line.Clear();}else{line.Append(c);if(line.Length>16384)throw new InvalidDataException("호출 행 크기 오류");}}}}
    }
   }}finally{Done(req);}}
  public void Dispose(){
   HttpWebRequest[] pending;
   lock(gate){disposed=true;pending=active.ToArray();active.Clear();}
   // Abort can complete another request callback inline. Done takes the same gate.
   foreach(var request in pending)request.Abort();
  }
 }
}
