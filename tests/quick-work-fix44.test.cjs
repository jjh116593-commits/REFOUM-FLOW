'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Q=require('../public/quick-work.js');
const read=p=>fs.readFileSync(require('node:path').resolve(__dirname,'..',p),'utf8');
test('Fix44 menus reflect permissions, occupied beds, treatment eligibility and waiting status',()=>{
 const active={visitId:'v',canAdjustTime:true};
 assert.deepEqual(Q.available('bed',active,{view:false,edit:true}),[]);
 assert.deepEqual(Q.available('bed',active,{view:true}),['detail','treatment','memo']);
 assert.deepEqual(Q.available('bed',active,{view:true,edit:true,message:true}),['detail','treatment','move','time','memo','messages']);
 assert.deepEqual(Q.available('bed',{readiness:'cleaning'},{view:true,edit:true}),['detail']);
 assert.deepEqual(Q.available('bed',{readiness:'ready'},{view:true,edit:true}),['detail','assign']);
 assert.deepEqual(Q.available('queue',{status:'waiting',away:{}},{view:true,edit:true}),['detail']);
 assert.deepEqual(Q.available('queue',{status:'admitted'},{view:true,edit:true}),[]);
});
test('Fix44 popup placement fits narrow and large work areas and arrow selection follows grid positions',()=>{
 assert.deepEqual(Q.placement(309,423,190,210,320,432),{left:122,top:214});
 assert.deepEqual(Q.placement(1900,1060,180,150,1920,1080),{left:1732,top:922});
 assert.deepEqual(Q.placement(-30,-40,180,180,320,432),{left:8,top:8});
 const tile=(left,top)=>({getBoundingClientRect:()=>({left,top,width:60,height:30})});
 const a=tile(0,0),b=tile(70,0),c=tile(0,40),d=tile(70,40),cards=[a,b,c,d];
 assert.equal(Q.navigation(cards,a,'ArrowRight'),b);
 assert.equal(Q.navigation(cards,b,'ArrowDown'),d);
 assert.equal(Q.navigation(cards,c,'ArrowLeft'),c);
 assert.equal(Q.navigation(cards,d,'Home'),a);
});
test('Fix44 web event handlers separate single/double/touch and isolate typing, context menu and Escape',()=>{
 let document,timerNo=0;
 const timers=new Map();
 function element(tag){
  return {tagName:tag.toUpperCase(),handlers:{},children:[],dataset:{},style:{},isConnected:true,
   get firstElementChild(){return this.children[0];},offsetWidth:150,offsetHeight:100,
   addEventListener(name,fn){this.handlers[name]=fn;},
   setAttribute(){},removeAttribute(){},contains(n){return this===n||this.children.includes(n);},
   append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];},
   focus(){document.activeElement=this;},select(){this.selected=true;},
   querySelectorAll(){return this.children;},getBoundingClientRect:()=>({left:310,top:399,bottom:430,width:80,height:30}),
   dispatchEvent(e){this.handlers[e.type]?.(e);}};
 }
 const container=element('details'),search=element('input'),card=element('article'),inner=element('button');
 const help=element('dialog');help.showModal=()=>{help.open=true;};
 document={...element('document'),body:element('body'),createElement:element,querySelector:()=>null,getElementById:()=>help};
 card.closest=q=>q==='[data-quick-card]'?card:null;search.closest=q=>q.includes('input')?search:null;inner.closest=q=>q.includes('button')?inner:card;
 container.children.push(card);
 const ctx={window:{},document,innerWidth:320,innerHeight:440,addEventListener(){},Event,
  setTimeout(fn){timers.set(++timerNo,fn);return timerNo;},clearTimeout(n){timers.delete(n);}};
 vm.createContext(ctx);vm.runInContext(read('public/quick-work.js'),ctx);
 const actions=[],h=ctx.window.PTQuickWork.setup({container,search,choose:(_,a)=>actions.push(a),getOptions:()=>['detail','memo']});
 function fire(host,name,patch={}){let cancelled=false;host.handlers[name]({target:card,button:0,clientX:319,clientY:439,preventDefault(){cancelled=true;},...patch});return cancelled;}
 fire(container,'click',{detail:1});assert(h.held());fire(container,'click',{detail:2});fire(container,'dblclick',{detail:2});
 assert.deepEqual(actions,['default']);assert.equal(timers.size,0);
 fire(container,'click',{detail:1});for(const cb of [...timers.values()])cb();timers.clear();assert.deepEqual(actions,['default','detail']);
 fire(container,'click',{detail:1,sourceCapabilities:{firesTouchEvents:true}});assert.equal(actions.at(-1),'detail');
 const before=actions.length;fire(container,'click',{target:inner,detail:1});assert.equal(actions.length,before);
 assert(fire(container,'contextmenu'));const menu=document.body.children[0];assert.equal(menu.hidden,false);assert.equal(menu.style.left,'162px');
 assert(fire(document,'keydown',{key:'Escape',target:menu.children[0]}));assert(menu.hidden);assert.equal(document.activeElement,card);
 assert(!fire(document,'keydown',{target:search,key:'Enter'}));assert(fire(document,'keydown',{key:'f',ctrlKey:true}));assert(container.open);assert(search.selected);
 fire(document,'keydown',{key:'F1',isComposing:true});assert(!help.open);fire(document,'keydown',{key:'F1'});assert(help.open);
});
test('Fix44 FLOW action bridge revalidates visit, edit/message rights and opens existing forms only',async()=>{
 const called=[],userRights=new Set(['view']),bed={id:'b',visitId:'v',patientId:'p',readiness:'ready'};
 const ctx={window:{},IS_TRAINING:false,currentUser:{id:'u'},clientDirty:false,busy:false,sessionEpoch:1,
  userCan:scope=>userRights.has(scope),hasFrontdeskCallDraft:()=>false,maintenanceStatus:{active:false},
  frontdeskMode:false,nextReceptionMode:false,state:{revision:1,beds:[bed],queue:[],sessions:[]},
  api:async()=>({state:ctx.state}),applyState(){},showTransfer:id=>called.push(['move',id]),
  showReferenceNotes:id=>called.push(['memo',id]),showPersistentInbox:id=>called.push(['messages',id]),
  openReportPatient:(id,v)=>called.push(['detail',id,v]),selectBed:id=>called.push(['treatment',id])};
 vm.createContext(ctx);vm.runInContext(read('src/quick-work-flow.js'),ctx);
 const target={kind:'bed',id:'b',visit:'v'};
 await assert.rejects(ctx.window.refoumQuickWorkTarget({...target,action:'move'}),/권한/);
 await assert.rejects(ctx.window.refoumQuickWorkTarget({...target,action:'messages'}),/권한/);
 await assert.rejects(ctx.window.refoumQuickWorkTarget({...target,visit:'previous',action:'detail'}),/변경/);
 await ctx.window.refoumQuickWorkTarget({...target,action:'detail'});
 userRights.add('edit');await ctx.window.refoumQuickWorkTarget({...target,action:'move'});
 await ctx.window.refoumQuickWorkTarget({...target,action:'memo'});
 assert.deepEqual(called,[['detail','p','v'],['move','b'],['memo','b']]);
});
test('Fix44 served SIGNAL assets contain compact controls and a local-only queue projection',()=>{
 const html=read('public/signal.html'),css=read('public/signal.css'),server=read('server/server.cjs');
 assert.match(html,/quick-work\.js\?v=47/);
 assert.match(html,/aria-label="상세 닫기"/);
 assert.match(css,/max-width:calc\(100vw - 16px\)/);
 assert.match(server,/quick=secureLocal&&url\.searchParams\.get\('quick'\)==='1'/);
 assert.match(server,/queues:hasPermission\(user,'call'\)/);
 new vm.Script(read('public/signal.js'));
});
