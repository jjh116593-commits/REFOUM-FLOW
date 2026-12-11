"""Assemble the 1.9.163 candidate from the two signed-off 1.9.162 ZIPs.
Strictly pin all changes and preserve historical installer identity checks.
"""
from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys
import importlib.util
here=Path(__file__).resolve().parent
root=here.parent
spec=importlib.util.spec_from_file_location('verified_utils',root/'validation158/prepare.py')
P=importlib.util.module_from_spec(spec);spec.loader.exec_module(P)
P.OLD,P.NEW='1.9.162','1.9.163'
P.PUBLISHED_COMMIT='6ffb698be6991c7cef2bcc733edda3b184026d69'
P.ARCHIVES={'FLOW':('Update','c3e9840f17275a502810e77baf1f63d7116761dba47d032918725eeacc0c933b'),'SIGNAL':('Install_Update','c24864a2046bac56ce4e5fe8ae300103a47bc43bdf3c5229c5a25694c8fc4a0f')}
release,dest=map(Path,sys.argv[1:3])
dest=dest.resolve();dest.mkdir(parents=True,exist_ok=True)
archives=P.pinned_inputs(release)
for role,a in archives.items():
 P.extract_fixture(a,role,dest)
 shutil.copytree(dest/(role+'_1.9.162'),dest/(role+'_1.9.163'))
old,flow,staff=[dest/n for n in ['FLOW_1.9.162','FLOW_1.9.163','SIGNAL_1.9.163']]
native=flow/'NativeHost'
files=flow/'files'
read=lambda p:json.loads(p.read_bytes())
delta=read(here/'delta.json')
baseManifest=read(old/'manifest.json');m=read(flow/'manifest.json')
previous={r['path']:r['after'] for r in m['files']}
def unpack_older(v):
 import zipfile
 for file in sorted((root/f'releases/v1.9.{v}').glob('*.zip')):
  with zipfile.ZipFile(file) as z:z.extractall(dest)
for v in [160,161]:unpack_older(v)
def original(name):
 entry=delta['flow'][name]; before=entry['before']; p=files/name
 if p.exists():assert P.digest(p)==before,name
 elif before is not None:
  # These pre-existing supplemental pages are stored at the exact runtime base commit.
  anchor='ee15a12602182643555338d4923c9cb9f2025073'
  if os.getenv('REFOUM_LOCAL_BASE_FILES'):
   p.parent.mkdir(parents=True,exist_ok=True)
   shutil.copyfile(Path(os.environ['REFOUM_LOCAL_BASE_FILES'])/name,p)
  else:
   out=subprocess.check_output(['git','show',anchor+':'+name],cwd=root)
   p.parent.mkdir(parents=True,exist_ok=True)
   p.write_bytes(out)
  assert P.digest(p)==before,(name,before,P.digest(p))
 if name not in previous:
  assert p.is_file() if before else not p.exists()
  previous[name]=before
  m['files'].append({'path':name,'before':[before],'after':before})
  for row in m['baselines']:row['hashes'][name]=before
 if name in m['prerequisites']:
  # Its exact old and new hashes are now checked as a changed file, not a fixed prerequisite.
  assert m['prerequisites'].pop(name)==before
