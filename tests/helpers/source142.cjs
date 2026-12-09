'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
let cached;
exports.materialize=repo=>{
 if(cached)return cached;
 const sha='032c788fee68927cfbc87cf8cbe0f1dc1d420746',dir=fs.mkdtempSync(path.join(os.tmpdir(),'refoum-original142-'));
 const archive=spawnSync('git',['archive','--format=tar',sha],{cwd:repo,maxBuffer:64000000});if(archive.status!==0)throw Error('Original v142 Git object required: '+archive.stderr);
 const unpack=spawnSync('tar',['-xf','-','-C',dir],{input:archive.stdout,maxBuffer:1000000});if(unpack.status!==0)throw Error('Cannot reconstruct original v142: '+unpack.stderr);
 if(fs.existsSync(path.join(repo,'node_modules')))fs.cpSync(path.join(repo,'node_modules'),path.join(dir,'node_modules'),{recursive:true});
 const result=spawnSync(process.platform==='win32'?'python':'python3',['scripts/materialize-build-assets.py'],{cwd:dir,encoding:'utf8'});if(result.status!==0)throw Error(result.stdout+result.stderr);
 cached=dir;process.on('exit',()=>{try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:10,retryDelay:100});}catch{}});return dir;
};
