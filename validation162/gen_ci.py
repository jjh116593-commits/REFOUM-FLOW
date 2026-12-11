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
