// Aggregate process counters only. One sample/minute, most recent eight hours.
const samples196=[];
function sampleResources196(at){
 const {rss,heapUsed}=process.memoryUsage();
 const m={minute:Math.floor(at/60000),rss:Math.round(rss/1048576),heap:Math.round(heapUsed/1048576)};
 const last=samples196.at(-1);
 if(last&&last.minute>m.minute)samples196.length=0;
 if(samples196.at(-1)?.minute===m.minute)samples196.pop();
 samples196.push(m);
 while(samples196.length>480||samples196[0].minute<m.minute-479)samples196.shift();
}
function resourceReport196(){
 const samples=samples196.slice();
 return {samples,peakRSS:Math.max(0,...samples.map(v=>v.rss)),peakHeap:Math.max(0,...samples.map(v=>v.heap))};
}
