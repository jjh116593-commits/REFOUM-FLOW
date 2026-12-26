"""Distribute the same server and employee checks across disposable Windows hosts.
Verify same-commit results and the exact package inventories before approval.
"""
from pathlib import Path
import re,sys
v=Path(__file__).resolve().parent
groups={'workspace':[146],'legacy':[143,144,145,148,149],'early':[151,152,153,154,155],
        'first':[156,157,158,159],'second':[160,161,162,163],
        'third':[164,165,166],'last':[167,168,173],'recent':[180,181,182,183,184,185],'current':[186]}
# Shard both passes into the same validation groups. Exercise the exact same versions.
sealed_groups={}
for name,paths in groups.items():
 for i in range(0,len(paths),2):
  sealed_groups[name+(str(i//2+1) if i else '')]=paths[i:i+2]
assert sorted(n for targets in sealed_groups.values() for n in targets)==sorted(n for targets in groups.values() for n in targets)
groups=sealed_groups
def bind():
 p=v/'promote.py'
 s=p.read_text()
 check="""
parts=%s
assert sorted(i for grp in parts.values() for i in grp)==paths
for group,inputs in parts.items():
    actual=proof('matrix-'+group+'.json')
    assert actual['commit']==commit and actual['versions']==inputs and not actual['final']
    for package in [flow,staff]:
        assert actual[package.name]==inventory(package)
    log=report/('matrix-'+group+'.txt')
    assert sha(log)==actual['log']
    for n in inputs:
        if n>=180:
            assert ('PASS checksum inventory update, reapply, rollback '+str(n)+' 2') in log.read_text(encoding='utf-8-sig')
"""%repr(groups)
 assert s.count('for n in paths:')==1
 p.write_text(s.replace('for n in paths:',check+'for n in paths:'))
def make(group,sealed):
 targets=(sealed_groups if sealed else groups)[group]
 gui=group=='workspace'
 base=(v/'test.ps1').read_text(encoding='utf-8-sig').splitlines()
 assert 'prepare.py' in base[10] and '$build180=' in base[337] and 'foreach($item' in base[487] and 'legacy.ps1' in base[498]
 def lines(a,b=None):
  if a>=367:
   a+=44
   if b:b+=44
  return base[a-1:b or a]
 def key(n):return '$previousBuild' if n==143 else '$build'+str(n)
 program=lines(1,11)+[' if($LASTEXITCODE){throw "Candidate preparation failed"}']
 if group.startswith('early'):program+=lines(12,21)
 if min(targets)>=156:program+=lines(22,43)
 program+=lines(44,55)+lines(428)
 if sealed:
  program+=[''' $media=Join-Path $root 'sealed'
 $final=Join-Path $sandbox 'approved-files'
 foreach($zip in Get-ChildItem $media -Filter '*.zip'){
  $digest=(Get-FileHash $zip.FullName).Hash.ToLowerInvariant()
  if((Get-Content (Join-Path $media 'SHA256SUMS.txt')) -cnotcontains ($digest+'  '+$zip.Name)){throw "Archive mismatch"}
  Expand-Archive $zip.FullName $final -Force
 }
 Remove-Item Env:REFOUM_ACCEPTANCE_TOKEN
 $env:REFOUM_FINAL_ACCEPTANCE='1'
 $flow=Join-Path $final 'FLOW_1.9.187'
 $staff=Join-Path $final 'SIGNAL_1.9.187'
 node (Join-Path $flow 'VERIFY_PACKAGE.cjs')
 if($LASTEXITCODE){throw 'Final verification failed'}''']
 if gui:program+=lines(56,59)
 program+=lines(60,62)
 if gui and not sealed:program+=lines(63,169)
 else:
  if gui:program+=lines(161,163)
  program+=lines(164,165)
 if gui and not sealed:program+=lines(367,370)+lines(420,443)
 elif group.startswith('legacy'):program+=lines(367,385)+lines(416,418)+lines(420,422)+lines(453,454)
 elif group.startswith('early'):program+=lines(381,415)
 elif not gui:
  # Apply all intervening overlays. Compile the clients assigned to this runner.
  prior=146
  for n in [*range(156,169),173,180,181,182,183,184,185,186]:
   if n>max(targets):break
   ix=next(i for i,s in enumerate(base) if s.startswith(' $prior%d='%n))
   assert '$prior%d '%prior in base[ix] and ('$build%d='%n) in base[ix+4]
   program+=base[ix:ix+4]
   if n in targets:
    program+=[base[ix+4]," if($LASTEXITCODE){throw 'Historical client build failed'}",
              f' $env:REFOUM_V{n}_SOURCE=$prior{n};$env:REFOUM_V{n}_BUILD=$build{n}']
   prior=n
 for n in targets:
  program+=[" $item=@('%s',%s)"%(n,key(n))]+lines(445,447)
 program+=[' foreach($build in @('+','.join(map(key,targets))+',$stage)){']+lines(450,452)
 if gui:program+=lines(455,456)
 if gui:selector='--test-skip-pattern=Windows direct update'+('' if sealed else '|actual Windows integrated workspace')
 else:selector='--test-name-pattern=Windows direct update, launch and rollback from v1.9.('+'|'.join(map(str,targets))+')'
 program+=[re.sub(r"--test-skip-pattern=[^']+",selector,base[500])]+lines(458)
 if gui and not sealed:program+=lines(463,469)
 program+=lines(470,473)
 program+=[f""" $evidence=@{{commit=$env:GITHUB_SHA;versions=@({','.join(map(str,targets))});final=${str(sealed).lower()};log=(Get-FileHash $cycleLog).Hash.ToLowerInvariant()}}
 foreach($p in @($flow,$staff)){{
  $name=Split-Path $p -Leaf; $evidence[$name]=(Get-Content (Join-Path $report ($name+'.inventory')) -Raw).Trim()
 }}
 foreach($n in $evidence.versions){{
  $s=Get-Content (Join-Path $report ('staff-v'+$n+'-update-result.json')) -Raw|ConvertFrom-Json
  if(!$s.passed){{throw 'Staff verification failed'}}
  if($n -ne 146){{
   $r=Get-Content (Join-Path $report ('baseline-'+$n+'-result.json')) -Raw|ConvertFrom-Json
   if($r.baseline -ne $n -or !$r.checked -or !$r.rollback -or !$r.mixedVersions -or $r.final -ne $evidence.final){{throw 'Missing server cycle'}}
  }}
 }}
 Copy-Item $cycleLog (Join-Path $report 'matrix-{group}.txt')
 $evidence|ConvertTo-Json|Set-Content (Join-Path $report 'matrix-{group}.json') -Encoding UTF8
 Write-Host 'PASS server and staff {group} sealed={sealed}'
"""]+lines(497)
 assert program[-1].startswith('}finally')
 script='\n'.join(program)
 for n in targets:
  assert f'REFOUM_V{n}_SOURCE' in script and f'REFOUM_V{n}_BUILD' in script
 for n in (151,152,153,154,155,156,157,158,159):
  if f'FLOW_1.9.{n}/files' in script:assert f'REFOUM_FLOW_v1.9.{n}_Update.zip' in script
 (v/'run-group.ps1').write_text('\n'.join(program)+'\n',encoding='utf-8-sig')
if __name__=='__main__':
 if sys.argv[1]=='bind':bind()
 else:make(sys.argv[1],sys.argv[2]=='sealed')

