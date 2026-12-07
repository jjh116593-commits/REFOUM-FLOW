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
for role,suffix,expected in [('FLOW','Update','acb0bfe6e2e0aadfe863edef7da86032fba0664344e4a8150b7b5c4a42d20936'),('SIGNAL','Install_Update','1ba94f6b939368de7738978aa264d1a4991ce5682e3e8976e85d1a3d605406a5')]:
 z=release_dir/f'REFOUM_{role}_v1.9.151_{suffix}.zip';assert digest(z)==expected
 with zipfile.ZipFile(z) as archive:archive.extractall('.')
 shutil.copytree(role+'_1.9.151',role+'_1.9.152')
subprocess.run([sys.executable,script/'ui.py'],check=True)
flow=Path('FLOW_1.9.152');old=Path('FLOW_1.9.151');staff=Path('SIGNAL_1.9.152')
f=flow/'files';orig=old/'files'
# Reproduce the assembled HTML using the pinned build's identical unchanged modules.
html=(orig/'public/index.html').read_text()
for name in ['work-nav.js','staff-tools.js','ui-v142.css']:
 before=(orig/'src'/name).read_text();assert html.count(before)==1,name
 html=html.replace(before,(f/'src'/name).read_text())
a=(orig/'src/template.html').read_text().splitlines();b=(f/'src/template.html').read_text().splitlines();assert len(a)==len(b)
for left,right in zip(a,b):
 if left!=right:
  assert html.count(left)==1
  html=html.replace(left,right)
(f/'public/index.html').write_bytes(html.encode())
training=html.replace('<meta name="pt-server-mode" content="standalone">','<meta name="pt-server-mode" content="standalone"><meta name="pt-training" content="isolated">')
(f/'public/training-board.html').write_bytes(training.encode())
(f/'public/training.html').write_bytes((f/'src/training-shell.html').read_text().replace('/*__TRAINING_DOCUMENT__*/',json.dumps(training,ensure_ascii=False).replace('<','\\u003c')).encode())
manifest=json.loads((flow/'manifest.json').read_bytes())
for root in [flow,staff]:
 for p in root.rglob('*'):
  if p.is_file() and p.suffix.lower() in ['.js','.cjs','.html','.json','.ps1','.cmd','.cs','.md','.txt','.css'] and p.name not in ['manifest.json']:
   data=p.read_bytes();new=data.replace(b'1.9.151',b'1.9.152').replace(b'workflow-151',b'workflow-152').replace(b'RELEASE_151_FILES',b'RELEASE_152_FILES')
   new=new.replace(b"'1.9.150','1.9.152'",b"'1.9.150','1.9.151','1.9.152'")
   if new!=data:p.write_bytes(new)
current={r['path']:digest(f/r['path']) for r in manifest['files']}
prior={r['path']:r['after'] for r in manifest['files']}
oldcontrol=digest(old/'controllers/current.cjs')
for p in [flow/'controllers/current.cjs',flow/'NativeHost/WindowsApp/server-start.cjs',staff/'WindowsApp/server-start.cjs']:
 data=p.read_bytes();data,n=re.subn(rb'const RELEASE_152_FILES=\{[^\n]+?\};',b'const RELEASE_152_FILES='+json.dumps(current,separators=(',',':')).encode()+b';',data);assert n==1;p.write_bytes(data)
newcontrol=digest(flow/'controllers/current.cjs')
for k in ['version','installerRevision','design_revision','installerBuild','nativeVersion']:manifest[k]=manifest[k].replace('1.9.151','1.9.152')
manifest['baselines'].insert(0,dict(id='1.9.151-approved',hashes=prior))
for r in manifest['files']:
 if r['after'] not in r['before']:r['before'].append(r['after'])
 r['after']=current[r['path']]
for r in list(manifest['controllers'].values())+manifest['controllerVariants']:
 r.update(after=newcontrol,afterRelease='1.9.152')
for receipt in ['cumulative-verified-fix66-r5.json','fix67-staff-r10.json']:
 r=dict(file='controllers/current.cjs',after=newcontrol,receipt=receipt,release='1.9.151',afterRelease='1.9.152')
 manifest['controllers'][oldcontrol]=r
 manifest['controllerVariants'].append(dict(before=oldcontrol,**r))
write(flow/'manifest.json',manifest)
for root in [staff,flow/'NativeHost']:
 native=digest(root/'WindowsApp/server-start.cjs')
 (root/'WindowsApp/V1_9_152_CONTROLLER_SHA256.txt').write_bytes((native+'\n').encode())
 ps=root/'STAFF_FIX67_QUICK_WORK.ps1'
 replace(ps,"'1.9.152' {'V1_9_151_CONTROLLER_SHA256.txt'}","'1.9.151' {'V1_9_151_CONTROLLER_SHA256.txt'}\n  '1.9.152' {'V1_9_152_CONTROLLER_SHA256.txt'}")
 replace(ps,"$allowed=if($Release -eq '1.9.141')","$allowed=if($Release -eq '1.9.151'){@('"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"')} elseif($Release -eq '1.9.141')")
replace(flow/'VERIFY_PACKAGE.cjs','V1_9_151_CONTROLLER_SHA256','V1_9_152_CONTROLLER_SHA256')
replace(flow/'launcher-state.cjs',"if(kind==='verified'&&['1.9.144", "if(kind==='verified'&&baseline==='1.9.151-approved')return actual==='"+digest(old/'NativeHost/WindowsApp/StaffRuntime/START_ALL.ps1')+"';\n if(kind==='verified'&&['1.9.144")
replace(flow/'INTEGRATED_R10.ps1',"'1.9.143-startup-integrity-repair','1.9.144-approved'","'1.9.143-startup-integrity-repair','1.9.144-approved','1.9.151-approved'")
for root in [staff,flow/'NativeHost',flow]:
 for stale in ['VERIFICATION_REPORT_KO.md']:
  (root/stale).unlink(missing_ok=True)
 readme=root/('README_KO.md' if root==flow else 'README_KO.txt')
 intro='RE:FOUM 1.9.152 · 뉴모피즘/iOS 업무 화면 업데이트\n\n'
 steps=('서버 PC에서 압축을 별도 폴더에 풀고 01_CHECK.cmd → 02_APPLY.cmd → 03_VERIFY.cmd 순서로 실행하세요. 복구는 04_ROLLBACK.cmd입니다.' if root==flow else '서버 업데이트 후 기존 직원 PC에서 앱을 트레이까지 종료하고 UPDATE_STAFF_FIX67.cmd를 실행하세요. 신규 설치는 INSTALL_STAFF_FIX67.cmd, 복구는 ROLLBACK_STAFF_FIX67.cmd입니다.')
 readme.write_bytes((intro+steps+'\n\n직원 채팅·간편업무는 좌측 한 줄에서 선택하고 표시 방식을 지정합니다. 상단 화살표로 업무 영역을 접거나 펼칩니다. 오늘 뭐 먹지? 탭은 점심 기능이 활성화된 서버에서 표시됩니다.\n').encode('utf-8-sig'))
for root in [staff,flow/'NativeHost',flow]:
 for name in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:
  p=root/name;meta=json.loads(p.read_bytes());meta.update(baseSourceCommit=meta['sourceCommit'],sourceCommit=os.environ['GITHUB_SHA']);write(p,meta)
 (root/'RELEASE_APPROVAL.json').unlink()
 inventory(root)
