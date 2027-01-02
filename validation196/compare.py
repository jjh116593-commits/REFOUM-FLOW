"""Fresh paired 195 vs 196 trials on one worker. Only metrics leave the worker."""
import csv, hashlib, json, os, statistics, subprocess, sys
from pathlib import Path

if not __debug__:
    raise RuntimeError("Assertions required")
here = Path(__file__).resolve().parent
bench = here.parent / "validation194" / "bench194.cjs"
versions = ("1.9.195","1.9.196")
keys = [(v,c,"work",6) for v in (5000,10000,30000,50000) for c in (4,8,12)] + [(50000,8,"expiry",4)]
def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def validate(d, spec, v):
    n,c,scenario,m=spec
    waves = 5 if scenario=="work" else 1
    assert d['version']==v and d['scenario']==scenario and 0<=d["pair"]<m
    assert (d["clients"],d["visits"])==(c,n)
    assert d['workMs']['n']==d['verifiedReplays']==d['uniqueClinicalCommits']==c*waves
    assert d['sseMs']['n']==len(d['waves'])==waves and d['verifiedReplies']==1+waves
    assert d['shutdownMatched'] and d['hourlyBackups']>=1 and d['harness']==digest(bench)
    if scenario=="expiry":assert d["timers"]["expiredOnce"]==c

def report(out):
    source=out/"samples.jsonl"
    rows=[json.loads(r) for r in source.read_text().splitlines()]
    assert len(rows)==152 and len({d["delta"] for d in rows})==len({d["node"] for d in rows})==1
    assert rows[0]['delta']==digest(out/"delta.json")
    records=[]
    for spec in keys:
        n,c,scenario,m=spec
        groups=[]
        for version in versions:
            group=[d for d in rows if (d['visits'],d['clients'],d['scenario'],d['version'])==(n,c,scenario,version)]
            assert sorted(d["pair"] for d in group)==list(range(m))
            for d in group:validate(d,spec,version)
            groups.append(group)
        entry=[scenario,n,c,m]
        for tag,key in [('workMs','p95'),('sseMs','p50')]:
            a,b=[statistics.median(d[tag][key] for d in group) for group in groups]
            entry.extend([round(a,2),round(b,2),round((b/a-1)*100,2) if a>0 else None])
        entry.extend(max(x['sseMs']['max'] for x in group) for group in groups)
        records.append(entry)
    with (out/"comparison.csv").open("w",newline="") as f:
        w=csv.writer(f)
        w.writerow(['scenario','visits','sessions','samples per version','work p95 195 ms','work p95 196 ms','work %','call median 195 ms','call median 196 ms','call %','max call 195 ms','max call 196 ms'])
        w.writerows(records)
    print("152 samples checked",digest(source),flush=True)

def sample(tmp,out,specs=keys):
    roots={versions[0]:tmp/"part195/runtime",versions[1]:tmp/"runtime196"}
    out.mkdir()
    delta=out/"delta.json"
    delta.write_bytes((tmp/'reports196/delta.json').read_bytes())
    for name,values in json.loads(delta.read_bytes()).items():
        for ver,k in zip(versions,("before","after"),strict=True):
            assert digest(roots[ver]/name)==values[k]
    with (out/"samples.jsonl").open("x") as log:
        for i in range(max(spec[3] for spec in specs)):
            for j,spec in enumerate(specs):
                n,c,scenario,m=spec
                if i>=m:continue
                for v in versions[::(-1 if (i+j)%2 else 1)]:
                    print(i,n,c,scenario,v,flush=True)
                    sample = json.loads(subprocess.check_output(["node",bench,roots[v],str(n),str(c),"1",scenario],timeout=450))
                    sample.update(pair=i,harness=digest(bench),delta=digest(delta),scenario=scenario)
                    validate(sample,spec,v)
                    log.write(json.dumps(sample)+'\n')
                    log.flush()
                    os.fsync(log.fileno())

if __name__=='__main__':
    dst=Path(sys.argv[1])
    if len(sys.argv)==2:sample(Path(os.environ['RUNNER_TEMP']),dst)
    else:assert sys.argv[2:]==['check']
    report(dst)
