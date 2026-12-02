/**
 * The supply run's dialogue: spoken lines and their captions, kept exactly together.
 *
 * What was wrong before: every line was handed to the browser's own queue at its cue time, so one slow voice pushed
 * every later line out of step; network voices (preferred, by score) start late and often never report their end;
 * Chrome drops the end event of an utterance nothing still references; and a line the voice never started left its
 * caption missing or stuck.
 *
 * How it works now:
 *  - One line at a time, in order. A line starts when the film reaches its cue AND the previous line has finished
 *    (plus a short breath), so lines can never overlap or pile up.
 *  - The caption shows on the voice's real start and hides on its real end, so text and speech cannot disagree.
 *  - Every line has a safety net: a voice that has not started in time, or never ends, is cut off cleanly and the
 *    line is shown as a timed caption instead, so every line of dialogue always appears.
 *  - Local voices are preferred (instant start, reliable events); characters get distinct voices, or distinct
 *    pitches when the device has only one.
 *  - A line that would overrun its slot is spoken a little faster, using that voice's measured speed.
 *  - Utterances are held until they finish, and the clock is the film's own, so pausing the film pauses the dialogue.
 */
import {monochrome2DialogueDuration} from './monochrome2-intro-timeline.js';

export const GAP_SECONDS=.28;           // breath between two lines
export const HOLD_SECONDS=.18;          // a caption lingers this long after its voice stops
export const START_TIMEOUT_MS=1800;     // a local voice should start well inside this
export const START_TIMEOUT_NETWORK_MS=3200;
export const SETTLE_MS=180;             // browsers drop a speak() issued right after cancel()
export const MAX_RATE=1.18;
export const MIN_RATE=.9;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

const NOVELTY=/bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|junior|ralph|kathy|fred|deranged|hysterical|pipe/i;
const QUALITY=/enhanced|premium|neural|natural|siri/i;
export const SPEAKER_PROFILES=Object.freeze({
 lead:{names:/daniel|oliver|arthur|aaron|tom|george|david|james|alex|google.*male|microsoft.*(mark|david|george)/i,pitch:.9},
 friend1:{names:/karen|moira|samantha|tessa|fiona|victoria|serena|ava|zoe|susan|allison|google.*female|microsoft.*(zira|hazel|susan)/i,pitch:1.16},
 friend2:{names:/eddy|lee|rishi|matthew|liam|ryan|nathan|evan|google.*male|microsoft.*(guy|ryan|james)/i,pitch:1.02}
});

/** Picks a voice per speaker: local English voices first, distinct where the device allows. */
export function chooseVoices(voices,profiles=SPEAKER_PROFILES){
 const english=(voices||[]).filter(voice=>/^en[-_]/i.test(voice.lang||''));
 const chosen=new Map(),used=new Set();
 if(!english.length)return chosen;
 for(const [key,profile] of Object.entries(profiles)){
  const score=voice=>{
   const name=String(voice.name||'');let value=0;
   if(NOVELTY.test(name))value-=100;
   if(voice.localService)value+=10;else value-=2;
   if(QUALITY.test(name))value+=4;
   if(profile.names.test(name))value+=8;
   if(/^en[-_](GB|AU|US|NZ|IE|ZA|CA)/i.test(voice.lang))value+=2;
   if(voice.default)value+=1;
   if(used.has(voice.name))value-=30;     // prefer a voice nobody else has, but share one rather than fall back to the browser default
   return value;
  };
  const best=english.slice().sort((a,b)=>score(b)-score(a))[0];
  if(best&&score(best)>-50){chosen.set(key,best);used.add(best.name);}
 }
 return chosen;
}

