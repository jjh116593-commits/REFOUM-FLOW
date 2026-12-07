from pathlib import Path
flow=Path('FLOW_1.9.155')
files=flow/'files'
def change(path,old,new):
    source=path.read_bytes()
    normalized=source.replace(b'\r\n',b'\n')
    a,b=old.encode(),new.encode()
    assert a in normalized,(path,old[:70])
    result=normalized.replace(a,b)
    if b'\r\n' in source:result=result.replace(b'\n',b'\r\n')
    path.write_bytes(result)
def edit(name,a,b):
    change(files/name,a,b)
    if name.startswith('src/') and name.endswith(('.js','.css','.html')):
        for page in (files/'public').glob('*.html'):
            if a.encode() in page.read_bytes():change(page,a,b)
def staff(a,b):edit('src/staff-tools.js',a,b)
quick_path=files/'public/fix67/quick.js'

def preset_editor(source):
    return source.split('  function openSettings(initial) {',1)[1].split('  function openPanels() {',1)[0]

original_preset_editor=preset_editor(quick_path.read_text(encoding='utf-8'))
staff("let flowToolsTab='',","""function panelOpen(kind,state=flowToolsTab){return state==='both'||state===kind;}
function addPanel(kind){return flowToolsTab && !panelOpen(kind)?'both':flowToolsTab||kind;}
function closeFlowPanel(kind){showFlowTools(flowToolsTab==='both'?(kind==='quick'?'chat':'quick'):'',null);}
let flowToolsTab='',""")
staff("||flowToolsTab==='chat'", "||panelOpen('chat')")
staff("if(!panel||flowToolsTab!=='quick')","if(!panel||!panelOpen('quick'))")
staff("if(tab==='chat'&&!staffChatAllowed()||tab==='quick'&&!userCan('view'))return;", """if(panelOpen('chat',tab)&&!staffChatAllowed())tab=tab==='both'?'quick':'';
 if(panelOpen('quick',tab)&&!userCan('view'))tab=tab==='both'?'chat':'';""")
staff("hidden=tab!=='quick'","hidden=!panelOpen('quick')")
staff("hidden=tab!=='chat'","hidden=!panelOpen('chat')")
staff("String(name===tab)","String(panelOpen(name))")
staff("if(tab==='chat'&&old!=='chat')","if(panelOpen('chat')&&!panelOpen('chat',old))")
staff("const standalone=tab==='quick'","const standalone=panelOpen('quick')")
staff("if(tab==='quick')paintFlowQuick();","if(panelOpen('quick'))paintFlowQuick();")
staff("showFlowTools('chat',opener)","showFlowTools(addPanel('chat'),opener)")
staff("if(w.el.dataset.embedded){showFlowTools('');","if(w.el.dataset.embedded){closeFlowPanel('chat');")
staff("showFlowTools(tab,el)","showFlowTools(addPanel(tab),el)")
staff("if(flowToolsTab==='chat')showFlowTools('',null);","if(panelOpen('chat'))closeFlowPanel('chat');")
staff("showFlowTools(!quick.hidden&&saved?.tab==='quick'?'quick':!chat.hidden&&saved?.tab==='chat'?'chat':'',null,false);","""const savedQuick=!quick.hidden&&panelOpen('quick',saved?.tab||'');
  const savedChat=!chat.hidden&&panelOpen('chat',saved?.tab||'');
  showFlowTools(savedQuick&&savedChat?'both':savedQuick?'quick':savedChat?'chat':'',null,false);""")
staff("if(flowToolsTab==='quick'&&quick.hidden||panelOpen('chat')&&chat.hidden)showFlowTools('',null,false);","""if(panelOpen('quick')&&quick.hidden)closeFlowPanel('quick');
 if(panelOpen('chat')&&chat.hidden)closeFlowPanel('chat');""")
staff("const tab={'split-tools-quick'", """if(a==='split-close-chat'||a==='split-close-quick'){closeFlowPanel(a.slice(12));return true;}
 const tab={'split-tools-quick'""")
for kind,label in [('Quick','간편업무'),('Chat','직원 채팅')]:
    tag='<section id="flow'+kind+'Side"'+(' hidden' if kind=='Chat' else '')+'>'
    edit('src/template.html',tag,tag+'<header class="pair-heading"><strong>'+label+'</strong><button type="button" class="btn small" data-action="split-close-'+kind.lower()+'" aria-label="'+label+' 닫기">×</button></header>')
