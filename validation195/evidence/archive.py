"""Store only anonymous trial metrics. Reassemble byte-identical journals and audit offline."""
import csv
import hashlib
import json
import shutil
import sys
import tempfile
from pathlib import Path
import verify

if not __debug__:
    raise RuntimeError("Checks require assertions")

def compact(row):
    return json.dumps(row,separators=(',',':'),ensure_ascii=False)

# Keep fixed values once per trial. Preserve key order for exact journal reconstruction.
constant = set("mode run version targetSeconds intervalSeconds plannedCycles staffSessions initialPriorVisits deltaSHA256 uiBase runnerSHA256 runtimeSHA256 inventorySHA256 startedAt earliestEndAt".split())
fields = set("status completedCycles clinicalWrites clinicalConfirmations replaysVerified callsDelivered deviceReceipts deskReplies returns expectedRevision maxCallSseMs maxClinicalHttpMs maxCycleMs maxScheduleLagMs errors at progressSeconds serverRSSKiB reconnects verifiedHourlyBackups verifiedShutdownBackup verifiedRequestSet".split())
metrics = set("sessions streams reconnects heapMiB rssMiB confirmations callChecks uptimeSeconds backupBusy".split())

def store_log(log,dst):
    events=verify.rows(log)
    keys=list(dict.fromkeys(k for e in events for k in e))
    assert set(keys)<=constant|fields|{'live'}
    columns=[]
    for k in keys:
        if k=='live':
            live=list(dict.fromkeys(m for e in events for m in e.get('live',{})))
            assert set(live)<=metrics
            columns.extend('live.'+m for m in live)
        elif k not in constant:columns.append(k)
    meta={'order':keys,'constant':{k:events[-1][k] for k in keys if k in constant},
          'fromStart':list(k for k in events[0] if k in constant)}
    (dst/'trial.json').write_text(json.dumps(meta,indent=2)+'\n')
    with (dst/'journal.csv').open('w',newline='') as f:
        w=csv.writer(f,lineterminator='\n')
        w.writerow(columns)
        for e in events:
            row={k:v for k,v in e.items() if k not in constant and k!='live'}
            row.update({'live.'+k:v for k,v in e.get('live',{}).items()})
            w.writerow([compact(row[k]) if k in row and not isinstance(row[k],str) else row.get(k,'') for k in columns])
    assert load_log(dst)==log.read_bytes()

def load_log(src):
    meta=verify.read(src/'trial.json')
    result=[]
    with (src/'journal.csv').open(newline='') as f:
        for index,line in enumerate(csv.DictReader(f)):
            row={k:v for k,v in meta['constant'].items() if index or k in meta['fromStart']}
            for k,v in line.items():
                if not v:continue
                if k.startswith('live.'):row.setdefault('live',{})[k[5:]]=json.loads(v)
                else:row[k]=v if k in ('at','status') else json.loads(v)
            result.append(compact({k:row[k] for k in meta['order'] if k in row})+'\n')
    return ''.join(result).encode()

def results(root):
    return {'soak':verify.soak(root),'comparison':verify.compare(root),'replay':[verify.replay(root,p) for p in (False,True)]}

def export(root,dst):
    result=results(root)
    audit=verify.read(root/'audit/result.json')
    assert audit.pop('verdict')=='passed'
    marks=audit.pop('checkpoints')
    assert audit==result['soak']
    dst.mkdir()
    (dst/'report.json').write_text(json.dumps(result,indent=2)+'\n')
    (dst/'checkpoints.json').write_text(json.dumps(marks,indent=2)+'\n')
    store_log(next((root/'proof').glob('soak-*/heartbeats.jsonl')),dst)
    shutil.copyfile(root/'audit/memory.svg',dst/'memory.svg')
    for name in ['comparison/comparison.csv','replay/today-run-*.json','replay/previous-run-*.json']:
        f,=root.glob(name)
        shutil.copyfile(f,dst/f.name)
    samples=(root/'comparison/samples.jsonl').read_bytes().splitlines(keepends=True)
    for i in range(4):
        (dst/('samples-%d.jsonl'%(i+1))).write_bytes(b''.join(samples[i*38:(i+1)*38]))
    check(dst)

def check(src):
    data=load_log(src)
    lines=[json.loads(x) for x in data.splitlines()]
    name=lines[-1]['run']
    assert name.startswith('soak-') and all(c.isalnum() or c=='-' for c in name)
    marks=verify.read(src/'checkpoints.json')
    assert len(marks)==48
    with tempfile.TemporaryDirectory() as temp:
        root=Path(temp)
        folder=root/'proof'/name
        folder.mkdir(parents=True)
        (folder/'status.json').write_text(json.dumps(lines[-1]))
        (folder/'heartbeats.jsonl').write_bytes(data)
        for i in range(48):
            e,=[line for line in lines if line['status']=='running' and line['progressSeconds']//600==i and
                 hashlib.sha256(json.dumps(line,indent=2).encode()).hexdigest()==marks[f'{i:02}.json']]
        (root/'comparison').mkdir()
        (root/'comparison/samples.jsonl').write_bytes(b''.join((src/f'samples-{i}.jsonl').read_bytes() for i in range(1,5)))
        shutil.copyfile(src/'comparison.csv',root/'comparison/comparison.csv')
        (root/'replay').mkdir()
        for f in src.glob('*-run-*.json'):shutil.copyfile(f,root/'replay'/f.name)
        assert results(root)==verify.read(src/'report.json')
        print("PASS",name,"| 484 journal records | 48 checkpoints | 152 paired samples | 2 restart trials")

if __name__=='__main__':
    if sys.argv[1]=='export':export(Path(sys.argv[2]),Path(sys.argv[3]))
    elif sys.argv[1]=='check':check(Path(sys.argv[2]))
    else:raise ValueError("Choose check or export")
