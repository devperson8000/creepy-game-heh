import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpeechDirector,chooseVoices,GAP_SECONDS,HOLD_SECONDS,START_TIMEOUT_MS,START_TIMEOUT_NETWORK_MS,MAX_RATE} from '../src/monochrome2-speech.js';
import {MONOCHROME2_DIALOGUE,monochrome2DialogueDuration} from '../src/monochrome2-intro-timeline.js';

/* ------------------------------------------------------------------ a fake speech engine and clock */
const LOCAL=(name,lang='en-GB')=>({name,lang,localService:true,default:false});
const NET=(name,lang='en-GB')=>({name,lang,localService:false,default:false});

/**
 * Runs the director against a fake browser speech engine on a virtual clock.
 * secPerChar: how fast the voice talks; startDelay: ms before it starts; the flags break it in the ways real ones break.
 */
function world({voices=[LOCAL('Daniel'),LOCAL('Samantha','en-US'),LOCAL('Karen','en-AU')],secPerChar=.062,startDelay=90,neverStart=false,neverEnd=false,notAllowed=false,throwOnSpeak=false,noSynth=false,cues=MONOCHROME2_DIALOGUE,fps=60}={}){
 let ms=0,id=0,offset=0;const timers=new Map(),log={shows:[],hides:[],spoken:[],maxQueue:0,cancels:0};
 const schedule=(fn,delay)=>{const key=++id;timers.set(key,{at:ms+delay,fn,key});return key;};
 const cancelTimer=key=>timers.delete(key);
 const queue=[];let speaking=null;
 const synth={
  listeners:{},getVoices:()=>voices,addEventListener(t,f){(this.listeners[t]??=[]).push(f);},removeEventListener(t,f){this.listeners[t]=(this.listeners[t]||[]).filter(x=>x!==f);},
  resume(){},pause(){log.paused=(log.paused||0)+1;},
  speak(u){
   if(throwOnSpeak)throw new Error('speak failed');
   if(u.volume===0)return;                                    // the silent primer
   log.spoken.push({u,text:u.text,voice:u.voice?.name??null,rate:u.rate,pitch:u.pitch,queuedAt:ms});queue.push(u);log.maxQueue=Math.max(log.maxQueue,queue.length+(speaking?1:0));pump();
  },
  cancel(){
   log.cancels++;const pending=[...(speaking?[speaking]:[]),...queue];queue.length=0;
   if(speaking){cancelTimer(speaking.endKey);cancelTimer(speaking.startKey);}speaking=null;
   for(const u of pending)schedule(()=>u.onerror?.({error:'canceled'}),0);    // browsers report a cancel asynchronously
  }
 };
 function pump(){
  if(speaking||!queue.length)return;
  const u=queue.shift();speaking=u;const entry=log.spoken.find(s=>s.u===u);
  if(notAllowed){u.startKey=schedule(()=>{speaking=null;u.onerror?.({error:'not-allowed'});pump();},10);return;}
  if(neverStart)return;
  u.startKey=schedule(()=>{
   entry.startedAt=ms;u.onstart?.();
   if(neverEnd)return;
   u.endKey=schedule(()=>{entry.endedAt=ms;speaking=null;u.onend?.();pump();},u.text.length*secPerChar/u.rate*1000);
  },startDelay);
 }
 function Utterance(text){this.text=text;this.volume=1;this.rate=1;this.pitch=1;this.voice=null;}
 const director=createSpeechDirector({
  cues,synth:noSynth?undefined:synth,Utterance:noSynth?undefined:Utterance,now:()=>ms,setTimer:schedule,clearTimer:cancelTimer,
  onShow:cue=>log.shows.push({id:cue.id,at:ms/1000,film:ms/1000}),onHide:cue=>log.hides.push({id:cue.id,at:ms/1000})
 });
 const run=(untilSeconds,{each=()=>{}}={})=>{
  const step=1000/fps,stop=untilSeconds*1000;
  while(ms<stop){
   ms+=step;
   const due=[...timers.values()].filter(t=>t.at<=ms).sort((a,b)=>a.at-b.at||a.key-b.key);
   for(const t of due){if(timers.has(t.key)){timers.delete(t.key);t.fn();}}
   each(ms/1000);director.update(ms/1000-offset);
  }
 };
 return {director,synth,log,run,timers,get ms(){return ms;},restartFilm(){offset=ms/1000;}};
}
const ids=list=>list.map(x=>x.id);
const allIds=MONOCHROME2_DIALOGUE.map(c=>c.id);
const frame=1/60+1e-9;

