'use strict';
importScripts('./rules.js');
self.onmessage=e=>{
 const {task,args}=e.data;
 if(!['reply','puzzle','hint'].includes(task))return;
 try{self.postMessage({result:RFGameRules[task](...args)});}
 catch{self.postMessage({error:'게임 계산을 마치지 못했습니다. 다시 시도해 주세요.'});}
};
