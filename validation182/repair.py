"""Installer-only repair for legacy Windows checksum inventories."""
from pathlib import Path
import shutil

def install(flow):
    shutil.copyfile(Path(__file__).with_name('checksum-list.cjs'),flow/'checksum-list.cjs')
    def one(file, find, replace):
        p=flow/file
        data=p.read_bytes()
        assert data.count(find.encode())==1, (file,find)
        p.write_bytes(data.replace(find.encode(),replace.encode()))
    js='patch-server.cjs'
    p=flow/js
    data=p.read_bytes()
    p.write_bytes(data[:data.index(b'function checksumUpdate(')] + data[data.index(b'const optionalDevelopmentFiles='):])
    one(js,"if(!coherent)throw Error(", "if(coherent && (coherent.id!=='1.9.180-approved'||manifest.allowedSourceBaselines?.length!==1||manifest.allowedSourceBaselines[0]!==coherent.id)) throw Error('이 설치기는 1.9.180 서버 전용입니다. 다른 버전에서는 누적 설치기를 사용하세요.');\n  if(!coherent)throw Error(")
    one(js,"const checksumFiles = ['SHA256SUMS.txt', 'APPLICATION_SHA256SUMS.txt'];",
        "const {inventoryNames:checksumFiles,migrate} = require('./checksum-list.cjs');")
    one(js,"const hashes = new Map(files.filter(file=>!file.omittedDevelopmentFile).map(file => [file.path, file.after]));",
        "const verified = files.slice();")
    one(js,'const next = checksumUpdate(original, hashes);','const {next,merged} = migrate(original, verified, file);')
    one(js,'files.push({path: file, original, next, before: hash(original), after: hash(next)});',
        'files.push({path: file, original, next, before: hash(original), after: hash(next), merged});')
    one(js,'return {deployment,folder:root,running,oneClick:',"""return {deployment,checksumRepairs:serverChanges.filter(f=>f.merged?.length).map(f=>({name:f.path,count:f.merged.length,first:f.merged[0].path})),folder:root,running,oneClick:""")
    one('diagnose.cjs',' return result;',""" result.checksumInventories=require('./checksum-list.cjs').report(root,m,actual,!!result.matchedBaseline);
 return result;""")
    for filename,marker,var in [('INTEGRATED_R10.ps1',"$check=Node-Run 'check'",'$check'),('SERVER_PATCH.ps1',"$result=($response -join [Environment]::NewLine) | ConvertFrom-Json",'$result')]:
        one(filename,marker,marker+"\n foreach($fix in "+var+".checksumRepairs){Write-Host ('체크섬 중복 확인 · '+$fix.name+' · '+$fix.first+' · 중복 행 수 '+$fix.count+' · 적용 시 백업 후 정리합니다.')}")
    one('PATCH_CENTER.ps1','호환성 및 배포 승인 검사','1.9.180 전용 서버 설치기 R2 · 호환성 및 배포 승인 검사')
