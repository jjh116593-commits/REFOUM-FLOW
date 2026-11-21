/* TEST ONLY. Opaque-origin renderer substitute, not a native IndexedDB test. */
(function(){
 const data=new Map(),clone=x=>x===undefined?undefined:JSON.parse(JSON.stringify(x));
 function transaction(){let pending=0,scheduled=false;const tx={aborted:false,writes:[],done:false,abort(){if(this.done)return;this.aborted=true;setTimeout(()=>this.onabort?.(),0);},objectStore(name){if(!data.has(name))data.set(name,new Map());const request=fn=>{const r={};pending++;setTimeout(()=>{if(tx.aborted)return;try{r.result=fn();r.onsuccess?.();}catch(e){r.error=e;r.onerror?.();tx.abort();}pending--;complete();},0);return r;};return {get:key=>request(()=>clone(data.get(name).get(key))),put(value,key){tx.writes.push([name,key,clone(value)]);complete();},delete(key){tx.writes.push([name,key,undefined]);complete();},getAllKeys:()=>request(()=>[...data.get(name).keys()])};}};
 function complete(){if(scheduled||tx.done||tx.aborted)return;scheduled=true;setTimeout(()=>{scheduled=false;if(pending||tx.done||tx.aborted)return;tx.done=true;for(const[n,k,v]of tx.writes){if(v===undefined)data.get(n).delete(k);else data.get(n).set(k,clone(v));}tx.oncomplete?.();},0);}return tx;}
 const db={createObjectStore(name){if(!data.has(name))data.set(name,new Map());},transaction};
 Object.defineProperty(window,'indexedDB',{configurable:true,value:{open(){const r={};setTimeout(()=>{r.result=db;if(!data.size)r.onupgradeneeded?.();r.onsuccess?.();},0);return r;}}});
 window.__testStore={read:()=>clone(data.get('board')?.get('current')),snapshots:()=>[...data.get('snapshots')?.keys()||[]]};
})();
