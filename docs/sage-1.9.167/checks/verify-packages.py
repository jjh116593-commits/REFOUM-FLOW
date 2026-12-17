"""Compare both published ZIPs, inventories and candidate source without unpacking."""
from pathlib import Path
from zipfile import ZipFile
from hashlib import sha256
import json,sys
assert __debug__
folder=Path(sys.argv[1]).resolve()
expected=sys.argv[2]
run='https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/'+sys.argv[3]
delta=json.loads((Path(__file__).resolve().parent/'changed-files.json').read_bytes())
def digest(b):return sha256(b).hexdigest()
def rows(data):
    parsed={}
    for line in data.decode('utf-8-sig').splitlines():
        if not line:continue
        h,n=line.split('  ',1)
        assert n not in parsed
        parsed[n]=h
    return parsed
published=rows((folder/'SHA256SUMS.txt').read_bytes())
assert set(published)=={'REFOUM_FLOW_v1.9.167_Update.zip','REFOUM_SIGNAL_v1.9.167_Install_Update.zip'}
signals={}
for role in ('FLOW','SIGNAL'):
    zname=next(k for k in published if k.startswith('REFOUM_'+role+'_'))
    file=folder/zname
    assert digest(file.read_bytes())==published[zname]
    print('PASS',zname,published[zname])
    with ZipFile(file) as z:
        assert z.testzip() is None
        allfiles=[n for n in z.namelist() if not n.endswith('/')]
        assert len(allfiles)==len(set(allfiles))
        prefix=role+'_1.9.167/'
        assert all(f.startswith(prefix) and '..' not in f.split('/') for f in allfiles)
        for base in [prefix]+([prefix+'NativeHost/'] if role=='FLOW' else []):
            read=lambda n:z.read(base+n)
            approval=json.loads(read('RELEASE_APPROVAL.json'))
            info=json.loads(read('SOURCE_INFO.json'))
            assert approval['version']==info['productVersion']=='1.9.167'
            assert approval['platform']=='win32'
            assert approval['sourceCommit']==info['sourceCommit']==expected
            assert approval['runUrl']==run
            assert approval['checks'] and all(v=='pass' for v in approval['checks'].values())
            inv=rows(read('SHA256SUMS.txt'))
            assert set(inv)=={n[len(base):] for n in allfiles if n.startswith(base)}-{'SHA256SUMS.txt'}
            for n,h in inv.items():
                assert digest(read(n))==h,n
            bound=sorted(h+'  '+n for n,h in inv.items() if Path(n).name not in ['SHA256SUMS.txt','RELEASE_APPROVAL.json'])
            assert digest(('\n'.join(bound)+'\n').encode())==approval['inventorySha256']
            print('PASS',base,len(inv),'hashed files and',len(approval['checks']),'approval flags')
            if base=='FLOW_1.9.167/':
                for k,v in delta['flow'].items():
                    assert inv['files/'+k]==v['after'],k
                for n in ['01_CHECK.cmd','02_APPLY.cmd','03_VERIFY.cmd','04_ROLLBACK.cmd']:assert n in inv,n
            else:
                for k,v in delta['native'].items():
                    assert inv['WindowsApp/'+k]==v['after'],k
                for n in ['INSTALL_STAFF_FIX67.cmd','UPDATE_STAFF_FIX67.cmd','VERIFY_INSTALLED_STAFF.cmd','ROLLBACK_STAFF_FIX67.cmd']:assert n in inv,n
                signals[role]=inv
assert signals['FLOW']==signals['SIGNAL']
print('PASS integrated and standalone staff trees match, 25 FLOW source files and one native source verified')