/* ------------------------------------------------------------------ the dialogue itself */
test('the dialogue data is all there: 8 lines, 3 speakers, in order, none empty, windows increasing',()=>{
 assert.equal(MONOCHROME2_DIALOGUE.length,8);
 assert.deepEqual(new Set(MONOCHROME2_DIALOGUE.map(c=>c.voice)),new Set(['lead','friend1','friend2']));
 for(let i=0;i<8;i++){const c=MONOCHROME2_DIALOGUE[i];assert.ok(c.text.trim().length>10,c.id);assert.ok(c.end>c.at,c.id);if(i)assert.ok(c.at>MONOCHROME2_DIALOGUE[i-1].at,c.id+' is after the line before');}
 assert.ok(MONOCHROME2_DIALOGUE.at(-1).end<44.2,'every line finishes before the lead reaches the bottom of the stairs (about 44.2 s)');
});

/* ------------------------------------------------------------------ the healthy case */
test('healthy: every line shows once, in order, and each caption appears exactly when its voice starts',()=>{
 const w=world();w.run(48);
 assert.deepEqual(ids(w.log.shows),allIds);assert.deepEqual(ids(w.log.hides),allIds);
 assert.equal(w.log.spoken.length,8,'spoken once each: no retries, no duplicates');
 w.log.spoken.forEach((s,i)=>{
  assert.ok(s.startedAt!==undefined&&s.endedAt!==undefined,'line '+i+' was spoken to the end');
  assert.ok(Math.abs(w.log.shows[i].at*1000-s.startedAt)<1,`caption ${i} shows at the voice's start`);
  const hideAfter=w.log.hides[i].at*1000-s.endedAt;assert.ok(hideAfter>=HOLD_SECONDS*1000-20&&hideAfter<=HOLD_SECONDS*1000+40,`caption ${i} leaves ${hideAfter.toFixed(0)} ms after the voice ends`);
 });
});
test('healthy: lines never overlap and the browser never has more than one to hold; a breath separates them',()=>{
 const w=world();w.run(48);
 assert.equal(w.log.maxQueue,1,'only ever one utterance in the browser at a time');
 for(let i=1;i<8;i++){
  assert.ok(w.log.shows[i].at>=w.log.hides[i-1].at,`caption ${i} appears after caption ${i-1} has gone`);
  const gap=w.log.spoken[i].startedAt/1000-w.log.spoken[i-1].endedAt/1000;assert.ok(gap>=GAP_SECONDS-.03,`line ${i} waits a breath (${gap.toFixed(2)} s)`);
 }
 assert.equal(w.director.liveCount,0,'nothing left held once the dialogue is done');
});
test('healthy: no line starts before its cue, and none runs late enough to feel out of sync',()=>{
 const w=world();w.run(48);
 MONOCHROME2_DIALOGUE.forEach((cue,i)=>{
  const shown=w.log.shows[i].at;assert.ok(shown>=cue.at-frame,`${cue.id} is not early`);
  assert.ok(shown-cue.at<=1.6,`${cue.id} is ${(shown-cue.at).toFixed(2)} s after its cue`);
 });
 assert.ok(w.log.hides.at(-1).at<36,'the whole dialogue is done well before the stairs');
});
test('healthy: characters have distinct voices, and a line is spoken with its own text',()=>{
 const w=world();w.run(48);
 const voiceOf=speaker=>new Set(w.log.spoken.filter((s,i)=>MONOCHROME2_DIALOGUE[i].voice===speaker).map(s=>s.voice));
 for(const sp of ['lead','friend1','friend2'])assert.equal(voiceOf(sp).size,1,sp+' keeps one voice');
 assert.equal(new Set(['lead','friend1','friend2'].map(sp=>[...voiceOf(sp)][0])).size,3,'three different voices');
 w.log.spoken.forEach((s,i)=>assert.equal(s.text,MONOCHROME2_DIALOGUE[i].text));
});