export function createSpeechDirector({
 cues,synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,
 now=()=>performance.now(),setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id),
 onShow=()=>{},onHide=()=>{},estimate=monochrome2DialogueDuration,isVisible=()=>true
}={}){
 const lines=[...cues].sort((a,b)=>a.at-b.at);
 const supported=!!(synth&&typeof Utterance==='function');
 let voices=new Map(),rawVoices=[],epoch=0,next=0,gapUntil=0,lastTime=0,muted=false,disposed=false,paused=false,primed=false,silentOnly=!supported,failures=0;
 let current=null;                       // the line being shown: {cue,mode,started,timers,utterance,startedAt,silentEnd}
 const live=new Set();                   // utterances held until they finish (Chrome drops events of unreferenced ones)
 const speed=new Map();                  // voice name -> seconds per character at rate 1
 const log=[];                           // what happened, for tests and for the launch check
 const note=(type,cue,extra={})=>log.push({type,id:cue?.id,at:lastTime,...extra});

 function refreshVoices(){try{rawVoices=synth?.getVoices?.()??[];voices=chooseVoices(rawVoices);}catch{rawVoices=[];voices=new Map();}}
 if(supported){try{synth.addEventListener?.('voiceschanged',refreshVoices);}catch{}refreshVoices();}

 const clearTimers=line=>{if(!line)return;for(const key of ['start','end','hide'])if(line.timers[key]!=null){clearTimer(line.timers[key]);line.timers[key]=null;}};
 function show(line){if(line.shown)return;line.shown=true;line.shownAt=lastTime;onShow(line.cue);note('show',line.cue,{mode:line.mode});}
 function finish(line,reason){
  if(!line||line.done)return;line.done=true;clearTimers(line);
  if(line.utterance)live.delete(line.utterance);
  if(line.mode==='speech'&&line.started&&reason==='ended'){
   const seconds=(now()-line.startedAt)/1000,chars=Math.max(1,line.cue.text.length);
   if(seconds>.3){speed.set(line.voiceKey,seconds*line.rate/chars);}
  }
  gapUntil=lastTime+GAP_SECONDS;
  note('finish',line.cue,{reason});
  const hideNow=()=>{if(current===line){current=null;}onHide(line.cue);note('hide',line.cue);};
  if(line.shown&&HOLD_SECONDS>0){
   // Keep `current` pointing here until the caption actually leaves, but let the next line start after the gap.
   line.timers.hide=setTimer(hideNow,HOLD_SECONDS*1000);current=current===line?line:current;
  }else hideNow();
  if(current===line&&!line.shown)current=null;
 }
 function silent(line,why){
  line.mode='silent';line.silentEnd=lastTime+Math.max(estimate(line.cue),line.cue.end-line.cue.at);
  if(line.utterance){live.delete(line.utterance);line.utterance=null;}
  note('silent',line.cue,{why});show(line);
 }
 function rateFor(cue,voiceKey){
  const base=clamp(cue.rate??1,MIN_RATE,1.06),perChar=speed.get(voiceKey);
  if(!perChar)return base;
  const target=Math.max(.8,cue.end-cue.at-.12),predicted=perChar*cue.text.length/base;
  return predicted>target?clamp(perChar*cue.text.length/target,base,MAX_RATE):base;
 }
 function speak(line){
  const cue=line.cue,voice=voices.get(cue.voice)??null,voiceKey=voice?.name??'default';
  let utterance;
  try{
   utterance=new Utterance(cue.text);
   if(voice){utterance.voice=voice;utterance.lang=voice.lang;}else utterance.lang='en-US';
   line.rate=rateFor(cue,voiceKey);line.voiceKey=voiceKey;
   utterance.rate=line.rate;utterance.volume=1;
   // With no voice of their own, speakers are told apart by pitch.
   const sharesVoice=!voice||[...voices.values()].filter(v=>v===voice).length>1;
   utterance.pitch=clamp(sharesVoice?(SPEAKER_PROFILES[cue.voice]?.pitch??cue.pitch??1):(cue.pitch??1),.7,1.3);
  }catch(error){failures++;return silent(line,'construct');}
  // A network voice, or a default voice on a device that has nothing but network voices, takes longer to start.
  const slowToStart=voice?!voice.localService:!rawVoices.some(v=>v.localService);
  const mine=epoch;line.utterance=utterance;live.add(utterance);line.mode='speech';
  utterance.onstart=()=>{
   if(mine!==epoch||line.done||line.timedOut)return;
   line.started=true;line.startedAt=now();clearTimer(line.timers.start);line.timers.start=null;failures=0;
   show(line);
   const expected=Math.max(estimate(cue),.8)*1000;
   line.timers.end=setTimer(()=>{note('watchdog-end',cue);try{synth.cancel();}catch{}finish(line,'forced');},expected*1.9+2000);
  };
  utterance.onend=()=>{if(mine!==epoch||line.done)return;finish(line,'ended');};
  utterance.onerror=event=>{
   if(mine!==epoch||line.done)return;
   const error=event?.error??'error';
   if(error==='canceled'||error==='interrupted'){
    // Our own cancels (reset, mute, timeout) are ignored above. This one came from the browser or another page's speech:
    // a line already heard just ends; a line never heard is shown as a timed caption, so no dialogue is ever lost.
    if(line.timedOut)return;
    if(line.started){finish(line,'cut');return;}
    failures++;clearTimers(line);silent(line,'canceled');return;
   }
   if(error==='not-allowed'){silentOnly=true;note('blocked',cue);}
   else failures++;
   if(line.started)finish(line,'error');else{clearTimers(line);silent(line,error);}
  };
  line.timers.start=setTimer(()=>{
   if(mine!==epoch||line.done||line.started)return;
   line.timedOut=true;failures++;note('timeout',cue);
   try{synth.cancel();}catch{}gapUntil=Math.max(gapUntil,lastTime+SETTLE_MS/1000);
   silent(line,'timeout');
  },slowToStart?START_TIMEOUT_NETWORK_MS:START_TIMEOUT_MS);
  try{synth.resume?.();synth.speak(utterance);}
  catch(error){failures++;note('throw',cue);clearTimer(line.timers.start);line.timers.start=null;silent(line,'throw');}
 }
 function begin(cue){
  const line={cue,mode:'speech',started:false,shown:false,done:false,timedOut:false,timers:{start:null,end:null,hide:null},utterance:null,rate:1,voiceKey:'default'};
  current=line;note('begin',cue);
  if(silentOnly||muted||failures>=2||!supported)silent(line,silentOnly||!supported?'unsupported':muted?'muted':'unreliable');
  else speak(line);
 }

 return {
  get supported(){return supported;},
  get log(){return log;},
  get voices(){return voices;},
  get silent(){return silentOnly||failures>=2;},
  get liveCount(){return live.size;},
  /** Call from a real gesture (a click, a key) so the browser lets speech through later. */
  unlock(){
   if(!supported)return false;
   try{synth.resume?.();if(!primed){const primer=new Utterance(' ');primer.volume=0;primer.rate=10;synth.speak(primer);primed=true;}return true;}
   catch{return false;}
  },
  /** Resolves when voices are known (some browsers load them late), or after a short wait. */
  prepare(timeout=1500){
   if(!supported)return Promise.resolve(false);
   refreshVoices();if(voices.size)return Promise.resolve(true);
   return new Promise(resolve=>{
    const finishWait=()=>{try{synth.removeEventListener?.('voiceschanged',finishWait);}catch{}clearTimer(id);refreshVoices();resolve(voices.size>0);};
    const id=setTimer(finishWait,timeout);try{synth.addEventListener?.('voiceschanged',finishWait);}catch{}
   });
  },
  /** Advance with the film's own clock (seconds). Starts the next line when its cue and the previous line allow. */
  update(time){
   if(disposed||paused)return;
   lastTime=Number.isFinite(time)?time:lastTime;
   if(current?.mode==='silent'&&!current.done&&lastTime>=current.silentEnd)finish(current,'timed');
   if(!current&&next<lines.length&&lastTime>=lines[next].at&&lastTime>=gapUntil&&isVisible())begin(lines[next++]);
  },
  /** Back to the start of the film. */
  reset(){
   epoch++;clearTimers(current);if(current?.shown)onHide(current.cue);current=null;next=0;lastTime=0;failures=failures>=2?failures:0;
   live.clear();log.length=0;try{synth?.cancel?.();}catch{}gapUntil=SETTLE_MS/1000;
  },
  setMuted(value){
   const was=muted;muted=!!value;if(muted===was)return;
   if(muted){
    // Mid-line: stop the voice, keep the caption on its timer so the dialogue is still all there to read.
    const line=current;
    if(line&&!line.done&&line.mode==='speech'){epoch++;clearTimers(line);live.clear();try{synth.cancel();}catch{}line.utterance=null;silent(line,'muted');}
    else try{synth?.cancel?.();}catch{}
   }
  },
  pause(){if(paused||disposed)return;paused=true;try{synth?.pause?.();}catch{}},
  resume(){if(!paused)return;paused=false;try{synth?.resume?.();}catch{}},
  dispose(){
   if(disposed)return;disposed=true;epoch++;clearTimers(current);if(current?.shown)onHide(current.cue);current=null;live.clear();
   try{synth?.removeEventListener?.('voiceschanged',refreshVoices);synth?.cancel?.();}catch{}
  },
  /** How many lines have been shown so far (a safety check for the launch tests). */
  get shownCount(){return log.filter(entry=>entry.type==='show').length;}
 };
}
