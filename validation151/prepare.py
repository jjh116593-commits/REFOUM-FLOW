from pathlib import Path
import hashlib
import json
import re
import shutil
import sys

extract=Path(sys.argv[1])
commit=sys.argv[2]
if not re.fullmatch('[0-9a-f]{40}',commit):
    raise ValueError('Verification commit required')
flow=extract/'FLOW_1.9.151'
staff=extract/'SIGNAL_1.9.151'
repairs=Path(__file__).parent/'repair'

def inventory(root):
    rows=[hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.relative_to(root).as_posix()
          for p in sorted(root.rglob('*')) if p.is_file() and p!=root/'SHA256SUMS.txt']
    (root/'SHA256SUMS.txt').write_bytes(('\n'.join(rows)+'\n').encode())

for root in [staff,flow/'NativeHost',flow]:
    for name in ['SOURCE_INFO.json','SOURCE_COMMIT.json']:
        file=root/name
        meta=json.loads(file.read_bytes())
        meta['baseSourceCommit']=meta['sourceCommit']
        meta['sourceCommit']=commit
        file.write_bytes((json.dumps(meta,ensure_ascii=False,indent=2)+'\n').encode())
    if root!=flow:
        shutil.copyfile(repairs/'RadiologyTools.cs',root/'WindowsApp/src/RadiologyTools.cs')
        shutil.copyfile(repairs/'STAFF_FIX67_QUICK_WORK.ps1',root/'STAFF_FIX67_QUICK_WORK.ps1')
    inventory(root)
