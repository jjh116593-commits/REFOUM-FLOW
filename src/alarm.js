/* Per-device audio. A looped AudioBuffer plays until explicit acknowledgement;
 * hiding a dialog never stops the loop. Does not control phone OS push sounds.
 * Custom files stay on this browser; decoding support is browser-dependent. */
(function(root){'use strict';
const SOUNDS=[
 {id:'custom',name:'업로드한 알림음',description:'이 브라우저에 저장한 파일 · 파일 등록 후 선택',notes:[],tone:'sine'},
 {id:'clinic',name:'선명한 교대 비프',description:'높고 낮은 전자음을 번갈아 · 기본 추천',notes:[[0,880,.28],[.34,1320,.28],[.68,880,.28],[1.02,1320,.28],[1.54,880,.28],[1.88,1320,.28],[2.22,880,.28],[2.56,1320,.28]],tone:'pulse'},
 {id:'attention',name:'강조형 3연속 호출',description:'긴 세 번의 호출 · 약 4초마다 반복',notes:[[0,1046,.56],[.7,1046,.56],[1.4,1318,.76],[2.36,1046,.56]],tone:'pulse'},
 {id:'doorbell',name:'또렷한 이중 벨',description:'풍부한 배음 · 반복되는 딩동 패턴',notes:[[0,784,.55],[.58,1047,.68],[1.55,784,.55],[2.13,1047,.68]],tone:'strongbell'},
 {id:'chime',name:'맑은 차임',description:'부드러운 높은 3음',notes:[[0,784,.32],[.38,988,.38],[.82,1175,.65]],tone:'bell'},
 {id:'dingdong',name:'딩동 벨',description:'익숙한 두 음의 알림',notes:[[0,880,.6],[.68,660,.85]],tone:'bell'},
 {id:'beep',name:'3회 비프',description:'짧고 또렷한 전자음',notes:[[0,880,.16],[.28,880,.16],[.56,880,.16]],tone:'sine'},
 {id:'rise',name:'상승 멜로디',description:'단계적으로 높아지는 4음',notes:[[0,523,.21],[.27,659,.21],[.54,784,.21],[.81,1047,.48]],tone:'bell'},
 {id:'low',name:'낮은 알림',description:'차분한 중저음 두 번',notes:[[0,392,.4],[.55,494,.6]],tone:'sine'}
];
const DEFAULTS={sound:'clinic',volume:55};
function normalize(v){return {sound:SOUNDS.some(x=>x.id===v?.sound)?v.sound:DEFAULTS.sound,volume:Number.isFinite(Number(v?.volume))&&v?.volume!==null?Math.max(0,Math.min(100,Math.round(Number(v.volume)))):DEFAULTS.volume};}
function samples(id,sampleRate=22050){
 const sound=SOUNDS.find(x=>x.id===id&&x.id!=='custom')||SOUNDS.find(x=>x.id==='clinic'),data=new Float32Array(Math.ceil(sampleRate*4));
 for(const [start,hz,duration]of sound.notes){
  const begin=Math.floor(start*sampleRate),length=Math.floor(duration*sampleRate);
  for(let i=0;i<length;i++){
   const t=i/sampleRate,attack=Math.min(1,t/.012),tail=Math.min(1,(duration-t)/.045),decay=sound.tone==='bell'?Math.exp(-3.2*t/duration):1;
   const base=Math.sin(2*Math.PI*hz*t);
   const strong=['pulse','strongbell'].includes(sound.tone);
   const harmonic=strong?.28*Math.sin(2*Math.PI*hz*2*t)+.13*Math.sin(2*Math.PI*hz*3*t):(sound.tone==='bell'?.18*Math.sin(2*Math.PI*hz*2.002*t):0);
   const envelope=sound.tone==='strongbell'?Math.exp(-1.4*t/duration):decay;
   data[begin+i]+=(base+harmonic)*attack*tail*envelope*(strong?.67:.22);
  }
 }
 // Headroom prevents clipping even at 100% volume; speaker loudness is hardware-dependent.
 let peak=0;for(const x of data)peak=Math.max(peak,Math.abs(x));if(peak>.88){const k=.88/peak;for(let i=0;i<data.length;i++)data[i]*=k;}
 return data;
}
class Player{
 constructor(contextFactory){this.factory=contextFactory;this.context=null;this.gain=null;this.source=null;this.previewSource=null;this.options={...DEFAULTS};this.enabled=false;this.pending=false;this.buffers=new Map();}
 ensureContext(){if(!this.context){this.context=this.factory();this.gain=this.context.createGain();this.gain.connect(this.context.destination);this.applyVolume();}}
 async decodeCustom(bytes){this.ensureContext();if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>10*1024*1024)throw Error('10MB 이하 음성 파일을 선택하세요.');const decoded=await this.context.decodeAudioData(bytes.slice(0));if(!Number.isFinite(decoded.duration)||decoded.duration<0.1||decoded.duration>30)throw Error('알림음은 0.1~30초 길이로 준비하세요.');const buffer=this.context.createBuffer(Math.min(2,decoded.numberOfChannels),Math.ceil((decoded.duration+1)*decoded.sampleRate),decoded.sampleRate);for(let c=0;c<buffer.numberOfChannels;c++)buffer.getChannelData(c).set(decoded.getChannelData(c));return buffer;}
 setCustom(buffer){this.buffers.set('custom',buffer);if(this.options.sound==='custom'){this.stopLoop();this.stopPreview();this.sync();}}
 clearCustom(){this.buffers.delete('custom');if(this.options.sound==='custom')this.configure({...this.options,sound:'clinic'});}
 async unlock(){
  if(!this.context){this.context=this.factory();this.gain=this.context.createGain();this.gain.connect(this.context.destination);this.applyVolume();}
  await this.context.resume();this.enabled=this.context.state==='running';if(!this.enabled)throw new Error('브라우저가 소리 재생을 허용하지 않았습니다. 소리 켜기를 다시 눌러주세요.');this.sync();
 }
 applyVolume(){if(this.gain)this.gain.gain.setValueAtTime(this.options.volume/100,this.context.currentTime);}
 configure(value){const before=this.options.sound;this.options=normalize(value);this.applyVolume();if(before!==this.options.sound){this.stopLoop();this.stopPreview();}this.sync();}
 buffer(){if(this.options.sound==='custom'&&!this.buffers.has('custom')){const data=samples('clinic'),buffer=this.context.createBuffer(1,data.length,22050);buffer.getChannelData(0).set(data);return buffer;}if(!this.buffers.has(this.options.sound)){const data=samples(this.options.sound),buffer=this.context.createBuffer(1,data.length,22050);buffer.getChannelData(0).set(data);this.buffers.set(this.options.sound,buffer);}return this.buffers.get(this.options.sound);}
 makeSource(loop){const source=this.context.createBufferSource();source.buffer=this.buffer();source.loop=loop;source.connect(this.gain);source.start();return source;}
 setPending(value){this.pending=!!value;this.sync();}
 sync(){if(this.pending&&this.enabled&&this.context?.state==='running'){this.stopPreview();if(!this.source)this.source=this.makeSource(true);}else this.stopLoop();}
 stopSource(source){if(source){try{source.stop();}catch{}try{source.disconnect();}catch{}}}
 stopLoop(){this.stopSource(this.source);this.source=null;}
 stopPreview(){this.stopSource(this.previewSource);this.previewSource=null;}
 preview(){if(!this.enabled||this.context?.state!=='running')return;if(this.pending){this.sync();return;}this.stopPreview();const source=this.makeSource(false);this.previewSource=source;source.onended=()=>{try{source.disconnect();}catch{}if(this.previewSource===source)this.previewSource=null;};}
 mute(){this.enabled=false;this.stopLoop();this.stopPreview();}
 get looping(){return !!this.source;}
}
const api={SOUNDS,DEFAULTS,normalize,samples,Player};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PTAlarm=api;
})(typeof window!=='undefined'?window:globalThis);
