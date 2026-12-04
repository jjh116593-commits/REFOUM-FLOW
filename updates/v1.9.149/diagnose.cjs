'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),m=require('./manifest.json');
const hash=f=>{try{const s=fs.lstatSync(f);return s.isFile()?createHash('sha256').update(fs.readFileSync(f)).digest('hex'):'NOT_REGULAR_FILE';}catch(e){if(e.code==='ENOENT')return null;return 'UNREADABLE';}};
const optional=new Set(m.optionalDevelopmentFiles||[]),missing=(f,h)=>h===null&&optional.has(f);
function diagnose(root,launcher){
 const actual=Object.fromEntries(m.files.map(f=>[f.path,hash(path.join(root,f.path))]));
 const bases=m.baselines.map(b=>({id:b.id,differences:m.files.filter(f=>!missing(f.path,actual[f.path])&&b.hashes[f.path]!==actual[f.path]).map(f=>f.path)})).sort((a,b)=>a.differences.length-b.differences.length);
 const common=Object.entries(m.prerequisites).filter(([f,h])=>{const a=hash(path.join(root,f));return !missing(f,a)&&a!==h;}).map(([f])=>f);
 let packageVersion='UNREADABLE';try{packageVersion=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version;}catch{}
 const result={schema:2,installerRevision:m.installerRevision,installerBuild:m.installerBuild,omittedDevelopmentFiles:[...optional].filter(f=>hash(path.join(root,f))===null),target:m.design_revision,serverVersion:packageVersion,matchedBaseline:common.length?null:(bases.find(b=>!b.differences.length)?.id||null),commonMismatch:common,closestBaselines:bases.slice(0,3),trackedFileHashes:actual,changesPlanned:m.files.filter(f=>!missing(f.path,actual[f.path])&&f.after!==actual[f.path]).map(f=>f.path),note:'Read-only source inventory; does not prove stopped server, valid authentication, Windows UI or install success. No .env, accounts, patient data or tokens collected.'};
 if(launcher){const h=hash(path.join(launcher,'App/server-start.cjs'));result.launcher={controllerHash:h,known:!!m.controllers[h]||Object.values(m.controllers).some(v=>v.after===h)};try{result.launcher.installationCheck=require('./launcher-state.cjs').resolveLauncher(path.resolve(launcher),result.matchedBaseline||'target').summary;}catch(e){result.launcher.installationCheck={status:'blocked',reason:e.message};}}

 return result;
}
module.exports={diagnose};
if(require.main===module){try{const folder=process.argv[2];if(!folder)throw Error('Usage: node diagnose.cjs SERVER_FOLDER [ONECLICK_FOLDER]');const result=diagnose(path.resolve(folder),process.argv[3]);const d=path.join(__dirname,'reports');fs.mkdirSync(d,{recursive:true});const out=path.join(d,'compatibility-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(out);console.log(result.matchedBaseline?'확인된 서버 기준: '+result.matchedBaseline:'서버 기준 불일치: 진단 JSON 확인 필요');if(result.commonMismatch.length)console.log('공통 필수 파일 불일치: '+result.commonMismatch.join(', '));if(!result.matchedBaseline&&result.closestBaselines[0])console.log('가장 가까운 기준 '+result.closestBaselines[0].id+'와 다른 파일: '+result.closestBaselines[0].differences.join(', '));}catch(e){console.error(e.message);process.exitCode=1;}}
