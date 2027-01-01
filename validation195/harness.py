"""Generate an isolated acceptance suite after materializing the 194 harness.
Use in a fresh checkout. Keep all original installer, conflict and rollback assertions.
"""
from pathlib import Path
import runpy,re
base=Path('validation194')
here=Path('validation195')
runpy.run_path(str(base/'gen_ci.py'))
for p in sorted(base.rglob('*')):
 if not p.is_file() or (p.relative_to(base).parts[0] in ('integration','changed','__pycache__')):continue
 if p.name in {'gen_ci.py','archives.json','prepare.py','bench194.cjs','delta.json'}:continue
 q=here/p.relative_to(base)
 if q.exists():raise ValueError('Fresh test workspace required: '+str(q))
 q.parent.mkdir(parents=True,exist_ok=True)
 data=p.read_bytes()
 for tag in (b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v',b'workflow-'):
  data=re.sub(re.escape(tag)+b'194(?![0-9])',lambda _:tag+b'195',data)
 if p.name=='functional.py':
  data=data.replace(b'validation195/integration',b'validation194/integration')
  anchor=b"log=out/'server-web-regression.txt'"
  assert data.count(anchor)==1
  data=data.replace(anchor,b"subprocess.run([sys.executable,str(root/'validation195/heartbeat_fixture.py'),str(target)],check=True)\n"+anchor)
  assert b'validation194/integration'  in data and b'validation193/integration' in data
 if p.name=='clinic.py':
  assert data.count(b",194,'current'")==4
  data=data.replace(b",194,'current'",b",195,'current'")
  for snap,mode in [('Web-status','none'),('Web-bed','auto')]:
   anchor=f"  snap('{snap}')".encode()
   assert data.count(anchor)==1
   data=data.replace(anchor,anchor+f"\n  expect(L('#stdBrief')).to_have_css('pointer-events','{mode}')".encode())
 if p.name=='sage.py':
  # Fixed left alignment and a 4px gap. The last danger action occupies the free margin.
  line=next(x for x in data.splitlines() if b"getComputedStyle(f).justifyContent==='center'" in x)
  data=data.replace(line,b"""   const style=getComputedStyle(f);
   return style.justifyContent==='flex-start'&&b.length>1&&parseFloat(style.columnGap)===4
    &&Math.abs(b[0].left-r.left-parseFloat(style.paddingLeft)-parseFloat(style.borderLeftWidth))<2
    &&b.every((v,i)=>!i||v.top!==b[i-1].top||v.left-b[i-1].right>=3.5);""")
  data=data.replace(b'centred controls',b'left-aligned controls')
 if p.name=='FrameTest.cs':
  anchor=b'bool full=name.EndsWith("-max");'
  assert data.count(anchor)==1
  data=data.replace(anchor,anchor+b"""
  Require184(Js(web,"getComputedStyle(document.documentElement).getPropertyValue('--rf-ui-revision').trim()==='195'"),name+" loads the 195 UI");""")
 if p.name=='matrix.py':
  data=data.replace(b'unchanged 194',b'unchanged 195')
 q.write_bytes(data)
