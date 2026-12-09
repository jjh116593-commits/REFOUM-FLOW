'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=__dirname;let checked=0;
try{
 const seen=new Set();
 function inventory(dir,relative=''){
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const rel=relative?relative+'/'+entry.name:entry.name;
   if(/[ .]$/.test(entry.name))throw Error('Windows-unsafe file name: '+rel);
   const key=rel.normalize('NFC').toLowerCase();
   if(seen.has(key))throw Error('Windows filename collision: '+rel);
   seen.add(key);
   if(entry.isSymbolicLink())throw Error('Linked file refused: '+rel);
   if(entry.isDirectory())inventory(path.join(dir,entry.name),rel);
  }
 }
 inventory(root);
 for(const line of fs.readFileSync(path.join(root,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/)){
  const m=/^([a-f0-9]{64})  (.+)$/.exec(line);if(!m)throw Error('Invalid checksum list');
  const parts=m[2].split('/');if(parts.some(p=>!p||p==='.'||p==='..'||/[\\:]/.test(p)))throw Error('Invalid relative path');
  let file=root;for(const part of parts){file=path.join(file,part);if(fs.lstatSync(file).isSymbolicLink())throw Error('Linked file refused: '+m[2]);}
  if(!fs.statSync(file).isFile())throw Error('Not a file: '+m[2]);
  if(createHash('sha256').update(fs.readFileSync(file)).digest('hex')!==m[1])throw Error('Checksum mismatch: '+m[2]);checked++;
 }
 const manifest=require('./manifest.json');for(const f of manifest.files){const bytes=fs.readFileSync(path.join(root,'files',f.path));if(createHash('sha256').update(bytes).digest('hex')!==f.after)throw Error('Payload mismatch: '+f.path);}
 const expected=Object.fromEntries(manifest.files.map(f=>[f.path,f.after]));
 for(const file of ['controllers/current.cjs','NativeHost/WindowsApp/server-start.cjs']){
  const source=fs.readFileSync(path.join(root,file),'utf8'),match=/const RELEASE_146_FILES=(\{[^\n]+\});/.exec(source);
  if(!match)throw Error('Missing startup integrity inventory: '+file);
  const pins=JSON.parse(match[1]);
  if(Object.keys(pins).length!==Object.keys(expected).length||Object.entries(expected).some(([name,sha])=>pins[name]!==sha))throw Error('Startup integrity inventory differs from package: '+file);
 }
 const nativeHash=createHash('sha256').update(fs.readFileSync(path.join(root,'NativeHost/WindowsApp/server-start.cjs'))).digest('hex');
 if(!fs.readFileSync(path.join(root,'NativeHost/WindowsApp/V1_9_146_CONTROLLER_SHA256.txt'),'utf8').split(/\s+/).includes(nativeHash))throw Error('Employee controller receipt pin differs from actual employee launcher');
 const serverHash=createHash('sha256').update(fs.readFileSync(path.join(root,'controllers/current.cjs'))).digest('hex');
 if(Object.values(manifest.controllers).some(c=>c.after!==serverHash)||manifest.controllerVariants.some(c=>c.after!==serverHash))throw Error('Server controller receipt pin differs from actual server launcher');
 console.log(JSON.stringify({ok:true,checked,payloads:manifest.files.length,uiRevision:manifest.design_revision,installerRevision:manifest.installerRevision,installerBuild:manifest.installerBuild}));
}catch(e){console.error(e.message);process.exitCode=1;}
