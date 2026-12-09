"""Derive deployment hashes and the two distinct launcher pins from actual source bytes."""
from pathlib import Path
import hashlib,json,re,os
root=Path(__file__).resolve().parents[1]
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def write(p,text):
 data=text.encode('utf-8')
 if p.exists() and p.read_bytes()==data:return
 tmp=p.with_name(p.name+'.hash-stage');tmp.write_bytes(data);os.replace(tmp,p)
def sync():
 folder=root/'updates/v1.9.146';p=folder/'manifest.json';m=json.loads(p.read_text(encoding='utf-8'))
 for row in m['files']:row['after']=sha(root/row['path'])
 pins=json.dumps({row['path']:row['after'] for row in m['files']},separators=(',',':'))
 for file in [folder/'controllers/current.cjs',root/'windows/signal/WindowsApp/server-start.cjs']:
  text=file.read_bytes().decode('utf-8');text,count=re.subn(r'const RELEASE_146_FILES=\{[^\n]+\};',lambda match:'const RELEASE_146_FILES='+pins+';',text)
  if count!=1:raise SystemExit('Missing/duplicate generated source inventory: '+str(file))
  write(file,text)
 server=sha(folder/'controllers/current.cjs');native=sha(root/'windows/signal/WindowsApp/server-start.cjs')
 for row in m['controllers'].values():row['after']=server
 for row in m['controllerVariants']:row['after']=server
 write(p,json.dumps(m,ensure_ascii=False,indent=2)+'\n')
 write(root/'windows/signal/WindowsApp/V1_9_146_CONTROLLER_SHA256.txt',native+'\n')
 staff=root/'windows/signal';write(staff/'SHA256SUMS.txt',''.join(sha(p)+'  '+p.relative_to(staff).as_posix()+'\n' for p in sorted(staff.rglob('*')) if p.is_file() and p!=staff/'SHA256SUMS.txt'))
 print('v146 source inventory, server pin, employee pin and staff SHA-256 synchronized')
if __name__=='__main__':sync()
