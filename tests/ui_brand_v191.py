"""Brand/title visual regression; explicit in-memory storage fixture, not a live clinical server."""
import asyncio,json,base64,io,sys
from pathlib import Path
from PIL import Image,ImageDraw
from playwright.async_api import async_playwright,expect
R=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(R/'tests'))
_fixture_ns={"__file__":str(R/"tests/ui_v13_core.py")}
exec((R/'tests/ui_v13_core.py').read_text().split('async def main():')[0],_fixture_ns)
PREFS=_fixture_ns['PREFS'];BRIDGE=_fixture_ns['BRIDGE']
async def main():
    raw=(R/'public/index.html').read_text()
    html=raw.replace('init().catch(fail);',BRIDGE+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
    tests=[];errors=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox'])
        page=await browser.new_page(viewport={'width':1366,'height':768})
        page.on('pageerror',lambda e:errors.append(str(e)))
        try:
            await page.set_content(html,wait_until='load')
            await expect(page.locator('#boardTitle')).to_have_text('물리치료실 업무 현황판')
            assert '물리치료실 업무 현황판' in await page.title()
            await expect(page.locator('.refoum-brandline img')).to_have_count(1)
            ready=await page.locator('.refoum-brandline img,.refoum-sidebar-icon').evaluate_all('(es)=>es.map(x=>({w:x.naturalWidth,h:x.naturalHeight}))')
            assert len(ready)==2 and all(x['w']>0 and x['h']>0 for x in ready),ready
            tests.append('RE:FOUM vector logo and brand icon both visible with new board title')
            await page.evaluate('''async()=>{const s=__layout.get();s.settings.boardTitle='물리치료실 치료 현황표';s.settings.clinicName='가상 사용자 병원';await __layout.load(s);}''')
            await expect(page.locator('#boardTitle')).to_have_text('물리치료실 업무 현황판')
            assert 'RE:FOUM' in await page.title()
            tests.append('legacy saved default title is remapped without resetting hospital name')
            await page.evaluate('''async()=>{const s=__layout.get();s.settings.boardTitle='가상 병원의 특별 현황판';await __layout.load(s);}''')
            await expect(page.locator('#boardTitle')).to_have_text('가상 병원의 특별 현황판')
            tests.append('hospital-admin custom board title remains honored')
            im=Image.new('RGB',(128,64),'white');draw=ImageDraw.Draw(im);draw.rectangle((4,4,124,60),outline='black',width=3);buf=io.BytesIO();im.save(buf,format='PNG');logo='data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
            await page.evaluate('''async(logo)=>{const s=__layout.get();s.settings.logoData=logo;await __layout.load(s);}''',logo)
            await expect(page.locator('#headerLogo')).to_be_visible()
            assert await page.locator('#headerLogoImage').get_attribute('src')==logo
            details=await page.locator('.refoum-brandline img').evaluate("e=>({rect:e.getBoundingClientRect().toJSON(),parent:e.parentElement.getBoundingClientRect().toJSON(),gp:e.parentElement.parentElement.getBoundingClientRect().toJSON(),gpStyle:{display:getComputedStyle(e.parentElement.parentElement).display,visibility:getComputedStyle(e.parentElement.parentElement).visibility,overflow:getComputedStyle(e.parentElement.parentElement).overflow}})")
            await expect(page.locator('.refoum-brandline img')).to_be_visible()
            tests.append('custom hospital logo and RE:FOUM brand appear together')
            await page.evaluate('__layout.load(__layout.fixture())')
            await page.wait_for_timeout(200)
            row=await page.evaluate('''()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,cols:[...document.querySelectorAll('.bed-card')].slice(0,4).map(x=>Math.round(x.getBoundingClientRect().left)),bottom:Math.max(...[...document.querySelectorAll('.bed-card')].map(x=>x.getBoundingClientRect().bottom))})''')
            assert row['width']<=row['viewport']+2,row
            assert len(set(row['cols']))==4,row
            tests.append('four-column layout remains intact at 1366 CSS pixels without horizontal scrolling')
            await page.evaluate('document.querySelector("#headerLogo").hidden=true')
            await page.screenshot(path=str(R/'docs/REFOUM-dashboard-v191.png'),full_page=False)
            await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(200)
            assert await page.locator('.refoum-brandline img').is_visible()
            mobile=await page.evaluate('''()=>({width:document.documentElement.scrollWidth,viewport:innerWidth})''');assert mobile['width']<=mobile['viewport']+2,mobile
            await page.screenshot(path=str(R/'docs/REFOUM-mobile-v191.png'),full_page=False)
            tests.append('mobile logo and dashboard remain visible with no horizontal overflow at 390px')
            assert not errors,errors
        finally:
            (R/'docs/ui-brand-v191-results.json').write_text(json.dumps({'checks':tests,'passed':len(tests),'errors':errors,'boundary':'Chromium page.set_content with isolated browser storage fixture; not a live Mac/Windows clinical system'},ensure_ascii=False,indent=2))
            await browser.close()
    print(json.dumps({'passed':len(tests),'errors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
