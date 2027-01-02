"""One unattended 8 h trial in an isolated directory. No pause, resume, retries or chat I/O."""
import json, os, signal, subprocess, sys, time, hashlib
from pathlib import Path
from datetime import datetime,timezone
from verify import soak

base = Path(__file__).resolve().parent
source, work = (Path(v).resolve(strict=True) for v in sys.argv[1:3])
if not __debug__ or source == work or work.is_relative_to(source):
    raise SystemExit('Need an isolated output directory and enabled assertions')
os.umask(0o077)
for name in ('proof','store'):
    (work/name).mkdir(exist_ok=True)
if any((work/'proof').iterdir()):
    raise SystemExit('Refusing to mix runs')
(work/'checkpoints').mkdir()
def write(file, obj):
    tmp=file.with_suffix('.tmp')
    with tmp.open('w',encoding='utf-8') as stream:
        json.dump(obj,stream,indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    tmp.replace(file)

def event(state,**extra):
    write(work/'controller.json',dict(state=state,observed=datetime.now(timezone.utc).isoformat(),**extra))

env=dict(os.environ,RF_CANDIDATE=str(source),RF_PROOF=str(work/'proof'),TMPDIR=str(work/'store'))
with (work/'node.log').open('xb') as log:
    job=subprocess.Popen(['node',str(base.parent/'acceptance/soak.cjs'),'soak'],env=env,
                         stdin=subprocess.DEVNULL,stdout=log,stderr=log,start_new_session=True)
    def stop(*_):
        if job.poll() is None:
            job.terminate()
            try:job.wait(45)
            except subprocess.TimeoutExpired:
                os.killpg(job.pid, signal.SIGTERM)
        event('interrupted')
        raise SystemExit(2)
    signal.signal(signal.SIGTERM,stop)
    signal.signal(signal.SIGINT,stop)
    started=time.monotonic()
    last=-1
    event('initializing')
    try:
        while job.poll() is None:
            if time.monotonic()-started > 30000:stop()
            for status in (work/'proof').glob('*/status.json'):
                r=json.loads(status.read_bytes())
                event(r['status'],cycles=r['completedCycles'],lastUpdate=r['at'],run=r['run'])
                mark=r['progressSeconds']//600
                if mark>last and r['status']=='running':
                    f=work/'checkpoints'/f'{mark:02}.json'
                    write(f,r)
                    last=mark
            try:job.wait(5)
            except subprocess.TimeoutExpired:pass
        if job.returncode:raise RuntimeError('Trial failed')
        report=soak(work)
        write(work/'verified-soak.json',report)
        event('verified',sha256=hashlib.sha256((work/'verified-soak.json').read_bytes()).hexdigest())
    except Exception as e:
        if job.poll() is None:job.terminate()
        event('not-verified',failure=type(e).__name__)
        raise
