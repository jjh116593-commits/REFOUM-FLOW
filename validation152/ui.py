from pathlib import Path
import re
root=Path('FLOW_1.9.152/files')
def edit(path, transform):
 p=root/path
 s=p.read_text(); t=transform(s);assert t!=s,path;p.write_bytes(t.encode())
def nav(s):
 s=re.sub('<a id="fix67QuickEntry".*?</a>','',s)
 s=re.sub('<button type="button" class="btn small work-chat-launch".*?</button>','<div id="flowToolButtons"></div><div id="flowOpenChoices" hidden></div>',s)
 s=re.sub('<button type="button" class="mini-service".*?</button>','',s)
 start=s.index(" const practice=$('#practiceEntry')")
 end=s.index(" const shade=",start)
 return s[:start]+''' const tools=$('#flowToolButtons');
 for(const kind of ['chat','quick']){const button=$('.top-actions [data-action="split-tools-'+kind+'"]');if(button&&tools)tools.append(button);}
 const footer=document.createElement('div');footer.id='flowNavFooter';
 footer.innerHTML='<button class="btn small" data-action="service-links">리포움 서비스</button>';
 const practice=$('#practiceEntry');if(practice)footer.append(practice);$('#workNavSurface').append(footer);
'''+s[end:]
edit('src/work-nav.js',nav)
def staff(s):
 s=s.replace("if(tab==='notes')void staffChatNotes(w);else void staffChatLoad(w);","if(tab==='notes')void staffChatNotes(w);else if(tab==='chat')void staffChatLoad(w);")
 s=s.replace("lunch.type='button';", """const lunchPage=document.createElement('section');
  lunchPage.dataset.chatPage='lunch';lunchPage.hidden=true;el.append(lunchPage);
  lunch.dataset.chatTab='lunch';lunch.type='button';""")
 s=s.replace("module.openLunch({anchor:lunch,userId,", """if(!staffChatCurrent(w))return;
    module.openLunch({anchor:lunch,container:lunchPage,onClose:()=>staffChatTab(w,'chat'),userId,""")
 s=s.replace("showFlowTools(tab,tab?el:null);return true;", """if(!tab){showFlowTools('',null);return true;}
 const menu=$('#flowOpenChoices');
 if(!menu){showFlowTools(tab,el);return true;}
 const already=!menu.hidden && menu.dataset.kind===tab;
 menu.replaceChildren();menu.hidden=already;menu.dataset.kind=tab;
 if(already)return true;
 function choice(label,open){
  const b=document.createElement('button');b.type='button';b.className='btn small';b.textContent=label;
  b.onclick=()=>{menu.hidden=true;open();};menu.append(b);
 }
 choice('사이드바로 열기',()=>showFlowTools(tab,el));
 if(tab==='chat')choice('팝업으로 열기',()=>{
  if(!staffChatAllowed())return;
  const w=staffChatWindow||(staffChatWindow=makeStaffChat());
  if(flowToolsTab==='chat')showFlowTools('',null);
  delete w.el.dataset.embedded;document.body.append(w.el);staffChatMode(w,'popup');openStaffChat(w.tab,el);
 });
 else if(config.mode==='local-secure'&&config.fix67QuickWork&&userCan('call'))
  choice('팝업으로 열기',()=>window.open('/fix67/index.html?view=quick&mode=all'+(workPrefs.privacy?'&privacy=1':''),'_blank','popup,noopener,width=460,height=640'));
 menu.firstElementChild.focus();return true;""")
 s=s.replace("if(tab==='quick')paintFlowQuick();", """const frame=$('#flowQuickFrame');
 const standalone=tab==='quick'&&config.mode==='local-secure'&&config.fix67QuickWork&&userCan('view')&&userCan('call');
 frame.hidden=!standalone;$('#flowQuickFallback').hidden=standalone;
 if(standalone){const url='/fix67/index.html?view=quick&mode=all&embedded=1'+(workPrefs.privacy?'&privacy=1':'');if(frame.getAttribute('src')!==url)frame.src=url;}
 else if(frame.hasAttribute('src'))frame.removeAttribute('src');
 if(tab==='quick')paintFlowQuick();""")
 return s
edit('src/staff-tools.js',staff)
edit('src/template.html',lambda s:s.replace('<label for="flowQuickSearch">','<iframe id="flowQuickFrame" title="간편업무" hidden></iframe><div id="flowQuickFallback"><label for="flowQuickSearch">').replace('id="flowQuickResults"></div>','id="flowQuickResults"></div></div>').replace('>FLOW로 돌아가기</button>',' aria-label="업무 패널 닫기" title="닫기">×</button>'))
edit('server/server.cjs',lambda s:s.replace('let pageCsp=csp;',"""let pageCsp=csp;
   if(name==='fix67/index.html' && new URL(req.url,ORIGIN).searchParams.get('embedded')==='1'){
    res.setHeader('X-Frame-Options','SAMEORIGIN');
    pageCsp=csp.replace("frame-ancestors 'none'","frame-ancestors 'self'");
   }"""))