/* ------------------------------------------------------------------ slow and late voices */
test('a slow voice never causes overlap or pile-up, speeds later lines up within limits, and still delivers every line',()=>{
 const w=world({secPerChar:.092});w.run(60);
 assert.deepEqual(ids(w.log.shows),allIds);assert.equal(w.log.maxQueue,1);
 const rates=w.log.spoken.map(s=>s.rate);assert.ok(Math.max(...rates)<=MAX_RATE+1e-9,'never faster than the cap');assert.ok(Math.max(...rates.slice(1))>rates[0],'later lines are sped up once the voice speed is known');
 for(let i=1;i<8;i++)assert.ok(w.log.shows[i].at>=w.log.hides[i-1].at);
});
test('a network voice that starts a second late still has its captions locked to its speech',()=>{
 const voices=[NET('Google UK English Male'),NET('Google UK English Female'),NET('Google US English','en-US')];
 const w=world({voices,startDelay:1100});w.run(60);
 assert.deepEqual(ids(w.log.shows),allIds);
 w.log.spoken.forEach((s,i)=>assert.ok(Math.abs(w.log.shows[i].at*1000-s.startedAt)<1,'caption '+i+' follows the voice'));
 assert.equal(w.director.silent,false,'a late voice is still used');
});
test('a voice that is far too late is cut off, its caption still appears, and it never speaks over a later line',()=>{
 const w=world({voices:[LOCAL('Daniel')],startDelay:START_TIMEOUT_MS+3000});w.run(80);
 assert.deepEqual(ids(w.log.shows),allIds,'every line still appears');
 assert.equal(new Set(ids(w.log.shows)).size,8,'and only once');
 assert.equal(w.director.silent,true,'after two failures the rest are timed captions instead of speech arriving late');
 const first=w.log.shows[0];assert.ok(first.at>=MONOCHROME2_DIALOGUE[0].at+START_TIMEOUT_MS/1000-.05,'shown when the safety net fires, not before');
 assert.ok(w.log.spoken.length<=3,'it stops trying to speak');
});
test('network voices get a longer grace than local ones',()=>{
 assert.ok(START_TIMEOUT_NETWORK_MS>START_TIMEOUT_MS);
 const w=world({voices:[NET('Google UK English Male')],startDelay:START_TIMEOUT_MS+600});w.run(60);
 assert.equal(w.director.silent,false,'1.8 s late is fine for a network voice');assert.deepEqual(ids(w.log.shows),allIds);
});

