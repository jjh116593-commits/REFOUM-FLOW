"""UI smoke tests in Chromium. The sandbox blocks navigations; set_content uses
an opaque origin, so persistence is substituted ONLY in this test harness.
Real disk persistence and concurrency are covered by the Node HTTP tests.
"""
import asyncio, json, base64
from pathlib import Path
from playwright.async_api import async_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
async def run():
 html=(ROOT/'public/index.html').read_text()
 shim=(ROOT/'tests/browser_storage_shim.js').read_text()
 html=html.replace('<script>','<script>'+shim+'</script><script>',1)
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1920,'height':1120},device_scale_factor=1)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('dialog',lambda d:d.accept())
  await page.set_content(html,wait_until='load')
  await page.wait_for_selector('.bed-card')
  assert await page.locator('.bed-card').count()==8
  await page.screenshot(path=str(ROOT/'docs/desktop-preview.png'),full_page=True)
  await page.set_viewport_size({'width':390,'height':844})
  await page.screenshot(path=str(ROOT/'docs/mobile-preview.png'),full_page=True)

  await page.set_viewport_size({'width':1920,'height':1120})
  checks=['desktop rendering','mobile rendering']
  await page.locator('[data-action="add-bed"]').click()
  await expect(page.locator('.bed-card')).to_have_count(9)
  await page.locator('[data-action="remove-bed"]').click()
  await expect(page.locator('.bed-card')).to_have_count(8)
  checks.append('bed add/remove')
  await page.locator('[data-bed="bed-7"] [data-action="select-bed"]').last.click()
  await page.locator('#chartInput').fill('00999')
  await page.locator('#nameInput').fill('UI테스트')
  await page.locator('#admitBody').fill('좌측 무릎')
  await page.locator('#admitForm button[type="submit"]').click()
  await expect(page.locator('#detailPanel .panel-patient')).to_contain_text('UI테스트')
  await page.locator('[data-action="add-selected-therapy"]').click()
  card=page.locator('[data-bed="bed-7"]')
  await card.locator('.timer').click()
  await page.locator('#timerMinutes').fill('0')
  await page.locator('#timerSeconds').fill('2')
  await page.locator('[data-action="save-time"]').click()
  await card.locator('[data-action="start"]').click()
  await expect(page.locator('#alarmModal')).to_be_visible(timeout=6000)
  await expect(page.locator('#alarmBody')).to_contain_text('7번 베드')
  await page.locator('#alarmBody [data-action="ack"]').click()
  await expect(page.locator('#alarmModal')).not_to_be_visible()
  checks.extend(['patient registration','independent timer edit/start','automatic completion popup','alarm acknowledgment'])
  await page.locator('[data-action="discharge"]').click()
  await expect(page.locator('#admitForm')).to_be_visible()
  await page.locator('#chartInput').fill('00999')
  await page.locator('[data-action="lookup-patient"]').click()
  await page.locator('[data-action="history-select"]').click()
  await expect(page.locator('#modalTitle')).to_contain_text('불러올까요')
  await page.locator('[data-action="admit-existing"][data-copy="true"]').click()
  await expect(card.locator('.timer')).to_contain_text('00:02')
  saved=await page.evaluate('window.__testStore.read()')
  rows=[x for x in saved['sessions'] if x['chart']=='00999']
  assert len(rows)==2 and rows[-1]['status']=='ready' and rows[0]['status']=='completed'
  checks.append('history recall requires approval, retains original and does not start automatically')
  await page.locator('.tool-right [data-action="therapies"]').click()
  row=page.locator('[data-edit-therapy="heat"]')
  await row.locator('.th-name').fill('온열 데모')
  await row.locator('.th-icon').select_option('cold')
  await row.locator('[data-action="save-therapy"]').click()
  await expect(page.locator('[data-edit-therapy="heat"] .th-name')).to_have_value('온열 데모')
  await page.locator('#modal [data-action="close-modal"]').click()
  checks.append('therapy name and icon customization')
  before=await page.evaluate('window.__testStore.read()')
  deadline=before['sessions'][0]['deadlineAt']
  await page.locator('#roomMode').click()
  handle=page.locator('[data-drag="bed-1"]')
  pos=await handle.bounding_box()
  await page.mouse.move(pos['x']+7,pos['y']+7)
  await page.mouse.down()
  await page.mouse.move(pos['x']+127,pos['y']+47,steps=6)
  await page.mouse.up()
  await page.wait_for_timeout(150)
  after=await page.evaluate('window.__testStore.read()')
  assert after['beds'][0]['x']==120 and after['beds'][0]['y']==40
  assert after['sessions'][0]['deadlineAt']==deadline
  checks.append('drag and drop saves coordinates without altering timer')
  await page.locator('#gridMode').click()
  await page.locator('#soundButton').click()
  await expect(page.locator('#soundButton')).to_have_attribute('aria-label','알람 소리 끄기')
  checks.append('audio context activation (physical sound not verified)')
  await page.locator('.tool-right [data-action="report"]').click()
  await expect(page.locator('#fullReportTable')).to_contain_text('UI테스트')
  await expect(page.locator('#fullReportTable')).to_contain_text('00999')
  checks.append('daily report contains discharged and current visits')
  assert not errors, errors
  result={'passed':checks,'javascriptErrors':errors,'storage':'test shim; not a real IndexedDB persistence test','cloudPush':'not configured; not end-to-end tested'}
  (ROOT/'docs/ui-test-results.json').write_text(json.dumps(result,ensure_ascii=False,indent=2))
  print(json.dumps(result,ensure_ascii=False,indent=2))
  await browser.close()
asyncio.run(run())
