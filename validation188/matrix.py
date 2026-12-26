"""Exercise both the exact 187 update and the integrated workspace on 187.
The reapply, rollback, data preservation, interruption and mixed-client checks
are bound to the same commit and inventories before the sealed install pass.
"""
from pathlib import Path
import re,sys
v=Path(__file__).resolve().parent
groups={'current':[187],'workspace':[187]}
def bind():
 p=v/'promote.py'
 s=p.read_text()
 check="""
for group in ['current','workspace']:
    actual=proof('matrix-'+group+'.json')
    assert actual['commit']==commit and actual['versions']==paths and not actual['final']
    for package in [flow,staff]:
        assert actual[package.name]==inventory(package)
    log=report/('matrix-'+group+'.txt')
    assert sha(log)==actual['log']
    if group=='current':
        assert 'PASS checksum inventory update, reapply, rollback 187 2' in log.read_text(encoding='utf-8-sig')
"""
 assert s.count('for n in paths:')==1
 p.write_text(s.replace('for n in paths:',check+'for n in paths:'))
def make(group,sealed):
 assert group in groups
 gui=group=='workspace'
 base=(v/'test.ps1').read_text(encoding='utf-8-sig').splitlines()
 assert 'prepare.py' in base[10] and 'foreach($item' in base[487] and 'legacy.ps1' in base[498]
 def lines(a,b=None):return base[a-1:b or a]
 program=lines(1,11)+[' if($LASTEXITCODE){throw "Candidate preparation failed"}']
 program+=lines(44,55)+lines(472)
 if sealed:
  program+=[""" $media=Join-Path $root 'sealed'
 $final=Join-Path $sandbox 'approved-files'
 foreach($zip in Get-ChildItem $media -Filter '*.zip'){
  $digest=(Get-FileHash $zip.FullName).Hash.ToLowerInvariant()
  if((Get-Content (Join-Path $media 'SHA256SUMS.txt')) -cnotcontains ($digest+'  '+$zip.Name)){throw "Archive mismatch"}
  Expand-Archive $zip.FullName $final -Force
 }
 Remove-Item Env:REFOUM_ACCEPTANCE_TOKEN
 $env:REFOUM_FINAL_ACCEPTANCE='1'
 $flow=Join-Path $final 'FLOW_1.9.188'
 $staff=Join-Path $final 'SIGNAL_1.9.188'
 node (Join-Path $flow 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE){throw 'Final verification failed'}"""]
 # The cumulative ZIP replaces every managed file. Unchanged prerequisites
 # come from the historical base image and are checked by the real installer.
 program+=[""" $prior187=Join-Path $sandbox 'source187'
 Copy-Item $prior146 $prior187 -Recurse
 Copy-Item (Join-Path $extract 'FLOW_1.9.187/files/*') $prior187 -Recurse -Force
 $ctrl187=Join-Path $prior187 'updates/v1.9.187/controllers'
 New-Item -ItemType Directory -Path $ctrl187 -Force|Out-Null
 Copy-Item (Join-Path $extract 'FLOW_1.9.187/controllers/current.cjs') $ctrl187
 $build187=Join-Path $sandbox 'native187'
 & (Join-Path $extract 'SIGNAL_1.9.187/STAFF_FIX67_QUICK_WORK.ps1') -Mode BuildIntegrated -BuildOutput $build187
 if($LASTEXITCODE){throw 'Published 187 client build failed'}
 $env:REFOUM_V187_SOURCE=$prior187;$env:REFOUM_V187_BUILD=$build187"""]
 program+=lines(60,62)
 if gui and not sealed:program+=lines(63,169)
 else:
  if gui:program+=lines(161,163)
  program+=lines(164,165)
 if gui and not sealed:
  # Retain the historical popup comparisons as controls for the UI tests.
  program+=lines(411,414)+lines(464,487)
 if not gui:
  program+=[" $item=@('187',$build187)"]+lines(489,491)
 program+=[' foreach($build in @($build187,$stage)){']+lines(494,496)
 if gui:program+=lines(499,500)
 if gui:selector='--test-skip-pattern=Windows direct update'+('' if sealed else '|actual Windows integrated workspace')
 else:selector='--test-name-pattern=Windows direct update, launch and rollback from v1.9.187'
 program+=[re.sub(r"--test-skip-pattern=[^']+",selector,base[500])]+lines(502)
 if gui and not sealed:program+=lines(507,513)
 program+=lines(514,517)
 if not gui:
  program+=[""" $s=Get-Content (Join-Path $report 'staff-v187-update-result.json') -Raw|ConvertFrom-Json
 if(!$s.passed -or $s.baseline -ne '1.9.187.0' -or $s.nativeVersion -ne '1.9.188.0'){throw 'Staff verification failed'}
 $r=Get-Content (Join-Path $report 'baseline-187-result.json') -Raw|ConvertFrom-Json
 if($r.baseline -ne 187 -or !$r.checked -or !$r.rollback -or !$r.mixedVersions -or $r.final -ne $"""+str(sealed).lower()+"""){throw 'Missing server cycle'}
 if(!(Select-String -Path $cycleLog -Pattern 'PASS checksum inventory update, reapply, rollback 187 2' -Quiet)){throw 'Incomplete checksum exercise'}"""]
 program+=[f""" $evidence=@{{commit=$env:GITHUB_SHA;versions=@(187);final=${str(sealed).lower()};log=(Get-FileHash $cycleLog).Hash.ToLowerInvariant()}}
 foreach($p in @($flow,$staff)){{
  $name=Split-Path $p -Leaf; $evidence[$name]=(Get-Content (Join-Path $report ($name+'.inventory')) -Raw).Trim()
 }}
 Copy-Item $cycleLog (Join-Path $report 'matrix-{group}.txt')
 $evidence|ConvertTo-Json|Set-Content (Join-Path $report 'matrix-{group}.json') -Encoding UTF8
 Write-Host 'PASS server and staff {group} sealed={sealed}'
"""]+lines(541)
 assert program[-1].startswith('}finally')
 (v/'run-group.ps1').write_text('\n'.join(program)+'\n',encoding='utf-8-sig')
if __name__=='__main__':
 if sys.argv[1]=='bind':bind()
 else:make(sys.argv[1],sys.argv[2]=='sealed')
