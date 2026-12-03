'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
let cached;
exports.materialize=repo=>{
 if(cached)return cached;
 const sha='30b8608498a17e15eea25399da408850b6e1120b',dir=fs.mkdtempSync(path.join(os.tmpdir(),'refoum-original144-'));
 const wt=spawnSync('git',['worktree','add','--detach','--quiet',dir,sha],{cwd:repo,encoding:'utf8'});if(wt.status!==0)throw Error(wt.stderr);
 if(fs.existsSync(path.join(repo,'node_modules')))fs.cpSync(path.join(repo,'node_modules'),path.join(dir,'node_modules'),{recursive:true});
 const result=spawnSync(process.platform==='win32'?'python':'python3',['scripts/materialize-build-assets.py'],{cwd:dir,encoding:'utf8'});if(result.status!==0)throw Error(result.stdout+result.stderr);
 cached=dir;process.on('exit',()=>{try{spawnSync('git',['worktree','remove','--force',dir],{cwd:repo});}catch{}});return dir;
};
