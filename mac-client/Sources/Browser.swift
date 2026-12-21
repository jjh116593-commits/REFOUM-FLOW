import AppKit
import WebKit
import UniformTypeIdentifiers

extension FlowClient: WKNavigationDelegate,WKUIDelegate,WKDownloadDelegate {
    func webView(_ v: WKWebView, didFinish navigation: WKNavigation!) {
        guard v === web, server == nil, v.url?.isFileURL == true else { return }
        let error=startupIssue; startupIssue=""
        display(error)
    }
    func loadFailed(_ v:WKWebView,_ error:Error) {
        guard v===web,server != nil else {return}
        let err=error as NSError
        if (err.domain==NSURLErrorDomain && err.code==NSURLErrorCancelled) || (err.domain=="WebKitErrorDomain" && err.code==102) {return}
        DispatchQueue.main.async { [weak self,weak v] in
            if let self=self,let v=v,v===self.web {self.setup(error:"테스트 화면을 불러오지 못했습니다. 다시 시작해 주세요.")}
        }
    }
    func webView(_ v:WKWebView,didFail navigation:WKNavigation!,withError error:Error){loadFailed(v,error)}
    func webView(_ v:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error){loadFailed(v,error)}
    func webViewWebContentProcessDidTerminate(_ v:WKWebView) {
        if v === web {setup(error:"테스트 화면이 종료됐습니다. 다시 시작해 주세요.")}
        else {v.window?.close()}
    }
    func webView(_ v:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        guard let u=action.request.url else {decisionHandler(.cancel);return}
        guard let endpoint=server else {
            decisionHandler(v===web && u.isFileURL && u.standardizedFileURL==startupPage.standardizedFileURL ? .allow : .cancel)
            return
        }
        let owned=endpoint.owns(u)
        let originBlob = u.scheme=="blob" && URL(string:String(u.absoluteString.dropFirst(5))).map(endpoint.owns)==true
        if action.shouldPerformDownload && (owned || originBlob) {decisionHandler(.download);return}
        if owned || originBlob || u.absoluteString=="about:blank" {decisionHandler(.allow);return}
        decisionHandler(.cancel)
    }
    func webView(_ v:WKWebView,decidePolicyFor response:WKNavigationResponse,decisionHandler:@escaping (WKNavigationResponsePolicy)->Void){
        if !response.canShowMIMEType,let u=response.response.url, server?.owns(u)==true {decisionHandler(.download)}
        else {decisionHandler(.allow)}
    }
    func webView(_ v:WKWebView,createWebViewWith configuration:WKWebViewConfiguration,for action:WKNavigationAction,windowFeatures:WKWindowFeatures)->WKWebView?{
        guard action.targetFrame == nil,let server=server, let url=action.request.url,server.owns(url),extra.count<10 else {return nil}
        let size = NSSize(width:min(max(360,windowFeatures.width?.doubleValue ?? 512),1150),height:min(max(380,windowFeatures.height?.doubleValue ?? 650),850))
        let popup=NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        let child=WKWebView(frame:NSRect(origin:.zero,size:size),configuration:configuration)
        child.navigationDelegate=self;child.uiDelegate=self
        child.autoresizingMask=[.width,.height]
        popup.contentView=child;popup.title="RE:FOUM FLOW";popup.subtitle="가상 데이터 · 테스트"
        popup.isReleasedWhenClosed=false;popup.delegate=self;popup.contentMinSize=NSSize(width:340,height:330)
        extra.append(popup);popup.center();popup.makeKeyAndOrderFront(nil)
        return child
    }
    func webViewDidClose(_ v:WKWebView){if v !== web {v.window?.close()}}
    func trusted(_ frame:WKFrameInfo)->Bool{
        guard let url=frame.request.url else{return false}
        return server?.owns(url)==true
    }
    func webView(_ v:WKWebView,runJavaScriptAlertPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ()->Void){
        if trusted(frame){showError("RE:FOUM FLOW",message)};completionHandler()
    }
    func webView(_ v:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (Bool)->Void){
        completionHandler(trusted(frame) && confirm("RE:FOUM FLOW",message,"확인"))
    }
    func webView(_ v:WKWebView,runJavaScriptTextInputPanelWithPrompt prompt:String,defaultText:String?,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping (String?)->Void){
        guard trusted(frame) else {completionHandler(nil);return}
        let a=NSAlert();a.messageText=prompt
        let f=NSTextField(frame:NSRect(x:0,y:0,width:340,height:25))
        f.stringValue=defaultText ?? "";a.accessoryView=f;a.window.initialFirstResponder=f
        a.addButton(withTitle:"확인");a.addButton(withTitle:"취소")
        completionHandler(a.runModal() == .alertFirstButtonReturn ? f.stringValue:nil)
    }
    func webView(_ v:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,completionHandler:@escaping ([URL]?)->Void){
        completionHandler(nil)
    }
    func webView(_ v:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload){
        downloads[ObjectIdentifier(download)]=download;download.delegate=self
    }
    func webView(_ v:WKWebView,navigationResponse:WKNavigationResponse,didBecome download:WKDownload){
        downloads[ObjectIdentifier(download)]=download;download.delegate=self
    }
    func download(_ download:WKDownload,decideDestinationUsing response:URLResponse,suggestedFilename:String,completionHandler:@escaping (URL?)->Void){
        let save=NSSavePanel()
        save.nameFieldStringValue=(suggestedFilename as NSString).lastPathComponent
        save.message="내보낸 파일은 테스트 초기화 후에도 이 Mac에 남습니다."
        if save.runModal() == .OK,let url=save.url {
            if FileManager.default.fileExists(atPath:url.path) {
                showError("다른 이름을 선택하세요.","기존 파일을 유지했습니다. 새 이름으로 다시 저장하세요.")
            } else { completionHandler(url);return }
        }
        downloads.removeValue(forKey:ObjectIdentifier(download));completionHandler(nil)
    }
    func downloadDidFinish(_ download:WKDownload){downloads.removeValue(forKey:ObjectIdentifier(download))}
    func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?){
        if downloads.removeValue(forKey:ObjectIdentifier(download)) != nil { showError("저장 실패","저장 위치와 네트워크를 확인해 주세요.") }
    }
}
