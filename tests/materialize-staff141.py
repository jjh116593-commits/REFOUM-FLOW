"""Restore the exact previously delivered and Windows-tested employee ZIP."""
from pathlib import Path,PurePosixPath
import base64,hashlib,io,zipfile,sys
r=Path(__file__).resolve().parents[1];data=base64.b64decode((r/'tests/fixtures/signal141-verified.zip.b64').read_text())
expected='6d814d5c7ffece43590534e3f3c38a4d563c68be9a5a272fb38ea7e32ec07191'
if hashlib.sha256(data).hexdigest()!=expected:raise SystemExit('Previous delivered package checksum mismatch')
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(io.BytesIO(data)) as z:
 for item in z.infolist():
  name=PurePosixPath(item.filename.replace('\\','/'))
  if name.is_absolute() or '..' in name.parts or ':' in str(name):raise SystemExit('Invalid package entry')
  p=out.joinpath(*name.parts)
  if item.is_dir():p.mkdir(parents=True,exist_ok=True)
  else:p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(z.read(item))
print('Verified exact delivered employee v141 SHA-256: '+expected)
