'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const required=['functional','runtime','popup','webview','minimized','oneclick','integrated-cycle','staff-cycle','preservation','failure-recovery','lunch','lunch-map-link','mixed-versions','all-baselines'];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function inventory(root){
 const rows=fs.readFileSync(path.join(root,'SHA256SUMS.txt'),'utf8').trim().split(/\r?\n/),seen=new Set(),bound=[];
 for(const row of rows){const m=/^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$/.exec(row);if(!m||m[2].split('/').some(p=>!p||p==='.'||p==='..')||seen.has(m[2]))throw Error('패키지 검사 목록 오류');seen.add(m[2]);let file=root;for(const part of m[2].split('/')){file=path.join(file,part);if(fs.lstatSync(file).isSymbolicLink())throw Error('연결 파일 거부');}if(sha(fs.readFileSync(file))!==m[1])throw Error('패키지 무결성 오류: '+m[2]);if(!['SHA256SUMS.txt','RELEASE_APPROVAL.json'].includes(path.basename(m[2])))bound.push(row);}
 function walk(dir,rel=''){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=rel?rel+'/'+e.name:e.name;if(e.isSymbolicLink())throw Error('연결 파일 거부: '+p);if(p==='reports'&&e.isDirectory())continue;if(e.isDirectory())walk(path.join(dir,e.name),p);else if(p!=='SHA256SUMS.txt'&&!seen.has(p))throw Error('검사 목록에 없는 파일: '+p);}}
 walk(root);return sha(Buffer.from(bound.sort().join('\n')+'\n'));
}
function isolated(target,commit){try{const root=fs.realpathSync(process.env.REFOUM_ACCEPTANCE_ROOT),dest=fs.realpathSync(target),relative=path.relative(root,dest),marker=JSON.parse(fs.readFileSync(path.join(root,'acceptance-sandbox.json'),'utf8').replace(/^\uFEFF/,''));return relative&&!relative.startsWith('..')&&!path.isAbsolute(relative)&&marker.sourceCommit===commit&&marker.token===process.env.REFOUM_ACCEPTANCE_TOKEN&&/^[a-f0-9]{64}$/.test(marker.token);}catch{return false;}}
function check(root,target){
 const digest=inventory(root),source=JSON.parse(fs.readFileSync(path.join(root,'SOURCE_INFO.json'),'utf8')),file=path.join(root,'RELEASE_APPROVAL.json');let a=null;try{a=JSON.parse(fs.readFileSync(file,'utf8'));}catch{}
 const approved=a?.schema===1&&a.version==='1.9.149'&&a.sourceCommit===source.sourceCommit&&/^[a-f0-9]{40}$/.test(a.sourceCommit)&&a.inventorySha256===digest&&a.platform==='win32'&&a.runUrl?.startsWith('https://github.com/jjh116593-commits/REFOUM-FLOW/actions/runs/')&&required.every(k=>a.checks?.[k]==='pass')&&Array.isArray(a.builds)&&a.builds.length>=2&&a.builds.every(b=>/^[a-f0-9]{64}$/.test(b.sha256)&&b.assemblyName==='REFOUM-Flow-Unified'&&b.fileVersion==='1.9.149.0');
 return {status:approved?'approved':isolated(target,source.sourceCommit)?'isolated-acceptance':'unapproved',inventorySha256:digest,sourceCommit:source.sourceCommit};
}
function assertReady(root,target){const r=check(root,target);if(r.status==='unapproved')throw Error('배포 승인 미완료: Windows 필수 검증과 이 패키지의 검사값이 일치하지 않습니다. 운영 파일을 변경하지 않았습니다.');return r;}
module.exports={check,assertReady,inventory,required};
