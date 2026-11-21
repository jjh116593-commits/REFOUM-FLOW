"""REFOUM official-vector theme/typography browser UI verification with explicit mock local store.
This fixture never connects to the user's hospital server or reads real patient data.
"""
import asyncio,json,sys, pathlib
from playwright.async_api import async_playwright,expect
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'tests'))
from ui_manual_check import BRIDGE,PREFS
EXTRA='''window.__logoTest={get:()=>({...appearance}),draft:()=>appearanceDraft,open:showAppearance};'''
async def main():
 raw=(ROOT/'public/index.html').read_text()
 html=raw.replace('init().catch(fail);',BRIDGE+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(ROOT/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 errors=[];checks=[]
 out=ROOT/'docs';out.mkdir(exist_ok=True)
 async with async_playwright() as p:
  browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
  page=await browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
  page.set_default_timeout(7000)
  page.on('pageerror',lambda error:errors.append(str(error)))
  try:
   await page.set_content(html,wait_until='load')
   await expect(page.locator('#boardTitle')).to_have_text('물리치료실 업무 현황판')
   await page.evaluate('__manual.load(__manual.fixture())')
   async def metrics():return await page.evaluate('''()=>({
      mode:document.documentElement.dataset.logoColorMode,heading:document.documentElement.dataset.headingStyle,
      favicon:document.querySelector('link[rel=icon]').getAttribute('href'),
      accent:getComputedStyle(document.documentElement).getPropertyValue('--blue').trim(),
      logo:getComputedStyle(document.documentElement).getPropertyValue('--brand-logo-color').trim(),
      glyph:getComputedStyle(document.querySelector('.refoum-wordmark-recolor')).color,
      markVisible:getComputedStyle(document.querySelector('.refoum-wordmark-recolor')).display,
      originalVisible:getComputedStyle(document.querySelector('.refoum-wordmark-green')).display,
      titleWeight:getComputedStyle(document.querySelector('#boardTitle')).fontWeight,
      titleColor:getComputedStyle(document.querySelector('#boardTitle')).color,
      titleTracking:getComputedStyle(document.querySelector('#boardTitle')).letterSpacing,
      pageWidth:document.documentElement.scrollWidth,
      viewport:innerWidth,
      cols:new Set([...document.querySelectorAll('#board .bed-card')].slice(0,4).map(x=>Math.round(x.getBoundingClientRect().x))).size
    })''')
   m=await metrics();assert m['mode']=='theme' and m['markVisible']=='block' and m['cols']==4 and m['pageWidth']<=1441 and m['favicon'].startswith('data:image/svg+xml'),m
   checks.append('default 4-column layout shows the official recolorable logo and geometric title')
   await page.screenshot(path=str(out/'REFOUM_theme_blue_v193.png'),full_page=False)
   await page.evaluate('__logoTest.open()')
   await expect(page.locator('#appearance-logoColorMode')).to_have_value('theme')
   assert await page.locator('.brand-preview-mark svg').count()==1
   await page.locator('[data-theme-preset="rose"]').click()
   rose=await metrics();assert rose['logo']!=m['logo'] and rose['mode']=='theme',rose
   checks.append('selecting a site color preset automatically recolors the exact REFOUM vector')
   await page.locator('#appearance-logoColor').fill('#a82c63')
   custom=await metrics();assert custom['mode']=='custom' and custom['favicon'].startswith('data:image/svg+xml')
   assert await page.locator('#appearance-logoColorMode').input_value()=='custom'
   checks.append('color picker automatically switches logo to custom mode')
   await page.locator('#appearance-headingStyle').select_option('strong')
   strong=await metrics();assert strong['titleWeight']=='900'
   checks.append('strong heading style changes visual typography without touching the records')
   await page.screenshot(path=str(out/'REFOUM_custom_theme_settings_v193.png'),full_page=False)
   await page.locator('#appearance-logoColorMode').select_option('original')
   orig=await metrics();assert orig['mode']=='original' and orig['markVisible']=='none' and orig['originalVisible']=='block' and orig['favicon']=='./icon.svg',orig
   checks.append('official original SVG colors remain available unchanged')
   await page.locator('#appearance-mode').select_option('dark')
   dark=await metrics();assert dark['mode']=='original' and dark['markVisible']=='none'
   assert await page.locator('.refoum-wordmark-white').evaluate('(e)=>getComputedStyle(e).display')=='block'
   checks.append('original mode switches to the white SVG on a dark theme')
   await page.locator('#appearance-logoColorMode').select_option('theme')
   autoDark=await metrics();assert autoDark['mode']=='theme' and autoDark['markVisible']=='block'
   await page.locator('#appearance-headingStyle').select_option('brand')
   await page.locator('#appearanceSaveTop').click()
   assert (await metrics())['mode']=='theme'
   await page.evaluate('document.getElementById("toasts").replaceChildren()')
   await page.screenshot(path=str(out/'REFOUM_theme_dark_v193.png'),full_page=False)
   checks.append('saved dark theme remains visible with adaptive logo and Korean headline')
   await page.evaluate('__logoTest.open()');await page.locator('#appearance-logoColor').fill('#ffcf1f');await page.locator('#modal [data-action="close-modal"]').first.click()
   m2=await metrics();assert m2['mode']=='theme'
   checks.append('cancel restores saved branding and does not persist preview')
   await page.evaluate('''async()=>{const s=__manual.get();s.settings.clinicName='가상병원';await __manual.load(s);}''')
   await expect(page.locator('#clinicName')).to_contain_text('가상병원')
   checks.append('custom hospital profile remains unchanged by device-local branding')
   await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(120)
   m3=await metrics();assert m3['pageWidth']<=391,m3
   await expect(page.locator('.refoum-brandline .refoum-wordmark-recolor')).to_be_visible()
   checks.append('390px phone has no horizontal overflow and keeps branded logo/title visible')
   await page.screenshot(path=str(out/'REFOUM_theme_mobile_v193.png'),full_page=False)
   assert not errors,errors
  finally:
   (out/'ui-logo-v193-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'jsErrors':errors,'environment':'Chromium DOM via set_content with explicit fake storage/API; not hospital browser persistence'},ensure_ascii=False,indent=2))
   await browser.close()
 print(json.dumps({'passed':len(checks),'jsErrors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
