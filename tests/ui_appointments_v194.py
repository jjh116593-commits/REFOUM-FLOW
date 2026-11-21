"""Explicit browser-UI regression in synthetic storage. No actual patient data.
Native file input parser on XLSX, server collaboration tested separately in Node.
"""
import asyncio,json,sys,pathlib
from playwright.async_api import async_playwright,expect
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tests'))
from ui_manual_check import BRIDGE,PREFS
EXTRA='''window.__appTest={load:s=>__manual.load(s),state:()=>__manual.get(),appointments:()=>state.appointments,open:showAppointments,import:showAppointmentImport,alarm:showAlarmSettings};'''
async def main():
 html=(ROOT/'public/index.html').read_text();assert '__appTest' not in html
 html=html.replace('init().catch(fail);',BRIDGE+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 results=[];errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
  page.on('pageerror',lambda e:errors.append(str(e)));page.set_default_timeout(8000)
  try:
   await page.set_content(html,wait_until='load')
   await page.evaluate('__manual.load(PTCore.createState(Date.now()))')
   await page.evaluate('__appTest.alarm()')
   await expect(page.locator('#modal')).to_be_visible()
   gap=await page.evaluate('''()=>{const b=document.querySelector('#modal [data-action="test-alarm"]').getBoundingClientRect(),c=document.querySelector('#modal [data-action="desktop-settings"]').getBoundingClientRect();return {gap:c.top-b.bottom,inside:c.left>=document.querySelector('#modalBody').getBoundingClientRect().left,buttonHeight:b.height};}''')
   assert gap['gap']>=12 and gap['inside'] and gap['buttonHeight']>=44,gap
   results.append('alarm action buttons retain >=12px visible gap and touch-sized height')
   (ROOT/'docs').mkdir(exist_ok=True)
   await page.locator('#modal [data-action=desktop-settings]').scroll_into_view_if_needed()
   await page.screenshot(path=str(ROOT/'docs/alarm-spacing-v194.png'),full_page=False)
   await page.locator('#modal [data-action=close-modal]').first.click()
   await page.evaluate('__appTest.import()')
   assert await page.locator('#appointmentFile').count()==1
   csv='예약일,예약시간,차트번호,환자명,치료부위,예약내용,비고\n'+str(__import__('datetime').datetime.now(__import__('datetime').timezone(__import__('datetime').timedelta(hours=9))).date())+',09:30,000123,홍가상,우측 어깨,표층열,예약확인\n'
   await page.locator('#appointmentFile').set_input_files({'name':'가상예약.csv','mimeType':'text/csv','buffer':csv.encode()})
   await expect(page.locator('.appointment-preview-table tbody tr')).to_have_count(1)
   assert await page.locator('.appointment-preview-table .pill.green').count()==1
   results.append('CSV file picker parses patient, chart and appointment columns into a preview')
   await page.screenshot(path=str(ROOT/'docs/appointments-import-v194.png'),full_page=False)
   await page.locator('[data-action=appointment-save-and-queue]').click()
   await page.wait_for_function('window.__appTest.state().appointments?.length===1 && window.__appTest.state().queue.some(q=>q.status==="waiting")')
   assert await page.evaluate('__appTest.state().sessions.length===0')
   results.append('preview-approved reservation becomes a shared appointment and today waiting record, not performed care')
   await page.evaluate('__appTest.open()')
   await page.locator('.appointment-card [data-action=appointment-admit]').click()
   await expect(page.locator('#appointmentAdmitForm')).to_be_visible()
   await page.locator('#appointmentAdmitConfirmed').check()
   await page.locator('#appointmentAdmitForm button[type=submit]').click()
   await page.wait_for_function('window.__appTest.state().beds[0].visitId!==null')
   assert await page.evaluate('__appTest.state().sessions.length===0 && __appTest.state().appointments[0].status==="admitted"')
   results.append('one-step appointment to bed preserves identity and does not start any therapy')
   await page.evaluate('__appTest.open()')
   assert await page.locator('.appointment-card').count()==1
   await page.screenshot(path=str(ROOT/'docs/appointments-board-v194.png'),full_page=False)
   await page.locator('#modal [data-action=close-modal]').first.click()
   await page.evaluate('__appTest.import()')
   await page.locator('#appointmentFile').set_input_files(str(ROOT/'tests/fixtures/reservations-demo.xlsx'))
   await expect(page.locator('.appointment-preview-table tbody tr')).to_have_count(3)
   assert await page.locator('#appointmentHeaderRow').input_value()=='1'
   assert await page.locator('.appointment-preview-table').inner_text() and '000123' in await page.locator('.appointment-preview-table').inner_text()
   results.append('real OOXML XLSX file import with an extra title row and selectable header row')
   await page.locator('#modal [data-action=close-modal]').first.click()
   await page.evaluate('__appTest.import()')
   no_date_csv='차트번호,환자명,예약시간\n000324,가상환자,11:30\n'
   await page.locator('#appointmentFile').set_input_files({'name':'날짜없는예약.csv','mimeType':'text/csv','buffer':no_date_csv.encode()})
   await expect(page.locator('#appointmentDateConfirmed')).to_be_visible()
   assert await page.locator('[data-action=appointment-save-selected]').is_disabled()
   await page.locator('#appointmentDefaultDate').fill('2026-10-12')
   await page.locator('#appointmentDateConfirmed').check()
   assert await page.locator('[data-action=appointment-save-selected]').is_enabled()
   results.append('sheet with no date explicitly requires fallback date selection and confirmation')
   await page.locator('#modal [data-action=close-modal]').first.click()
   await page.set_viewport_size({'width':390,'height':844})
   await page.evaluate('__appTest.import()')
   width=await page.evaluate('({w:document.documentElement.scrollWidth,v:innerWidth})')
   assert width['w']<=width['v']+2,width
   assert await page.locator('#appointmentFile').count()==1
   results.append('390px mobile page avoids horizontal overflow, imports remain accessible')
   assert not errors,errors
  finally:
   (ROOT/'docs/ui-appointments-v194-results.json').write_text(json.dumps({'count':len(results),'checks':results,'jsErrors':errors,'method':'Chromium set_content + explicit fake storage/API'},ensure_ascii=False,indent=2))
   await browser.close()
 print(json.dumps({'checks':len(results),'jsErrors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
