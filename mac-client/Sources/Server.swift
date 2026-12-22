import Foundation
import WebKit

enum LabIssue: Error { case launch, auth }
struct Endpoint: Decodable {
    let port:Int
    let key:String
    var display:String { "http://127.0.0.1:\(port)" }
    var root:URL { URL(string:display + "/")! }
    func owns(_ u:URL)->Bool {
        u.scheme=="http" && u.host=="127.0.0.1" && u.port==port && u.user==nil && u.password==nil
    }
    @MainActor func newSession(peer:Bool) async throws -> WKWebViewConfiguration {
        let c=URLSessionConfiguration.ephemeral
        c.connectionProxyDictionary=[:]
        c.httpCookieAcceptPolicy = .always
        c.urlCredentialStorage=nil
        c.timeoutIntervalForResource=10
        let session=URLSession(configuration:c,delegate:NoRedirects(),delegateQueue:nil)
        defer {session.invalidateAndCancel()}
        var req=URLRequest(url:root.appendingPathComponent("api/auth/login"))
        req.httpMethod="POST"
        req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        req.setValue(display,forHTTPHeaderField:"Origin")
        req.setValue("1.9.183",forHTTPHeaderField:"X-Care-Version")
        req.httpBody=try JSONSerialization.data(withJSONObject:["email":peer ? "staff2":"owner","password":key])
        let (_,response)=try await session.data(for:req)
        guard (response as? HTTPURLResponse)?.statusCode==200, response.url==req.url,
              let cookies=session.configuration.httpCookieStorage?.cookies,
              cookies.contains(where:{$0.name=="pt_access"}) else {throw LabIssue.auth}
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback=[]
        for cookie in cookies { await config.websiteDataStore.httpCookieStore.setCookie(cookie) }
        let station=peer ? "frontdesk":"therapy"
        let defaults="""
          if(location.origin==='\(display)' && !localStorage.getItem('pt-board-station-v1910')){
            localStorage.setItem('pt-board-station-v1910','\(station)');
            localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));
          }
          """
        config.userContentController.addUserScript(WKUserScript(source:defaults,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        return config
    }
}

final class NoRedirects: NSObject,URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,
                    newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void){completionHandler(nil)}
}

final class Lab {
    let process=Process()
    private let output=Pipe()
    private let control=Pipe()
    private var stopped=false
    func start(onExit:@escaping ()->Void,ready:@escaping (Endpoint)->Void) throws {
        guard let runtime=Bundle.main.resourceURL?.appendingPathComponent("runtime") else {throw LabIssue.launch}
        let helper=Bundle.main.bundleURL.appendingPathComponent("Contents/Helpers/node")
        process.executableURL=helper
        process.arguments=[runtime.appendingPathComponent("layout/launch.cjs").path]
        process.currentDirectoryURL=runtime
        // In particular, never inherit NODE_OPTIONS, proxy settings or credentials.
        process.environment=["PATH":"/usr/bin:/bin","TMPDIR":NSTemporaryDirectory(),"LANG":"en_US.UTF-8"]
        process.standardOutput=output
        process.standardInput=control
        process.standardError=FileHandle.nullDevice
        process.terminationHandler={_ in DispatchQueue.main.async{onExit()}}
        try process.run()
        let read=output.fileHandleForReading
        DispatchQueue.global(qos:.userInitiated).async {
            var message=Data()
            while message.count<4096 {
                let bytes=read.availableData
                if bytes.isEmpty {return}
                message.append(bytes)
                if let end=message.firstIndex(of:10) {
                    guard let info=try? JSONDecoder().decode(Endpoint.self, from:message.prefix(upTo:end)),
                          (1024...65535).contains(info.port),
                          info.key.range(of:"^Ui![0-9a-f]{24}$",options:.regularExpression) != nil else {return}
                    DispatchQueue.main.async { ready(info) }
                    return
                }
            }
        }
    }
    func stop() {
        guard !stopped else{return}; stopped=true
        try? control.fileHandleForWriting.close()
        if process.isRunning {process.terminate()}
    }
    deinit { stop() }
}
