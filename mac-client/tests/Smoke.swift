#if VALIDATION
import AppKit
import WebKit

extension FlowClient {
    enum QAError: Error { case invalid(String) }
    func startTests() {
        DispatchQueue.global().asyncAfter(deadline:.now()+120){ print("Timeout"); exit(2) }
        Task { @MainActor in
            do { try await self.exercise(); exit(0) }
            catch {
                let diagnostic = try? await self.web.evaluateJavaScript(
                  "JSON.stringify({state:document.readyState,local:location.protocol==='file:',status:document.querySelector('#status')?.innerText,login:!!document.querySelector('#loginForm'),beds:document.querySelectorAll('#board article').length,mode:document.documentElement.dataset.m180Frame})")
                print("QA failed", String(describing: error), diagnostic as? String ?? "")
                exit(1)
            }
        }
    }

    @MainActor func waitPage(_ expression: String,_ label:String) async throws {
        for _ in 0..<90 {
            if (try? await web.evaluateJavaScript("Boolean("+expression+")")) as? Bool == true {
                print("PASS \(label)");return
            }
            try await Task.sleep(nanoseconds:200_000_000)
        }
        throw QAError.invalid(label)
    }
    @MainActor func snapshot(_ name:String) async throws {
        try await Task.sleep(nanoseconds:650_000_000)
        guard window.styleMask.contains(.fullSizeContentView),window.titleVisibility == .hidden,
              window.titlebarAppearsTransparent,
              [.closeButton,.miniaturizeButton,.zoomButton].allSatisfy({ (kind:NSWindow.ButtonType) in
                  guard let button=window.standardWindowButton(kind) else{return false}
                  return !button.isHidden && button.window === window && button.frame.width > 0
              }), abs(window.frame.height-web.bounds.height)<2
        else {throw QAError.invalid("native AppKit title integration")}
        print("PASS native full-size content and system controls \(name) \(window.frame)")
        let image=try await web.takeSnapshot(configuration:nil)
        guard let data = image.tiffRepresentation,
              let png = NSBitmapImageRep(data:data)?.representation(using:.png,properties:[:]),
              png.count > 8000,let path=ProcessInfo.processInfo.environment["RF_SHOTS"]
        else { throw QAError.invalid("snapshot") }
        try png.write(to:URL(fileURLWithPath:path).appendingPathComponent(name+".png"))
        let capture=Process()
        capture.executableURL=URL(fileURLWithPath:"/usr/sbin/screencapture")
        capture.arguments=["-x","-o","-l",String(window.windowNumber),path+"/"+name+"-AppKit.png"]
        do {try capture.run();capture.waitUntilExit();print("AppKit screenshot exit \(capture.terminationStatus)")}catch{print("Screen capture unavailable")}
        print("PASS \(name) WebKit render \(image.size)")
    }
    @MainActor func exercise() async throws {
        try await waitPage("document.querySelector('#pair') && window.updateForm","fresh local welcome")
        try await snapshot("01-Welcome")
        _ = try await web.evaluateJavaScript("document.querySelector('#pair').click();true")
        let board="!document.querySelector('#loginForm')?.getClientRects().length && document.querySelectorAll('#board article').length===10 && document.querySelectorAll('#sgStrip button').length===10 && window.RFModes180?.user()"
        try await waitPage(board,"staff login, board and ten bed shortcuts")
        try await waitPage("document.querySelectorAll('#board .sgRing').length===2","two timer rings")
        guard let info=server, !info.owns(URL(string:"https://test.example/")!), let process=lab?.process else {throw QAError.invalid("origin")}
        for _ in 0..<70 {
            if let v=colleague?.contentView as? WKWebView, (try? await v.evaluateJavaScript("Boolean("+board+")")) as? Bool==true {break}
            try await Task.sleep(nanoseconds:200_000_000)
        }
        guard let other=colleague?.contentView as? WKWebView, let a=try await web.evaluateJavaScript("RFModes180.user()") as? String,
              let b=try await other.evaluateJavaScript("RFModes180.user()") as? String, !a.isEmpty,!b.isEmpty,a != b
        else {throw QAError.invalid("two employees")}
        print("PASS two distinct sessions")
        front()
        try await snapshot("02-FLOW")
        _ = try await web.evaluateJavaScript("document.querySelector('.sgEdit').click();true")
        try await waitPage("document.querySelector('[data-swatch]')","palette")
        _ = try await web.evaluateJavaScript("document.querySelector('[data-swatch=\"오션 블루\"]').click();document.querySelector('[data-apply]').click();true")
        try await waitPage("RFSage.settings().title==='#20567A' && document.querySelector('#sgBrand').offsetWidth>0","theme and brand")
        try await snapshot("02-Ocean")
        let original=window.frame.size
        let menu=NSMenuItem()
        for (tag,name) in [(1,"signal"),(2,"mini"),(0,"flow")] {
            menu.tag=tag;changeMode(menu)
            if tag==0 {
                try await waitPage("!document.documentElement.dataset.m180Frame && "+board,"FLOW return")
            } else {
                try await waitPage("document.documentElement.dataset.m180Frame==='\(name)' && document.querySelector('iframe.m180Frame')?.contentDocument?.querySelector('.quick-green')",name)
                try await waitPage(tag==1 ? "innerWidth<=420 && innerHeight>360":"innerHeight<=105 && innerWidth===424",name+" native size")
                try await snapshot(tag==1 ? "03-SIGNAL" : "04-Mini")
                if tag==1 {
                    let tall=window.frame.height
                    _ = try await web.evaluateJavaScript("document.querySelector('iframe.m180Frame').contentDocument.querySelectorAll('[data-panel][aria-expanded=true]').forEach(e=>e.click());true")
                    try await Task.sleep(nanoseconds:800_000_000)
                    guard window.frame.height < tall-20 else{throw QAError.invalid("fit collapsed content")}
                    try await snapshot("03-Fold")
                }
                if tag==2 {
                    let toggle="document.querySelector('iframe.m180Frame').contentDocument.querySelector('[data-m180-open=queue]').click();true"
                    _ = try await web.evaluateJavaScript(toggle)
                    try await waitPage("innerHeight>135 && innerHeight<620","mini queue expanded")
                    try await snapshot("05-Queue")
                    _ = try await web.evaluateJavaScript(toggle)
                    try await waitPage("innerHeight<=105","mini queue collapsed")
                    _ = try await web.evaluateJavaScript(toggle.replacingOccurrences(of:"=queue",with:"=call"))
                    try await waitPage("innerHeight>=155 && innerHeight<350","mini call expanded")
                    try await snapshot("06-Call")
                }
            }
        }
        try await Task.sleep(nanoseconds:500_000_000)
        guard abs(window.frame.width-original.width)<2,abs(window.frame.height-original.height)<2 else {throw QAError.invalid("FLOW size")}
        print("PASS restored original FLOW dimensions")
        let post="return (await fetch('/api/signal/chat',{method:'POST',headers:{'Content-Type':'application/json','X-Care-Version':'1.9.183'},body:JSON.stringify({text:'연습 메시지',requestId:crypto.randomUUID()})})).status"
        let read="return (await (await fetch('/api/signal/chat')).json()).messages.length"
        let code=try await web.callAsyncJavaScript(post,arguments:[:],in:nil,contentWorld:.page)
        let count=try await other.callAsyncJavaScript(read,arguments:[:],in:nil,contentWorld:.page)
        guard code as? Int==200,count as? Int==1 else {throw QAError.invalid("chat")}
        print("PASS local message received by other account")
        setup()
        try await waitPage("document.querySelector('#go') && window.updateForm","reset")
        _ = try await web.evaluateJavaScript("document.querySelector('#go').click();true")
        try await waitPage(board,"restarted board")
        let fresh=try await web.callAsyncJavaScript(read,arguments:[:],in:nil,contentWorld:.page)
        guard fresh as? Int==0, !process.isRunning,colleague==nil,server?.key != info.key else {throw QAError.invalid("isolation")}
        print("PASS new instance, fresh chat and previous server shutdown")
        stop()
    }
}
#endif