edit('src/workspace-fix14.css','#flowToolLayout[data-tools="quick"],','#flowToolLayout[data-tools="both"],#flowToolLayout[data-tools="quick"],')
css="""
#flowToolsSide .pair-heading{display:none}
#flowToolLayout[data-tools=both] #flowToolsSide>header{display:none}
#flowToolLayout[data-tools=both] .pair-heading{display:flex;align-items:center;justify-content:space-between;padding:3px 5px;color:#254b40}
#flowToolLayout[data-tools=both] #flowQuickFrame:not([hidden]){height:clamp(155px,28vh,340px)}
html body #flowToolLayout[data-tools=both] #flowChatSide #staffChatWindow[data-embedded]:not([hidden]){height:clamp(215px,33vh,420px)!important}
#flowToolsSide #flowChatSide #staffChatWindow{background:#f6f9f7;color:#263e36;border-radius:10px}
#flowChatSide #staffChatWindow :is(.chat-quick-call,nav){background:#ecf3ef;padding:5px;box-shadow:none;border-radius:7px}
#flowChatSide #staffChatWindow :is(.btn,input,textarea){border-radius:7px;border:1px solid #c8d8cf;box-shadow:1px 2px 4px #bfcdc54d}
#flowChatSide #staffChatWindow [data-chat-tab]{background:#f7faf8;color:#34594b}
#flowChatSide #staffChatWindow [data-chat-tab][aria-pressed=true]{background:#e1eee7;border-bottom:2px solid #477767}
#flowChatSide #staffChatWindow .primary{background:#476f61;color:white}
#flowChatSide #staffChatWindow .staff-chat-history{border:1px solid #d6e3db;border-radius:10px;background:#f6f9f7}
#flowChatSide #staffChatWindow [data-chat-page=notes]:not([hidden]){overflow:auto}
"""
edit('src/ui-v142.css','#flowToolButtons,#flowNavFooter',css+'\n#flowToolButtons,#flowNavFooter')
edit('public/fix67/quick.css','.quick-embedded .titlebar{display:none}', '.quick-embedded.quick-green .titlebar{display:none}\n.quick-green .queue li:has(.queue-more){grid-template-columns:minmax(0,1fr) 43px 38px 28px}')
edit('public/fix67/quick.js',"pick.setAttribute('aria-description'", """const more=button('⋯',()=>openQueueMenu(row,more),'row-call queue-more');
        more.setAttribute('aria-label',name(row)+' 대기 메뉴');more.setAttribute('aria-haspopup','true');li.append(more);
        pick.setAttribute('aria-description'""")
edit('public/fix67/quick.js','if(row.assignable){',"if(row.cancellable && row.chart){")
edit('public/fix67/quick.js','if(privacy||actionBusy||!canEdit())return;', 'if(privacy||actionBusy)return;')
edit('server/server.cjs',"const next=C.reduce(current,command,Date.now(),user.id);if(requestId", "const next=C.reduce(current,command,Date.now(),user.id);if(command.type==='QUEUE_CANCEL')next.queue.find(q=>q.id===command.queueId).cancelledBy=user.id;if(requestId")
edit('server/server.cjs',"ownWaitingCancellation&&command?.type==='QUEUE_CANCEL'","ownWaitingCancellation&&['QUEUE_CANCEL','RESTORE_CANCELLED_QUEUE'].includes(command?.type)")
edit('server/server.cjs',"q.createdBy===user.id)))","q.createdBy===user.id&&(command.type==='QUEUE_CANCEL'||(q.cancelledBy===user.id&&Date.now()-q.endedAt<=15000)))))")
edit('server/server.cjs',"if(b.op!=='cancel-queue'&&!hasPermission","if(!['cancel-queue','restore-queue'].includes(b.op)&&!hasPermission")
edit('server/server.cjs',"b.requestId,b.op==='cancel-queue'","b.requestId,['cancel-queue','restore-queue'].includes(b.op)")
edit('server/call-delivery.cjs','this.native=new Map();','this.evidence=new Map();this.native=new Map();')
edit('server/call-delivery.cjs',' key(user,client,id)',""" recordDisplay(events,ids,device,station,popup,sound,at=Date.now()){
  this.trimDisplays(at);
  const accepted=new Set(ids);
  for(const event of events){
   const id=event.data.id;
   if(!accepted.has(id))continue;
   const key=JSON.stringify([id,device]);
   const prev=this.evidence.get(key);
   this.evidence.set(key,{id,device,station,popup:Boolean(prev?.popup||popup),sound:Boolean(prev?.sound||sound),at:prev?.at||at});
  }
  this.trimDisplays(at);
 }
 trimDisplays(at){
  for(const [k,v] of this.evidence)if(at-v.at>WINDOW)this.evidence.delete(k);
  while(this.evidence.size>10000)this.evidence.delete(this.evidence.keys().next().value);
 }
 displaysFor(sent,at=Date.now()){
  this.trimDisplays(at);
  const allowed=new Set(sent.map(r=>r.callId||('queue:'+r.queueId+':'+r.calledAt)));
  return [...this.evidence.values()].filter(r=>allowed.has(r.id));
 }
 key(user,client,id)""")
