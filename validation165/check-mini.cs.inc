  // Exercise the staff WebView2 with a synthetic work draft before opening FLOW.
  Until(()=>Js(quickWeb,"document.querySelectorAll('.title-tools .rfPad').length===1"),"One mini-game launcher");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("document.querySelector('.query input').value='TEMP-165';document.querySelector('.rfPad').click()"));
  string game="document.getElementById('rfMini').shadowRoot";
  Until(()=>Js(quickWeb,"Boolean("+game+"?.querySelector('[data-m=su]'))"),"One lazy mini-game surface");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=su]').click()"));
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=new-su]')?.click()"));
  Until(()=>Js(quickWeb,game+".querySelectorAll('.sq').length===81 && "+game+".querySelectorAll('.key').length===9"),"Sudoku worker and number pad");
  Until(()=>((bool)Field(quick,"miniOpen")),"Native mini-game geometry session opened");
  {
   var miniImageDelay=Stopwatch.StartNew();while(miniImageDelay.ElapsedMilliseconds<700)Pump();
   using(var imageFile=File.Create(Path.Combine(dir,"mini-sudoku.png")))Wait(quickWeb.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,imageFile));
  }
  var beforeMini=(Rectangle)Field(quick,"beforeMini");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=menu]').click();"+game+".querySelector('[data-m=go]').click();"+game+".querySelector('[data-m=ai]')?.click()"));
  Until(()=>Js(quickWeb,game+".querySelectorAll('.pt').length===225"),"Gomoku board in staff WebView");
  {
   var miniImageDelay=Stopwatch.StartNew();while(miniImageDelay.ElapsedMilliseconds<700)Pump();
   using(var imageFile=File.Create(Path.Combine(dir,"mini-gomoku.png")))Wait(quickWeb.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,imageFile));
  }
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync(game+".querySelector('[data-m=work]').click()"));
  Until(()=>!(bool)Field(quick,"miniOpen"),"Native mini-game geometry session closed");
  Check(quick.Bounds==beforeMini,"Restore quick window position and size");
  Check(Js(quickWeb,"document.getElementById('rfMini').hidden && document.querySelector('.query input').value==='TEMP-165'"),"Restore staff draft");
  Wait(quickWeb.CoreWebView2.ExecuteScriptAsync("document.querySelector('.query input').value=''"));
