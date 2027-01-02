"""Independent observer. Never writes to the trial, never restarts a stopped process."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,sys,time
from verify import soak

if not __debug__:raise RuntimeError('Checks require assertions')
work=Path(sys.argv[1]).resolve()
out=work/'audit'
out.mkdir(exist_ok=True)
status,=(work/'proof').glob('soak-*/status.json')
def record(name,data):
    file=out/name
    tmp=file.with_suffix('.pending')
    tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    tmp.replace(file)

def plot(lines):
    # Only 60-second completed steps, never interpolation or synthetic samples.
    points=lines[2:482]
    table=[("rssMiB","#166955"),("heapMiB","#5571bd")]
    def x(i):return 76+864*i/480
    def y(v):return 229-175*v/limit
    limit=max(100,100*(max([p['live'][k] for p in points for k,_ in table],default=0)//100+1))
    svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 290" role="img" aria-label="Server RSS and heap, MiB by elapsed minute">',
         '<rect width="980" height="290" fill="#f8fbfa"/><g font-family="sans-serif" font-size="14" fill="#243c36">',
         '<text x="26" y="30" font-size="17" font-weight="bold">FLOW 1.9.195 · Server memory (MiB)</text>',
         '<text x="685" y="30" fill="#166955">RSS</text><text x="748" y="30" fill="#5571bd">Heap</text>',
         f'<text x="940" text-anchor="end" y="30">{len(points)} / 480</text>']
    for v in range(0,limit+1,100):
        svg.append(f'<path stroke="#dde7e3" d="M76 {y(v):.1f}h864"/><text text-anchor="end" x="64" y="{y(v)+5:.1f}">{v}</text>')
    for hour in range(9):
        svg.append(f'<text text-anchor="middle" x="{x(hour*60)}" y="254">{hour} h</text>')
    for k,color in table:
        coords=' '.join(f"{x(i):.1f},{y(p['live'][k]):.1f}" for i,p in enumerate(points))
        svg.append(f'<polyline stroke="{color}" stroke-width="1.8" points="{coords}" fill="none"/>')
    svg.append('</g></svg>')
    (out/'memory.svg').write_text('\n'.join(svg)+'\n')

def evaluate():
    mark=-1
    while True:
        last=json.loads(status.read_bytes())
        stale=time.time()-status.stat().st_mtime
        phase=last['status']
        if phase=='failed' or (phase!='passed' and stale>600):
            record('result.json',{'verdict':'not-verified','lastCycle':last['completedCycles'],'at':last['at'],
                                  'stage':last.get('failedStage','heartbeat-unavailable'),'error':last.get('failure',phase)})
            raise SystemExit(1)
        minute=last['progressSeconds']//600
        if mark!=minute or phase=='passed':
            stream=status.with_name('heartbeats.jsonl').read_bytes()
            lines=[json.loads(x) for x in stream.splitlines(keepends=True) if x.endswith(b'\n')]
            plot(lines)
            record('last.json',{'run':last['run'],'lastCycle':last['completedCycles'],'heartbeat':last['at'],
                                'at':datetime.now(timezone.utc).isoformat(),'state':phase,'observedErrors':last['errors']})
            mark=minute
        if phase=='passed':
            result=soak(work)
            saved=sorted((work/'checkpoints').glob('*.json'))
            assert len(saved)==48
            for index,f in enumerate(saved):
                entry=json.loads(f.read_bytes())
                assert entry['status']=='running' and entry['progressSeconds']//600==index and entry in lines
            result['checkpoints']={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in saved}
            result['verdict']='passed'
            record('result.json',result)
            return
        time.sleep(15)
if __name__=='__main__':evaluate()
