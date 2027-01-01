"""Alternate the order within each pair. Resume completed samples only, never resume soak."""
from pathlib import Path
import json,sys,os,subprocess,hashlib,statistics,csv,time
here=Path(__file__).resolve().parent
old,new,out=map(lambda x:Path(x).resolve(),sys.argv[1:])
out.mkdir(exist_ok=True,parents=True)
delta=json.loads((here/'delta.json').read_bytes())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
for k,pins in delta.items():
 for root,name in [(old,'before'),(new,'after')]:
  if sha(root/k)!=pins[name]:raise ValueError(k)
dest=out/'samples.jsonl'
fingerprint=sha(here/'delta.json')
harness=here.parents[1]/'validation194'/'bench194.cjs'
items={}
if dest.exists():
 for line in dest.read_text().splitlines():
  item=json.loads(line)
  if item['delta']!=fingerprint or item['harness']!=sha(harness):raise ValueError('Different runtime or harness')
  if item['key'] in items:raise ValueError('Duplicate')
  items[item['key']]=item
for scenario,n,combinations in [('work',6,[(v,c) for v in (5000,10000,30000,50000) for c in (4,8,12)]),('expiry',4,[(50000,8)])]:
 for i in range(n):
  for j,(v,c) in enumerate(combinations):
   for root,ver in ([(old,'1.9.194'),(new,'1.9.195')][::(-1 if (i+j)%2 else 1)]):
    key=f'{scenario}-{i}-{v}-{c}-{ver}'
    if key in items:continue
    print(key,flush=True)
    raw=subprocess.check_output(['node',str(harness),str(root),str(v),str(c),'1',scenario],timeout=450)
    data=json.loads(raw)
    if (data['version'],data['visits'],data['clients'])!=(ver,v,c) or data['uniqueClinicalCommits']!=data['verifiedReplays'] or not data['shutdownMatched']:raise ValueError(key)
    data.update(key=key,harness=sha(harness),scenario=scenario,delta=fingerprint,at=time.time(),pair=i)
    with dest.open('a') as w:
     w.write(json.dumps(data)+'\n');w.flush();os.fsync(w.fileno())
    items[key]=data
if len(items)!=152:raise ValueError('Incomplete')
with (out/'comparison.csv').open('w',newline='') as f:
 w=csv.writer(f)
 w.writerow(['scenario','visits','sessions','samples/version','work p95 194 ms','work p95 195 ms','work %','call median 194 ms','call median 195 ms','call %','max call 194 ms','max call 195 ms'])
 for scenario,v,c in sorted(set((d['scenario'],d['visits'],d['clients']) for d in items.values())):
  groups=[[d for d in items.values() if (d['scenario'],d['visits'],d['clients'],d['version'])==(scenario,v,c,k)] for k in ('1.9.194','1.9.195')]
  if any(len(g)!=(6 if scenario=='work' else 4) for g in groups):raise ValueError('Uneven comparison')
  def pair(tag,key):
   a,b=[statistics.median(d[tag][key] for d in g) for g in groups]
   return [round(a,2),round(b,2),round((b/a-1)*100,2) if a else None]
  w.writerow([scenario,v,c,len(groups[0]),*pair('workMs','p95'),*pair('sseMs','p50'),*[max(d['sseMs']['max'] for d in g) for g in groups]])
