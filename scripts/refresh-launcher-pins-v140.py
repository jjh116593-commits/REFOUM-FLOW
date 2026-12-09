"""Refresh only the release being built; retain historical controller identities."""
from pathlib import Path
import json,hashlib,re
root=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
p=root/'updates/v1.9.140/manifest.json';m=json.loads(p.read_text())
assert json.loads((root/'package.json').read_text())['version']=='1.9.140'
for f in m['files']:f['after']=sha(root/f['path'])
inventory={f['path']:f['after'] for f in m['files']}
block='''// BEGIN GENERATED V140 LAUNCH PINS
const RELEASE_140_FILES=INVENTORY;
function assertRelease140(root){
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 if(pkg.name!=='physio-board'||pkg.version!=='1.9.140')return null;
 for(const [name,expected] of Object.entries(RELEASE_140_FILES)){
  const file=path.join(root,name),stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat&&/^tests\\/[^/]+\\.test\\.cjs$/.test(name))continue;
  if(!stat||!stat.isFile()||stat.isSymbolicLink()||digest(fs.readFileSync(file))!==expected)throw Error('v1.9.140 source integrity mismatch: '+name);
 }
 return {patch:'1.9.140',sha256:RELEASE_140_FILES['public/index.html']};
}
// END GENERATED V140 LAUNCH PINS
'''.replace('INVENTORY',json.dumps(inventory,sort_keys=True,separators=(',',':')))
for name in ['updates/v1.9.140/controllers/current.cjs','windows/signal/WindowsApp/server-start.cjs']:
 f=root/name;s=f.read_text();s=re.sub(r'// BEGIN GENERATED V140 LAUNCH PINS\n.*?// END GENERATED V140 LAUNCH PINS\n','',s,flags=re.S)
 s=s.replace('function assertQuickWork(root){\n const release140=assertRelease140(root);if(release140)return release140;','function assertQuickWork(root){')
 s=s.replace('function assertQuickWork(root){',block+'function assertQuickWork(root){\n const release140=assertRelease140(root);if(release140)return release140;',1);f.write_text(s)
for entry in m['controllers'].values():entry['after']=sha(root/'updates/v1.9.140/controllers/current.cjs')
p.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
(root/'windows/signal/WindowsApp/RELEASE_CONTROLLER_SHA256.txt').write_text(sha(root/'windows/signal/WindowsApp/server-start.cjs')+'\n')
base=root/'windows/signal'
# Include every existing shipped file, including newly added compatibility pins.
names={line.split('  ',1)[1] for line in (base/'SHA256SUMS.txt').read_text().splitlines()}
names.add('WindowsApp/V1_9_139_CONTROLLER_SHA256.txt')
(base/'SHA256SUMS.txt').write_text(''.join(sha(base/n)+'  '+n+'\n' for n in sorted(names)))
print(json.dumps({'version':'1.9.140','files':len(inventory),'controller':sha(root/'updates/v1.9.140/controllers/current.cjs')}))
