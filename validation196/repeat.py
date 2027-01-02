"""Confirm short-history latency separately, without replacing any primary results."""
from pathlib import Path
from statistics import median
import os,csv,sys,json
import compare

specs=[(5000,c,'work',24) for c in (8,12)]

def report(out):
    source=out/'samples.jsonl'
    samples=[json.loads(line) for line in source.read_text().splitlines()]
    assert len(samples)==96
    assert all(d['delta']==compare.digest(out/'delta.json') for d in samples)
    assert len({d['node'] for d in samples})==1
    with (out/'followup.csv').open('w',newline='') as file:
        w=csv.writer(file)
        w.writerow(['visits','sessions','pairs','metric','195 median ms','196 median ms','change %','196 lower in pairs','195 largest ms','196 largest ms'])
        for spec in specs:
            n,c,mode,count=spec
            groups=[]
            for v in compare.versions:
                rows=sorted((s for s in samples if s['version']==v and s['clients']==c),key=lambda r:r['pair'])
                assert [r['pair'] for r in rows]==list(range(count))
                for row in rows:compare.validate(row,spec,v)
                groups.append(rows)
            for tag,k in [('workMs','p95'),('sseMs','p50')]:
                old,new=[[r[tag][k] for r in rows] for rows in groups]
                a,b=median(old),median(new)
                row=[n,c,count,tag+' '+k,round(a,2),round(b,2),round((b/a-1)*100,2),sum(v<u for u,v in zip(old,new,strict=True)),max(old),max(new)]
                w.writerow(row)
                print(*row)
    print("96 additional samples",compare.digest(source))

if __name__=='__main__':
    dest=Path(sys.argv[1])
    if len(sys.argv)==2:compare.sample(Path(os.environ['RUNNER_TEMP']),dest,specs)
    else:assert sys.argv[2:]==['check']
    report(dest)