/* ------------------------------------------------------------------ broken engines */
test('a voice that never starts: every caption still appears on schedule and nothing is stuck',()=>{
 const w=world({neverStart:true});w.run(60);
 assert.deepEqual(ids(w.log.shows),allIds);assert.deepEqual(ids(w.log.hides),allIds);assert.equal(w.director.silent,true);
 for(let i=1;i<8;i++)assert.ok(w.log.shows[i].at>=w.log.hides[i-1].at,'no overlap');
 assert.equal(w.director.liveCount,0);
});
test('a voice that starts but never reports its end is cut off cleanly and the next line carries on',()=>{
 const w=world({neverEnd:true});w.run(120);
 assert.deepEqual(ids(w.log.shows),allIds);assert.deepEqual(ids(w.log.hides),allIds);
 assert.ok(w.director.log.some(e=>e.type==='watchdog-end'),'the safety net fired');assert.ok(w.log.cancels>=1);
});
test('speech blocked by the browser (no click yet): captions carry the dialogue and no error escapes',()=>{
 const w=world({notAllowed:true});w.run(60);
 assert.deepEqual(ids(w.log.shows),allIds);assert.equal(w.director.silent,true);assert.equal(w.log.spoken.length,1,'it does not keep asking');
});
test('a speech engine that throws is survived',()=>{
 const w=world({throwOnSpeak:true});assert.doesNotThrow(()=>w.run(60));assert.deepEqual(ids(w.log.shows),allIds);
});
test('no speech engine at all: captions only, on schedule, in order, never overlapping',()=>{
 const w=world({noSynth:true});w.run(60);
 assert.equal(w.director.supported,false);assert.deepEqual(ids(w.log.shows),allIds);assert.deepEqual(ids(w.log.hides),allIds);
 MONOCHROME2_DIALOGUE.forEach((cue,i)=>assert.ok(w.log.shows[i].at>=cue.at-frame));
 for(let i=1;i<8;i++)assert.ok(w.log.shows[i].at>=w.log.hides[i-1].at);
 assert.equal(w.director.unlock(),false);
});
test('a line cancelled by the browser before it was heard is not lost',()=>{
 const w=world();let cancelled=false;
 w.run(2,{each:t=>{if(!cancelled&&w.log.spoken.length===1&&w.log.spoken[0].startedAt===undefined){cancelled=true;w.synth.cancel();}}});
 w.run(60);assert.deepEqual(ids(w.log.shows),allIds);
});

/* ------------------------------------------------------------------ controls */
test('muting mid-line stops the voice but keeps the caption and the rest of the dialogue; unmuting brings speech back',()=>{
 const w=world();w.run(2);w.director.setMuted(true);
 assert.ok(w.log.cancels>=1,'the voice stopped');const spokenBefore=w.log.spoken.length;
 w.run(18);assert.equal(w.log.spoken.length,spokenBefore,'nothing is spoken while muted');
 w.director.setMuted(false);w.run(60);
 assert.deepEqual(ids(w.log.shows),allIds,'every line was still shown');assert.ok(w.log.spoken.length>spokenBefore,'speech returned for later lines');
 const set=new Set(ids(w.log.shows));assert.equal(set.size,8,'no line twice');
});
test('reset starts the dialogue over cleanly, and the old run cannot leak events into the new one',()=>{
 const w=world();w.run(10);assert.ok(w.log.shows.length>=2);
 const stillShowing=w.log.shows.length-w.log.hides.length;
 w.director.reset();w.restartFilm();
 assert.equal(w.log.shows.length-w.log.hides.length,0,'the caption that was on screen is cleared'+(stillShowing?'':' (none was)'));
 w.log.shows.length=0;w.log.hides.length=0;w.log.spoken.length=0;
 w.run(w.ms/1000+48);
 assert.deepEqual(ids(w.log.shows),allIds,'all 8 again, in order');assert.deepEqual(ids(w.log.hides),allIds,'and each leaves once');
 assert.equal(w.log.spoken.length,8,'the cancelled old utterance did not come back');
});
test('pausing the film pauses the dialogue; resuming carries on',()=>{
 const w=world();w.run(6);const shown=w.log.shows.length;w.director.pause();
 const heard=w.log.spoken.length;w.run(40);
 assert.ok(w.log.spoken.length<=heard+1,'no new lines start while paused');
 w.director.resume();assert.ok(w.log.paused>=1);
});
test('disposing silences everything and is safe to repeat',()=>{
 const w=world();w.run(3);w.director.dispose();w.director.dispose();const shows=w.log.shows.length;w.run(40);
 assert.equal(w.log.shows.length,shows,'nothing shows after dispose');assert.equal(w.director.liveCount,0);
});
test('a hidden tab never starts a line',()=>{
 let visible=false;const calls=[];
 const synth={getVoices:()=>[],addEventListener(){},removeEventListener(){},resume(){},cancel(){},speak(){calls.push('speak');}};
 function U(t){this.text=t;}
 const d=createSpeechDirector({cues:MONOCHROME2_DIALOGUE,synth,Utterance:U,now:()=>0,setTimer:()=>1,clearTimer(){},isVisible:()=>visible});
 d.update(5);assert.deepEqual(calls,[]);visible=true;d.update(5);assert.deepEqual(calls,['speak']);
});

