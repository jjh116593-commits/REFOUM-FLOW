'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
module.exports=function fixture(){
 const saved=new Map(),calls=[],classes=new Set(),surfaceClasses=new Set(),focus=[];
 const surface={classList:{remove:x=>surfaceClasses.delete(x),add:x=>surfaceClasses.add(x)}};
 const box={URLSearchParams,clientDirty:false,busy:false,drag:null,largeView:false,IS_TRAINING:false,frontdeskMode:false,manualWorkMode:false,nextReceptionMode:false,queueCallStation:'therapy',currentUser:{id:'staff'},authenticatedMode:()=>true,
  document:{addEventListener(){},body:{classList:{remove:x=>classes.delete(x),toggle:(x,on)=>on?classes.add(x):classes.delete(x)}}},
  innerWidth:1200,window:{addEventListener(){},scrollY:120,scrollTo:({top})=>{box.window.scrollY=top;}},history:{state:{token:1},replaceState:(state,unused,url)=>{box.nav=url;calls.push('url');}},
  $:s=>s==='#frontdeskSurface'||s==='.shell'?surface:s==='#alarmModal'?{close:()=>calls.push('close-alarm')}:s==='#largeViewButton'?{}:{focus:()=>focus.push(s)},$$:()=>[],
  deviceStorage:{setItem:(k,v)=>saved.set(k,v)},FRONTDESK_HOME_KEY:'home',CARE_STATION_KEY:'station',frontdeskUrl:v=>'?view='+v,toast:()=>calls.push('toast'),
  closePanel:()=>calls.push('close-panel'),closeModal:()=>calls.push('close-modal'),syncAlarm:()=>calls.push('sync-alarm'),processAlerts:()=>calls.push('alerts'),render:()=>calls.push('render'),paintFrontdesk:()=>calls.push('frontdesk'),connectEvents:()=>calls.push('connect:'+box.queueCallStation),requestAnimationFrame:f=>f(),
  location:{assign(){throw Error('Must not reload');}},queueCallVoiceEnabled:true,callVolume:83};
 vm.createContext(box);vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/work-nav.js'),'utf8'),box);vm.runInContext('paintWorkNav=()=>{};setWorkSidebarOpen=()=>{};',box);
 return {box,saved,calls,classes,focus,surfaceClasses};
};
