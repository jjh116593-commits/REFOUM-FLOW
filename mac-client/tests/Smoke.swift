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
                  "JSON.stringify({state:document.readyState,local:location.protocol==='file:',status:document.querySelector('#status')?.innerText,login:!!document.querySelector('#loginForm'),request:window.__qaFetch,feedback:window.__qaFeedback,beds:document.querySelectorAll('#board article').length,mode:document.documentElement.dataset.m180Frame})")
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
        let image=try await web.takeSnapshot(configuration:nil)
        guard let data = image.tiffRepresentation,
              let png = NSBitmapImageRep(data:data)?.representation(using:.png,properties:[:]),
              png.count > 8000,let path=ProcessInfo.processInfo.environment["RF_SHOTS"]
        else { throw QAError.invalid("snapshot") }
        try png.write(to:URL(fileURLWithPath:path).appendingPathComponent(name+".png"))
        print("PASS \(name) WebKit render \(image.size)")
    }
    @MainActor func exercise() async throws {
        let env=ProcessInfo.processInfo.environment
        guard let origin=env["RF_ORIGIN"],let token=env["RF_PASS"],
              token.range(of:"^Ui![0-9a-f]{24}$",options:.regularExpression) != nil,
              origin.range(of:"^http://127[.]0[.]0[.]1:[0-9]+$",options:.regularExpression) != nil
        else {throw QAError.invalid("fixture")}
        let example=try Endpoint("board.example:443")
        guard example.owns(URL(string:"https://board.example/path")!),
            !example.owns(URL(string:"https://other.example/")!),
            !example.owns(URL(string:"http://board.example/")!) else {throw QAError.invalid("origin")}
        for text in ["http://board.example","https://user@board.example","ftp://host","file:///","https://test/path","https://test?abc","test:99999","test#bad"] {
            if (try? Endpoint(text)) != nil {throw QAError.invalid("url policy")}
        }
        let old=Data(#"{"mode":"local-secure","version":"1.9.180","fix67QuickWork":true}"#.utf8)
        if (try? example.config(old)) != nil || (try? example.config(Data("{}".utf8))) != nil {
            throw QAError.invalid("version")
        }
        print("PASS endpoint, transport, version and origin restrictions")
        try await waitPage("document.querySelector('#server') && window.updateForm","first run")
        try await snapshot("01-Connect")
        _ = try await web.evaluateJavaScript("document.querySelector('#server').value='http://test.example';document.querySelector('#go').click();true")
        try await waitPage("document.querySelector('#status')?.textContent.includes('https://')","insecure address rejected")
        _ = try await web.evaluateJavaScript("document.querySelector('#server').value='\(origin)';document.querySelector('#remember').checked=true;document.querySelector('#go').click();true")
        try await waitPage("document.querySelector('#loginForm [name=email]')","FLOW login form")
        guard server?.display == origin,version=="1.9.181",preferences.string(forKey:addressKey)==origin else { throw QAError.invalid("remember") }
        print("PASS server configuration and remembered address")
        try await Task.sleep(nanoseconds:1_000_000_000)
        _ = try await web.evaluateJavaScript("""
        window.__qaFetch=[];
        window.__qaFeedback=[];
        const originalFetch=window.fetch;
        window.fetch=async function(...args){
            const path=typeof args[0]==='string'?args[0].split('?')[0]:'request';
            const result=await originalFetch.apply(this,args);
            if(path==='/api/auth/login' || result.status>=400)window.__qaFetch.push([path,result.status]);
            return result;
        };
        new MutationObserver(()=>{const val=document.querySelector('#toasts .error')?.innerText;
          if(val)window.__qaFeedback.push(val.slice(0,135));}).observe(document.querySelector('#toasts'),{childList:true});
        localStorage.setItem('pt-board-station-v1910','therapy');
        localStorage.setItem('pt-board-work-v3',JSON.stringify({privacy:false}));
        document.querySelector('#loginForm [name=email]').value='staff2';
        document.querySelector('#loginForm [name=password]').value='\(token)';
        document.querySelector('#loginForm button[type=submit]').click();true
        """)
        let board="!document.querySelector('#loginForm') && document.querySelectorAll('#board article').length===10 && document.querySelectorAll('#sgStrip button').length===10 && window.RFModes180?.user()"
        try await waitPage(board,"staff login, board and ten bed shortcuts")
        try await waitPage("document.querySelectorAll('#board .sgRing').length===2","two timer rings")
        try await snapshot("02-FLOW")
        let menu=NSMenuItem()
        for (tag,name) in [(1,"signal"),(2,"mini"),(0,"flow")] {
            if tag==1 { panel(420,790) }
            if tag==2 { panel(355,650) }
            if tag==0 { panel(1370,895) }
            menu.tag=tag;changeMode(menu)
            if tag==0 {
                try await waitPage("!document.documentElement.dataset.m180Frame && "+board,"FLOW return")
            } else {
                try await waitPage("document.documentElement.dataset.m180Frame==='\(name)' && document.querySelector('iframe.m180Frame')?.contentDocument?.querySelector('.quick-green')",name)
                try await snapshot(tag==1 ? "03-SIGNAL" : "04-Mini")
            }
        }
        setup()
        try await waitPage(board,"remembered address reconnect and session reuse")
        preferences.removeObject(forKey:addressKey)
        print("PASS staff workflow complete")
    }
}
#endif
