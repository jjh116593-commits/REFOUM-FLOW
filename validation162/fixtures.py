from pathlib import Path
import sys
tests=Path(sys.argv[1])/'tests'
def edit(name,changes):
 p=tests/name;s=p.read_text()
 for a,b in changes:
  assert a in s,(name,a);s=s.replace(a,b)
 p.write_text(s)
edit('fix35-work-reply.test.cjs',[("assert(responseRecipient(client('sender','radiology')","assert(!responseRecipient(client('sender','radiology')"),("assert(!responseRecipient(client('other','frontdesk')","assert(responseRecipient(client('other','frontdesk')"),("recoveryEvents(next,{id:'other'},'frontdesk',at+2),[]","recoveryEvents(next,{id:'other'},'frontdesk',at+2),[{type:'call-response',data:notice}]")])
edit('fix35-work-reply-server.test.cjs',[("(await pending(desk)).filter(e=>e.type==='call-response').length,0","(await pending(desk)).filter(e=>e.type==='call-response').length,1")])
edit('quiet-ack-v1969.test.cjs',[("id:'b',status:'reply'","targetStation:'frontdesk',id:'b',status:'reply'")])
