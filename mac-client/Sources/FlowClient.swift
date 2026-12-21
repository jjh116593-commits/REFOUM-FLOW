import AppKit
import WebKit

final class FlowClient: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var server: Endpoint?
    var version = ""
    let probe = Probe()
    var pending: URLSessionTask?
    var generation = 0
    var initial = ""
    var remember = true
    var startupIssue = ""
    let addressKey = "flowServerOrigin"
    let preferences = UserDefaults.standard
    var extra: [NSWindow] = []
    var startupPage: URL { Bundle.main.url(forResource:"Connect", withExtension:"html")! }
    lazy var store = WKWebsiteDataStore.default()
    var downloads: [ObjectIdentifier: WKDownload] = [:]
    var handlingFailure = false
    var activity: NSObjectProtocol?
    func applicationDidFinishLaunching(_ note: Notification) {
        self.installMenus()
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:568,height:584),
                          styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.title = "RE:FOUM FLOW"
        window.tabbingMode = .disallowed
        window.center()
        initial = preferences.string(forKey: addressKey) ?? ""
        #if VALIDATION
        initial = ""
        #endif
        setup()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        #if VALIDATION
        self.startTests()
        #endif
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        window.makeKeyAndOrderFront(nil); return true
    }
    func applicationWillTerminate(_ notification: Notification) {
        pending?.cancel()
        if let activity = activity { ProcessInfo.processInfo.endActivity(activity) }
    }
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if sender === window {
            if server == nil { NSApp.terminate(nil) }
            else { sender.orderOut(nil) }
            return false
        }
        return true
    }
    func windowWillClose(_ notification:Notification) {
        if let closing = notification.object as? NSWindow { extra.removeAll{$0 === closing} }
    }
    func panel(_ width:CGFloat, _ height:CGFloat) {
        let visible = window.screen?.visibleFrame ?? NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1200,height:800)
        window.contentMinSize = NSSize(width:340,height:390)
        if !window.styleMask.contains(.fullScreen) {
            window.setContentSize(NSSize(width:min(visible.width - 18,width),height:min(max(410,visible.height - 66),height)))
            window.center()
        }
    }
    func swap(_ configuration: WKWebViewConfiguration) {
        web?.stopLoading()
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "server")
        let view = WKWebView(frame:NSRect(origin:.zero,size:window.contentLayoutRect.size),configuration:configuration)
        view.navigationDelegate = self
        view.uiDelegate = self
        view.autoresizingMask = [.width,.height]
        web = view; window.contentView = view
        window.makeFirstResponder(view)
    }
    func setup(error:String = "") {
        generation += 1
        pending?.cancel(); pending = nil
        if let activity = activity { ProcessInfo.processInfo.endActivity(activity); self.activity = nil }
        for item in extra { item.close() }
        extra.removeAll()
        if let server = server { initial = server.display }
        server = nil; version = ""; startupIssue = error
        window.title = "RE:FOUM FLOW"; window.subtitle = "직원용"
        panel(568,584)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self,name:"server")
        swap(config)
        web.loadFileURL(startupPage, allowingReadAccessTo:startupPage)
    }
    func display(_ message:String, busy:Bool = false) {
        guard server == nil,web.url?.isFileURL == true else { return }
        let values:[Any] = [initial, remember, message, busy]
        guard let data = try? JSONSerialization.data(withJSONObject:values),
              let text = String(data:data,encoding:.utf8) else {return}
        web.evaluateJavaScript("window.updateForm(..."+text+")",completionHandler:nil)
    }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard server == nil, message.name == "server", message.webView === web, message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL == startupPage.standardizedFileURL,
              let map = message.body as? [String:Any], let input = map["address"] as? String,
              let save = map["save"] as? Bool, pending == nil else { return }
        initial=input;remember=save;connect()
    }
    func connect() {
        let endpoint:Endpoint
        do { endpoint = try Endpoint(initial) }
        catch { display((error as? ConnectFailure ?? .address).rawValue);return }
        display("서버와 버전을 확인하고 있습니다.",busy:true)
        let token = generation
        pending = probe.run(endpoint) { [weak self] outcome in
            guard let self = self, token == self.generation else { return }
            self.pending = nil
            switch outcome {
            case .failure(let problem): self.display(problem.rawValue)
            case .success(let version): self.open(endpoint,version:version)
            }
        }
    }
    func open(_ endpoint: Endpoint,version:String) {
        self.server=endpoint; self.version=version
        if remember { preferences.set(endpoint.display,forKey:addressKey) }
        else { preferences.removeObject(forKey:addressKey) }
        window.title="RE:FOUM FLOW";window.subtitle="\(endpoint.display)   ·   v\(version)"
        if !window.setFrameUsingName("RFBoard") { panel(1440,952) }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = store
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.mediaTypesRequiringUserActionForPlayback = []
        swap(config)
        activity=ProcessInfo.processInfo.beginActivity(options:[.userInitiatedAllowingIdleSystemSleep],reason:"FLOW 업무 알림 수신")
        web.load(URLRequest(url:endpoint.root, cachePolicy:.reloadIgnoringLocalCacheData))
    }
    func windowDidResize(_ notification: Notification) {
        guard let win=notification.object as? NSWindow,win === window,server != nil,!win.styleMask.contains(.fullScreen) else{return}
        window.saveFrame(usingName:"RFBoard")
    }
    func windowDidMove(_ notification:Notification){windowDidResize(notification)}
    func showError(_ title:String,_ detail:String) {
        let a = NSAlert(); a.messageText=title;a.informativeText=detail;a.addButton(withTitle:"확인")
        a.runModal()
    }
    func confirm(_ title:String,_ detail:String,_ action:String) -> Bool {
        let a=NSAlert();a.messageText=title;a.informativeText=detail
        a.addButton(withTitle:action);a.addButton(withTitle:"취소").keyEquivalent="\u{1b}"
        return a.runModal() == .alertFirstButtonReturn
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if server == nil || confirm("FLOW를 종료할까요?","종료하면 이 Mac에서 호출과 치료 알림을 받지 못합니다. 작업을 먼저 저장하세요.","종료") { return .terminateNow }
        return .terminateCancel
    }
    @objc func changeServer() {
        window.makeKeyAndOrderFront(nil)
        if server != nil && !confirm("서버 연결을 변경할까요?","열린 직원 창을 닫습니다. 작성 중인 내용은 먼저 저장하세요.","연결 변경"){return}
        preferences.removeObject(forKey:addressKey)
        remember=true;initial="";setup()
    }
    @objc func forget() {
        if !confirm("이 Mac의 FLOW 접속 정보를 지울까요?","로그인 세션과 서버 주소, 이 앱에 저장된 화면 설정 및 임시 입력이 지워집니다. 서버 기록은 유지됩니다.","지우기"){return}
        preferences.removeObject(forKey:addressKey)
        preferences.removeObject(forKey:"NSWindow Frame RFBoard")
        setup();initial="";remember=false
        let local=web
        store.removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince:.distantPast){ [weak self] in
            if let self=self,self.web === local {self.display("기기에 저장된 접속 정보를 지웠습니다.")}
        }
    }
    @objc func reload() {
        guard let server=server else {return}
        if confirm("업무 화면을 다시 불러올까요?","아직 저장하지 않은 입력이 사라질 수 있습니다.","다시 불러오기") {
            web.load(URLRequest(url:server.root,cachePolicy:.reloadIgnoringLocalCacheData))
        }
    }
    @objc func front(){window.makeKeyAndOrderFront(nil)}
    @objc func changeMode(_ sender:NSMenuItem) {
        guard let server=server,let current=web.url,server.owns(current) else {return}
        let modes=["flow","signal","mini"]
        guard modes.indices.contains(sender.tag) else {return}
        window.makeKeyAndOrderFront(nil)
        web.evaluateJavaScript("if(window.RFModes180?.user()) window.RFModes180.set('\(modes[sender.tag])')", completionHandler:nil)
    }
    @objc func zoomPage(_ sender:NSMenuItem){
        let target=(NSApp.keyWindow?.contentView as? WKWebView) ?? web!
        target.pageZoom = sender.tag == 0 ? 1 : max(0.75,min(1.8,target.pageZoom + CGFloat(sender.tag)*0.1))
    }
    func installMenus() {
        let bar=NSMenu()
        NSApp.mainMenu = bar
        func group(_ title:String)->NSMenu{
            let item=NSMenuItem();bar.addItem(item);let m=NSMenu(title:title);item.submenu=m;return m
        }
        @discardableResult func action(_ menu:NSMenu,_ title:String,_ selector:Selector,_ key:String="",_ client:Bool=true)->NSMenuItem{
            let cmd=NSMenuItem(title:title,action:selector,keyEquivalent:key);cmd.target=client ? self : nil;menu.addItem(cmd);return cmd
        }
        let main=group("FLOW")
        let about=action(main,"RE:FOUM FLOW 정보",#selector(NSApplication.orderFrontStandardAboutPanel(_:)),"",false)
        about.target=NSApp
        main.addItem(.separator())
        action(main,"FLOW 가리기",#selector(NSApplication.hide(_:)),"h",false)
        action(main,"FLOW 종료",#selector(NSApplication.terminate(_:)),"q",false)
        let connect=group("연결")
        action(connect,"서버 주소 변경…",#selector(changeServer),",")
        action(connect,"다시 불러오기…",#selector(reload),"r")
        action(connect,"이 Mac의 접속 정보 지우기…",#selector(forget))
        let edit=group("편집")
        for (label,op,k) in [("실행 취소","undo:","z"),("오려두기","cut:","x"),("복사","copy:","c"),("붙여넣기","paste:","v"),("모두 선택","selectAll:","a")] {
            action(edit,label,NSSelectorFromString(op),k,false)
        }
        let views=group("보기")
        for (i,label) in ["FLOW","SIGNAL","미니"].enumerated(){
            action(views,label,#selector(changeMode(_:)),String(i+1)).tag=i
        }
        views.addItem(.separator())
        for (n,k,name) in [(1,"=","확대"),(-1,"-","축소"),(0,"0","실제 크기")] {
            action(views,name,#selector(zoomPage(_:)),k).tag=n
        }
        let windows=group("윈도우")
        action(windows,"업무창 보기",#selector(front),"0").keyEquivalentModifierMask=[.command,.shift]
        action(windows,"최소화",#selector(NSWindow.performMiniaturize(_:)),"m",false)
        action(windows,"창 닫기",#selector(NSWindow.performClose(_:)),"w",false)
        NSApp.windowsMenu=windows
    }
}
