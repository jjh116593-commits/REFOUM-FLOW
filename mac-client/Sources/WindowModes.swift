import AppKit
import WebKit

extension FlowClient {
    // AppKit keeps ownership of all three system buttons, full screen and window resizing.
    func integrateCaption(_ win:NSWindow) {
        win.titleVisibility = .hidden
        win.titlebarAppearsTransparent=true
        win.titlebarSeparatorStyle = .none
        win.isMovableByWindowBackground=false
        win.backgroundColor=NSColor(calibratedRed:0.28,green:0.40,blue:0.33,alpha:1)
    }
    static let insetScript="""
    (() => {
        const root=document.documentElement, style=document.createElement('style');
        root.dataset.mac182='yes';
        style.textContent=`
        html[data-m180-frame],html[data-m180-frame] body{overflow:hidden!important}
        html[data-m180-frame] body iframe.m180Frame{position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:100%!important;max-height:100%!important;border:none!important;border-radius:0!important}
        #workStatusSurface .work-status-line{padding-left:85px!important;min-height:48px!important}
        `;
        document.head.appendChild(style);
        let prior='', observed;
        const watch=new MutationObserver(report);
        function report(){
            const frame=document.querySelector('iframe.m180Frame');
            if(frame!==observed){
                watch.disconnect();observed=frame;
                if(frame)watch.observe(frame,{attributes:true,attributeFilter:['data-rf-size','hidden']});
            }
            const mode=root.dataset.m180Frame || 'flow';
            const parts=(frame?.dataset.rfSize||'').split(':');
            if(mode!=='flow'&&parts[0]!==mode)return;
            const info={mode,title:getComputedStyle(root).getPropertyValue('--sg-title').trim(),width:Number(parts[1])||420,height:Number(parts[2])||750,fit:parts[3]!=='0',pin:parts[4]!=='0'};
            const fingerprint=JSON.stringify(info);
            if(prior===fingerprint)return;
            prior=fingerprint;
            window.webkit.messageHandlers.labSize.postMessage(info);
        }
        new MutationObserver(report).observe(root,{attributes:true,attributeFilter:['data-m180-frame','data-sage','style']});
        window.addEventListener('rf-mac-refit',()=>{prior='';report()});
        report();
    })();
    """
    static let quickInsets="""
    (() => {
        if(window===top || location.pathname!=='/fix67/index.html' && !location.pathname.startsWith('/fix67/'))return;
        const style=document.createElement('style');
        style.textContent=`
        html[data-m180-mode=signal] body #work #r9QuickLayout .titlebar.r10-shared-header{padding-left:82px!important}
        html[data-m180-mode=signal] body #work #r9QuickLayout .titlebar [aria-label="닫기"]{display:none!important}
        html[data-m180-mode=mini] body .m180Mini .m180MiniBar{padding-left:78px!important;gap:2px}
        html[data-m180-mode=mini] .m180Grip{display:none!important}
        html[data-m180-mode=mini] body .m180Mini .m180MiniBar button{padding-inline:3px}
        html[data-m180-mode=mini] body .m180MiniBar b{font-size:13px!important}
        @media(max-width:392px){
          html[data-m180-mode=signal] body #work #r9QuickLayout .titlebar .identity{display:none!important}
          html[data-m180-mode=mini] .rf-jump182:first-of-type{display:none!important}
          html[data-m180-mode=mini] body .m180Mini .m180MiniBar button{font-size:11px!important;min-width:18px!important;padding-inline:1px}
        }
        `;
        document.head.appendChild(style);
    })();
    """
    func observeMode(_ config:WKWebViewConfiguration) {
        let scripts=config.userContentController
        scripts.add(self,name:"labSize")
        scripts.addUserScript(WKUserScript(source:Self.insetScript,injectionTime:.atDocumentEnd,forMainFrameOnly:true))
        scripts.addUserScript(WKUserScript(source:Self.quickInsets,injectionTime:.atDocumentEnd,forMainFrameOnly:false))
    }
    func windowDidExitFullScreen(_ note:Notification){
        guard let win=note.object as? NSWindow,let v=win.contentView as? WKWebView else{return}
        v.evaluateJavaScript("window.dispatchEvent(new Event('rf-mac-refit'))",completionHandler:nil)
    }
    func sizeForMode(_ message:WKScriptMessage){
        guard let v=message.webView,let win=v.window,v===web || win===colleague,
              message.frameInfo.isMainFrame, let url=message.frameInfo.request.url, server?.owns(url)==true,
              let info=message.body as? [String:Any],let mode=info["mode"] as? String,
              let h=info["height"] as? Int,let w=info["width"] as? Int,
              let fit=info["fit"] as? Bool,let pin=info["pin"] as? Bool,
              let bounds=win.screen?.visibleFrame,["flow","signal","mini"].contains(mode) else{return}
        if let hex=info["title"] as? String, hex.count==7, hex.hasPrefix("#"),let rgb=Int(hex.dropFirst(),radix:16) {
            win.backgroundColor=NSColor(srgbRed:CGFloat((rgb>>16)&255)/255,green:CGFloat((rgb>>8)&255)/255,blue:CGFloat(rgb&255)/255,alpha:1)
        }
        let id=ObjectIdentifier(win)
        if win.styleMask.contains(.fullScreen) {
            if mode != "flow" && fit {win.toggleFullScreen(nil)}
            return
        }
        if mode=="flow" {
            win.level = .normal
            if let original=expandedFrames[id] {
                win.contentMinSize=NSSize(width:340,height:380)
                win.setFrame(win.constrainFrameRect(original,to:win.screen),display:true)
                expandedFrames.removeValue(forKey:id)
            }
            return
        }
        let old=win.frame
        if expandedFrames[id]==nil {expandedFrames[id]=old}
        win.level = pin ? .floating : .normal
        let isMini=mode=="mini"
        win.contentMinSize=NSSize(width:340,height:isMini ? 62:238)
        guard fit,!win.inLiveResize else{return}
        let width=min(bounds.width,CGFloat(min(1500,max(340,w))))
        let height=min(bounds.height,CGFloat(min(1120,max(isMini ? 62:238,h))))
        let x=max(bounds.minX,min(bounds.maxX-width,old.maxX-width))
        let top=min(bounds.maxY,max(old.maxY,bounds.minY+height))
        let frame=NSRect(x:x,y:top-height,width:width,height:height)
        if win.frame != frame {win.setFrame(frame,display:true)}
    }
}

