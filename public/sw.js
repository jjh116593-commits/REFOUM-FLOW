/* No offline patient-data caching. This worker only handles Web Push. */
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
 let p={};try{p=event.data?.json()||{};}catch{}
 const linked=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(p.link||'');
 const expired=linked&&Number.isFinite(p.expiresAt)&&Date.now()>=p.expiresAt;
 const title=!expired&&typeof p.title==='string'?p.title.slice(0,150):'RE:FOUM 업무 알림';
 const body=expired?'유효시간이 지난 알림입니다. 앱에서 상태를 확인하세요.':typeof p.body==='string'?p.body.slice(0,200):'앱에서 알림 내용을 확인하세요.';
 const options={
  body,tag:typeof p.tag==='string'?p.tag.slice(0,120):'therapy-update',
  icon:new URL('icon-192.png',self.registration.scope).href,
  badge:new URL('push-badge-96.png',self.registration.scope).href,
  data:linked?{link:p.link}:{bedNumber:Number.isInteger(p.bedNumber)?p.bedNumber:null,eventId:typeof p.eventId==='string'?p.eventId:null,kind:p.kind||'treatment',callRef:p.callRef,test:p.kind==='test'},
  requireInteraction:linked?!!p.important&&!expired:true,renotify:false
 };
 if(linked&&(p.quiet||expired))options.silent=true;
 else if(linked&&typeof Notification!=='undefined'&&'vibrate' in Notification.prototype)options.vibrate=p.vibrate?[140,70,140]:[];
 event.waitUntil(self.registration.showNotification(title,options));
});
let clickQueue=Promise.resolve();
self.addEventListener('notificationclick',event=>{
 event.notification.close();const bed=event.notification.data?.bedNumber;
 const opening=clickQueue.then(async()=>{
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  const scope=new URL(self.registration.scope);const target=windows.find(w=>{const u=new URL(w.url);return u.origin===scope.origin&&u.pathname===scope.pathname;});
  const link=event.notification.data?.link;
  if(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(link||'')){
   const url=new URL('./',scope);url.searchParams.set('notice',link);
   if(!target){await self.clients.openWindow(url.href);return;}
   try{await target.focus();}catch{}
   // An active client can keep its draft and view. A pre-bootstrap client can
   // instead read the token from the URL after navigating the same window.
   const handled=typeof MessageChannel!=='undefined'&&await new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
    const timer=setTimeout(()=>finish(false),500);
    channel.port1.onmessage=()=>finish(true);
    try{target.postMessage({type:'push-open',link},[channel.port2]);}catch{finish(false);}
   });
   if(!handled){try{const client=await target.navigate(url.href);if(client)await client.focus();}catch{}}
   return;
  }
  const ref=event.notification.data?.callRef;const valid=ref&&['queue','desk'].includes(ref.type)&&typeof ref.id==='string'&&ref.id.length<=128;
  if(target&&!valid){await target.focus();target.postMessage({type:'focus-bed',bedNumber:bed,test:!!event.notification.data?.test});return;}
  const url=new URL('./',self.registration.scope);if(Number.isInteger(bed))url.searchParams.set('bed',String(bed));
  if(valid){if(ref.type==='queue'){url.searchParams.set('queue',ref.id);url.searchParams.set('called',String(ref.at));}else url.searchParams.set('call',ref.id);}
  // Persist the call reference in navigation so startup/login cannot lose a message.
  if(target&&valid){try{const navigated=await target.navigate(url.href);if(navigated){await navigated.focus();return;}}catch{}}
  await self.clients.openWindow(url.href);
 });
 clickQueue=opening.catch(()=>{});
 event.waitUntil(opening);
});
