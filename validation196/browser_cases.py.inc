   ready(a,"RF186.rows().some(r=>r.status==='sent'&&r.receivedAt&&!r.confirmedAt)")
   desk_confirm=d.get_by_role('button',name='직원 확인',exact=True)
   expect(desk_confirm).to_be_visible()
   desk_confirm.click()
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