edit('public/fix67/quick.js',lambda s:s.replace("shell.innerHTML =","shell.classList.toggle('quick-embedded',params.get('embedded')==='1');\n  shell.innerHTML =",1))
edit('public/fix67/quick.css',lambda s:s+'''
.quick-embedded .titlebar{display:none}
.quick-embedded{background:#f2f6f5}
.quick-embedded .workbar,.quick-embedded .workspace{padding:8px}
.quick-embedded .card{border-radius:12px;background:#f6f9f8;box-shadow:2px 2px 5px #becdc766,-2px -2px 5px #fff}
''')
edit('public/lunch.js',lambda s:s.replace('{anchor, userId, active, share}','{anchor, userId, active, share, container, onClose}').replace('doc.body.append(dialog);','(container||doc.body).append(dialog);').replace('dialog.showModal();','if(container)dialog.show();else dialog.showModal();').replace('dialog.remove();if(anchor','dialog.remove();if(onClose&&anchor.isConnected)onClose();if(anchor'))
edit('public/lunch.css',lambda s:s+'\n[data-chat-page=lunch]{overflow:auto;min-height:0}[data-chat-page=lunch] .refoum-lunch{position:static;width:100%;max-width:none;max-height:none;margin:0;box-shadow:none;border:0}[data-chat-page=lunch] .lunch-grid{grid-template-columns:1fr 1fr}\n')
edit('public/fix67/transport.js',lambda s:s.replace("dialog.style.maxWidth", "dialog.className='chart-choice';\n    dialog.style.maxWidth").replace("form.append(title, actions);","const heading=document.createElement('strong'); heading.className='chart-choice-heading';heading.innerHTML='<svg aria-hidden=\"true\" width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"currentColor\"><circle cx=\"9\" cy=\"7\" r=\"3\"/><circle cx=\"17\" cy=\"8\" r=\"2.5\"/><path d=\"M2 20v-2a7 7 0 0 1 14 0v2zm15 0v-2a9 9 0 0 0-2-5 5 5 0 0 1 7 5v2z\"/></svg>';heading.append(charts.length>1?'동명이인 선택':'차트번호 확인');\n    form.append(heading,title, actions);").replace("name + '님과 이름이 같은 환자가 있습니다. 차트번호를 선택해 주세요.'","name + '님의 차트번호를 선택해 주세요.'").replace("for (const chart of charts) button(chart, () => finish(chart));","for (const chart of charts) button(chart, () => finish(chart)).classList.add('chart-number');"))
edit('public/fix67/ui.css',lambda s:s+'''
dialog.chart-choice{width:min(340px,90vw);box-sizing:border-box;padding:16px;border-radius:14px;border:1px solid #bccfc6;background:#f8fbfa;color:#243b35;box-shadow:0 8px 28px #213f3730}
.chart-choice::backdrop{background:#253b3538}.chart-choice-heading{font-size:17px}.chart-choice-heading{display:flex;align-items:center;gap:6px}.chart-choice-heading svg{color:#387565}
.chart-choice h3{font:500 14px/1.45 system-ui;margin:6px 0}.chart-choice h3:focus{outline:0}
.chart-choice form>div{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:8px!important}
.chart-choice .btn{min-width:0;border:1px solid #c6d6cf;border-radius:9px;background:#f7faf8;color:#304d43;padding:5px;box-shadow:2px 2px 4px #b6c6be66,-2px -2px 4px #fff}
.chart-choice .chart-number{font:700 26px/1.15 system-ui;padding:5px 3px;background:#e6f1eb;color:#183c30;overflow-wrap:anywhere}
.chart-choice .chart-number+.btn:not(.chart-number){grid-column:1}
''')
edit('src/ui-v142.css',lambda s:s+'''
#flowToolButtons,#flowNavFooter,#flowOpenChoices:not([hidden]){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;grid-column:1/-1}
#flowToolButtons .btn,#flowNavFooter .btn,#flowOpenChoices .btn{min-width:0;width:100%;padding:5px 2px;white-space:nowrap;font-size:12px;border-radius:10px}
#flowNavFooter{margin-top:auto;padding:8px 4px}#flowNavFooter #practiceEntry{display:inline-flex;justify-content:center;font-size:11px}
#flowToolsSide{padding:8px!important}#flowToolsSide>header{margin-bottom:4px}
#flowQuickFrame:not([hidden]){display:block;border:0;width:100%;height:clamp(290px,66vh,790px)}
#flowChatSide .staff-chat-heading{display:none!important}
html body #flowChatSide #staffChatWindow[data-embedded]:not([hidden]){height:clamp(290px,64vh,790px)!important;padding:2px;border:0}
#flowChatSide .staff-chat-history{flex:1;min-height:0;max-height:none;overflow:auto}
#flowChatSide [data-chat-page="chat"]:not([hidden]){display:flex;flex:1;min-height:0;flex-direction:column}
#flowQuickResults li{padding:6px;border-radius:8px;background:var(--surface)}
''')
for folder in ['SIGNAL_1.9.152/WindowsApp/src','FLOW_1.9.152/NativeHost/WindowsApp/src']:
 p=Path(folder)/'Header142.cs';s=p.read_text().replace('상단 접기 ▴','⌃').replace('상단 펼치기 ▾','⌄').replace('Width=114','Width=36').replace('headerToggle.Height=32;','headerToggle.Height=26;').replace('36*DeviceDpi','(headerCollapsed?23:36)*DeviceDpi').replace('int status=String.IsNullOrEmpty','int status=headerCollapsed||String.IsNullOrEmpty').replace('compactHeader.Visible=folded;','compactHeader.Visible=folded;headerMenu.Visible=false;compactHeader.ColumnStyles[1].Width=0;headerToggle.AccessibleName=folded?"상단 펼치기":"상단 접기";').replace('+title;}','+title+(headerCollapsed?" · "+connectionLabel.Text:"");}');p.write_bytes(s.encode('utf-8-sig'))
 p=Path(folder)/'UnifiedWindow.cs';s=p.read_text().replace('connectionLabel.Text=text;MeasureHeader144();','connectionLabel.Text=text;UpdateHeader142Title();MeasureHeader144();').replace('new[]{"flow","mini","chat","settings","logout"}','new[]{"flow","settings","logout"}',1);p.write_bytes(s.encode('utf-8-sig'))
