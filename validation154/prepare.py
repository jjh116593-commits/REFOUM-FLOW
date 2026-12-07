from pathlib import Path
import hashlib,json,os,re,shutil,subprocess,sys,zipfile
script=Path(__file__).resolve().parent
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,obj):p.write_bytes((json.dumps(obj,ensure_ascii=False,indent=2)+'\n').encode())
def replace(p,a,b):
 data=p.read_bytes();p.write_bytes(data.replace(a.encode(),b.encode()))
def inventory(folder):
 rows=[digest(p)+'  '+p.relative_to(folder).as_posix() for p in sorted(folder.rglob('*')) if p.is_file() and p!=folder/'SHA256SUMS.txt']
 (folder/'SHA256SUMS.txt').write_bytes(('\n'.join(rows)+'\n').encode())
release_dir=Path(sys.argv[1]).resolve()
dest=Path(sys.argv[2]).resolve()
dest.mkdir(exist_ok=True,parents=True);os.chdir(dest)
for role,suffix,expected in [('FLOW','Update','84fb6f982999b67f6168c1950fadd68549f3f4a91817a197b27de5db8d4bbd60'),('SIGNAL','Install_Update','14899212977a5c395ac369e76c0cc7084ac652f2e0945af5a19dcbd1e28cb19c')]:
 z=release_dir/f'REFOUM_{role}_v1.9.153_{suffix}.zip';assert digest(z)==expected
 with zipfile.ZipFile(z) as archive:archive.extractall('.')
 shutil.copytree(role+'_1.9.153',role+'_1.9.154')
subprocess.run([sys.executable,script/'hotfix.py'],check=True)
flow=Path('FLOW_1.9.154');old=Path('FLOW_1.9.153');staff=Path('SIGNAL_1.9.154')
f=flow/'files';orig=old/'files'
manifest=json.loads((flow/'manifest.json').read_bytes())
for root in [flow,staff]:
 for p in root.rglob('*'):
  if p.is_file() and p.suffix.lower() in ['.js','.cjs','.html','.json','.ps1','.cmd','.cs','.md','.txt','.css'] and p.name not in ['manifest.json']:
   data=p.read_bytes();new=data.replace(b'1.9.153',b'1.9.154').replace(b'workflow-153',b'workflow-154').replace(b'RELEASE_153_FILES',b'RELEASE_154_FILES')
   new=new.replace(b"'1.9.152','1.9.154'",b"'1.9.152','1.9.153','1.9.154'")
   if new!=data:p.write_bytes(new)
current={r['path']:digest(f/r['path']) for r in manifest['files']}
prior={r['path']:r['after'] for r in manifest['files']}
oldcontrol=digest(old/'controllers/current.cjs')
for p in [flow/'controllers/current.cjs',flow/'NativeHost/WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']:
 data=p.read_bytes();data,n=re.subn(rb'const RELEASE_154_FILES=\{[^\n]+?\};',b'const RELEASE_154_FILES='+json.dumps(current,separators=(',',':')).encode()+b';',data);assert n==1;p.write_bytes(data)
newcontrol=digest(flow/'controllers/current.cjs')
for k in ['version','installerRevision','design_revision','installerBuild','nativeVersion']:manifest[k]=manifest[k].replace('1.9.153','1.9.154')
manifest['baselines'].insert(0,dict(id='1.9.153-approved',hashes=prior))
for r in manifest['files']:
 if r['after'] not in r['before']:r['before'].append(r['after'])
 r['after']=current[r['path']]
for r in list(manifest['controllers'].values())+manifest['controllerVariants']:
 r.update(after=newcontrol,afterRelease='1.9.154')
for receipt in ['cumulative-verified-fix66-r5.json','fix67-staff-r10.json']:
 r=dict(file='controllers/current.cjs',after=newcontrol,receipt=receipt,release='1.9.153',afterRelease='1.9.154')
 manifest['controllers'][oldcontrol]=r
 manifest['controllerVariants'].append(dict(before=oldcontrol,**r))
write(flow/'manifest.json',manifest)
for root in [staff,flow/'NativeHost']:
 native=digest(root/'WindowsApp/server-start.cjs')
 (root/'WindowsApp/V1_9_154_CONTROLLER_SHA256.txt').write_bytes((native+'\n').encode())
 ps=root/'STAFF_FIX67_QUICK_WORK.ps1'
 replace(ps,"'1.9.154' {'V1_9_153_CONTROLLER_SHA256.txt'}","'1.9.153' {'V1_9_153_CONTROLLER_SHA256.txt'}\n  '1.9.154' {'V1_9_154_CONTROLLER_SHA256.txt'}")
 replace(ps,"$allowed=if($Release -eq '1.9.152')","$allowed=if($Release -eq '1.9.153'){@('"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"')} elseif($Release -eq '1.9.152')")
replace(flow/'VERIFY_PACKAGE.cjs','V1_9_153_CONTROLLER_SHA256','V1_9_154_CONTROLLER_SHA256')
replace(flow/'launcher-state.cjs',"if(kind==='verified'&&['1.9.144", "if(kind==='verified'&&baseline==='1.9.153-approved')return actual==='"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"';\n if(kind==='verified'&&['1.9.144")
replace(flow/'INTEGRATED_R10.ps1',"'1.9.143-startup-integrity-repair','1.9.144-approved'","'1.9.143-startup-integrity-repair','1.9.144-approved','1.9.153-approved'")
for root in [staff,flow/'NativeHost',flow]:
 for stale in ['VERIFICATION_REPORT_KO.md']:
  (root/stale).unlink(missing_ok=True)
 readme=root/('README_KO.md' if root==flow else 'README_KO.txt')
 intro='RE:FOUM 1.9.154 · 호출 수신 및 간편업무 호출 취소 긴급패치\n\n'
 steps=('서버 PC에서 압축을 별도 폴더에 풀고 01_CHECK.cmd → 02_APPLY.cmd → 03_VERIFY.cmd 순서로 실행하세요. 복구는 04_ROLLBACK.cmd입니다.' if root==flow else '서버 업데이트 후 기존 직원 PC에서 앱을 트레이까지 종료하고 UPDATE_STAFF_FIX67.cmd를 실행하세요. 신규 설치는 INSTALL_STAFF_FIX67.cmd, 복구는 ROLLBACK_STAFF_FIX67.cmd입니다.')
 readme.write_bytes((intro+steps+'\n\n간편업무의 대기 환자를 우클릭해 대기 등록 취소를 선택하세요. 호출 팝업은 처음 표시할 때 환자 이름을 함께 보여줍니다.\n').encode('utf-8-sig'))
for root in [staff,flow/'NativeHost',flow]:
 for name in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:
  p=root/name;meta=json.loads(p.read_bytes());meta.update(baseSourceCommit=meta['sourceCommit'],sourceCommit=os.environ['GITHUB_SHA']);write(p,meta)
 (root/'RELEASE_APPROVAL.json').unlink()
 inventory(root)
