"""Materialize the existing acceptance suite for the next cumulative release."""
from pathlib import Path
import re
base=Path('validation154')
out=Path('validation155')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py']:
 s=(base/name).read_bytes().decode('utf-8')
 s=s.replace('validation154','validation155').replace('reports/v154','reports/v155').replace('candidate154','candidate155').replace('final154','final155').replace('1.9.154','1.9.155')
 if name in ['functional.py','test.ps1']:s=s.replace('releases/v1.9.153','releases/v1.9.154')
 if name=='test.ps1':
  a=s.index(" $prior153=");b=s.index(' $env:REFOUM_V152_SOURCE',a)
  block=s[a:b]
  s=s[:b]+block.replace('153','154').replace('$prior152 $prior154','$prior153 $prior154')+s[b:]
  a=s.index(' Expand-Archive');s=s[:a]+s[a:s.index(' $flow=',a)].splitlines(True)[-2].replace('152','153')+s[a:s.index(' $flow=',a)].splitlines(True)[-1].replace('152','153')+s[a:]
  s=s.replace("@('153',$build153)","@('153',$build153),@('154',$build154)").replace('$build153,$stage','$build153,$build154,$stage').replace('$build152,$build153))','$build152,$build153,$build154))')
 if name in ['cycle.cjs','promote.py']:s=s.replace('151,152,153]','151,152,153,154]')
 if name=='connected.cs':
  s=s.replace("b.textContent==='호출 취소'","b.textContent==='보낸 호출'").replace("dataset.tools==='chat'","dataset.tools==='both' && !document.querySelector('#flowChatSide .chat-quick-call').getBoundingClientRect().height && !document.querySelector('#flowQuickFrame').contentDocument.querySelector('.titlebar').getBoundingClientRect().height")
  insert='  Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector(\'.queue-more\').click()"));\n  Until(()=>Js(web,"!document.querySelector(\'.queue-context-menu\').hidden"),"Ellipsis menu stays open");\n  Wait(web.CoreWebView2.ExecuteScriptAsync("document.querySelector(\'.queue-context-menu header button\').click()"));\n'
  s=s.replace('  string preparePoint=',insert+'  string preparePoint=')
 (out/name).write_bytes(s.encode('utf-8'))

# Old released receivers can report their watchdog error when the test explicitly
# cancels an already-connected stream. Keep all connection and timeout assertions.
mixed=Path('tests/windows-mixed-v149.cs')
source=mixed.read_text(encoding='utf-8-sig')
anchor='catch(OperationCanceledException){}'
assert source.count(anchor)==1
mixed.write_bytes(source.replace(anchor,anchor+' catch(System.IO.IOException ex){if(!stream.IsCancellationRequested||ex.Message!="호출 연결 응답이 지연됩니다.")throw;}').encode('utf-8-sig'))
