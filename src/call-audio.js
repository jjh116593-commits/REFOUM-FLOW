/* Independent high-level patient-call signal. Native speech synthesis cannot be routed into Web Audio. */
(function(root){'use strict';
const DURATION=1.25;
function samples(rate=22050,preset="rise"){const data=new Float32Array(Math.ceil(rate*DURATION));const bursts=preset==="soft"?[[0,.40,660],[.55,.45,880]]:preset==="ding"?[[0,.45,1047],[.60,.45,784]]:[[0,.30,880],[.38,.30,1175],[.76,.36,1480]];
 for(const [start,duration,hz] of bursts){const n=Math.floor(duration*rate),begin=Math.floor(start*rate);for(let i=0;i<n;i++){const t=i/rate,env=Math.min(1,t/.012,(duration-t)/.025);data[begin+i]+=env*(Math.sin(2*Math.PI*hz*t)+.30*Math.sin(2*Math.PI*hz*2*t)+.16*Math.sin(2*Math.PI*hz*3*t));}}
 let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));for(let i=0;i<data.length;i++)data[i]*=.96/(peak||1);return data;
}
class Player{
 constructor(factory){this.factory=factory;this.context=null;this.gain=null;this.source=null;this.buffer=null;this.volume=100;this.enabled=false;}
 setPreset(preset){this.preset=["rise","soft","ding"].includes(preset)?preset:"rise";this.buffer=null;}
 configure(volume){this.volume=Math.min(100,Math.max(0,Number(volume)||0));if(this.gain)this.gain.gain.setValueAtTime(this.volume/100,this.context.currentTime);}
 async unlock(){if(!this.context){this.context=this.factory();this.gain=this.context.createGain();this.gain.connect(this.context.destination);this.configure(this.volume);}await this.context.resume();this.enabled=this.context.state==='running';if(!this.enabled)throw Error('호출벨 재생을 허용하려면 호출 소리 켜기를 다시 눌러주세요.');}
 stop(){if(this.source){try{this.source.stop();this.source.disconnect();}catch{}this.source=null;}}
 play(){if(!this.enabled||this.context?.state!=='running'||this.volume===0)return 0;this.stop();if(!this.buffer){const data=samples(22050,this.preset);this.buffer=this.context.createBuffer(1,data.length,22050);this.buffer.getChannelData(0).set(data);}const s=this.context.createBufferSource();s.buffer=this.buffer;s.connect(this.gain);this.source=s;s.onended=()=>{try{s.disconnect();}catch{}if(this.source===s)this.source=null;};s.start();return DURATION;}
}
const api={DURATION,samples,Player};if(typeof module==='object'&&module.exports)module.exports=api;else root.PTCallAudio=api;
})(typeof window!=='undefined'?window:globalThis);
