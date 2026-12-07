from pathlib import Path

def edit(path, before, after):
    contents=path.read_bytes()
    a=before.encode()
    if b'\r\n' in contents:
        a=a.replace(b'\n',b'\r\n')
        after=after.replace('\n','\r\n')
    assert contents.count(a)==1,(path,before[:60])
    path.write_bytes(contents.replace(a,after.encode()))

web=Path('FLOW_1.9.153/files/public/fix67')
edit(web/'quick.js','  shell.append(dialog);','  shell.append(dialog);\n'+(Path(__file__).parent/'quick-cancel.js').read_text(encoding='utf8'))
edit(web/'transport.js','    quickRoutes:','    cancelSent: input => json(\'/api/signal/team\',input),\n    quickRoutes:')
for root in [Path('FLOW_1.9.153/NativeHost'), Path('SIGNAL_1.9.153')]:
    src=root/'WindowsApp/src'
    app=src/'ReceiverApp.cs'
    flow=src/'Workflow.cs'
    edit(src/'ReceiverCore.cs','public bool PatientInactive;', 'public bool AwaitingPresentation; public bool PatientInactive;')
    edit(flow,'  protected override bool ShowWithoutActivation','''  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  public bool OnDesktop {get{return IsHandleCreated && Visible && IsWindowVisible(Handle) && !IsIconic(Handle) && Screen.AllScreens.Any(s=>s.WorkingArea.IntersectsWith(Bounds));}}
  protected override bool ShowWithoutActivation''')
    edit(flow,'if(!Visible){\n     placing=true;', 'if(!OnDesktop){\n     placing=true;')
    edit(flow,'   SetWindowPos(Handle,new IntPtr(o.DockTopMost?-1:-2)', '''   if(newNotice&&!o.DockTopMost)SetWindowPos(Handle,new IntPtr(-1),0,0,0,0,0x0010|0x0001|0x0002|0x0040);
   SetWindowPos(Handle,new IntPtr(o.DockTopMost?-1:-2)''')
    edit(app,'popup.Visible&&popup.WindowState!=FormWindowState.Minimized||!options.LargePopup&&pending.Count>0','popup.OnDesktop||!options.LargePopup&&pending.Count>0')
    edit(app,'if(seen.Contains(n.Id)){if(!locked', '''if(seen.Contains(n.Id)){if(pending.Any(x=>x.Id==n.Id&&x.AwaitingPresentation))return;if(!locked''')
    edit(app,'''bool firstNotice=pending.Count==0;pending.Add(n);if(firstNotice)selected=0;SetStatus(connectionText);
   if(!locked&&!SafePresent()){pending.Remove(n);return;}''','''n.AwaitingPresentation=true;pending.Add(n);''')
    edit(app,'''Program.Record("CALL_QUEUED");if(!locked&&popup.Visible&&popup.WindowState!=FormWindowState.Minimized&&popup.CurrentNotice!=null&&popup.CurrentNotice.Id==n.Id)Program.Record("CALL_POPUP_VISIBLE");if(!locked){Receipt(n,false);PlayNotice(n);}''','''Program.Record("CALL_QUEUED");PresentWaitingCall();
  }
  void PresentWaitingCall(){
   if(locked||responding)return;
   int index=pending.FindIndex(x=>x.AwaitingPresentation);if(index<0)return;
   var notice=pending[index];selected=index;
   if(!SafePresent())return;
   if(options.LargePopup && (!popup.OnDesktop || popup.CurrentNotice!=notice))return;
   notice.AwaitingPresentation=false;
   if(popup.OnDesktop && popup.CurrentNotice==notice)Program.Record("CALL_POPUP_VISIBLE");
   Receipt(notice,false);PlayNotice(notice);''')
    edit(app,'void ShowPending(bool manual=false){RefreshAlertList();PaintLiveDock();SetStatus(connectionText);','''void ShowPending(bool manual=false){try{RefreshAlertList();PaintLiveDock();SetStatus(connectionText);}catch(Exception ex){Program.Record("AUX_REFRESH_FAILED",ex);}''')
    edit(src/'LiveBoard.cs','UpdateDismissUndo();if(!locked){PaintLiveDock();','UpdateDismissUndo();if(!locked){PresentWaitingCall();PaintLiveDock();')
    edit(app,'locked=false;if(pending.Count>0){SafePresent();PlayNotice(pending[selected]);}', 'locked=false;if(pending.Any(x=>x.AwaitingPresentation))PresentWaitingCall();else if(pending.Count>0){SafePresent();PlayNotice(pending[selected]);}')
