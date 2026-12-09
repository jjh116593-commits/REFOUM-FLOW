"""Generate v139 launcher pins from the release payload, never from an installed PC."""
from pathlib import Path
import hashlib,json,re
root=Path(__file__).resolve().parents[1]
manifest_path=root/'updates/v1.9.139/manifest.json'
manifest=json.loads(manifest_path.read_text())
inventory={item['path']:item['after'] for item in manifest['files']}
for name,expected in inventory.items():
    if hashlib.sha256((root/name).read_bytes()).hexdigest()!=expected:
        raise SystemExit('Release source mismatch: '+name)
block='''// BEGIN GENERATED V139 LAUNCH PINS
const RELEASE_139_FILES=INVENTORY;
function assertRelease139(root){
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
 if(pkg.name!=='physio-board'||pkg.version!=='1.9.139')return null;
 for(const [name,expected] of Object.entries(RELEASE_139_FILES)){
  const file=path.join(root,name),stat=fs.lstatSync(file,{throwIfNoEntry:false});
  if(!stat&&/^tests\\/[^/]+\\.test\\.cjs$/.test(name))continue;
  if(!stat||!stat.isFile()||stat.isSymbolicLink()||digest(fs.readFileSync(file))!==expected)
   throw Error('v1.9.139 source integrity mismatch: '+name);
 }
 return {patch:'1.9.139',sha256:RELEASE_139_FILES['public/index.html']};
}
// END GENERATED V139 LAUNCH PINS
'''.replace('INVENTORY',json.dumps(inventory,sort_keys=True,separators=(',',':')))
paths=['updates/v1.9.139/controllers/current.cjs','windows/signal/WindowsApp/server-start.cjs']
for name in paths:
 p=root/name;s=p.read_text()
 s=re.sub(r'// BEGIN GENERATED V139 LAUNCH PINS\n.*?// END GENERATED V139 LAUNCH PINS\n','',s,flags=re.S)
 s=s.replace('function assertQuickWork(root){\n const release139=assertRelease139(root);if(release139)return release139;','function assertQuickWork(root){')
 s=s.replace('function assertQuickWork(root){',block+'function assertQuickWork(root){\n const release139=assertRelease139(root);if(release139)return release139;',1)
 p.write_text(s)
current=hashlib.sha256((root/paths[0]).read_bytes()).hexdigest()
for entry in manifest['controllers'].values():entry['after']=current
manifest_path.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
(root/'windows/signal/WindowsApp/RELEASE_CONTROLLER_SHA256.txt').write_text(hashlib.sha256((root/paths[1]).read_bytes()).hexdigest()+'\n')
checksum_file=root/'windows/signal/SHA256SUMS.txt'
lines=[]
for line in checksum_file.read_text().splitlines():
 h,name=line.split('  ',1)
 if name in ['WindowsApp/server-start.cjs','WindowsApp/RELEASE_CONTROLLER_SHA256.txt']:
  h=hashlib.sha256((root/'windows/signal'/name).read_bytes()).hexdigest()
 lines.append(h+'  '+name)
checksum_file.write_text('\n'.join(lines)+'\n')
repair=root/'updates/launch-repair-v139'
if (repair/'repair-manifest.json').exists():
 data=json.loads((repair/'repair-manifest.json').read_text())
 for entry,source in zip(data['controllers'],paths):
  (repair/entry['payload']).write_bytes((root/source).read_bytes())
  entry['after']=hashlib.sha256((root/source).read_bytes()).hexdigest()
 (repair/'repair-manifest.json').write_text(json.dumps(data,indent=2)+'\n')
print(json.dumps({'release':'1.9.139','runtimeFiles':len(inventory),'controllerSha256':current}))