edit('server/server.cjs',"   callDelivery.ack(events,input.ids", """   if(typeof input.popupShown==='boolean'&&/^[a-f0-9-]{36}$/i.test(input.receiverDevice||'')){
    const device=crypto.createHash('sha256').update(input.receiverDevice).digest('hex').slice(0,12);
    callDelivery.recordDisplay(events,input.ids,device,station,input.popupShown,input.audioOk===true);
   }
   callDelivery.ack(events,input.ids""")
edit('server/server.cjs',"    if(withWork&&!board.unchanged)", """    if(url.searchParams.get('delivery')==='1'&&board.sent)board.delivery=callDelivery.displaysFor(board.sent);
    if(withWork&&!board.unchanged)""")
edit('public/fix67/transport.js','    board() {','    board(delivery=false) {')
edit('public/fix67/transport.js',"return json('/api/signal/sync');","return json('/api/signal/sync'+(delivery?'?delivery=1':''));")
edit('public/fix67/quick.js',"button('호출 취소', async ()", "button('보낸 호출', async ()")
edit('public/fix67/quick.js','const data = await api.board();','const data = await api.board(true);')
edit('public/fix67/quick.js',"const heading = el('h2','','보낸 호출 취소');","const heading = el('h2','','보낸 호출 · PC별 수신');")
edit('public/fix67/quick.js',"},'row-call');\n          list.append(item);","""},'row-call');
          const id=row.callId||('queue:'+row.queueId+':'+row.calledAt);
          const receipts=(data.delivery||[]).filter(r=>r.id===id);
          const record=el('section','delivery-row');
          record.append(el('strong','',label));
          for(const r of receipts)record.append(el('div','','PC '+r.device+' · '+new Date(r.at).toLocaleTimeString('ko-KR')+' · '+(r.popup?'팝업 표시':'수신')+' · '+(r.sound?'재생 확인':'재생 미확인')));
          if(!receipts.length)record.append(el('small','','최근 10분 내 PC 수신 기록 없음'));
          item.textContent='호출 취소';record.append(item);list.append(record);""")
for package in [flow/'NativeHost',Path('SIGNAL_1.9.155')]:
    src=package/'WindowsApp/src'
    change(src/'ReceiverCore.cs','!=read){req.Abort();throw new IOException("호출 연결 응답이 지연됩니다.");','!=read){req.Abort();token.ThrowIfCancellationRequested();throw new IOException("호출 연결 응답이 지연됩니다.");')
    change(src/'ReceiverCore.cs','public bool AwaitingPresentation;', 'public bool PopupShown; public bool AwaitingPresentation;')
    change(src/'ReceiverApp.cs','receiverDevice=options.Device,audioOk=played','receiverDevice=options.Device,popupShown=n.PopupShown,audioOk=played')
    change(src/'ReceiverApp.cs','if(popup.OnDesktop && popup.CurrentNotice==notice)Program.Record("CALL_POPUP_VISIBLE");','if(popup.OnDesktop && popup.CurrentNotice==notice){notice.PopupShown=true;Program.Record("CALL_POPUP_VISIBLE");}')
    change(src/'ReceiverApp.cs','Text="환자 호출 테스트",Width=210','Text="이 PC 수신 자가점검",Width=210')
    change(src/'ReceiverApp.cs','test.Click+=(s,e)=>{try{SaveOptions();AddNotice(new Notice{Id=Guid.NewGuid().ToString(),Text="테스트 환자 대기 알림입니다.",Name="테스트",TargetStation=options.Station,At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),Demo=true});}', '''test.Click+=async(s,e)=>{try{
     SaveOptions();var diagnosticSummary="수신 구역 "+StationName(options.Station)+" · 서버 "+(connected?"연결":"미연결")+" · 큰 팝업 "+(options.LargePopup?"켜짐":"꺼짐")+" · 소리 "+(options.Sound?options.Volume+"%":"꺼짐");
     if(MessageBox.Show(diagnosticSummary+"\\n설정 창을 최소화한 뒤 이 PC에 시험 호출을 표시할까요?","이 PC 수신 자가점검",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
     WindowState=FormWindowState.Minimized;await Task.Delay(700);if(IsDisposed)return;
     AddNotice(new Notice{Id=Guid.NewGuid().ToString(),Text="자가점검 환자 호출입니다.",AnnouncedName="자가점검",Name="자가점검",TargetStation=options.Station,At=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),Demo=true});}''')

