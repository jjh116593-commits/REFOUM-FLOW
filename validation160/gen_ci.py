"""Keep prior cumulative acceptance and add v159 direct compatibility plus call proof."""
from pathlib import Path
import re, runpy, hashlib
root=Path.cwd()
out=root/'validation160'
runpy.run_path(str(root/'validation159/gen_ci.py'))

def one(s, old, new):
 assert s.count(old)==1,(old[:160],s.count(old))
 return s.replace(old,new)

for name in ('functional.py','test.ps1','staff.ps1','cycle.cjs','connected.cs','promote.py'):
 s=(root/'validation159'/name).read_text(encoding='utf-8-sig')
 s=s.replace('validation159','validation160').replace('reports/v159','reports/v160').replace('candidate159','candidate160').replace('final159','final160').replace('1.9.159','1.9.160')
 if name in ('functional.py','test.ps1'):
  s=s.replace('releases/v1.9.158','releases/v1.9.159')
 if name=='functional.py':
  s=one(s,"str(root/'validation160/fixture.patch')","str(root/'validation159/fixture.patch')")
  s=one(s,"str(extract/'FLOW_1.9.158/files')","str(extract/'FLOW_1.9.159/files')")
  a=s.index("fixture=target/'tests/quick-retry-v141.test.cjs'")
  b=s.index('for command in',a)
  s=s[:a]+'''fixture=target/'tests/quick-retry-v141.test.cjs'
a=fixture.read_text(encoding='utf8')
a=a.replace("const source=fs","const {callOutcomeUnknown}=await import('../public/fix67/transport.js');\\n const source=fs")
a=a.replace("const scope={field,","const scope={field,callOutcomeUnknown,routes:{targets:['therapy','frontdesk']},")
a=a.replace("calls.push(structuredClone(args))","assert.equal(typeof args[4],'function');calls.push(structuredClone(args.slice(0,4)))")
fixture.write_text(a,encoding='utf8')
fixture=target/'tests/popup-r7.test.cjs'
a=fixture.read_text(encoding='utf8')
old='87db2b20b12d064abb62a4c8f5e3be9db8c17100928264cc2a576cbd21104c26'
oldCore='df6bd09affbd8a90809ee93dfa04f767b73e3c4360794f436a493603652da3ff'
assert a.count(old)==1 and a.count(oldCore)==1
i=a.index("file==='src/core.js'?")
j=a.index("fs.readFileSync(path.join(__dirname,'..',file))).digest",i+65)
a=a[:i]+a[j:]
fixture.write_text(a.replace(old,'f258df9808604fb3739b75ff0125ec269d438e1753a98e7527a389cbb9c55213').replace(oldCore,'6de7aab677b80d888dbe13e765ee9be7b94d0fb754cc440c92b50c06e851add0'),encoding='utf8')
fixture=target/'tests/menu-v132.test.cjs'
a=fixture.read_text(encoding='utf8')
old="assert.equal(JSON.parse(read('package.json')).version,'1.9.160')"
assert a.count(old)==1
# The inherited version fixture is already substituted above.
shutil.copyfile(root/'validation160/call-integrity-v160.test.cjs',target/'tests/call-integrity-v160.test.cjs')
'''+s[b:]
 if name=='test.ps1':
  ranges=""" $flow158Archive=Resolve-Path 'releases/v1.9.158/REFOUM_FLOW_v1.9.158_Update.zip'
 $staff158Archive=Resolve-Path 'releases/v1.9.158/REFOUM_SIGNAL_v1.9.158_Install_Update.zip'
 if((Get-FileHash -LiteralPath $flow158Archive).Hash.ToLowerInvariant() -ne '076aef58875ee2668b7ff7d158196bc9a5a70fa906d5b775b099eabbb9178514'){throw 'Published v158 FLOW archive SHA-256 mismatch'}
 if((Get-FileHash -LiteralPath $staff158Archive).Hash.ToLowerInvariant() -ne '7f47fce49fd7a703b1e5fe2bead599da2e14a3ce55f320cbc9aac2b5854b20a2'){throw 'Published v158 SIGNAL archive SHA-256 mismatch'}
 Expand-Archive -LiteralPath $flow158Archive -DestinationPath $extract -Force
 Expand-Archive -LiteralPath $staff158Archive -DestinationPath $extract -Force
"""
  s=one(s,' $flow=Join-Path',ranges+' $flow=Join-Path')
  a=s.index(' $prior158=');b=s.index(' $prior=Join-Path',a)
  direct=s[a:b].replace('158','159').replace('$prior157 $prior159','$prior158 $prior159')
  s=s[:b]+direct+s[b:]
  s=one(s,"@('158',$build158)))","@('158',$build158),@('159',$build159)))")
  s=one(s,'$build157,$build158,$stage)','$build157,$build158,$build159,$stage)')
  s=one(s,'$build157,$build158)){','$build157,$build158,$build159)){')
  s=one(s,"Windows direct update, launch and rollback from v1.9.158' --test-reporter=spec \"--test-reporter-destination=$cycleLog","Windows direct update, launch and rollback from v1.9.158|Windows direct update, launch and rollback from v1.9.159' --test-reporter=spec \"--test-reporter-destination=$cycleLog")
  s=one(s," Get-Content -LiteralPath $guiLog -Encoding UTF8 | Add-Content"," Get-Content -LiteralPath $direct159Log -Encoding UTF8 | Add-Content -LiteralPath $cycleLog -Encoding UTF8\n Get-Content -LiteralPath $guiLog -Encoding UTF8 | Add-Content")
  s=one(s,' $env:REFOUM_RUNTIME=$browserRuntime',""" $callEvidence=Join-Path $report 'call-integrity-windows.txt'
 $callConnected=@(python validation160/cases.py $browserRuntime)
 $callExit=$LASTEXITCODE
 $callConnected | Write-Output
 if($callExit -ne 0){throw 'Windows call integrity browser scenarios failed'}
 $callConnected | Set-Content -LiteralPath $callEvidence -Encoding UTF8
 python validation160/promote.py --check-call-evidence $callEvidence
 if($LASTEXITCODE -ne 0){throw 'Windows call evidence is not readable or complete'}
 $env:REFOUM_RUNTIME=$browserRuntime""")
  # cases.py and the inherited suite need the same overlay dependencies.
  move=" $env:NODE_PATH=Join-Path $root 'node_modules'\n"
  s=one(s,move,'')
  s=one(s," $callEvidence=Join-Path",move+" $callEvidence=Join-Path")
  s=s.replace('validation160/browser.py','validation159/browser.py')
 if name=='cycle.cjs':
  s=one(s,'if([156,157,158].includes(baseline)){','if([156,157,158,159].includes(baseline)){')
  s=one(s,"158:'2fafb6578d786b82f7c10608c18cf4a060b55edd88c137a0b29af960b296e622'","158:'2fafb6578d786b82f7c10608c18cf4a060b55edd88c137a0b29af960b296e622',159:'4c3d800947850de0166e42e0f82f1f8e2907746a355de7f538cd72f2f96cd3c2'")
 if name in ('cycle.cjs','promote.py'):
  s=one(s,'155,156,157,158]','155,156,157,158,159]')
 if name=='promote.py':
  early="""def check_call_evidence(path):
    raw=path.read_bytes()
    text=raw.decode('utf-8-sig')
    labels=['Quick WebView-like context','Web Quick side panel','Dock chart confirmation',
            'Reception web','Lost POST response','Reverse therapy-to-frontdesk']
    for label in labels:
        assert any(line.startswith('PASS '+label) for line in text.splitlines()),label
    return hashlib.sha256(raw).hexdigest()

if sys.argv[1:2]==['--check-call-evidence']:
    print('PASS Windows browser call-integrity evidence: '+check_call_evidence(Path(sys.argv[2])))
    raise SystemExit(0)

"""
  s=one(s,'extracted,report,out=',early+'extracted,report,out=')
  s=one(s,"checks='functional","proofs['call-integrity-windows.txt']=check_call_evidence(report/'call-integrity-windows.txt')\nchecks='functional")
  s=one(s,"web-call-audio'.split()","web-call-audio call-integrity'.split()")
 (out/name).write_text(s,encoding='utf-8-sig' if name.endswith('.ps1') else 'utf-8')
