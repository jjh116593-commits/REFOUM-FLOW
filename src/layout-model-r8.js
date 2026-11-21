// Presentation preferences only. Never accepts or stores clinical data.
(function(root){
 const defaults=()=>({version:1,enabled:false,board:'default',summary:'default',clock:'default',panels:['appointments','alerts','journal'],menus:{}});
 function order(saved,known){return [...new Set([...(Array.isArray(saved)?saved:[]).filter(x=>known.includes(x)),...known])];}
 function normalize(raw){const d=defaults(),x=raw&&typeof raw==='object'?raw:{};for(const k of ['board','summary','clock']){const choices=k==='board'?['default','swap','above']:k==='summary'?['default','panel']:['default','beds','panel'];if(choices.includes(x[k]))d[k]=x[k];}d.enabled=x.enabled===true;d.panels=order(x.panels,d.panels);if(x.menus&&typeof x.menus==='object')for(const [k,v]of Object.entries(x.menus)){if(/^(groups|items:[\w-]+:\d+)$/.test(k)&&Array.isArray(v))d.menus[k]=[...new Set(v.filter(x=>typeof x==='string'&&/^[\w-]+$/.test(x)))].slice(0,150);}return d;}
 function move(list,id,offset){const out=[...list],i=out.indexOf(id),j=i+offset;if(i>=0&&j>=0&&j<out.length)[out[i],out[j]]=[out[j],out[i]];return out;}
 function before(list,id,target){const out=list.filter(x=>x!==id),at=out.indexOf(target);if(at<0)out.push(id);else out.splice(at,0,id);return out;}
 function compareMinimum(columns){return columns.reduce((n,c)=>n+({date:44,number:28,chart:52,name:72,start:44,end:44,therapy:28,note:84,body:70,staff:54,status:54}[c.kind]||50),0);}
 const api={defaults,order,normalize,move,before,compareMinimum};if(typeof module==='object'&&module.exports)module.exports=api;else root.PTLayout8=api;
})(typeof window==='object'?window:globalThis);
