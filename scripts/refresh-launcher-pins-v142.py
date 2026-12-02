"""Refresh only the release being built; retain historical controller identities."""
from pathlib import Path
import json,hashlib,re
root=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
p=root/'updates/v1.9.142/manifest.json';m=json.loads(p.read_text())
assert json.loads((root/'package.json').read_text())['version']=='1.9.142'
for f in m['files']:f['after']=sha(root/f['path'])
inventory={f['path']:f['after'] for f in m['files']}
block='''// BEGIN GENERATED V142 LAUNCH PINS
const RELEASE_142_FILES=INVENTORY;
function assertRelease142(root){
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 if(pkg.name!=='physio-board'||pkg.version!=='1.9.142')return null;
 for(const [name,expected] of Object.entries(RELEASE_142_FILES)){
  const file=path.join(root,name),stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat&&/^tests\\/[^/]+\\.test\\.cjs$/.test(name))continue;
  if(!stat||!stat.isFile()||stat.isSymbolicLink()||digest(fs.readFileSync(file))!==expected)throw Error('v1.9.142 source integrity mismatch: '+name);
 }
 return {patch:'1.9.142',sha256:RELEASE_142_FILES['public/index.html']};
}
// END GENERATED V142 LAUNCH PINS
'''.replace('INVENTORY',json.dumps(inventory,sort_keys=True,separators=(',',':')))
for name in ['updates/v1.9.142/controllers/current.cjs','windows/signal/WindowsApp/server-start.cjs']:
 f=root/name;s=f.read_text();s=re.sub(r'// BEGIN GENERATED V142 LAUNCH PINS\n.*?// END GENERATED V142 LAUNCH PINS\n','',s,flags=re.S)
 s=s.replace('function assertQuickWork(root){\n const release142=assertRelease142(root);if(release142)return release142;','function assertQuickWork(root){')
 s=s.replace('function assertQuickWork(root){',block+'function assertQuickWork(root){\n const release142=assertRelease142(root);if(release142)return release142;',1);f.write_text(s)
for entry in list(m['controllers'].values())+m.get('controllerVariants',[]):entry['after']=sha(root/'updates/v1.9.142/controllers/current.cjs')
p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(root/'windows/signal/WindowsApp/RELEASE_CONTROLLER_SHA256.txt').write_text(sha(root/'windows/signal/WindowsApp/server-start.cjs')+'\n')
base=root/'windows/signal'
(base/'KNOWN_142_CONTROLLERS.txt').write_text(sha(root/'updates/v1.9.142/controllers/current.cjs')+'\n'+sha(base/'WindowsApp/server-start.cjs')+'\n')
(base/'SHA256SUMS.txt').write_text(''.join(sha(p)+'  '+p.relative_to(base).as_posix()+'\n' for p in sorted(base.rglob('*')) if p.is_file() and p.name!='SHA256SUMS.txt'))
print(json.dumps({'version':'1.9.142','files':len(inventory),'controller':sha(root/'updates/v1.9.142/controllers/current.cjs')}))
