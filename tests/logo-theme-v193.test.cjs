'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../src/appearance.js');
const root=path.resolve(__dirname,'..');
test('the official REFOUM vector paths are embedded unchanged in the theme recoloring glyphs',()=>{
 const html=fs.readFileSync(path.join(root,'src/template.html'),'utf8');
 const official=fs.readFileSync(path.join(root,'assets/REFOUM/REFOUM_black.svg'),'utf8');
 const paths=[...official.matchAll(/<path d="([^"]+)"\/>/g)].map(m=>m[1]);
 assert.equal(paths.length,7);
 for(const d of paths)assert.ok(html.includes(`d="${d}"`),'Original vector segment missing');
 assert.match(html,/class="refoum-wordmark-recolor"/);
 assert.match(html,/class="refoum-icon-recolor"/);
 assert.match(fs.readFileSync(path.join(root,'src/appearance-ui.js'),'utf8'),/Browser-tab icon follows the same accessible palette/);
 assert.match(html,/id="headerLogoImage" alt="병원 로고"/);
});
test('default logo is linked to UI accent and user can choose fixed original or custom colors',()=>{
 assert.equal(A.normalize().logoColorMode,'theme');
 for(const p of A.PRESETS){const v=A.preset(p.id);const t=A.tokens(v).vars;assert.equal(t['--brand-logo-color'],A.contrastColor(v.accent,t['--surface']));}
 const custom=A.normalize({logoColorMode:'custom',logoColor:'#fa35bd'});assert.equal(A.tokens(custom).vars['--brand-logo-color'],A.contrastColor('#fa35bd','#ffffff'));
 const original=A.tokens({logoColorMode:'original',mode:'dark'}).vars;
 assert.equal(original['--brand-logo-color'],'#ffffff');
});
test('extreme custom logo colors are adjusted for contrast but not written back to settings',()=>{
 for(const mode of ['light','dark'])for(const logoColor of ['#ffffff','#000000','#aabbcc','#ff0000','#00ff00']){
  const p=A.normalize({mode,logoColorMode:'custom',logoColor});
  const tokens=A.tokens(p).vars;
  assert.ok(A.ratio(tokens['--brand-logo-color'],tokens['--surface'])>=4.5);
  assert.ok(A.ratio(tokens['--brand-icon-fg'],tokens['--brand-icon-bg'])>=4.5);
  assert.equal(p.logoColor,logoColor);
 }
});
test('title weights and tracking switch by chosen heading style without changing clinical state',()=>{
 const expectByStyle={brand:['820','-.045em'],clean:['700','-.025em'],strong:['900','-.060em']};
 for(const [style,expect]of Object.entries(expectByStyle)){
  const t=A.tokens({headingStyle:style}).vars;
  assert.deepEqual([t['--brand-heading-weight'],t['--brand-heading-spacing']],expect);
 }
});
test('old v1.5 theme file imports with new brand preferences defaulting safely',()=>{
 const old={type:'CARE_BOARD_APPEARANCE',version:1,settings:{preset:'violet',accent:'#7653ba',tint:'#a295c7',mode:'dark',cardStyle:'flat',radius:20,density:'compact',contrast:'high'}};
 const parsed=A.parse(JSON.stringify(old));assert.equal(parsed.logoColorMode,'theme');assert.equal(parsed.headingStyle,'brand');assert.equal(parsed.logoColor,'#234d42');
 assert.equal(parsed.preset,'violet');
});
test('brand colors and font settings export and import safely without patient information',()=>{
 const state={...A.DEFAULTS,logoColorMode:'custom',logoColor:'#123456',headingStyle:'strong'};
 assert.deepEqual(A.parse(A.serialize(state)),A.normalize(state));
 for(const invalid of [{logoColorMode:'expression(alert(1))'},{logoColor:'url(http://x)'},{headingStyle:'script'},{logoColor:'#fff'}]){
  const payload=JSON.parse(A.serialize(state));Object.assign(payload.settings,invalid);assert.throws(()=>A.parse(JSON.stringify(payload)));
 }
});
test('theme customization leaves patient and treatment state untouched',()=>{
 const initial=A.normalize(),before=JSON.stringify(initial);
 const edited=A.normalize({...initial,logoColorMode:'custom',logoColor:'#0b7a5c',headingStyle:'strong'});
 A.tokens(edited);assert.equal(JSON.stringify(initial),before);
});
