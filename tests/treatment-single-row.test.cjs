'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../src/bed-board-ui.js'),'utf8'),css=fs.readFileSync(require.resolve('../src/bed-board.css'),'utf8');
test('treatment fit expands list minimum instead of stacking or changing saved column settings',()=>{
 const props=new Map(),classes=new Set(['rb65-micro','rb65-stacked']);let row;
 const rect=w=>({getBoundingClientRect:()=>({width:w}),scrollWidth:w});
 const label=rect(120),name={...rect(120),querySelector:()=>label},tools={children:[rect(60),rect(28)]},glyph=rect(26),timer=rect(44);
 const list={style:{getPropertyValue:k=>props.get(k)||'',setProperty:(k,v)=>props.set(k,v)},querySelectorAll:()=>[row]};
 row={clientWidth:180,dataset:{},classList:{remove:(...xs)=>xs.forEach(x=>classes.delete(x))},querySelector:k=>({'.rb65-tools':tools,'.rb-treatment-name':name,'.rb-glyph':glyph,'.rb65-time':timer})[k],closest:()=>list};
 const env={getComputedStyle:()=>({paddingLeft:'6',paddingRight:'6',columnGap:'5'}),rb65TextWidth:()=>120};vm.createContext(env);const fit=source.slice(source.indexOf('function rb65Fit(row){'),source.indexOf('\nlet rb65Observer'));vm.runInContext(fit,env);env.rb65Fit(row);
 assert.equal(row.dataset.rbLayout,'inline');assert(!classes.has('rb65-micro'));assert(parseInt(props.get('--rb-single-row-min'))>180);assert.equal(props.has('--rb-treatment-columns'),false);
 assert.doesNotMatch(fit,/classList\.toggle|dataset\.rbLayout=.*stacked/);assert.match(css,/grid-template-areas:"glyph identity time tools"/);assert.match(css,/grid-template-areas:"glyph identity tools"/);assert.match(css,/--rb-min-treatment:var\(--rb-single-row-min,340px\)/);assert.doesNotMatch(css,/grid-template-areas:"identity" "time" "tools"/);
});