for name in delta['flow']:original(name)
P.overlay(files,here/'flow.patch')
training=(files/'src/training-shell.html').read_text()
board=(files/'public/training-board.html').read_text()
(files/'public/training.html').write_bytes(training.replace('/*__TRAINING_DOCUMENT__*/',json.dumps(board,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')).encode())
guide=files/'public/guide.html'
b=guide.read_bytes();b,n=re.subn(rb'(<html[^>]*?)(>)',rb'\g<1> class="flow-subpage"\g<2>',b,count=1,flags=re.I);assert n==1
css=b'<link rel="stylesheet" href="/ui-polish.css">'
guide.write_bytes(b.replace(b'</head>',css+b'\n</head>',1) if b'</head>' in b else b.replace(b'</style>',b'</style>'+css,1))
for name,row in delta['flow'].items():assert P.digest(files/name)==row['after'],name
for f in delta['native']:
 p=staff/'WindowsApp'/f
 assert (P.digest(p) if p.exists() else None)==delta['native'][f]['before'],f
assert P.tree_inventory(native)==P.tree_inventory(staff)
for pkg in (native,staff):
 P.overlay(pkg/'WindowsApp',here/'native.patch')
 for name,meta in delta['native'].items():
  assert P.digest(pkg/'WindowsApp'/name)==meta['after'],name
def version_bytes(data):return data.replace(b'1.9.162',b'1.9.163').replace(b'workflow-162',b'workflow-163').replace(b'RELEASE_162_FILES',b'RELEASE_163_FILES')
for pkg in (flow,staff):
 for f in pkg.rglob('*'):
  if f.is_file() and f.suffix.lower() in P.TEXT_EXT and not f.is_relative_to(files) and f.name not in ('manifest.json','SHA256SUMS.txt','RELEASE_APPROVAL.json',*P.META) and not re.fullmatch('V1_9_[0-9]+_CONTROLLER_SHA256.txt',f.name):
   f.write_bytes(version_bytes(f.read_bytes()))
def touch(p,a,b):
 data=p.read_bytes()
 assert a.encode() in data,(p,a)
 p.write_bytes(data.replace(a.encode(),b.encode()))
initial=old/'controllers/current.cjs'
pins={f['path']:P.digest(files/f['path']) for f in m['files']}
controllers=[flow/'controllers/current.cjs',native/'WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']
for p in [flow/'inspect.cjs',*controllers]:
 touch(p,"'1.9.161','1.9.163'].includes(pkg.version)","'1.9.161','1.9.162','1.9.163'].includes(pkg.version)")
for p in controllers:
 # One-click must still authenticate the actual v162 runtime when it is used against an old server.
 source=p.read_bytes()
 line=next(l for l in initial.read_bytes().splitlines() if l.startswith(b'const RELEASE_162_FILES='))
 source,n=re.subn(rb'(const RELEASE_163_FILES=\{[^\n]+?\};)',lambda v:line+b'\nconst RELEASE_163_FILES='+json.dumps(pins,separators=(',',':')).encode()+b';',source)
 assert n==1,p
 needle=b'if(pkg.name!==\'physio-board\'||pkg.version!==\'1.9.163\')return null;'
 assert source.count(needle)==1,p
 source=source.replace(needle,b"if(pkg.name!=='physio-board'||!['1.9.162','1.9.163'].includes(pkg.version))return null;\n const releaseFiles=pkg.version==='1.9.162'?RELEASE_162_FILES:RELEASE_163_FILES;")
 source=source.replace(b'Object.entries(RELEASE_163_FILES)',b'Object.entries(releaseFiles)').replace(b"{patch:'1.9.163',sha256:RELEASE_163_FILES['public/index.html']}",b"{patch:pkg.version,sha256:releaseFiles['public/index.html']}")
 p.write_bytes(source)
P.manifest_update(m,previous,pins,P.digest(initial),P.digest(controllers[0]))
P.json_write(flow/'manifest.json',m)
old_start=P.digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')
for pkg in (native,staff):
 ps=pkg/'STAFF_FIX67_QUICK_WORK.ps1'
 touch(ps,"'1.9.163' {'V1_9_162_CONTROLLER_SHA256.txt'}","'1.9.162' {'V1_9_162_CONTROLLER_SHA256.txt'}\n  '1.9.163' {'V1_9_163_CONTROLLER_SHA256.txt'}")
 touch(ps,"'1.9.161','1.9.163'","'1.9.161','1.9.162','1.9.163'")
 touch(ps,"$allowed=if($Release -eq '1.9.161')","$allowed=if($Release -eq '1.9.162'){@('"+old_start+"')} elseif($Release -eq '1.9.161')")
 (pkg/'WindowsApp/V1_9_163_CONTROLLER_SHA256.txt').write_bytes((P.digest(pkg/'WindowsApp/server-start.cjs')+'\n').encode())
touch(flow/'VERIFY_PACKAGE.cjs','V1_9_162_CONTROLLER_SHA256','V1_9_163_CONTROLLER_SHA256')
anchor=" if(kind==='verified'&&baseline==='1.9.161-approved')"
touch(flow/'launcher-state.cjs',anchor," if(kind==='verified'&&baseline==='1.9.162-approved')return actual==='"+old_start+"';\n"+anchor)
touch(flow/'INTEGRATED_R10.ps1',"'1.9.161-approved'","'1.9.162-approved','1.9.161-approved'")
# Consistency tests for the new opt-in implementation; do not substitute expected
# operational results. Compare exact unchanged call/booking code to the v162 manifest.
test=flow/'release-v151-candidate.test.cjs'
s=test.read_text()
i=s.index("test('v161 queue");j=s.index("test('chart is required",i)
s=s[:i]+"""test('v162 call, queue and appointment modules and presets retain their exact payload hashes',()=>{const base=m.baselines.find(b=>b.id==='1.9.162-approved');for(const n of ['src/appointment-import.js','src/bed-board.css','public/call-reply.js','public/fix67/quick.js','public/fix67/dock.js'])assert.equal(sha(fs.readFileSync(path.join(source,n))),base.hashes[n],n);});
"""+s[j:]
test.write_bytes(s.encode())
commit=os.environ.get('GITHUB_SHA') or '0000000000000000000000000000000000000163'
assert re.fullmatch('[a-f0-9]{40}',commit)
for pkg in (staff,native,flow):
 for f in ('RELEASE_APPROVAL.json','VERIFICATION_REPORT_KO.md'):(pkg/f).unlink(missing_ok=True)
 filename='README_KO.md' if pkg==flow else 'README_KO.txt'
 (pkg/filename).write_bytes((f'''RE:FOUM 1.9.163 누적 업데이트

기존 테마가 기본입니다. 화면 설정에서 리퀴드 글래스 베타를 선택할 수 있습니다.
운영 설치는 같은 빌드의 Windows 승인 파일과 무결성 검사를 모두 통과한 ZIP만 가능합니다.
서버와 직원용 ZIP을 혼용하지 마세요. 원본 자료와 기존 설정은 별도로 백업하세요.
구버전 체크섬이 일치하는지 먼저 확인하고, 적용 후 실행·호출·스피커를 현장에서 점검하세요.
''').encode('utf-8-sig'))
 for gate in ['RELEASE_GATE.ps1','release-gate.cjs']:
  touch(pkg/gate,"'call-integrity','reply-reconnect'","'call-integrity','reply-reconnect','ui-layout','glass-opt-in'")
 for n in P.META:
  v=read(pkg/n);v.update(baseSourceCommit=P.PUBLISHED_COMMIT,sourceCommit=commit,sourceCommitKind='github' if os.getenv('GITHUB_ACTIONS')=='true' else 'local-candidate',productVersion=P.NEW,nativeFileVersion=P.NEW+'.0',installerBuild=m['installerBuild'],compatibilityTargets=[x['id'] for x in m['baselines']],candidate='Only install in production with the same-build Windows approval',baselineArchivesSha256={k:v[1] for k,v in P.ARCHIVES.items()},candidatePatchesSha256={n:P.digest(here/n) for n in ['flow.patch','native.patch','delta.json']},candidatePreparerSha256=P.digest(Path(__file__)))
  P.json_write(pkg/n,v)
 if pkg==flow:(pkg/'CHANGED_FILES.txt').write_bytes(('RE:FOUM 1.9.163\n'+'\n'.join(delta['flow'])+'\n').encode())
 P.inventory(pkg)
assert P.tree_inventory(native)==P.tree_inventory(staff)
subprocess.run(['node',str(flow/'VERIFY_PACKAGE.cjs')],check=True)
subprocess.run(['node','--test',str(test)],check=True)
