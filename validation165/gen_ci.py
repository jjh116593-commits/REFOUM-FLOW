"""Carry the full Windows matrix through v164, keeping approved digests immutable."""
from pathlib import Path
import runpy
runpy.run_path('validation164/gen_ci.py')
here=Path('validation165')
def one(s,a,b):
 assert s.count(a)==1,(a,s.count(a))
 return s.replace(a,b)
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py']:
 s=(Path('validation164')/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'164',key+'165')
 if name=='functional.py':
  s=s.replace('releases/v1.9.163','releases/v1.9.164')
 if name=='connected.cs':
  s=one(s,'  var clicks=quickWeb.CoreWebView2.ExecuteScriptAsync',(here/'check-mini.cs.inc').read_text(encoding='utf-8')+'\n  var clicks=quickWeb.CoreWebView2.ExecuteScriptAsync')
 if name=='test.ps1':
  s=one(s,'validation165/prepare.py releases/v1.9.163','validation165/prepare.py releases/v1.9.164')
  a=s.index(' $prior163=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('163','164').replace('prior162 $prior164','prior163 $prior164')+s[b:]
  s=one(s,"@('163',$build163)))","@('163',$build163),@('164',$build164)))")
  s=s.replace('$build162,$build163,$stage','$build162,$build163,$build164,$stage').replace('$build162,$build163)){','$build162,$build163,$build164)){')
 if name=='cycle.cjs':
  s=s.replace('160,161,162,163]','160,161,162,163,164]')
  s=one(s,"163:'398509","164:'a280b50304234110faec1d9d460cd542231e880904708500a8c95a3452902a6c',163:'398509")
 if name=='promote.py':s=one(s,'160,161,162,163]','160,161,162,163,164]')
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))
