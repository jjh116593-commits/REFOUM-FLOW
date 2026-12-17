"""Reuse the published installer matrix and add upgrade/rollback from approved 167."""
from pathlib import Path
import runpy
runpy.run_path('validation167/gen_ci.py')
here=Path('validation168')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py','cases.py','part.cjs','ui_smoke.py','check_browser.py']:
 src='validation167'
 s=(Path(src)/name).read_text(encoding='utf-8-sig')
 for key in ['1.9.','v','validation','candidate','final','flow']:
  s=s.replace(key+'167',key+'168')
 if name in ['functional.py','test.ps1']:
  s=s.replace('releases/v1.9.166','releases/v1.9.167')
 if name=='test.ps1':
  a=s.index(' $prior166=');b=s.index(' $prior=Join-Path',a)
  s=s[:b]+s[a:b].replace('166','167').replace('prior165 $prior167','prior166 $prior167')+s[b:]
  s=s.replace("@('166',$build166)))","@('166',$build166),@('167',$build167)))")
  s=s.replace('$build165,$build166,$stage','$build165,$build166,$build167,$stage').replace('$build165,$build166)){','$build165,$build166,$build167)){')
 if name=='cycle.cjs':
  s=s.replace('161,162,163,164,165,166]','161,162,163,164,165,166,167]')
  s=s.replace("166:'6759c32e","167:'125ac9cc79ad708de4ea88c252c729e0b7a91343cb89fac5bd6fd651557d4733',166:'6759c32e")
 if name=='promote.py':s=s.replace('161,162,163,164,165,166]','161,162,163,164,165,166,167]')
 if name=='connected.cs':
  start='  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector(\'[data-m=su]\').click()"));'
  assert start in s
  s=s.replace(start,'''  Until(()=>Js(quickWeb,game+".querySelectorAll('.gamecard').length===5"),"Five game launchers");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=theme]').click();"+game+".querySelector('[data-m=theme-wave]').click()"));
  Until(()=>Js(quickWeb,game+".querySelector('.game').dataset.theme==='wave'"),"Island theme");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=bubble]').click()"));
  Until(()=>Js(quickWeb,"Boolean("+game+".querySelector('.range .loaded .orb'))"),"Bubble launcher ready");
  {
   var pause168=Stopwatch.StartNew();while(pause168.ElapsedMilliseconds<600)Pump();
   using(var imageFile=File.Create(Path.Combine(dir,"mini-bubble.png")))Wait(quickWeb.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,imageFile));
  }
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=menu]').click();"+game+".querySelector('[data-m=links]').click();"+game+".querySelector('[data-m=arc-style-1]').click()"));
  Until(()=>Js(quickWeb,game+".querySelectorAll('.piece .kanji').length===80"),"Mahjong tile faces");
  {
   var pause168=Stopwatch.StartNew();while(pause168.ElapsedMilliseconds<500)Pump();
   using(var imageFile=File.Create(Path.Combine(dir,"mini-shisen.png")))Wait(quickWeb.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,imageFile));
  }
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=menu]').click()"));
'''+start)
 (here/name).write_bytes(s.encode('utf-8-sig' if name.endswith('.ps1') else 'utf8'))

