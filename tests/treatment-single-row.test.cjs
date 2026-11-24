'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../src/bed-board-ui.js'),'utf8'),css=fs.readFileSync(require.resolve('../src/bed-board.css'),'utf8');
test('treatment fit expands list minimum instead of stacking or changing saved column settings',()=>{
 const props=new Map(),classes=new Set(['rb65-micro','rb65-stacked']);let row;
 const rect=w=>({getBoundingClientRect:()=>({width:w}),scrollWidth:w});
 const label=rect(120),name={...rect(120),querySelector:()=>label},tools={children:[rect(60),rect(28)],querySelectorAll:()=>[]},glyph=rect(26),timer=rect(44);
 const list={style:{getPropertyValue:k=>props.get(k)||'',setProperty:(k,v)=>props.set(k,v)},querySelectorAll:()=>[row]};
 row={clientWidth:180,dataset:{},classList:{remove:(...xs)=>xs.forEach(x=>classes.delete(x))},querySelector:k=>({'.rb65-tools':tools,'.rb-treatment-name':name,'.rb-glyph':glyph,'.rb65-time':timer})[k],closest:()=>list};
 const env={getComputedStyle:()=>({paddingLeft:'6',paddingRight:'6',columnGap:'5'}),rb65TextWidth:()=>120};vm.createContext(env);const fit=source.slice(source.indexOf('function rb65Fit(row){'),source.indexOf('\nlet rb65Observer'));vm.runInContext(fit,env);env.rb65Fit(row);
 assert.equal(row.dataset.rbLayout,'inline');assert(!classes.has('rb65-micro'));assert(parseInt(props.get('--rb-single-row-min'))>180);assert.equal(props.has('--rb-treatment-columns'),false);
 assert.doesNotMatch(fit,/classList\.toggle|dataset\.rbLayout=.*stacked/);assert.match(css,/grid-template-areas:"glyph identity time tools"/);assert.match(css,/grid-template-areas:"glyph identity tools"/);assert.match(css,/--rb-min-treatment:var\(--rb-single-row-min,340px\)/);assert.doesNotMatch(css,/grid-template-areas:"identity" "time" "tools"/);
});
test('custom shortcuts preserve order and labels, keep records in more, and obey treatment type/permissions',()=>{
 const e={C:{trackingMode:t=>t.mode,remaining:()=>1000},now:()=>0,workPrefs:{privacy:false}};vm.createContext(e);vm.runInContext(source.slice(source.indexOf('const RB65_ACTIONS='),source.indexOf('function rb65StoreKey')),e);vm.runInContext(source.slice(source.indexOf('function rb65ActionSpec'),source.indexOf('function rb65QuickButton')),e);
 const p=e.rb65Normalize({rows:[{id:'details',place:'direct',label:false},{id:'record',place:'direct'},{id:'site',place:'direct'}]});assert.equal(p.rows[0].id,'details');assert.equal(p.rows[0].place,'direct');assert.equal(p.rows[0].label,false);assert.equal(p.rows[1].place,'more');
 assert(e.rb65Available({mode:'timer',status:'running'},'pause',true));assert(!e.rb65Available({mode:'check',status:'ready'},'timer',true));assert(!e.rb65Available({mode:'timer',status:'running'},'details',false));
});
test('direct treatment detail uses the existing handler and rejects stale revisions',async()=>{
 const t={id:'t',visitId:'v',status:'ready'},calls=[],e={state:{revision:8,sessions:[t]},userCan:()=>true,work19Away:false,largeView:false,clientDirty:false,effInline:false,busy:false,rb65ActionSpec:()=>['board-therapy-full'],boardFreeTarget:()=>({t}),rb65RouteTarget:()=>t,rb65Available:()=>true,showReferenceTreatment:id=>calls.push(id)};vm.createContext(e);vm.runInContext(source.slice(source.indexOf('async function rb65RunQuick'),source.indexOf('function rb65ReadBody')),e);await e.rb65RunQuick({dataset:{id:'t',visit:'v',revision:'7',rb65Quick:'details'}});assert.equal(calls.length,0);await e.rb65RunQuick({dataset:{id:'t',visit:'v',revision:'8',rb65Quick:'details'}});assert.deepEqual(calls,['t']);
});
test('narrow rows return optional shortcuts to more while retaining primary state and restore them after widening',()=>{
 let row;const rect=w=>({hidden:false,getBoundingClientRect(){return {width:this.hidden?0:w}},scrollWidth:w});const primary=rect(60),more=rect(28),aux=[rect(80),rect(80),rect(80)];const tools={children:[primary,...aux,more],querySelectorAll:()=>aux},label=rect(140),name={...rect(140),querySelector:()=>label},glyph=rect(26),list={style:{getPropertyValue:()=>'',setProperty:()=>{}},querySelectorAll:()=>[row]};row={clientWidth:220,dataset:{},classList:{remove:()=>{}},querySelector:k=>({'.rb65-tools':tools,'.rb-treatment-name':name,'.rb-glyph':glyph})[k],closest:()=>list};const e={getComputedStyle:()=>({paddingLeft:'6',paddingRight:'6',columnGap:'5',fontSize:'13'}),rb65TextWidth:()=>140};vm.createContext(e);vm.runInContext(source.slice(source.indexOf('function rb65Fit(row){'),source.indexOf('\nlet rb65Observer')),e);e.rb65Fit(row);assert(aux.some(x=>x.hidden));assert(!primary.hidden&&!more.hidden);row.clientWidth=800;e.rb65Fit(row);assert(aux.every(x=>!x.hidden));assert.equal(row.dataset.rbLayout,'inline');
});
