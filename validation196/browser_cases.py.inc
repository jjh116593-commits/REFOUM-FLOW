   ready(a,"RF186.rows().some(r=>r.status==='sent'&&r.receivedAt&&!r.confirmedAt)")
   desk_confirm=d.get_by_role('button',name='직원 확인',exact=True)
   expect(desk_confirm).to_be_visible()
   # Keep the sender offline across a real confirmation, then let its
   # stream catch up. A reconnect must not issue another admission command.
   sent196=[]
   def observe196(req):
    if req.method=='POST' and 'admission186' in req.url:sent196.append(req.method)
   a.on("request",observe196)
   a.context.set_offline(True)
   try:
    expect(a.locator('.rf196status')).to_contain_text('연결 불안정',timeout=7000)
    desk_confirm.click()
    expect(desk_confirm).to_have_count(0)
   finally:
    a.context.set_offline(False)
   ready(a,'RF186.online()')
   expect(a.locator('.rf196status')).to_have_count(0,timeout=8500)
   assert sent196==[]
   a.remove_listener("request",observe196)
   print("PASS sender offline during explicit acknowledgement and no automatic repeat")
   ready(a,"RF186.rows().some(r=>r.status==='sent'&&r.confirmedAt&&RF186.label(r)==='직원 확인')")
   expect(answer).to_be_visible()
   expect(desk_confirm).to_have_count(0)
   a.evaluate("RF186.history()")
   history=a.locator('dialog.rf186history[open]')
   expect(history).to_contain_text("수신 세션")
   expect(history).to_contain_text("기기 전달")
   expect(history).to_contain_text("직원 확인")
   reminder=history.get_by_role('combobox',name='미확인 재알림')
   expect(reminder).to_have_value('auto')
   reminder.select_option('15')
   expect(reminder).to_have_value('15')
   assert a.evaluate("localStorage.getItem('rf196:remind')")== '15'
   a.screenshot(path=str(out/'acknowledged.png'))
   d.evaluate("RF186.history()")
   narrow=d.locator('dialog.rf186history[open]')
   expect(narrow).to_contain_text("기기 전달")
   expect(narrow).to_contain_text("직원 확인")
   for w in (400,320):
    d.set_viewport_size({'width':w,'height':680})
    assert narrow.evaluate('''dialog=>{
     const r=dialog.getBoundingClientRect();
     const lines=Array.from(dialog.querySelectorAll('.r186event>small')).map(e=>e.getBoundingClientRect());
     return r.left>=0 && r.right<=innerWidth && dialog.scrollWidth<=dialog.clientWidth+1
      && lines.length>=2 && lines[0].bottom<lines[1].top;
    }''')
   d.screenshot(path=str(out/'desk-narrow196.png'))
   narrow.get_by_role('button',name='닫기').click()
   d.set_viewport_size({'width':400,'height':880})
   print("PASS narrow 320/400 desk history, separate device and acknowledgement lines")
   history.get_by_role('button',name='닫기').click()
   a.evaluate("RFRecovery188.connection196(false,'fixture')")
   expect(a.locator('.rf196status')).to_be_visible()
   a.evaluate("RFRecovery188.connection196(true,'fixture')")
   expect(a.locator('.rf196status')).to_have_count(0)
   a.evaluate("""async()=>{
    const bed={id:'example',visitId:1,therapies:[{id:'s',status:'paused'}]};
    try{
     await RFRecovery188.send({bed:bed.id,comparison:RFRecovery188.compare196({beds:[bed]},bed.id,'s','start'),
       valid:()=>true,post:async()=>{throw Object.assign(Error('conflict'),{status:409})},
       read:async()=>({beds:[{...bed,visitId:2}]})});
    }catch(e){if(e.status!==409)throw e}
   }""")
   compare=a.get_by_role('dialog',name='다른 변경과 겹쳤습니다')
   expect(compare).to_contain_text('배정 변경')
   expect(compare).to_contain_text('일시정지')
   compare.get_by_role('button',name='닫기').click()
   print('PASS delivery, manual confirmation, delay settings, recovery status and conflict dialog')
