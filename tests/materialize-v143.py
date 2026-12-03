from pathlib import Path
import json,sys,shutil
root=Path(__file__).resolve().parents[1];out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for label in ['flow143','staff143']:
 fixture=root/'tests/fixtures/v143'/label
 shutil.copytree(fixture,out/label,dirs_exist_ok=True)
 data={p.relative_to(fixture).as_posix() for p in fixture.rglob('*') if p.is_file()}
 if label=='staff143':
  current=root/'windows/signal'
  for p in current.rglob('*'):
   if p.is_file() and p.relative_to(current).as_posix() not in data:
    try:p.read_text(encoding='utf-8');continue
    except UnicodeDecodeError:pass
    dest=out/label/p.relative_to(current);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dest)
print(out)
