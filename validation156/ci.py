"""Reuse the previous acceptance suite and add the direct v155 upgrade path."""
from pathlib import Path
import runpy
runpy.run_path('validation155/ci.py')
out=Path('validation156')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py']:
    s=(Path('validation155')/name).read_bytes().decode()
    s=s.replace('validation155','validation156').replace('reports/v155','reports/v156').replace('candidate155','candidate156').replace('final155','final156').replace('1.9.155','1.9.156')
    if name in ['functional.py','test.ps1']:
        s=s.replace('releases/v1.9.154','releases/v1.9.155')
    if name=='test.ps1':
        mark=" $flow=Join-Path"
        archives=[line for line in s.splitlines(True) if ' Expand-Archive ' in line and 'releases/v1.9.153/' in line]
        assert len(archives)==2
        s=s.replace(mark,''.join(archives).replace('153','154')+mark,1)
        a=s.index(' $prior154='); b=s.index(' $env:REFOUM_V152_SOURCE',a)
        block=s[a:b].replace('154','155').replace('$prior153 $prior155','$prior154 $prior155')
        s=s[:b]+block+s[b:]
        s=s.replace("@('154',$build154)","@('154',$build154),@('155',$build155)").replace('$build154,$stage','$build154,$build155,$stage').replace('$build153,$build154))','$build153,$build154,$build155))')
    if name in ['cycle.cjs','promote.py']:
        assert '151,152,153,154]' in s
        s=s.replace('151,152,153,154]','151,152,153,154,155]')
    (out/name).write_bytes(s.encode())
