"""Build a new 195 pair on top of the immutable 194 stage. 193 is the last published baseline."""
from pathlib import Path
import hashlib, json, os, re, shutil, subprocess, sys, importlib.util
here=Path(__file__).resolve().parent
root=here.parent
accept=here/'acceptance'
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec)
spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.193','1.9.195'
P.ARCHIVES={k:(suffix,json.loads((root/'validation194/archives.json').read_bytes())['193'][f'REFOUM_{k}_v1.9.193_{suffix}.zip']) for k,suffix in [('FLOW','Update'),('SIGNAL','Install_Update')]}
if not __debug__:raise RuntimeError('Package checks require assertions')
def verify_tree(folder):
    rows=(folder/'SHA256SUMS.txt').read_text(encoding='utf-8-sig').splitlines()
    expected={x[66:]:x[:64] for x in rows}
    actual=P.tree_inventory(folder)
    del actual['SHA256SUMS.txt']
    assert len(rows)==len(expected) and expected==actual,folder
def stamp(data):
    for old,new in [('1.9.194','1.9.195'),('workflow-194','workflow-195'),('RELEASE_194_FILES','RELEASE_195_FILES'),('V1_9_194_CONTROLLER_SHA256','V1_9_195_CONTROLLER_SHA256'),('서버 설치기 194','서버 설치기 195'),('reviewed v194','reviewed v195')]:
        data=data.replace(old.encode(),new.encode())
    return data
def assemble(dest):
    base=dest/'FLOW_1.9.194'
    old=dest/'SIGNAL_1.9.194'
    for d in base,old,base/'NativeHost':verify_tree(d)
    assert P.tree_inventory(base/'NativeHost')==P.tree_inventory(old)
    flow=dest/'FLOW_1.9.195'
    staff=dest/'SIGNAL_1.9.195'
    native=flow/'NativeHost'
    files=flow/'files'
    shutil.copytree(base,flow)
    shutil.copytree(old,staff)
    m=json.loads((base/'manifest.json').read_bytes())
    assert m['version']=='1.9.194' and len(m['files'])==235 and len(m['prerequisites'])==67
    assert [b['id'] for b in m['baselines']]==[f'1.9.{i}-approved' for i in range(193,183,-1)]
    before={r['path']:r['after'] for r in m['files']}
    changes=json.loads((accept/'delta.json').read_bytes())
    for name,pin in before.items():assert P.digest(files/name)==pin,name
    for name,pair in changes.items():assert before[name]==pair['before'],name
    for script in [here/'patch.cjs',here/'ui/apply.cjs',accept/'complete.cjs']:
        subprocess.run(['node',str(script),str(files)],check=True)
    pins={k:P.digest(files/k) for k in before}
    assert {k:{'before':before[k],'after':v} for k,v in pins.items() if before[k]!=v}==changes
    expected={**pins,**m['prerequisites']}
    assert ''.join(h+'  '+k+'\n' for k,h in sorted(expected.items()))==(accept/'runtime.sha256').read_text()
    for package in flow,staff:
        for f in package.rglob('*'):
            if not f.is_file() or f.is_relative_to(files) or f.name in ('manifest.json','SHA256SUMS.txt','RELEASE_APPROVAL.json',*P.META):continue
            if f.suffix.lower() in P.TEXT_EXT and not re.fullmatch(r'V1_9_\d+_CONTROLLER_SHA256.txt',f.name):
                data=f.read_bytes()
                if data!=stamp(data):f.write_bytes(stamp(data))
    # Exact published baselines remain unchanged. Never accept a partial 194 installation.
    for p in (flow/'controllers/current.cjs',native/'WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs'):
        data=p.read_bytes()
        match=re.findall(rb'const RELEASE_195_FILES=(\{[^\n]+?\});',data)
        assert len(match)==1 and json.loads(match[0])==before
        p.write_bytes(data.replace(match[0],json.dumps(pins,separators=(',',':')).encode(),1))
    for folder in (native,staff):
        win=folder/'WindowsApp'
        (win/'V1_9_195_CONTROLLER_SHA256.txt').write_bytes((P.digest(win/'server-start.cjs')+'\n').encode())
    for k in ('version','design_revision','installerRevision','installerBuild','nativeVersion'):
        m[k]=m[k].replace('1.9.194','1.9.195')
    for item in m['files']:item['after']=pins[item['path']]
    for item in [*m['controllers'].values(),*m['controllerVariants']]:
        item.update(afterRelease='1.9.195',after=P.digest(flow/'controllers/current.cjs'))
    P.json_write(flow/'manifest.json',m)
    inputs=[here/'prepare.py',here/'patch.cjs',*sorted((here/'ui').glob('*.*')),*sorted(accept.glob('*.*'))]
    commit,_=P.candidate_identity(inputs)
    for package in staff,native,flow:
        for n in ['RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md']:(package/n).unlink(missing_ok=True)
        for n in P.META:
            meta=json.loads((package/n).read_bytes())
            for k in ('supersedesCandidate','candidateFingerprint'):meta.pop(k,None)
            meta.update(sourceCommit=commit,productVersion='1.9.195',nativeFileVersion='1.9.195.0',
                sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',
                installerBuild=m['installerBuild'],candidatePreparerSha256=P.digest(here/'prepare.py'),
                candidatePatchesSha256={p.relative_to(here).as_posix():P.digest(p) for p in inputs},
                baseUI='e9c4413815873aebca74efcae0fb705d2fac925a',runtimeInventory=P.digest(accept/'runtime.sha256'))
            P.json_write(package/n,meta)
        note=package/('README_KO.md' if package==flow else 'README_KO.txt')
        text=note.read_text(encoding='utf-8-sig')
        note.write_bytes((text.replace('1.9.184~1.9.193에서','검증 후보입니다. 병원 설치와 운영 업데이트에는 별도 승인이 필요합니다.\n연결 종료와 만료 기록 정리, 백업 처리, 하단 호출바와 연습 화면, 창 크기 및 입실 호출 수신 진단을 개선했습니다.\n1.9.184~1.9.193에서')).encode('utf-8-sig'))
        if package==flow:
            delta=set(changes)|set(json.loads((root/'validation194/delta.json').read_bytes())['flow'])
            (flow/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.195\n'+'\n'.join(sorted(delta))+'\n').encode())
        P.inventory(package)
        verify_tree(package)
    assert P.tree_inventory(native)==P.tree_inventory(staff)
    subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
    subprocess.run(['node','--test',str(flow/'release-v151-candidate.test.cjs')],check=True)
if __name__=='__main__':
    release,dest=map(Path,sys.argv[1:])
    subprocess.run([sys.executable,str(root/'validation194/prepare.py'),str(release),str(dest)],check=True)
    assemble(dest.resolve())