edit('src/ui-v142.css',lambda s:s+'''
html.flow-header-folded #workStatusSurface .work-status-top>:not(.work-status-line),html.flow-header-folded #workStatusSurface .work-status-line>:not(#workSidebarToggle):not(#workConnectionState):not(#mobileInboxShortcut){display:none!important}
html.flow-header-folded #workStatusSurface,html.flow-header-folded #workStatusSurface .work-status-top{min-height:0;padding-block:1px}
''')
for folder in ['SIGNAL_1.9.152/WindowsApp/src','FLOW_1.9.152/NativeHost/WindowsApp/src']:
 p=Path(folder)/'Header142.cs';s=p.read_text(encoding='utf-8-sig').replace('UpdateHeader142Title();}', 'UpdateHeader142Title();SyncHeader152();}',1)
 s=s.replace('  void MeasureHeader144()', '''  async void SyncHeader152(){
   try{if(web!=null&&web.CoreWebView2!=null)await web.CoreWebView2.ExecuteScriptAsync("document.documentElement.classList.toggle('flow-header-folded',"+(headerCollapsed?"true":"false")+")");}
   catch(Exception ex){Program.Record("HEADER152_SYNC",ex);}
  }
  void MeasureHeader144()''')
 p.write_bytes(s.encode('utf-8-sig'))
 p=Path(folder)/'UnifiedWindow.cs';s=p.read_text(encoding='utf-8-sig').replace('core.DocumentTitleChanged+=','core.NavigationCompleted+=(s,e)=>SyncHeader152();\n    core.DocumentTitleChanged+=');p.write_bytes(s.encode('utf-8-sig'))
edit('src/staff-tools.js',lambda s:s.replace("lunchPage.hidden=true;el.append(lunchPage);","lunchPage.hidden=true;el.insertBefore(lunchPage,w.status);").replace("""choice('팝업으로 열기',()=>window.open('/fix67/index.html?view=quick&mode=all'+(workPrefs.privacy?'&privacy=1':''),'_blank','popup,noopener,width=460,height=640'));""","""choice('팝업으로 열기',()=>{
   if(window.__REFOUM_UNIFIED_CONTEXT__&&window.chrome?.webview)window.chrome.webview.postMessage('mini');
   else window.open('/fix67/index.html?view=quick&mode=all'+(workPrefs.privacy?'&privacy=1':''),'_blank','popup,noopener,width=460,height=640');
  });"""))
edit('src/ui-v142.css',lambda s:s+'''
html body #flowChatSide #staffChatWindow[data-embedded]:not([hidden]){display:flex!important;flex-direction:column}
#flowChatSide [data-chat-page]:not([hidden]){flex:1;min-height:0}
#staffChatWindow [data-chat-page=lunch]:not([hidden]){display:block;overflow:auto}
''')
