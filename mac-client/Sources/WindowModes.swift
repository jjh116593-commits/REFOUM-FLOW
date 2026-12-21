import AppKit
import WebKit

// The web app owns mode, activity and panel state. Change only the size of the Mac window.
extension FlowClient {
    static let insetScript="""
    (() => {
        const root=document.documentElement, style=document.createElement('style');
        style.textContent='html[data-m180-frame],html[data-m180-frame] body{overflow:hidden!important} html[data-m180-frame] body iframe.m180Frame{inset:0!important;width:100%!important;height:100%!important;max-width:100%!important;border:none!important}';
        document.head.appendChild(style);
        let prior='', observed;
        const observeStyle=new MutationObserver(report);
        function report(){
            const frame=document.querySelector('iframe.m180Frame');
            if(frame!==observed){
                observeStyle.disconnect();
                observed=frame;
                if(frame)observeStyle.observe(frame,{attributes:true,attributeFilter:['style']});
            }
            const mode=root.dataset.m180Frame || 'flow';
            const height=mode==='mini' ? (parseInt(frame?.style.getPropertyValue('--m180-height'),10)||62) : 0;
            const fingerprint=mode+'-'+height;
            if(prior===fingerprint)return;
            prior=fingerprint;
            window.webkit.messageHandlers.labSize.postMessage({mode,height});
        }
        new MutationObserver(report).observe(root,{attributes:true,attributeFilter:['data-m180-frame']});
        report();
    })();
    """
    func observeMode(_ config:WKWebViewConfiguration) {
        let scripts=config.userContentController
        scripts.add(self,name:"labSize")
        scripts.addUserScript(WKUserScript(source:Self.insetScript,injectionTime:.atDocumentEnd,forMainFrameOnly:true))
    }
    func sizeForMode(_ message:WKScriptMessage){
        guard let v=message.webView,let win=v.window,v===web || win===colleague,
              message.frameInfo.isMainFrame, let url=message.frameInfo.request.url,server?.owns(url)==true,
              let info=message.body as? [String:Any], let mode=info["mode"] as? String,
              let h=info["height"] as? Int,let bounds=win.screen?.visibleFrame,!win.styleMask.contains(.fullScreen) else{return}
        let id=ObjectIdentifier(win)
        if mode=="flow" {
            if let original=expandedFrames[id] {
                win.contentMinSize=NSSize(width:340,height:380)
                win.setFrame(win.constrainFrameRect(original,to:win.screen),display:true)
                expandedFrames.removeValue(forKey:id)
            }
            return
        }
        guard mode=="signal" || mode=="mini" else {return}
        let isMini=mode=="mini"
        let width:CGFloat=isMini ? 390:420
        let height:CGFloat=isMini ? min(820,max(62,CGFloat(h))):830
        let old=win.frame
        if expandedFrames[id]==nil {expandedFrames[id]=old}
        win.contentMinSize=NSSize(width:340,height:isMini ? 62:380)
        win.setContentSize(NSSize(width:min(width,bounds.width),height:min(height,bounds.height-54)))
        let top=min(bounds.maxY,max(old.maxY,bounds.minY+win.frame.height))
        win.setFrameTopLeftPoint(NSPoint(x:max(bounds.minX,min(bounds.maxX-win.frame.width,old.maxX-win.frame.width)),y:top))
    }
}
