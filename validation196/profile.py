"""Compare repeated measurements on one worker. Only instrument HTTP response handling."""
from pathlib import Path
import json,os,shutil,subprocess,statistics,hashlib,sys

if not __debug__:raise RuntimeError("Assertions required")
root=Path(__file__).resolve().parent
conditions=[(30000,4),(50000,8)]
labels=['195','196','experiment']
runs=12

def inspect(out):
    data=[json.loads(line) for line in (out/'timing.jsonl').read_text().splitlines()]
    assert len(data)==len(conditions)*runs*len(labels)
    for n,c in conditions:
        for label in labels:
            items=[d for d in data if (d['visits'],d['clients'],d['branch'])==(n,c,label)]
            assert sorted(d['replicate'] for d in items)==list(range(runs))
            med=statistics.median
            print(n,c,label,'work',round(med(d['workMs']['p95'] for d in items),1),'call',round(med(d['sseMs']['p50'] for d in items),1),
                  'wave',*[round(med(d['waves'][i]['sseMs'] for d in items),1) for i in range(5)],
                  'queue',*[round(med(d['spans'][i]['wait'] for d in items),1) for i in range(5)])
            for d in items:
                assert d['version']=='1.9.'+('195' if label=='195' else '196')
                assert d['uniqueClinicalCommits']==d['verifiedReplays']==c*5
                assert d['shutdownMatched'] and d['hourlyBackups']>0 and d['verifiedReplies']==6 and len(d['spans'])==6

def profile(out):
    tmp=Path(os.environ['RUNNER_TEMP'])
    if "'delivery','responsive'" in (root/'apply.cjs').read_text():
        raise ValueError('For the three-way experiment use commit 3ba18a6db6ed5fc652129abf8212f911d301d9e8 before integration')
    versions=[tmp/'part195/runtime',tmp/'runtime196',tmp/'responsive']
    out.mkdir()
    # The experiment is a clone, never the tested 195 or 196 base.
    shutil.copytree(versions[1],versions[2])
    apply="""const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
require('./validation196/responsive.cjs')({patch:(name,a,b)=>{
 const p=path.join(process.argv[1],name),s=fs.readFileSync(p,'utf8');assert.equal(s.split(a).length,2);
 fs.writeFileSync(p,s.replace(a,()=>b));
}});"""
    subprocess.run(['node','-e',apply,versions[2]],check=True)
    # Never log raw headers or payloads. Record only numeric timing keys.
    raw=(root.parent/'validation194/bench194.cjs').read_text()
    def swap(a,b):
        nonlocal raw
        assert raw.count(a)==1
        raw=raw.replace(a,b)
    swap("const samples=[],sseMs=[]","const spans=[],samples=[],sseMs=[]")
    swap("  return {ms:now()-start,result};",r"""  if(route===admission&&data?.action==='call'){
   const row={};
   for(const match of (res.headers['server-timing']||'').matchAll(/rf-(wait|prepare|write|changes|reduce);dur=([\d.]+)/g))row[match[1]]=Number(match[2]);
   assert(Number.isFinite(row.wait));spans.push(row);
  }
  return {ms:now()-start,result};""")
    swap("idleSseMs:round(idleMs),waves,","idleSseMs:round(idleMs),waves,spans,")
    instrumented=tmp/'observe196.cjs'
    instrumented.write_text(raw)
    order=[[0,1,2],[2,1,0],[1,2,0],[0,2,1],[2,0,1],[1,0,2]]
    with (out/'timing.jsonl').open('x') as f:
        for i in range(runs):
            for pos,(n,c) in enumerate(conditions):
                for k in order[(i+pos)%len(order)]:
                    print(i,n,c,labels[k],flush=True)
                    d=json.loads(subprocess.check_output(['node',instrumented,versions[k],str(n),str(c),'1','work'],timeout=450))
                    d.update(branch=labels[k],replicate=i,runner=hashlib.sha256(instrumented.read_bytes()).hexdigest())
                    f.write(json.dumps(d)+'\n');f.flush()
if __name__=='__main__':
    out=Path(sys.argv[1])
    if len(sys.argv)==2:profile(out)
    inspect(out)
