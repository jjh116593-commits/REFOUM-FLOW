'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),zlib=require('node:zlib'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
let cached;
exports.materialize=function(repo){
 if(cached)return cached;
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'refoum-exact-139-'));
 for(const dir of ['src','server','scripts','public','node_modules'])if(fs.existsSync(path.join(repo,dir)))fs.cpSync(path.join(repo,dir),path.join(root,dir),{recursive:true});
 const fixture=fs.readFileSync(path.join(repo,'tests/fixtures/launch139-release.json.gz.b64'),'ascii');
 const payload=JSON.parse(zlib.gunzipSync(Buffer.from(fixture,'base64')));
 for(const [name,text] of Object.entries(payload)){const p=path.join(root,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,text);}
 fs.rmSync(path.join(root,'src/ui-v142.css'),{force:true});
 const build=spawnSync(process.execPath,[path.join(root,'scripts/build.cjs')],{cwd:root,encoding:'utf8'});
 if(build.status!==0)throw Error(build.stdout+' '+build.stderr);
 for(const f of require(path.join(repo,'updates/v1.9.139/manifest.json')).files){const h=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f.path))).digest('hex');if(h!==f.after)throw Error('Historical fixture mismatch: '+f.path);}
 cached=root;process.on('exit',()=>{try{fs.rmSync(root,{recursive:true,force:true,maxRetries:8,retryDelay:100});}catch{}});return root;
};
