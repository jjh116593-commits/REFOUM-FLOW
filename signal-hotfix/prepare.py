"""Build inputs for the native-only hotfix from the published 1.9.173 packages."""
from pathlib import Path
import hashlib
import os
import shutil
import subprocess
import sys
import zipfile

here = Path(__file__).resolve().parent
repo = here.parent
out = Path(sys.argv[1]).resolve()
releases = repo / 'releases/v1.9.173'
sources = {
    'REFOUM_SIGNAL_v1.9.173_Install_Update.zip': '6da195a6145782938571be8bb1d6ad3761ebc54e9fd6b8b37e27e84e944bb052',
    'REFOUM_FLOW_v1.9.173_Update.zip': '41d7f82b45a02d382ace9f5f676cc365a3e97cadeeb047476b17fa88e1c8634e',
}

def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()

def require(value, message):
    if not value:
        raise ValueError(message)

out.mkdir(parents=True)
for name, checksum in sources.items():
    archive = releases / name
    require(digest(archive) == checksum, name)
    with zipfile.ZipFile(archive) as z:
        z.extractall(out)

old = out / 'SIGNAL_1.9.173'
native = out / 'FLOW_1.9.173/NativeHost'
require((old/'SHA256SUMS.txt').read_bytes() == (native/'SHA256SUMS.txt').read_bytes(), 'native base differs')
for role in (old, native):
    for line in (role/'SHA256SUMS.txt').read_text().splitlines():
        expected, name = line.split('  ', 1)
        require(digest(role/name) == expected, name)

candidate = out/'candidate'
shutil.copytree(old, candidate)
# Never carry the original Windows approval or its verification report into a new build.
for name in ('RELEASE_APPROVAL.json', 'VERIFICATION_REPORT_KO.md'):
    (candidate/name).unlink(missing_ok=True)
for name in ('ReceiverApp.cs', 'ReceiverCore.cs', 'FinishWindow.cs'):
    file = candidate/'WindowsApp/src'/name
    file.write_bytes(file.read_text(encoding='utf-8').encode('utf-8'))
env = dict(os.environ, GIT_CEILING_DIRECTORIES=str(candidate))
subprocess.run(['git', 'apply', '--whitespace=nowarn', str(here/'native.patch')],
               cwd=candidate/'WindowsApp', env=env, check=True)
installer = candidate/'STAFF_FIX67_QUICK_WORK.ps1'
contents = installer.read_bytes()
require(b"nativeFileVersion='1.9.173.0'" in contents, 'unknown build template')
installer.write_bytes(contents.replace(b'1.9.173.0', b'1.9.173.1'))
inventory = candidate/'SHA256SUMS.txt'
inventory.write_bytes(''.join(
    digest(p)+'  '+p.relative_to(candidate).as_posix()+'\n'
    for p in sorted(candidate.rglob('*')) if p.is_file() and p != inventory
).encode())
# Reconstruct the test server with the exact cumulative release payload.
runtime = out/'runtime'
for folder in ['src','server','public','scripts']:
    shutil.copytree(repo/folder, runtime/folder)
shutil.copytree(out/'FLOW_1.9.173/files', runtime, dirs_exist_ok=True)
