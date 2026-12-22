"""Select a single production source for this installer. Preserve all product
acceptance steps and run both the candidate and the sealed ZIP through Windows.
The cumulative installer lives on its own branch and keeps its full matrix.
"""
from pathlib import Path
import re
base=Path(__file__).resolve().parent
driver=base/'test.ps1'
lines=driver.read_text(encoding='utf-8-sig').splitlines()
def line(n):
    return lines[n-1]
def segment(a,b):
    return lines[a-1:b]
assert len(lines) in (486,487) and 'prepare.py' in line(11) and '$build180=' in line(338)
assert 'foreach($item' in line(433) and 'foreach($build' in line(476) and 'legacy.ps1' in line(444)
# Materialize only the files of the 180 server from the exact base tree.
# No historical clients are necessary for old/new comparison except 180.
out=segment(1,11)+segment(44,55)+segment(60,165)
out+=[line(334).replace('$prior173','$prior146')]+segment(335,344)
out+=segment(166,169)+segment(412,424)+segment(427,430)
out+=[" $item=@('180',$build180)"]+segment(434,436)
out+=[' $env:REFOUM_V149_DELIVERY=$flow;$env:REFOUM_CURRENT_BUILD=$stage']+segment(444,445)
out+=[re.sub(r"'--test-skip-pattern=[^']+'","'--test-skip-pattern=actual Windows integrated workspace'",line(446)),line(447)]
out+=segment(452,475)+[' foreach($build in @($build180)){']+lines[476:]
assert all('$prior173' not in row and '$previousBuild' not in row for row in out)
driver.write_text('\n'.join(out)+'\n',encoding='utf-8-sig')
cycle=base/'cycle.cjs'
js=cycle.read_text().replace('baseline=146','baseline=180').replace('v146 approved','v180 approved').replace('REFOUM_V146_', 'REFOUM_V180_').replace('1.9.146','1.9.180')
js,n=re.subn(r'for\(const baseline of \[143,144,145,[0-9,]+\]\)', 'for(const baseline of [180])',js)
assert n==1
cycle.write_text(js)
promote=base/'promote.py'
s=promote.read_text()
s,n=re.subn(r'(?m)^paths=\[143,144,[0-9,]+\]$',"""sources=read(flow/'manifest.json')['allowedSourceBaselines']
assert sources==['1.9.180-approved']
paths=[int(source.split('-')[0].split('.')[-1]) for source in sources]
assert paths==[180] and "coherent.id!=='1.9.180-approved'" in (flow/'patch-server.cjs').read_text(encoding='utf-8')
assert 'PASS checksum inventory update, reapply, rollback 180 2' in (report/'candidate-cycles.txt').read_text(encoding='utf-8-sig')""",s)
assert n==1
promote.write_text(s)
