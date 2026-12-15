"""Reuse the published installer matrix and add upgrade/rollback from approved 165."""
from pathlib import Path
import runpy
runpy.run_path('validation165/gen_ci.py')
here=Path('validation166')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation158' if name=='check_browser.py' else 'validation165'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'165',key+'166')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.164','releases/v1.9.165')
 if name=='test.ps1':
  a=s.index(' $prior164=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('164','165').replace('prior163 $prior165','prior164 $prior165')+s[b:]
  s=s.replace("@('164',$build164)))","@('164',$build164),@('165',$build165)))")
  s=s.replace('$build163,$build164,$stage','$build163,$build164,$build165,$stage').replace('$build163,$build164)){','$build163,$build164,$build165)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164]','161,162,163,164,165]')
  s=s.replace("164:'a280b503","165:'435a3675e21abe3feec8f75878c08833b489047ee1a92c514bdff4ca54901104',164:'a280b503")
 if name=='promote.py':s=s.replace('161,162,163,164]','161,162,163,164,165]')
 if name=='connected.cs':
  s=s.replace('.title-tools .rfPad','.r9-narrow-tabs .rfPad')
  s=s.replace("document.querySelector('#flowOpenChoices button').click();","")
  s=s.replace("const b=document.querySelector('[data-open-flow]');if(!b||b.disabled)","const b=document.querySelector('[data-open-flow]');if(document.querySelector('.signalFly')?.hidden)document.querySelector('.signalMore')?.click();if(!b||b.disabled)")
  s=s.replace('permanent FLOW button visible in quick work','FLOW button visible in the signal tools menu')
  s=s.replace('  if(check154){Wait((Task)Call(main,"ShowUnifiedFlow"',"""  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("if(document.querySelector('.signalFly:not([hidden])'))document.querySelector('.signalMore').click()"));
  if(check154){Wait((Task)Call(main,"ShowUnifiedFlow" """.rstrip())
  s=s.replace('  var clicks=quickWeb',"""  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("document.querySelector('.signalMore').click()"));
  var clicks=quickWeb""")
 if name in ['cases.py','check_browser.py']:
  # Opening a tool is now a one-click action. All result, input retention,
  # frame reuse, focus and geometry assertions still run on the resulting panel.
  s=''.join(line for line in s.splitlines(True) if not ("name='사이드바로 열기'" in line and ('#flowOpenChoices' in line or 'fresh.get_by_role' in line)))
 if name=='check_browser.py':
  # Keep downstream proofs on the current test driver.
  s=s.replace('1.9.165','1.9.166')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))

