'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const CORE=require('../src/core.js');
test('new hospital default uses requested operational dashboard name',()=>{const s=CORE.createState(Date.now(),false);assert.equal(s.settings.boardTitle,'물리치료실 업무 현황판');assert.equal(s.settings.clinicName,'물리치료실');assert.equal(s.schemaVersion,4);});
test('existing patient branding values are never overwritten on state migration',()=>{const s=CORE.createState();s.settings.boardTitle='기존 병원 고유 제목';s.settings.clinicName='병원 사용자 이름';s.settings.logoData='';const rev=s.revision;CORE.validate(s);assert.equal(s.settings.boardTitle,'기존 병원 고유 제목');assert.equal(s.revision,rev);});
test('original RE:FOUM brand graphics embedded visibly, clinic upload stays separate',()=>{const tpl=read('src/template.html');const mark=fs.readFileSync('assets/REFOUM/REFOUM_green.svg');const icon=fs.readFileSync('assets/REFOUM/REFOUM_icon.svg');assert.ok(tpl.includes(mark.toString('base64')));assert.ok(tpl.includes(icon.toString('base64')));assert.match(tpl, /id="headerLogo"[^>]*hidden/);assert.match(tpl, /id="headerLogoImage" alt="병원 로고"/);assert.match(tpl, /id="boardTitle">물리치료실 업무 현황판/);});
test('legacy default title maps to requested title but custom title remains custom',()=>{const x=read('src/app.js');const match=x.match(/function visibleBoardTitle\(value\)\{[^}]+\}/);assert.ok(match);const fn=new Function(match[0]+';return visibleBoardTitle;')();assert.equal(fn('물리치료실 치료 현황표'),'물리치료실 업무 현황판');assert.equal(fn('사용자 지정 현황판'),'사용자 지정 현황판');assert.equal(fn(null),'물리치료실 업무 현황판');});
test('browser and installed PWA use new name and original brand icon',()=>{const h=read('public/index.html');const m=JSON.parse(read('public/manifest.webmanifest'));assert.match(h,/<title>물리치료실 업무 현황판 \| RE:FOUM<\/title>/);assert.equal(m.name,'물리치료실 업무 현황판 | RE:FOUM');assert.equal(m.id,'/care-board');assert.ok(read('public/icon.svg').includes('RE:FOUM'));for(const n of [192,512]){const im=fs.readFileSync('public/icon-'+n+'.png');assert.equal(im.toString('hex',0,8),'89504e470d0a1a0a');}});
test('release version is consistent across app package and API',()=>{const pkg=JSON.parse(read('package.json'));const rel=JSON.parse(read('release.json'));assert.equal(pkg.version,'1.9.12');assert.equal(rel.version,pkg.version);assert.match(read('src/app.js'),/RELEASE_VERSION='1\.9\.12'/);});

// Exact official artwork: the visual variants shown by theme are original SVG bytes.
test('official logo kit color variants and responsive theme switches are present',()=>{
 const tpl=read('src/template.html'),css=read('src/appearance.css');
 for(const variant of ['green','black','white']){
  const original=fs.readFileSync('assets/REFOUM/REFOUM_'+variant+'.svg');
  assert.ok(tpl.includes(original.toString('base64')),variant+' official logo missing');
  assert.match(tpl,new RegExp('refoum-wordmark-'+variant));
 }
 assert.match(css,/data-theme="dark"/);assert.match(css,/refoum-wordmark-white/);
 assert.match(css,/data-contrast="high"/);assert.match(css,/refoum-wordmark-black/);
 assert.ok(tpl.includes('id="headerLogoImage" alt="병원 로고"'));
 assert.ok(tpl.includes('rel="apple-touch-icon"'));
 assert.deepEqual(fs.readFileSync('public/icon-512.png'),fs.readFileSync('assets/REFOUM/REFOUM_icon.png'));
 assert.equal(read('public/icon.svg'),read('assets/REFOUM/REFOUM_icon.svg'));
});