edit('src/ui-v142.css','#flowToolsSide .pair-heading{display:none}', '''#flowToolLayout[data-tools=both] #staffChatWindow .chat-quick-call{display:none!important}
#flowToolsSide .pair-heading{display:none}''')
edit('public/fix67/quick.js','<header class="titlebar">','''<header class="titlebar" ${params.get('embedded')==='1'?'hidden':''}>''')
edit('public/fix67/quick.css','.quick-embedded.quick-green .titlebar{display:none}', '.quick-green header.titlebar[hidden]{display:none!important}')
edit('public/fix67/quick.js',"!queueMenu.contains(event.target))closeQueueMenu();","!queueMenu.contains(event.target)&&!event.target.closest('.queue-more'))closeQueueMenu();")
edit('public/fix67/quick.js',"const hint = el('p','setting-error',rows.length ? '취소할 호출을 선택하세요.' : '취소할 수 있는 호출이 없습니다.');","const hint=el('p','delivery-hint',rows.length?'최근 10분간의 PC별 수신 기록':'표시할 호출이 없습니다.');")
edit('public/fix67/quick.js',"dialog.replaceChildren(heading,hint,list,close);",'''const head=el('header','delivery-head');head.append(heading,tool('보낸 호출 닫기','close',()=>dialog.close()));
        dialog.classList.add('delivery-sheet');dialog.setAttribute('aria-label','보낸 호출 · PC별 수신');dialog.removeAttribute('aria-labelledby');
        dialog.addEventListener('close',()=>{dialog.classList.remove('delivery-sheet');dialog.removeAttribute('aria-label');dialog.setAttribute('aria-labelledby','quick-settings-title');},{once:true});
        dialog.replaceChildren(head,hint,list,close);''')
edit('public/fix67/quick.js',"record.append(el('strong','',label));",'''record.append(el('small','delivery-meta',stamp+' · '+(labels[row.targetStation]||'')),el('strong','',privacy?'환자 호출':row.text));''')
edit('public/fix67/quick.js',"for(const r of receipts)record.append(el('div','','PC '+r.device+' · '+new Date(r.at).toLocaleTimeString('ko-KR')+' · '+(r.popup?'팝업 표시':'수신')+' · '+(r.sound?'재생 확인':'재생 미확인')));",'''for(const r of receipts){
            const pc=el('div','delivery-pc');
            pc.append(el('small','','PC '+r.device+' · '+new Date(r.at).toLocaleTimeString('ko-KR')),el('span','delivery-status',(r.popup?'팝업 표시':'수신')+' · '+(r.sound?'재생 확인':'재생 미확인')));record.append(pc);
          }''')
edit('public/fix67/quick.css','.quick-embedded{background:', '''.quick-green dialog.delivery-sheet{box-sizing:border-box;width:min(370px,calc(100% - 24px));max-height:88vh;padding:15px;border:1px solid #c7d8d1;border-radius:17px;background:#f2f6f4;color:#254237;box-shadow:0 10px 36px #213d3540;font:13px/1.45 system-ui}
.delivery-sheet::backdrop{background:#23483c45}
.delivery-sheet .delivery-head{display:flex;align-items:center;justify-content:space-between}.delivery-head h2{margin:0;font-size:16px}
.delivery-sheet .delivery-hint{color:#526b60;font-size:12px;margin:3px 0 12px}
.delivery-sheet .settings-content{padding:1px 2px;display:grid;gap:8px}
.delivery-sheet .delivery-row{padding:12px;border-radius:12px;background:#fafcfb;box-shadow:2px 3px 6px #d5dfd9,-2px -2px 5px white;display:grid;gap:6px}
.delivery-sheet .delivery-meta,.delivery-sheet .delivery-pc small{color:#567064}.delivery-pc{display:grid;gap:3px}.delivery-status{color:#236045;font-weight:600}
.delivery-sheet .delivery-row button{justify-self:end;color:#924b46;padding:4px 9px}.delivery-sheet>button{display:block;width:100%;margin-top:13px;padding:7px;background:#456e60;color:white;border-radius:9px}
.quick-embedded{background:''')
# The sent-call redesign must not rewrite the unrelated preset editor.
quick_checks=quick_path.read_text(encoding='utf-8')
assert preset_editor(quick_checks)==original_preset_editor
assert quick_checks.count('const receipts=(data.delivery||[])')==1

import json
shell=(files/'src/training-shell.html').read_text()
board=(files/'public/training-board.html').read_text()
(files/'public/training.html').write_bytes(shell.replace('/*__TRAINING_DOCUMENT__*/',json.dumps(board,ensure_ascii=False).replace('<','\\u003c')).encode('utf-8'))
