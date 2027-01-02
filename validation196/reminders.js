const reminders196=['auto','15','30','45','60','90','120','off'];
function limits(){
 const long=store('rf186:delay')==='long',value=store('rf196:remind');
 const delay=reminders196.includes(value)&&value!=='auto'?value==='off'?Infinity:Number(value)*1000:long?60000:30000;
 return [Math.min(long?30000:15000,delay),delay,Math.max(long?120000:60000,Number.isFinite(delay)?delay:0),long?300000:180000];
}
function remember196(id){
 notified.add(id);
 if(notified.size>300)notified.delete(notified.values().next().value);
}
