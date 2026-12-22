"""Extend all prior install paths with the approved v181 baseline."""
from pathlib import Path
import runpy
runpy.run_path('validation181/gen_ci.py')
p=Path('validation181');v=Path('validation182')
for file in [p/n for n in 'functional.py test.ps1 staff.ps1 cycle.cjs connected.cs promote.py cases.py part.cjs ui_smoke.py check_browser.py mini.test.cjs routes.cjs party.test.cjs pc180.test.cjs ordering.test.cjs travel.test.cjs roundtrip.cjs audio-coverage.py WindowsNativeGlassSmoke.cs'.split()]+list((p/'layout').glob('*.*'))+list((p/'connection').glob('*.*')):
 dest=v/file.relative_to(p); dest.parent.mkdir(exist_ok=True,parents=True)
 data=file.read_bytes()
 for tag in [b'1.9.',b'validation',b'candidate',b'final',b'flow',b'part',b'v']:
  data=data.replace(tag+b'181',tag+b'182')
 data=data.replace(b'releases/v1.9.180',b'releases/v1.9.181')
 if file.name=='test.ps1':
  a=data.index(b' $prior180=');b=data.index(b' $prior=Join-Path',a)
  data=data[:b]+data[a:b].replace(b'180',b'181').replace(b'prior173 $prior181',b'prior180 $prior181')+data[b:]
  data=data.replace(b"@('180',$build180)))",b"@('180',$build180),@('181',$build181)))")
  data=data.replace(b'$build173,$build180)){',b'$build173,$build180,$build181)){')
  data=data.replace(b'$build173,$build180,$stage)){',b'$build173,$build180,$build181,$stage)){')
 if file.name in ['cycle.cjs','promote.py']:
  data=data.replace(b'168,173,180]',b'168,173,180,181]')
 if file.name=='cycle.cjs':
  data=data.replace(b"180:'96451",b"181:'36221c2edd989ff261d756779dfec3cbd372b131bee29126b7c6bbd1e0eda878',180:'96451")
 dest.write_bytes(data)


# Explicit always-visible default replaces the collision-triggered disappearing dock.
p=v/'layout/care.py'
s=p.read_text()
a=s.index("  expect(L('.sgReturnTools'))");b=s.index("  p.keyboard.press('Escape')",a)
s=s[:a]+'''  expect(L('#flowDockCall')).to_be_visible()
  assert L('#flowDockCall').evaluate("d=>getComputedStyle(d).opacity==='1' && !d.inert")
  assert not L('.sgReturnTools').is_visible()
  for el in card.locator('button:visible').all():
   el.focus()
   p.wait_for_timeout(55)
   assert el.evaluate("""e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}""")
'''+s[b:]
p.write_text(s)


# Exercise real, previously updated servers. Both acceptance passes use these fixtures.
case=v/'cycle.cjs'
s=case.read_text()
i=s.index("for(const baseline of [143,144,145,148")
a,b=s[:i],s[i:]
origin=" const f=await fixture(t,baseline);"
assert b.count(origin)==1
b=b.replace(origin,origin+r"""
 const previousLists = new Map();
 if(baseline===180 || baseline===181){
  const license = 'public/sage/LICENSE.txt', digest=sha(fs.readFileSync(path.join(f.server,license)));
  for(const name of ['SHA256SUMS.txt','APPLICATION_SHA256SUMS.txt']){
   const target=path.join(f.server,name);
   const row=digest+'  '+license+'\r\n';
   const original=Buffer.from('\uFEFF'+row+(baseline===180?(name==='SHA256SUMS.txt'?row:digest+' *./PUBLIC\\SAGE\\license.txt\r\n'):''));
   fs.writeFileSync(target,original);
   previousLists.set(target,original);
  }
  const check=require(path.join(delivery,'diagnose.cjs')).diagnose(f.server);
  assert.equal(check.matchedBaseline,'1.9.'+baseline+'-approved');
  assert(check.checksumInventories.every(r=>r.count===(baseline===180?1:0)));
  if(baseline===180){
   const [target,original]=[...previousLists][1];
   fs.writeFileSync(target,original.toString().replace(digest,'f'.repeat(64)));
   assert.throws(()=>require(path.join(delivery,'patch-server.cjs')).plan(f.server),/APPLICATION_SHA256SUMS\.txt.*LICENSE\.txt/);
   fs.writeFileSync(target,original);
  }
 }
""")
a1="  f.invoke('Check');f.invoke('Apply');f.invoke('Apply');"
assert b.count(a1)==1
b=b.replace(a1,r"""  f.invoke('Check');
  for(const [target,data] of previousLists) assert.deepEqual(fs.readFileSync(target),data);
  f.invoke('Apply');f.invoke('Apply');
  for(const target of previousLists.keys()){
   const lines=fs.readFileSync(target,'utf8').replace(/^\uFEFF/,'').trim().split(/\r?\n/);
   const names=lines.map(r=>r.slice(66).replace(/\\/g,'/').toLowerCase());
   assert.equal(names.length,new Set(names).size);
   assert.equal(lines.filter(r=>r.endsWith('public/sage/LICENSE.txt')).length,1);
   for(const [i,r] of lines.entries())assert.equal(r.slice(0,64),sha(fs.readFileSync(path.join(f.server,names[i]))));
  }""")
a2="  const report=path.join(root,'reports/v182','baseline-'+baseline+'-result.json');"
assert b.count(a2)==1
b=b.replace(a2,"""  for(const [target,data] of previousLists) assert.deepEqual(fs.readFileSync(target),data);
  if(previousLists.size)console.log('PASS checksum inventory update, reapply, rollback', baseline,previousLists.size);
"""+a2)
case.write_text(a+b)


runpy.run_path('validation182/from180.py')
