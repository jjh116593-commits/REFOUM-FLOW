'use strict';
// Staged development only. Copy one verified 195 tree to a NEW folder before changing it.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const input=path.resolve(process.argv[2]),root=path.resolve(process.argv[3]);
const local=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const pins=local('../validation195/acceptance/runtime.sha256');
assert.equal(sha(pins),'ee13ca350da21761b221a24e5a338d767fbb606bc2ff8e86ca39d78f66d7be9d');
const base=new Map();
for(const line of pins.trim().split('\n')){
 const [hash,name]=line.split('  ');
 assert(!base.has(name));base.set(name,hash);
 assert.equal(sha(fs.readFileSync(path.join(input,name))),hash,name);
}
assert.equal(base.size,302);
assert(!fs.existsSync(root),'Use a fresh destination');
for(const line of local('shared.sha256').trim().split('\n')){
 const [hash,file]=line.split('  ');
 assert(!base.has(file)&&/^(src|server)\/[\w.-]+$/.test(file));
 assert.equal(sha(fs.readFileSync(path.join(input,file))),hash,file);
}
fs.mkdirSync(root);
for(const dir of ['server','scripts','public','src']){
 fs.cpSync(path.join(input,dir),path.join(root,dir),{recursive:true});
}
for(const file of base.keys()){
 const dest=path.join(root,file);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 fs.copyFileSync(path.join(input,file),dest);
}
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
function write(file,text){
 assert(base.has(file));fs.writeFileSync(path.join(root,file),text);
}
function patch(name,from,to){
 const src=read(name);
 assert.equal(src.split(from).length,2,name+' anchor '+from.slice(0,65));
 write(name,src.replace(from,()=>to));
}
const {keys}=Object;
const versions=JSON.parse(local('../validation195/acceptance/delta.json'));
for(const name of keys(versions)){
 const src=read(name);
 if(src.includes('1.9.195'))write(name,src.replaceAll('1.9.195','1.9.196'));
}
const css='public/sage/speed189.css',admit='public/sage/admit186.js',recovery='public/sage/recovery188.js';
patch(css,'--rf-ui-revision: 195;','--rf-ui-revision: 196;');
for(const part of ['server','admission','recovery','delivery','responsive']){
 require('./'+part+'.cjs')({root,read,write,patch,local,admit,recovery,css});
}
const template=read('src/training-shell.html');
write('public/training.html',template.replace('/*__TRAINING_DOCUMENT__*/',()=>JSON.stringify(read('public/training-board.html')).replace(/</g,'\\u003c')));
const gate=require(path.join(root,'scripts/release-check.cjs'));
gate.assertSources(root);assert(gate.assertBuilt(read('public/index.html')));
const delta={};
for(const [file,before] of base){
 const after=sha(fs.readFileSync(path.join(root,file)));
 if(before!==after)delta[file]={before,after};
}
if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify(delta,null,2)+'\n');
console.log('1.9.196 dev · 302 package inputs + 17 shared modules verified, '+keys(delta).length+' changed files');
