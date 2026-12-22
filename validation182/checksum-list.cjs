'use strict';
// Only the server-side inventories are migrated. Never rewrite the package's own checksums.
const fs = require('node:fs');
const path = require('node:path');
const inventoryNames = ['SHA256SUMS.txt', 'APPLICATION_SHA256SUMS.txt'];

function migrate(bytes, verified, name, windows = process.platform === 'win32') {
  const normalize = file => {
    const key = file.replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
    return windows ? key.toLowerCase() : key;
  };
  const managed = new Map();
  for (const file of verified) {
    if (file.omittedDevelopmentFile) continue;
    const key = normalize(file.path);
    if (managed.has(key)) throw Error('패치 대상 경로가 중복됩니다. ' + file.path);
    managed.set(key, file);
  }
  const fail = (why, first, row, file) => {
    const prefix = name + (row ? ' ' + (first ? first + ', ' : '') + row + '행' : '');
    throw Error(prefix + (file ? ' (' + file.path + ')' : '') + ' · ' + why);
  };
  const text = bytes.toString('utf8');
  if (!Buffer.from(text).equals(bytes)) fail('UTF-8 형식을 확인하세요.');
  const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const rows = text.slice(bom.length).split(/\r?\n/);
  while (rows.length && rows.at(-1) === '') rows.pop();
  const seen = new Map(), output = [], merged = [];
  for (let i=0; i<rows.length; i++) {
    const row = i+1;
    const match = /^([a-f0-9]{64})([ \t]+\*?)(.+)$/i.exec(rows[i]);
    if (!match) fail('체크섬 형식을 확인하세요.', null, row);
    const key = normalize(match[3]), file = managed.get(key);
    const digest = match[1].toLowerCase();
    const first = seen.get(key);
    if (first) {
      if (first.digest !== digest)
        fail('중복 경로의 체크섬이 서로 다릅니다. 원본을 보존하고 중단했습니다.', first.row, row, file);
      // A duplicate is safe only after the source bytes matched a known baseline in plan().
      if (!file || !file.before || file.before !== digest)
        fail('중복 경로의 원본을 검증할 수 없습니다. 자동으로 삭제하지 않았습니다.', first.row, row, file);
      merged.push({path:file.path, kept:first.row, duplicate:row});
      continue;
    }
    seen.set(key, {row,digest});
    output.push(file ? file.after + match[2] + file.path : rows[i]);
  }
  for (const [key, file] of managed) {
    if (!seen.has(key)) output.push(file.after + '  ' + file.path);
  }
  return {next:Buffer.from(bom + output.join(nl) + nl), merged};
}

function report(root, manifest, actual, eligible) {
  const files = manifest.files.map(f=>({path:f.path, before:eligible?actual[f.path]:null, after:f.after,
    omittedDevelopmentFile:actual[f.path]===null && manifest.optionalDevelopmentFiles?.includes(f.path)}));
  return inventoryNames.map(name=>{
    const file = path.join(root, name);
    try {
      const stat = fs.lstatSync(file,{throwIfNoEntry:false});
      if (!stat) return {name,status:'absent'};
      if (!stat.isFile()) return {name,status:'not-regular'};
      const {merged} = migrate(fs.readFileSync(file), files, name);
      return {name,status:merged.length?'verified-duplicates':'ok', count:merged.length, rows:merged.slice(0,15)};
    } catch (error) {
      return {name,status:'blocked',reason:error.code || error.message};
    }
  });
}
module.exports = {migrate,report,inventoryNames};
