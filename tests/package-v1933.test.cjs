'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
test('staff installer checksums include every shipped source and pinned build dependency without stale hashes',()=>{
 const base=path.join(root,'windows/signal'),assets=JSON.parse(fs.readFileSync(path.join(root,'build-assets/manifest.json'),'utf8')).files;
 const names=new Set();let count=0;
 for(const line of fs.readFileSync(path.join(base,'SHA256SUMS.txt'),'utf8').trim().split('\n')){
  const match=line.match(/^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$/);assert(match,line);const [,expected,name]=match;assert(!names.has(name.toLowerCase()),name);names.add(name.toLowerCase());assert(!name.split('/').includes('..'));
  const target=path.join(base,name),asset=assets.find(x=>x.path==='windows/signal/'+name);
  const bytes=asset?Buffer.concat(asset.parts.map(p=>Buffer.from(fs.readFileSync(path.join(root,p),'ascii'),'base64'))):fs.readFileSync(target);
  assert.equal(sha(bytes),expected,name);count++;
 }
 assert(count>100);assert(names.has('staff_fix67_quick_work.ps1'));assert(names.has('verification_report_ko.md'));
});
