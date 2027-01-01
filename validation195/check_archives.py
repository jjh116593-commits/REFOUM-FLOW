"""Validate Windows test artifacts offline, including every original SHA list."""
import hashlib,json,sys,zipfile,os
from pathlib import Path
if not __debug__:raise RuntimeError('Requires assertions')
out=Path(sys.argv[1])
def sha(b): return hashlib.sha256(b).hexdigest()
def verify(data):
    rows=data['SHA256SUMS.txt'].decode('utf-8-sig').splitlines()
    pins={k:h for h,k in (line.split(None,1) for line in rows)}
    assert len(rows)==len(pins)
    actual={k:sha(b) for k,b in data.items() if k!='SHA256SUMS.txt'}
    assert actual==pins
    return len(pins)
names=['REFOUM_FLOW_v1.9.195_Update.zip','REFOUM_SIGNAL_v1.9.195_Install_Update.zip']
archives={p:(out/p).read_bytes() for p in names+['SHA256SUMS.txt']}
assert verify(archives)==2
def extract(role,name):
    prefix=role+'_1.9.195/'
    with zipfile.ZipFile(out/name) as z:
        assert z.testzip() is None
        assert all(n.startswith(prefix) and '..' not in n.split('/') and '\\' not in n for n in z.namelist())
        data={n[len(prefix):]:z.read(n) for n in z.namelist()}
        assert len(data)==len(z.infolist())==len({s.casefold() for s in data})
    count=verify(data)
    source=json.loads(data['SOURCE_INFO.json'])
    approval=json.loads(data['RELEASE_APPROVAL.json'])
    assert source['productVersion']==approval['version']=='1.9.195'
    assert source['sourceCommit']==approval['sourceCommit']==os.environ['GITHUB_SHA']
    assert approval['runUrl'].endswith('/'+os.environ['GITHUB_RUN_ID'])
    assert len(approval['builds'])>=2 and all(b['fileVersion']=='1.9.195.0' for b in approval['builds'])
    print(name,sha(archives[name]),count,'internal checks passed',source['sourceCommit'])
    return data
flow,staff=[extract(r,n) for r,n in zip(['FLOW','SIGNAL'],names)]
assert {k[11:]:v for k,v in flow.items() if k.startswith('NativeHost/')}==staff
m=json.loads(flow['manifest.json'])
outcomes={row['path']:row['after'] for row in m['files']}
assert len(outcomes)==235 and len(m['prerequisites'])==67
assert all(sha(flow['files/'+k])==h for k,h in outcomes.items())
pins={**outcomes,**m['prerequisites']}
assert ''.join(h+'  '+k+'\n' for k,h in sorted(pins.items()))==(Path(__file__).parent/'acceptance/runtime.sha256').read_text()
print('PASS 302 runtime hashes, identical NativeHost and SIGNAL')
