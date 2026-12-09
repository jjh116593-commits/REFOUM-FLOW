from pathlib import Path

def edit(p,a,b):
    raw=p.read_bytes()
    def encode(s):
        return (s.replace('\n','\r\n') if b'\r\n' in raw else s).encode()
    assert raw.count(encode(a))==1,(str(p),a[:70])
    p.write_bytes(raw.replace(encode(a),encode(b)))

flow=Path('FLOW_1.9.154')
web=flow/'files/public/fix67/quick.js'
# The context menu lives outside paintBoard. Show the chart explicitly for the chosen row.
edit(web,"name(row)+(namesake(row)?' · '+row.chart:'')","name(row)+(row.chart?' · '+row.chart:'')")
for a,b in [
 ('privacy||!row.cancellable||!canEdit()','privacy||!row.cancellable'),
 ('dialog.open||privacy||!canEdit()||!row.cancellable','dialog.open||privacy||!row.cancellable'),
 ('sending||actionBusy||callBusy||privacy||!canEdit()','sending||actionBusy||callBusy||privacy||!current.cancellable'),
 ('if(!privacy&&row.cancellable&&canEdit())','if(!privacy&&row.cancellable)')]:
    edit(web,a,b)
edit(web,"    const revision=board.revision;\n    const head=el('header','bed-menu-head');head.append(el('strong','',name(row)", "    const head=el('header','bed-menu-head');head.append(el('strong','',name(row)")
edit(web,"closeQueueMenu();openCancelQueue(row,revision);","closeQueueMenu();openCancelQueue(row,board.revision);")
edit(web,"if(!current||board.revision!==revision)", "if(!current||current.name!==row.name||current.chart!==row.chart||board.revision!==revision)")
edit(web,"    closeQueueMenu();\n    const waiting=board.queues", "    if(queueMenuRow&&!board.queues.some(q=>q.id===queueMenuRow&&q.status==='waiting'&&q.cancellable))closeQueueMenu();\n    const waiting=board.queues")
edit(web,"        li.addEventListener('contextmenu',event=>{event.preventDefault();openQueueMenu(row,pick,event.clientX,event.clientY);});","""        const showWaitingActions=event=>{
          event.preventDefault();
          if(queueMenuRow!==row.id||queueMenu.hidden)openQueueMenu(row,pick,event.clientX,event.clientY);
        };
        li.addEventListener('pointerup',event=>{if(event.button===2)showWaitingActions(event);});
        li.addEventListener('contextmenu',showWaitingActions);""")
edit(web,"  addEventListener('resize',()=>closeQueueMenu());","""  addEventListener('resize',()=>{
    if(queueMenu.hidden)return;
    const bounds=queueMenu.getBoundingClientRect();
    queueMenu.style.left=Math.max(6,Math.min(bounds.left,innerWidth-bounds.width-6))+'px';
    queueMenu.style.top=Math.max(6,Math.min(bounds.top,innerHeight-bounds.height-6))+'px';
  });""")
quick=flow/'files/server/fix67-quick.cjs'
edit(quick,'row.cancellable = editable && row.status', "row.cancellable = (editable || (user.id && saved?.createdBy===user.id && has(user,'view') && has(user,'call'))) && row.status")
edit(quick,"  if (!has(user, 'edit')) throw fail(403, '베드 및 치료 정보 수정 권한이 필요합니다.');\n  if (input.op", "  if (input.op")
edit(quick,"    const reason = typeof input.reason", """    if (!has(user,'edit') && !(user.id && queue.createdBy===user.id && has(user,'view') && has(user,'call'))) throw fail(403,'본인이 등록한 대기만 취소할 수 있습니다.');
    const reason = typeof input.reason""")
