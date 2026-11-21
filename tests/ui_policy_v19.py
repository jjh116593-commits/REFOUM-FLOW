"""v1.9 policy UI fixture. Explicit storage/API substitutions; not a live LAN/browser-disk test."""
import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from ui_manual_check import PREFS,BRIDGE
R=Path(__file__).resolve().parents[1]
EXTRA=r'''
window.__policy={
 async fixture(){const n=Date.parse('2026-10-10T10:00:00+09:00');let s=C.createState(n);s=C.reduce(s,{type:'ADMIT',bedId:'bed-1',chart:'009900',name:'가상보험환자',body:'우측 어깨',therapies:[{therapyId:'manual'}]},n,'가상직원');const pid=s.patients[0].id;for(const d of ['2026-09-20','2026-09-24','2026-09-28','2026-10-05'])s=C.reduce(s,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'priorPT',date:d,count:1,body:'',insuranceType:'general',note:'웹 도입 전 기록'},n,'가상직원');s=C.reduce(s,{type:'ADD_POLICY_HISTORY',patientId:pid,kind:'shockwave',date:'2026-09-25',count:5,body:'우측 어깨',insuranceType:'general',note:'웹 도입 전 기록'},n,'가상직원');await __manual.load(s);return pid;},
 show(pid){showPolicy(pid)},get:()=>C.copy(state),status(pid){return PTPolicy.status(state,pid,Date.parse('2026-10-10T10:00:00+09:00'));}
};
'''
async def main():
 raw=(R/'public/index.html').read_text();assert '__policy=' not in raw
 html=raw.replace('init().catch(fail);',BRIDGE+EXTRA+'init().catch(fail);').replace('<script>','<script>'+(R/'tests/browser_storage_shim.js').read_text()+PREFS+'</script><script>',1)
 checks=[];errors=[]
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/chromium',headless=True,args=['--no-sandbox']);page=await b.new_page(viewport={'width':1440,'height':950});page.set_default_timeout(8000);page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.set_content(html,wait_until='load');pid=await page.evaluate('__policy.fixture()');await page.wait_for_timeout(100)
   await expect(page.locator('[data-bed="bed-1"]')).to_contain_text('도수 선행 미충족');checks.append('manual treatment on bed shows a conspicuous prerequisite-not-met badge')
   await page.evaluate('(p)=>__policy.show(p)',pid);await expect(page.locator('#modalTitle')).to_have_text('보험 · 치료 횟수 관리');await expect(page.locator('#modalBody')).to_contain_text('선행치료일 / 4회');await expect(page.locator('#modalBody')).to_contain_text('체외충격파 부위별');checks.append('policy center shows prerequisite and per-body shockwave counters')
   await page.locator('#policyAuto').check();await page.locator('#policyAutoStart').fill('2026-09-20');await page.locator('#policyAutoReason').fill('자동차보험 접수 확인');await page.locator('#policyAutoForm button[type="submit"]').click();await page.wait_for_timeout(100);assert (await page.evaluate('__policy.get().patients[0].autoInsurance')) is True;await expect(page.locator('#modalBody')).to_contain_text('자동차보험 환자');checks.append('auto-insurance flag saves through shared state and remains separate from the daily journal')
   # synthetic default episode can be explicitly stored before recording no-improvement.
   if await page.locator('[data-action="policy-save-current-episode"]').count():
    await page.locator('[data-action="policy-save-current-episode"]').click();await page.locator('#policySaveCurrentEpisodeForm button[type="submit"]').click();await page.wait_for_timeout(100)
   await page.locator('#policyNoImprovement').check();await page.locator('#policyEpisodeReason').fill('원장님 확인');await page.locator('#policyEpisodeForm button[type="submit"]').click();await page.wait_for_timeout(100);st=await page.evaluate('(p)=>__policy.status(p)',pid);assert st['prerequisite']['eligible'] is True;checks.append('14 days + four unique prior PT dates become eligible only after explicit no-improvement confirmation')
   await page.locator('[data-action="policy-new-episode"]').click();await page.locator('#policyEpisodeLabel').fill('좌측 무릎 신규 진단');await page.locator('#policyEpisodeStart').fill('2026-10-10');await page.locator('#policyEpisodeNewReason').fill('의사 진단상 기존 질환과 별개');await page.locator('#policyNewEpisodeForm button[type="submit"]').click();await page.wait_for_timeout(100);st=await page.evaluate('(p)=>__policy.status(p)',pid);assert st['prerequisite']['count']==0 and st['prerequisite']['eligible'] is False;checks.append('new diagnosis episode resets only prerequisite calculation')
   # Existing historical shockwave remains in actual treatment counter.
   assert st['shockwave']['total']==5;checks.append('new diagnosis does not erase actual historical shockwave counter')
   await page.screenshot(path=str(R/'docs/policy-v19.png'),full_page=False);assert not errors,errors
  except Exception:
   await page.screenshot(path=str(R/'docs/policy-v19-failure.png'),full_page=True);raise
  finally:
   (R/'docs/ui-policy-v19-results.json').write_text(json.dumps({'passed':len(checks),'checks':checks,'errors':errors,'boundary':'set_content + explicit browser storage/API fixture, not native LAN/OS'},ensure_ascii=False,indent=2));await b.close()
 print(json.dumps({'passed':len(checks),'errors':errors},ensure_ascii=False))
if __name__=='__main__':asyncio.run(main())
