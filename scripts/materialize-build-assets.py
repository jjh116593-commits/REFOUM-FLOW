"""해시로 고정한 빌드 의존성을 복원합니다. 환자자료나 운영 환경은 읽거나 변경하지 않습니다."""
from pathlib import Path
import json,hashlib,base64,sys
if hasattr(sys.stdout,"reconfigure"):sys.stdout.reconfigure(encoding="utf-8")
root=Path(__file__).resolve().parents[1]
manifest=root/'build-assets/manifest.json'
if not manifest.exists():raise SystemExit('빌드 자산 명세가 없습니다.')
for row in json.loads(manifest.read_text(encoding="utf-8"))['files']:
 target=root/row['path'];resolved=target.resolve()
 if not resolved.is_relative_to(root.resolve()):raise SystemExit('잘못된 빌드 자산 경로')
 data=b''.join(base64.b64decode((root/part).read_text(encoding="ascii"),validate=True) for part in row['parts'])
 if hashlib.sha256(data).hexdigest()!=row['sha256']:raise SystemExit('빌드 자산 해시 불일치: '+row['path'])
 if target.exists() and target.is_symlink():raise SystemExit('연결 파일은 복원하지 않습니다.')
 target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
print('고정 빌드 자산 복원 및 SHA-256 확인 완료')
