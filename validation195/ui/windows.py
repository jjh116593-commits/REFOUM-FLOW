"""Stage a disposable 195 UI runtime for the existing Windows receiver and frame tests."""
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys

stage = Path(sys.argv[1]).resolve()
runtime = stage / 'runtime'
flow = stage / 'FLOW_1.9.194'
checks = stage / 'checks'
suite = Path('validation194')

# Keep the original package and all its installation checks untouched.
runtime.mkdir()
for folder in ('server', 'src', 'scripts', 'public'):
    shutil.copytree(folder, runtime / folder)
shutil.copytree(flow / 'files', runtime, dirs_exist_ok=True)
manifest = json.loads((flow / 'manifest.json').read_bytes())
managed = {f['path']: f['after'] for f in manifest['files']}
required = manifest['prerequisites']
if (len(managed), len(required)) != (235, 67) or managed.keys() & required.keys():
    raise ValueError('Unexpected 194 inventory')
for name, expected in (managed | required).items():
    file = runtime / name
    if name.startswith('tests/') and name in required:
        # These archived test prerequisites predate subsequent test-only edits.
        base = 'ec03174a6640cd68634b18ee7a315ff6be1b8193'
        file.write_bytes(subprocess.check_output(['git', 'show', base + ':' + name]))
    if sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError('194 SHA-256 mismatch: ' + name)
print('Verified 235 managed files and 67 prerequisites')
subprocess.run(['node', 'validation195/patch.cjs', runtime], check=True)
if sha256((runtime / 'server/server.cjs').read_bytes()).hexdigest() != '40eb9939d0710f2a5c724f6a934aae73e1c005ffb45b169817b66b7b9b88a8b5':
    raise ValueError('Unexpected 195 server')


def adapt(name, *changes):
    source = (suite / name).read_text(encoding='utf-8-sig')
    for before, after in changes:
        if source.count(before) != 1:
            raise ValueError('Unexpected fixture in ' + name + ': ' + before)
        source = source.replace(before, after)
    target = checks / name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(source, encoding='utf-8-sig', newline='\n')


# Reuse every native assertion. Only the server under test has changed versions.
shutil.copytree(suite / 'connection', checks / 'connection')
copy_194 = """New-Item -ItemType Directory $work | Out-Null
foreach ($folder in 'server','src','scripts','public') {
    Copy-Item $folder $work -Recurse
}
Copy-Item (Join-Path $stage 'FLOW_1.9.194/files/*') $work -Recurse -Force"""
api_version = (".version -eq '1.9.194'", ".version -eq '1.9.195'")
adapt('connection/windows-test.ps1', (copy_194, '# Runtime prepared by windows.py'), api_version)
adapt('frames.ps1', api_version)
adapt('layout/sage-seed.cjs', ("'1.9.194'", "'1.9.195'"), ('v1.9.194', 'v1.9.195'))
anchor = 'bool full=name.EndsWith("-max");'
adapt('FrameTest.cs', (anchor, anchor + """
  Require184(Js(web,"getComputedStyle(document.documentElement).getPropertyValue('--rf-ui-revision').trim()==='195'"),name+" loads the 195 UI");"""))
