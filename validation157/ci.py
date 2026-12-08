"""Reuse the previous acceptance suite and add the direct v156 upgrade path."""
from pathlib import Path
import runpy
runpy.run_path('validation156/ci.py')
out=Path('validation157')
for name in ['functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py']:
    s=(Path('validation156')/name).read_bytes().decode()
    s=s.replace('validation156','validation157').replace('reports/v156','reports/v157').replace('candidate156','candidate157').replace('final156','final157').replace('1.9.156','1.9.157')
    if name in ['functional.py','test.ps1']:
        s=s.replace('releases/v1.9.155','releases/v1.9.156')
    if name=='test.ps1':
        mark=" $flow=Join-Path"
        archives=[line for line in s.splitlines(True) if ' Expand-Archive ' in line and 'releases/v1.9.154/' in line]
        assert len(archives)==2
        s=s.replace(mark,''.join(archives).replace('154','155')+mark,1)
        a=s.index(' $prior155='); b=s.index(' $env:REFOUM_V152_SOURCE',a)
        block=s[a:b].replace('155','156').replace('$prior154 $prior156','$prior155 $prior156')
        s=s[:b]+block+s[b:]
        s=s.replace("@('155',$build155)","@('155',$build155),@('156',$build156)").replace('$build155,$stage','$build155,$build156,$stage').replace('$build154,$build155))','$build154,$build155,$build156))')
        # Fail fast on real checkout + installed WebView before spending time on historical builds.
        blocks=[]
        for start,end in [
            (" $prior146=Join-Path"," $prior148=Join-Path"),
            (" & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $stage"," & (Join-Path $staff 'STAFF_FIX67_QUICK_WORK.ps1') -Mode VerifyBuild"),
            (" # Compile the harness here;"," Copy-Item (Join-Path $env:LOCALAPPDATA"),
            (" Copy-Item validation157/cycle.cjs"," node --test '--test-skip-pattern"),
        ]:
            lo=s.index(start);hi=s.index(end,lo)
            blocks.append(s[lo:hi]);s=s[:lo]+s[hi:]
        s=s.replace(";$stage=Join-Path $sandbox 'native145'","")
        dest=s.index(" $prior=Join-Path $sandbox 'previous'")
        early=(" $stage=Join-Path $sandbox 'native145'\n"+blocks[0]+
               " $env:REFOUM_V146_SOURCE=$prior146; $env:REFOUM_V146_BUILD=$build146\n"+
               " $env:REFOUM_V149_DELIVERY=$flow; $env:REFOUM_CURRENT_BUILD=$stage\n"+
               blocks[1]+" $compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'\n"+
               blocks[2]+blocks[3])
        s=s[:dest]+early+s[dest:]
    if name=='connected.cs':
        at=s.index('  Until(',s.index('same form and WebView after repeated FLOW opening'))
        stop=s.index('  var panel=',at)
        assert 'session did not expose permitted staff chat' in s[at:stop]
        s=s[:at]+(out/'workspace-check.csfrag').read_text(encoding='utf8')+s[stop:]
    if name=='functional.py':
        s=s.replace("b'1.9.151',b'1.9.157'","b'1.9.151',b'1.9.157'")
        s=s.replace("for command in (", "shutil.copyfile(root/'validation157/call-recovery-v157.test.cjs', target/'tests/call-recovery-v157.test.cjs')\nfixture=target/'tests/quick-retry-v141.test.cjs'\na=fixture.read_text(encoding='utf8');fixture.write_text(a.replace('calls.push(structuredClone(args))','assert.equal(typeof args[4],String.fromCharCode(102,117,110,99,116,105,111,110));calls.push(structuredClone(args.slice(0,4)))'),encoding='utf8')\nfor command in (")
    if name in ['cycle.cjs','promote.py']:
        assert '151,152,153,154,155]' in s
        s=s.replace('151,152,153,154,155]','151,152,153,154,155,156]')
    (out/name).write_bytes(s.encode())
