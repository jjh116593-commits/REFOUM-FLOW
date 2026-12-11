from pathlib import Path
import runpy,json,zipfile
runpy.run_path('validation161/gen_ci.py')
out=Path('validation162')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py']:
 s=(Path('validation161')/name).read_text(encoding='utf-8-sig').replace('1.9.161','1.9.162').replace('validation161','validation162').replace('reports/v161','reports/v162').replace('candidate161','candidate162').replace('final161','final162')
 for file in ['rotating-reply.cjs','check-preflight.cjs']:
  s=s.replace('validation162/'+file,'validation161/'+file)
 s=s.replace("'validation162/'+$test+'.cs'","'validation161/'+$test+'.cs'")
 if name=='functional.py':
  s=s.replace('log=out/',"subprocess.run([sys.executable,str(root/'validation162/fixtures.py'),str(target)],check=True)\nlog=out/")
  s=s.replace("'--whitespace=nowarn',str(patch)","'--whitespace=nowarn','--exclude=tests/menu-v132.test.cjs',str(patch)")
 if name=='test.ps1':
  a=s.index(' $prior160=');b=s.index(' $prior=Join-Path',a);s=s[:b]+s[a:b].replace('160','161').replace('prior159 $prior161','prior160 $prior161')+s[b:]
  s=s.replace("@('160',$build160)))","@('160',$build160),@('161',$build161)))").replace('$build159,$build160,$stage','$build159,$build160,$build161,$stage').replace('$build159,$build160)){','$build159,$build160,$build161)){')
 if name in ['cycle.cjs','promote.py']:s=s.replace('158,159,160]','158,159,160,161]')
 if name=='cycle.cjs':
  with zipfile.ZipFile(next(out.glob('REFOUM_FLOW*.zip'))) as z:m=json.loads(z.read('FLOW_1.9.162/manifest.json'))
  pin=next(b['hashes']['public/index.html'] for b in m['baselines'] if b['id']=='1.9.161-approved');s=s.replace("160:'74b5","161:'"+pin+"',160:'74b5")
 (out/name).write_text(s,encoding='utf-8-sig' if name.endswith('.ps1') else 'utf8')

browser=Path('validation160/cases.py').read_text().replace("dock.locator('button')","dock.locator('button[type=submit]')")
browser=browser.replace("    select(pane,'동명이인','00055')",'''    dock=fresh.locator('#flowDockCall')
    expect(pane.locator('.query')).to_be_hidden()
    pane.locator('.queue li').filter(has_text='00042').get_by_role('button',name='호출바에 입력').click()
    expect(dock.locator('input')).to_have_value('00042')
    expect(count()).to_have_count(2)
    chart_for(fresh,dock.locator('input'),dock.locator('button[type=submit]'),'동명이인','00055')''')
(out/'cases.py').write_text(browser,encoding='utf8')
p=out/'test.ps1'
p.write_text(p.read_text(encoding='utf-8-sig').replace('validation160/cases.py','validation162/cases.py'),encoding='utf-8-sig')
p=Path('validation158/check_browser.py')
browser=p.read_text().replace("set(state[0])=={'id','at'}","set(state[0])=={'id','at','station','custom'} and state[0]['station']=='therapy' and isinstance(state[0]['custom'],bool)")
browser=browser.replace("expect(frame.locator('.query input')).to_be_visible()","expect(frame.locator('.query input')).to_be_hidden()")
browser=browser.replace("expect(frame.get_by_role('button',name='빠른 호출 설정')).to_have_count(1)","expect(frame.locator('.dock-only-hint')).to_be_visible()")
browser=browser.replace("quick_input=frame.locator('.query input')","quick_input=pg.locator('#flowDockCall input')")
browser=browser.replace("expect(quick_input).to_have_value('')","expect(quick_input).to_be_hidden()")
p.write_text(browser,encoding='utf8')
p=out/'connected.cs'
s=p.read_text()
old="!document.querySelector('#flowChatSide .chat-quick-call').getBoundingClientRect().height"
assert old in s
p.write_text(s.replace(old,"!document.querySelector('#flowChatSide .chat-quick-call')?.getBoundingClientRect().height"),encoding='utf8')
p=out/'cycle.cjs'
s=p.read_text()
a="const original=path.join(runtime,name),target=path.join(server,name);"
assert s.count(a)==1
p.write_text(s.replace(a,a+"\n   if(expected===null){assert(!fs.existsSync(original),'New file absent from original: '+name);assert(!fs.existsSync(target),'New file absent before install: '+name);continue;}"),encoding='utf8')