/* ------------------------------------------------------------------ voices */
test('voice choice: local English voices, distinct per character, never novelty or foreign voices',()=>{
 const voices=[NET('Google UK English Male'),LOCAL('Daniel'),LOCAL('Samantha','en-US'),LOCAL('Karen','en-AU'),LOCAL('Fred','en-US'),LOCAL('Albert','en-US'),LOCAL('Bad News','en-US'),LOCAL('Amelie','fr-CA'),LOCAL('Zarvox','en-US')];
 const chosen=chooseVoices(voices);
 assert.equal(chosen.size,3);const names=[...chosen.values()].map(v=>v.name);assert.equal(new Set(names).size,3,'distinct');
 for(const v of chosen.values()){assert.ok(v.localService,v.name+' is local');assert.match(v.lang,/^en/);assert.doesNotMatch(v.name,/Fred|Albert|Bad News|Zarvox/);}
 assert.equal(chosen.get('lead').name,'Daniel');
});
test('voice choice: with only one voice everyone shares it but is told apart by pitch; with none the default voice is pitched per character',()=>{
 const one=world({voices:[LOCAL('Daniel')]});one.run(48);
 const pitchOf=sp=>new Set(one.log.spoken.filter((s,i)=>MONOCHROME2_DIALOGUE[i].voice===sp).map(s=>s.pitch));
 assert.equal(new Set(['lead','friend1','friend2'].map(sp=>[...pitchOf(sp)][0])).size,3,'three pitches');
 const none=world({voices:[]});none.run(48);assert.ok(none.log.spoken.every(s=>s.voice===null));assert.equal(new Set(none.log.spoken.map(s=>s.pitch)).size,3);
 assert.ok([...one.log.spoken,...none.log.spoken].every(s=>s.pitch>=.7&&s.pitch<=1.3),'within the range browsers allow');
 assert.equal(chooseVoices([]).size,0);assert.equal(chooseVoices([LOCAL('Amelie','fr-CA')]).size,0);assert.equal(chooseVoices(undefined).size,0);
});
test('voices that arrive late (some browsers load them after the page) are picked up before the first line',async()=>{
 let voices=[];const listeners=[];let n=0;
 const synth={getVoices:()=>voices,addEventListener:(t,f)=>listeners.push(f),removeEventListener(){},resume(){},cancel(){},speak(u){n++;}};
 function U(t){this.text=t;}
 const timers=[];const d=createSpeechDirector({cues:MONOCHROME2_DIALOGUE,synth,Utterance:U,now:()=>0,setTimer:(fn,ms)=>{timers.push(fn);return timers.length;},clearTimer(){}});
 const waiting=d.prepare(5000);voices=[LOCAL('Daniel'),LOCAL('Samantha','en-US'),LOCAL('Karen','en-AU')];listeners.forEach(f=>f());
 assert.equal(await waiting,true);assert.equal(d.voices.size,3);
});
test('the safety margins are sane relative to the dialogue',()=>{
 for(const cue of MONOCHROME2_DIALOGUE)assert.ok(monochrome2DialogueDuration(cue)<8,cue.id);
 assert.ok(GAP_SECONDS>HOLD_SECONDS,'a caption has left before the next line starts');
});
