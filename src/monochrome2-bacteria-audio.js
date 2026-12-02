/**
 * The Bacteria's voice, cut from the supplied recordings (scripts/assets/cut-bacteria-audio.sh):
 *  - knock    one burst of seven knocks, positional, each time the sim counts a new knock;
 *  - notice   the sting when it first sees or hears you, positional;
 *  - chase    a looping growl bed that follows it while it hunts, louder as it closes in, muffled by walls;
 *  - jumpscare the scream when it catches you (not positional: it is in your face).
 * Everything is optional: if a file or the audio context is missing the round plays on silently.
 */
export const BACTERIA_SOUNDS=Object.freeze({
 knock:'/audio/monochrome2/bacteria/knock.mp3',
 notice:'/audio/monochrome2/bacteria/notice.mp3',
 chase:'/audio/monochrome2/bacteria/chase.mp3',
 jumpscare:'/audio/monochrome2/bacteria/jumpscare.mp3'
});
// These are intentionally stronger than the original mix. A dedicated compressor below
// catches peaks so the louder one-shots do not produce harsh digital clipping.
/** The knock clip raises the arm by ~0.3 s and raps from ~0.6 s; the 7-knock sound starts there on every loop. */
export const KNOCK_CLIP_CUE=.6;
/** If audio is not ready at the cue it is retried until this point in the loop (the burst is ~1.3 s), then skipped to stay in sync. */
export const KNOCK_CLIP_RETRY_END=1.2;
export const BACTERIA_AUDIO=Object.freeze({range:34,knockRange:30,noticeRange:38,chaseGain:3.4,knockGain:4,noticeGain:1,scareGain:4});
/** Distance -> 0..1 gain: full inside 2 m, silent at `range`, a steady curve in between. */
export const proximityGain=(distance,range)=>!Number.isFinite(distance)||distance>=range?0:Math.pow(Math.max(0,Math.min(1,(range-Math.max(2,distance))/(range-2))),1.6);
export function createBacteriaAudio({onError=()=>{},urls=BACTERIA_SOUNDS}={}){
 let context=null,master=null,limiter=null,listener=null,disposed=false,loop=null,loopGain=null,loopPan=null,loopFilter=null,scare=null;
 const buffers={},loading=new Map(),last={knocks:0,notices:0},abort=new AbortController(),playing=new Set();
 let pendingKnocks=0,nextKnockAt=0,lastClip=-1,knockPlayed=false;
 function output(){return limiter??master;}
 function load(name){
  if(buffers[name])return Promise.resolve(buffers[name]);
  if(!loading.has(name))loading.set(name,fetch(urls[name],{signal:abort.signal}).then(r=>{if(!r.ok)throw new Error(`Bacteria sound ${name} failed (${r.status})`);return r.arrayBuffer();}).then(b=>context.decodeAudioData(b)).then(b=>{buffers[name]=b;return b;}).catch(e=>{if(!disposed)onError(e);return null;}));
  return loading.get(name);
 }
 function panner(source){
  const p=context.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=3;p.rolloffFactor=1.2;p.maxDistance=60;
  p.positionX.value=source.x;p.positionY.value=source.y??1.2;p.positionZ.value=source.z;return p;
 }
 function shot(name,source,gain,range){
  const buffer=buffers[name];if(!buffer||!context||context.state!=='running')return false;
  const level=(source?proximityGain(Math.hypot(source.x-listener.x,source.z-listener.z),range):1)*gain;if(!Number.isFinite(level)||level<=.003)return false;
  const src=context.createBufferSource();src.buffer=buffer;const g=context.createGain();g.gain.value=level;src.connect(g);
  if(source){const p=panner(source);g.connect(p);p.connect(output());src.onended=()=>{p.disconnect();g.disconnect();playing.delete(src);};}else{g.connect(output());src.onended=()=>{g.disconnect();playing.delete(src);};}
  playing.add(src);src.start();return true;
 }
 function ensureLoop(){
  if(loop||!buffers.chase||!context)return;
  loop=context.createBufferSource();loop.buffer=buffers.chase;loop.loop=true;
  // A short loop-point crossfade is baked into the file's fades; keep the join soft with a gentle low-pass when walls are in the way.
  loopFilter=context.createBiquadFilter();loopFilter.type='lowpass';loopFilter.frequency.value=18000;
  loopGain=context.createGain();loopGain.gain.value=0;loopPan=context.createPanner();loopPan.panningModel='HRTF';loopPan.distanceModel='inverse';loopPan.refDistance=4;loopPan.rolloffFactor=1;
  loop.connect(loopFilter);loopFilter.connect(loopGain);loopGain.connect(loopPan);loopPan.connect(output());loop.start();
 }
 return {
  attach(ctx,out){if(disposed||context||!ctx)return;context=ctx;master=out;
   // Keep the Bacteria mix on its own dynamics-controlled path. Spatial panning and
   // distance attenuation happen before this stage, so the positional sound remains intact.
   if(typeof ctx.createDynamicsCompressor==='function'){
    limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=0;limiter.ratio.value=20;limiter.attack.value=.003;limiter.release.value=.12;limiter.connect(master);
   }
   for(const n of Object.keys(urls))void load(n);
  },
  /** Call every frame with the Bacteria's state and the listener. */
  update({listener:l,source,mode,knocks=0,notices=0,knockClip=null,paused=false,occluded=false,delta=1/60}){
   if(disposed||!context||!l)return;listener=l;
   if(paused){if(loopGain)loopGain.gain.setTargetAtTime(0,context.currentTime,.05);pendingKnocks=0;last.knocks=knocks;last.notices=notices;return;}
   const at={x:source.x,y:1.2,z:source.z};
   // The knock animation and counter run before the sound file is guaranteed to finish loading.
   // Hold knock events briefly and play them only while the matching knock animation is active.
   const newKnocks=Math.max(0,Math.floor(knocks-last.knocks));
   if(newKnocks)pendingKnocks=Math.min(8,pendingKnocks+newKnocks);
   last.knocks=knocks;
   if(Number.isFinite(knockClip)&&mode==='knock'){
    // Locked to the actor's knock animation: one burst per loop once the arm reaches the wall. If the sound or the
    // audio context is not ready yet, try again each frame until the retry window ends; `knockPlayed` stops doubles.
    if(lastClip>=0&&knockClip<lastClip-.5)knockPlayed=false; // the clip looped
    if(!knockPlayed&&knockClip>=KNOCK_CLIP_CUE&&knockClip<=KNOCK_CLIP_RETRY_END){
     if(!buffers.knock)void load('knock').catch(()=>{});
     else if(shot('knock',at,BACTERIA_AUDIO.knockGain*(occluded?.55:1),BACTERIA_AUDIO.knockRange))knockPlayed=true;
    }
    lastClip=knockClip;pendingKnocks=0;
   }else if(mode!=='knock'){lastClip=-1;knockPlayed=false;pendingKnocks=0;}
   else if(pendingKnocks>0&&buffers.knock&&context.state==='running'&&context.currentTime>=nextKnockAt){
    if(shot('knock',at,BACTERIA_AUDIO.knockGain*(occluded?.55:1),BACTERIA_AUDIO.knockRange)){
     pendingKnocks--;nextKnockAt=context.currentTime+1.0;
    }
   }
   if(notices>last.notices){shot('notice',at,BACTERIA_AUDIO.noticeGain*(occluded?.6:1),BACTERIA_AUDIO.noticeRange);}
   last.notices=notices;
   const hunting=mode==='chase'||mode==='notice';ensureLoop();
   if(loopGain){
    const distance=Math.hypot(source.x-l.x,source.z-l.z),target=hunting?proximityGain(distance,BACTERIA_AUDIO.range)*BACTERIA_AUDIO.chaseGain*(occluded?.5:1):0;
    loopGain.gain.setTargetAtTime(target,context.currentTime,hunting?.12:.35);
    loopFilter.frequency.setTargetAtTime(occluded?1400:18000,context.currentTime,.12);
    loopPan.positionX.value=at.x;loopPan.positionY.value=at.y;loopPan.positionZ.value=at.z;
   }
   const L=context.listener,yaw=l.yaw??0;
   if(L.positionX){L.positionX.value=l.x;L.positionY.value=l.y??1.6;L.positionZ.value=l.z;L.forwardX.value=-Math.sin(yaw);L.forwardY.value=0;L.forwardZ.value=-Math.cos(yaw);L.upX.value=0;L.upY.value=1;L.upZ.value=0;}
  },
  /** The scream, when the Bacteria catches you. */
  jumpscare(){if(disposed||!context)return;try{scare?.stop();}catch{}if(loopGain)loopGain.gain.setTargetAtTime(0,context.currentTime,.02);scare=shot('jumpscare',null,BACTERIA_AUDIO.scareGain,Infinity)??null;},
  get ready(){return !!buffers.chase&&!!buffers.knock&&!!buffers.jumpscare;},
  dispose(){disposed=true;abort.abort();for(const s of playing){try{s.stop();}catch{}}playing.clear();try{loop?.stop();}catch{}loop?.disconnect();loopFilter?.disconnect();loopGain?.disconnect();loopPan?.disconnect();limiter?.disconnect();limiter=null;loop=null;}
 };
}
