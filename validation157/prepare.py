from pathlib import Path
import hashlib,io,json,os,re,shutil,subprocess,sys,tarfile,tempfile,zipfile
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
for role,suffix,expected in [('FLOW','Update','6b1fc571cef21325f1c9afa272837d895246474820f5fe0bc972bb0daf450985'),('SIGNAL','Install_Update','2df4d843da4e0592e0b79fff976512c55b214f2203d1c9a92cbea71d5f91de32')]:
 z=release_dir/f'REFOUM_{role}_v1.9.156_{suffix}.zip';assert digest(z)==expected
 with zipfile.ZipFile(z) as archive:archive.extractall('.')
 shutil.copytree(role+'_1.9.156',role+'_1.9.157')
flow=Path('FLOW_1.9.157');old=Path('FLOW_1.9.156');staff=Path('SIGNAL_1.9.157')
f=flow/'files';orig=old/'files'
manifest=json.loads((flow/'manifest.json').read_bytes())
def overlay(target,delta):
 subprocess.run(['git','apply','--unsafe-paths','--whitespace=nowarn','--check',str(script/delta)],cwd=target,check=True)
 subprocess.run(['git','apply','--unsafe-paths','--whitespace=nowarn',str(script/delta)],cwd=target,check=True)
overlay(f,'web.patch')
overlay(flow/'NativeHost/WindowsApp/src','flow-native.patch')
overlay(staff/'WindowsApp/src','signal-native.patch')
for root in [flow,staff]:
 for p in root.rglob('*'):
  if p.is_file() and p.suffix.lower() in ['.js','.cjs','.html','.json','.ps1','.cmd','.cs','.md','.txt','.css'] and p.name not in ['manifest.json']:
   data=p.read_bytes();new=data.replace(b'1.9.156',b'1.9.157').replace(b'workflow-156',b'workflow-157').replace(b'RELEASE_156_FILES',b'RELEASE_157_FILES')
   new=new.replace(b"'1.9.155','1.9.157'",b"'1.9.155','1.9.156','1.9.157'")
   if new!=data:p.write_bytes(new)
# Rebuild inline scripts and training HTML with the same pinned complete source used by CI.
with tempfile.TemporaryDirectory(prefix='refoum157-build-') as tmp:
 build=Path(tmp)/'runtime'
 build.mkdir()
 # Only source needed for npm-free HTML synthesis, without extracting historical ZIPs.
 blob=subprocess.check_output(['git','archive','ee15a12602182643555338d4923c9cb9f2025073','src','scripts','public','server','build-assets'],cwd=script.parent)
 with tarfile.open(fileobj=io.BytesIO(blob)) as archive:
  archive.extractall(build,filter='data')
 shutil.copytree(f,build,dirs_exist_ok=True)
 subprocess.run([sys.executable,'scripts/materialize-build-assets.py'],cwd=build,check=True)
 # Build script asserts the complete visual/source inventory before writing.
 subprocess.run(['node','scripts/build.cjs'],cwd=build,check=True)
 for path in ['index.html','training-board.html','training.html']:
  shutil.copyfile(build/'public'/path,f/'public'/path)
current={r['path']:digest(f/r['path']) for r in manifest['files']}
prior={r['path']:r['after'] for r in manifest['files']}
oldcontrol=digest(old/'controllers/current.cjs')
for p in [flow/'controllers/current.cjs',flow/'NativeHost/WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']:
 data=p.read_bytes();data,n=re.subn(rb'const RELEASE_157_FILES=\{[^\n]+?\};',b'const RELEASE_157_FILES='+json.dumps(current,separators=(',',':')).encode()+b';',data);assert n==1;p.write_bytes(data)
newcontrol=digest(flow/'controllers/current.cjs')
for k in ['version','installerRevision','design_revision','installerBuild','nativeVersion']:manifest[k]=manifest[k].replace('1.9.156','1.9.157')
manifest['baselines'].insert(0,dict(id='1.9.156-approved',hashes=prior))
for r in manifest['files']:
 if r['after'] not in r['before']:r['before'].append(r['after'])
 r['after']=current[r['path']]
for r in list(manifest['controllers'].values())+manifest['controllerVariants']:
 r.update(after=newcontrol,afterRelease='1.9.157')
for receipt in ['cumulative-verified-fix66-r5.json','fix67-staff-r10.json']:
 r=dict(file='controllers/current.cjs',after=newcontrol,receipt=receipt,release='1.9.156',afterRelease='1.9.157')
 manifest['controllers'][oldcontrol]=r
 manifest['controllerVariants'].append(dict(before=oldcontrol,**r))
write(flow/'manifest.json',manifest)
for root in [staff,flow/'NativeHost']:
 native=digest(root/'WindowsApp/server-start.cjs')
 (root/'WindowsApp/V1_9_157_CONTROLLER_SHA256.txt').write_bytes((native+'\n').encode())
 ps=root/'STAFF_FIX67_QUICK_WORK.ps1'
 replace(ps,"'1.9.157' {'V1_9_156_CONTROLLER_SHA256.txt'}","'1.9.156' {'V1_9_156_CONTROLLER_SHA256.txt'}\n  '1.9.157' {'V1_9_157_CONTROLLER_SHA256.txt'}")
 replace(ps,"$allowed=if($Release -eq '1.9.155')","$allowed=if($Release -eq '1.9.156'){@('"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"')} elseif($Release -eq '1.9.155')")
replace(flow/'VERIFY_PACKAGE.cjs','V1_9_156_CONTROLLER_SHA256','V1_9_157_CONTROLLER_SHA256')
line=" if(kind==='verified'&&baseline==='1.9.155-approved')"
replace(flow/'launcher-state.cjs',line," if(kind==='verified'&&baseline==='1.9.156-approved')return actual==='"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"';\n"+line)
replace(flow/'INTEGRATED_R10.ps1',"'1.9.143-startup-integrity-repair','1.9.144-approved'","'1.9.143-startup-integrity-repair','1.9.144-approved','1.9.156-approved'")
for root in [staff,flow/'NativeHost',flow]:
 for stale in ['VERIFICATION_REPORT_KO.md']:
  (root/stale).unlink(missing_ok=True)
 readme=root/('README_KO.md' if root==flow else 'README_KO.txt')
 intro='RE:FOUM 1.9.157 · 양방향 호출 안정화 · 하단 수신 안내 · 직원 도구 여백\n\n'
 steps=('서버 PC에서 압축을 별도 폴더에 풀고 01_CHECK.cmd → 02_APPLY.cmd → 03_VERIFY.cmd 순서로 실행하세요. 복구는 04_ROLLBACK.cmd입니다.' if root==flow else '서버 업데이트 후 기존 직원 PC에서 앱을 트레이까지 종료하고 UPDATE_STAFF_FIX67.cmd를 실행하세요. 신규 설치는 INSTALL_STAFF_FIX67.cmd, 복구는 ROLLBACK_STAFF_FIX67.cmd입니다.')
 readme.write_bytes((intro+steps+'\n\n양방향 호출은 요청이 저장됐는지 먼저 확인합니다. 성공 문구는 보조 텍스트로 표시됩니다. 기존 간편업무·직원 채팅에는 안쪽 여백을 두고, 기기 바로가기는 한 줄로 유지합니다.\n').encode('utf-8-sig'))
for root in [staff,flow/'NativeHost',flow]:
 for name in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:
  p=root/name;meta=json.loads(p.read_bytes());meta.update(baseSourceCommit=meta['sourceCommit'],sourceCommit=os.environ['GITHUB_SHA']);write(p,meta)
 (root/'RELEASE_APPROVAL.json').unlink()
 inventory(root)
