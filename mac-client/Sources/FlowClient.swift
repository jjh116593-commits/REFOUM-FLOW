import AppKit
import WebKit

final class FlowClient: NSObject, NSApplicationDelegate, NSWindowDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var server: Endpoint?
    var lab: Lab?
    var extra:[NSWindow]=[]
    weak var colleague:NSWindow?
    var colleagueSession:WKWebViewConfiguration?
    var expandedFrames:[ObjectIdentifier:NSRect]=[:]
    var pairing=false
    var downloads:[ObjectIdentifier:WKDownload]=[:]
    var startupIssue=""
    var startupPage:URL { Bundle.main.url(forResource:"Connect", withExtension:"html")! }
    func applicationDidFinishLaunching(_ note:Notification){
        installMenus()
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:568,height:596),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
        integrateCaption(window)
        window.isReleasedWhenClosed=false
        window.tabbingMode = .disallowed
        window.delegate=self
        setup()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        #if VALIDATION
        self.startTests()
        #endif
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool)->Bool {
        window.makeKeyAndOrderFront(nil);return true
    }
    func applicationWillTerminate(_ notification: Notification){ stop() }
    func windowShouldClose(_ sender:NSWindow)->Bool {
        if sender === window { NSApp.terminate(nil);return false }
        return true
    }
    func windowWillClose(_ notification:Notification) {
        if let closing=notification.object as? NSWindow {
            expandedFrames.removeValue(forKey:ObjectIdentifier(closing))
            if closing === colleague {colleague=nil}
            extra.removeAll{$0===closing}
        }
    }
    func panel(_ width:CGFloat,_ height:CGFloat){
        let visible=window.screen?.visibleFrame ?? NSScreen.main?.visibleFrame ?? NSRect(x:0,y:0,width:1200,height:800)
        window.contentMinSize=NSSize(width:340,height:385)
        if !window.styleMask.contains(.fullScreen) {
            window.setContentSize(NSSize(width:min(visible.width-18,width),height:min(max(410,visible.height-66),height)))
            window.center()
        }
    }
    func view(_ config:WKWebViewConfiguration,in win:NSWindow)->WKWebView {
        let v=WKWebView(frame:NSRect(origin:.zero,size:win.frame.size),configuration:config)
        v.navigationDelegate=self;v.uiDelegate=self
        v.autoresizingMask=[.width,.height]
        win.contentView=v; win.makeFirstResponder(v)
        return v
    }
    func stop(){
        web?.configuration.userContentController.removeScriptMessageHandler(forName:"labSize")
        colleagueSession?.userContentController.removeScriptMessageHandler(forName:"labSize")
        expandedFrames.removeAll()
        let old=lab;lab=nil;server=nil;pairing=false;colleagueSession=nil
        web?.configuration.userContentController.removeScriptMessageHandler(forName:"demo")
        web?.stopLoading()
        web?.navigationDelegate=nil
        for child in extra {child.close()}
        extra.removeAll()
        for download in Array(downloads.values){download.cancel({_ in})}
        downloads.removeAll()
        old?.stop()
    }
    func setup(error:String=""){
        stop()
        startupIssue=error
        window.level = .normal
        window.title="RE:FOUM FLOW 테스트"
        window.subtitle="v1.9.183"
        panel(568,596)
        let config=WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self,name:"demo")
        web=view(config,in:window)
        web.loadFileURL(startupPage,allowingReadAccessTo:startupPage)
        window.makeKeyAndOrderFront(nil)
    }
    func display(_ message:String,busy:Bool=false){
        guard server==nil,web.url?.isFileURL==true,
              let data=try? JSONSerialization.data(withJSONObject:[message,busy]),
              let text=String(data:data,encoding:.utf8) else{return}
        web.evaluateJavaScript("window.updateForm(..."+text+")",completionHandler:nil)
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        if message.name=="labSize" {sizeForMode(message);return}
        guard lab==nil,server==nil,message.name=="demo",message.webView===web,message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL==startupPage.standardizedFileURL,
              let choice=message.body as? String,["single","pair"].contains(choice) else {return}
        begin(pair:choice=="pair")
    }
    func begin(pair:Bool){
        guard lab==nil else {return}
        let session=Lab(); lab=session
        display("이 Mac에 가상 데이터를 준비하고 있습니다.",busy:true)
        do {
            try session.start(onExit:{[weak self,weak session] in
                guard let self=self,let session=session,self.lab===session else{return}
                self.setup(error:"테스트 서버가 종료됐습니다. 다시 시작해 주세요.")
            },ready:{[weak self,weak session] info in
                Task { @MainActor in
                    guard let self=self,let session=session,self.lab===session else{return}
                    do {
                        let config=try await info.newSession(peer:false)
                        guard self.lab===session else{return}
                        self.server=info
                        self.window.subtitle="물리치료실 · 서윤  |  가상 데이터"
                        if !self.window.setFrameUsingName("RFLabBoard"){self.panel(1440,952)}
                        self.web.configuration.userContentController.removeScriptMessageHandler(forName:"demo")
                        self.observeMode(config)
                        self.web=self.view(config,in:self.window)
                        self.web.load(URLRequest(url:info.root))
                        if pair {self.peer()}
                    } catch {
                        if self.lab===session {
                            self.setup(error:"테스트 계정을 열지 못했습니다. 다시 시작해 주세요.")
                        }
                    }
                }
            })
        } catch {setup(error:"앱의 실행 파일을 확인하지 못했습니다. 응용 프로그램 폴더로 다시 복사해 주세요.")}
        DispatchQueue.main.asyncAfter(deadline:.now()+25){[weak self,weak session] in
            if let self=self,let session=session,self.lab===session,self.server==nil {
                self.setup(error:"시작 시간이 길어져 중단했습니다. 다시 시도해 주세요.")
            }
        }
    }
    @objc func peer(){
        if let win=colleague {win.makeKeyAndOrderFront(nil);return}
        guard let current=lab,let info=server,!pairing else{return}
        pairing=true
        Task { @MainActor in
            defer {if self.lab===current {self.pairing=false}}
            do {
                let config:WKWebViewConfiguration
                if let existing=self.colleagueSession {config=existing}
                else {config=try await info.newSession(peer:true)}
                guard self.lab===current else{return}
                if self.colleagueSession==nil {self.observeMode(config)}
                self.colleagueSession=config
                let screen=self.window.screen?.visibleFrame ?? self.window.frame
                let size=NSSize(width:min(900,screen.width*0.64),height:min(780,screen.height-60))
                let win=NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.closable,.miniaturizable,.resizable,.fullSizeContentView],backing:.buffered,defer:false)
                win.title="RE:FOUM FLOW 테스트"
                win.subtitle="안내데스크 · 민준  |  가상 데이터"
                integrateCaption(win)
                win.isReleasedWhenClosed=false;win.delegate=self;win.contentMinSize=NSSize(width:340,height:380)
                win.tabbingMode = .disallowed
                self.extra.append(win);self.colleague=win
                win.setFrameTopLeftPoint(NSPoint(x:screen.maxX-size.width-12,y:screen.maxY-28))
                self.view(config,in:win).load(URLRequest(url:info.root))
                win.makeKeyAndOrderFront(nil)
            } catch {
                if self.lab===current {self.showError("동료 창을 열지 못했습니다.","테스트 메뉴에서 동료 창 열기를 다시 눌러 주세요.")}
            }
        }
    }
    func windowDidResize(_ notification:Notification) {
        guard let win=notification.object as? NSWindow,win===window,server != nil,expandedFrames[ObjectIdentifier(win)]==nil,!win.styleMask.contains(.fullScreen) else{return}
        window.saveFrame(usingName:"RFLabBoard")
    }
    func windowDidMove(_ notification:Notification){windowDidResize(notification)}
    func showError(_ title:String,_ detail:String){
        let a=NSAlert();a.messageText=title;a.informativeText=detail;a.addButton(withTitle:"확인");a.runModal()
    }
    func confirm(_ title:String,_ detail:String,_ action:String)->Bool {
        let a=NSAlert();a.messageText=title;a.informativeText=detail
        a.addButton(withTitle:action);a.addButton(withTitle:"취소").keyEquivalent="\u{1b}"
        return a.runModal() == .alertFirstButtonReturn
    }
    func applicationShouldTerminate(_ sender:NSApplication)->NSApplication.TerminateReply {
        if server==nil || confirm("테스트를 종료할까요?","가상 환자와 연습 기록은 다음에 실행할 때 초기화됩니다.","종료"){return .terminateNow}
        return .terminateCancel
    }
    @objc func resetLab(){
        if lab != nil && confirm("연습 내용을 초기화할까요?","두 창을 닫고 가상 데이터를 초기 상태로 되돌립니다. 내보낸 파일은 유지됩니다.","초기화"){setup()}
    }
    @objc func reload(){
        guard let server=server else{return}
        if confirm("현재 테스트 화면을 다시 불러올까요?","저장하지 않은 입력은 사라질 수 있습니다.","다시 불러오기"){
            activeBoard().load(URLRequest(url:server.root,cachePolicy:.reloadIgnoringLocalCacheData))
        }
    }
    func activeBoard()->WKWebView {
        if let other=colleague,other===NSApp.keyWindow,let v=other.contentView as? WKWebView{return v}
        return web
    }
    @objc func front(){window.makeKeyAndOrderFront(nil)}
    @objc func changeMode(_ sender:NSMenuItem){
        let v=activeBoard()
        guard let server=server,let current=v.url,server.owns(current) else{return}
        let modes=["flow","signal","mini"]
        guard modes.indices.contains(sender.tag) else{return}
        v.window?.makeKeyAndOrderFront(nil)
        v.evaluateJavaScript("if(window.RFModes180?.user()) window.RFModes180.set('\(modes[sender.tag])')",completionHandler:nil)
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
        let connect=group("테스트")
        action(connect,"동료 창 열기",#selector(peer),"4")
        action(connect,"현재 화면 다시 불러오기…",#selector(reload),"r")
        action(connect,"연습 내용 초기화…",#selector(resetLab))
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