edit(quick,"  const bed = state.beds.find(b => b.id === input.bedId);","  if (!has(user, 'edit')) throw fail(403, '베드 및 치료 정보 수정 권한이 필요합니다.');\n  const bed = state.beds.find(b => b.id === input.bedId);")
server=flow/'files/server/server.cjs'
edit(server,"async function mutation(command,revision,user,requestId){","async function mutation(command,revision,user,requestId,ownWaitingCancellation=false){")
edit(server,"if(!hasPermission(user,'edit')&&!['WORK_REQUEST_CREATE'", "if(!hasPermission(user,'edit')&&!(ownWaitingCancellation&&command?.type==='QUEUE_CANCEL')&&!['WORK_REQUEST_CREATE'")
edit(server,"const current=await store.read();const fingerprint=crypto.createHash", """const current=await store.read();if(ownWaitingCancellation&&!hasPermission(user,'edit')&&!(hasPermission(user,'view')&&hasPermission(user,'call')&&current.queue.some(q=>q.id===command.queueId&&q.createdBy===user.id)))throw error(403,'본인이 등록한 대기만 취소할 수 있습니다.');const fingerprint=crypto.createHash""")
edit(server,"||!hasPermission(user,'call')||!hasPermission(user,'edit'))throw error(403,'호출과 베드 수정 권한이 필요합니다.');","||!hasPermission(user,'call'))throw error(403,'조회 및 호출 권한이 필요합니다.');")
edit(server,"   const command=b.op==='restore-queue'?", "   if(b.op!=='cancel-queue'&&!hasPermission(user,'edit'))throw error(403,'베드 및 치료 정보 수정 권한이 필요합니다.');\n   const command=b.op==='restore-queue'?")
edit(server,"const result=await mutation(command,b.revision,user,b.requestId);","const result=await mutation(command,b.revision,user,b.requestId,b.op==='cancel-queue');")
# Keep the server's announced identity (including public ticket masking) when recovering.
edit(flow/'files/server/signal-team.cjs',"name:q?.name||row.callName||e.data.name","name:row.callName||q?.name||e.data.name")
for root in [flow/'NativeHost',Path('SIGNAL_1.9.154')]:
    src=root/'WindowsApp/src'
    edit(src/'ReceiverCore.cs','public bool AwaitingPresentation;', 'public string AnnouncedName=""; public bool NeedsPatientName; public bool AwaitingPresentation;')
    edit(src/'ReceiverCore.cs','return new Notice{SourceStation=Str(d,"sourceStation")','return new Notice{AnnouncedName=Str(d,"name"),NeedsPatientName=kind=="desk-call"&&!(d.ContainsKey("responseOnly")&&Object.Equals(d["responseOnly"],true)),SourceStation=Str(d,"sourceStation")')
    edit(src/'ReceiverApp.cs','ApplyClinical(n);if(n.CancelledIn', '''ApplyClinical(n);if(n.NeedsPatientName && !options.Privacy && String.IsNullOrWhiteSpace(n.AnnouncedName)){
    if(String.IsNullOrWhiteSpace(n.Name))return;
    n.AnnouncedName=n.Name;
   }if(n.CancelledIn''')
    edit(src/'Workflow.cs','heading.Text=n.Treatment?"치료 종료 알림":NoticeStyle.Sender(n,o);', '''string sender=n.Treatment?"치료 종료 알림":NoticeStyle.Sender(n,o);
   string announcedName=n.AnnouncedName;
   heading.Text=!o.Privacy&&!n.Treatment&&!n.SystemNotice&&!String.IsNullOrWhiteSpace(announcedName)?announcedName+" · "+sender:sender;''')
    edit(src/'Workflow.cs','if(changedMessage||newNotice){rawMessage144=nextMessage;wrappedWidth144=-1;}','if(changedMessage||newNotice){rawMessage144=nextMessage;wrappedWidth144=-1;message.Text=nextMessage;}')
# Preserve byte-level comparison of unchanged modules, and check the modified module through the real API and WebView.
edit(flow/'release-v151-candidate.test.cjs',"'server/fix67-quick.cjs','src/appointment-import.js'","'src/appointment-import.js'")
