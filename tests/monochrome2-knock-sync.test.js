import test from 'node:test';
import assert from 'node:assert/strict';
import {createBacteriaAudio,KNOCK_CLIP_CUE,KNOCK_CLIP_RETRY_END} from '../src/monochrome2-bacteria-audio.js';

function fakeContext(){
 const started=[];
 const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){}});
 const node=()=>({connect(){},disconnect(){}});
 return {started,state:'running',currentTime:0,
  listener:{positionX:param(),positionY:param(),positionZ:param(),forwardX:param(),forwardY:param(),forwardZ:param(),upX:param(),upY:param(),upZ:param()},
  decodeAudioData:async()=>({duration:1.65}),
  createGain:()=>({...node(),gain:param()}),
  createPanner:()=>({...node(),positionX:param(),positionY:param(),positionZ:param()}),
  createBiquadFilter:()=>({...node(),frequency:param()}),
  createBufferSource:()=>({...node(),loop:false,start(){started.push(1);},stop(){}})};
}
test('the knock sound plays once per knock-clip loop, when the arm reaches the wall',async()=>{
 const realFetch=globalThis.fetch;globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
 try{
  const ctx=fakeContext(),audio=createBacteriaAudio();audio.attach(ctx,node());
  await new Promise(r=>setTimeout(r,20));
  const base={listener:{x:0,z:0,yaw:0},source:{x:3,z:0},mode:'knock',knocks:0};
  const run=clip=>audio.update({...base,knockClip:clip});
  run(0);const base0=ctx.started.length; // the looping chase bed starts once, silently
  for(const t of [.2,.4,.55])run(t);
  assert.equal(ctx.started.length,base0,'silent while the arm is still rising');
  run(KNOCK_CLIP_CUE+.02);assert.equal(ctx.started.length,base0+1,'one burst as the raps begin');
  for(const t of [1,2,2.9])run(t);assert.equal(ctx.started.length,base0+1,'no repeats within the loop');
  for(const t of [0,.3,.62])run(t);assert.equal(ctx.started.length,base0+2,'one burst on the next loop');
  audio.update({...base,mode:'roam',knockClip:null});run(.7);
 }finally{globalThis.fetch=realFetch;}
});
function node(){return {connect(){},disconnect(){}};}

test('if audio is not ready at the cue it retries, plays exactly once, and gives up once it would be late',async()=>{
 const realFetch=globalThis.fetch;globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)});
 try{
  const ctx=fakeContext(),audio=createBacteriaAudio();audio.attach(ctx,node());await new Promise(r=>setTimeout(r,20));
  const base={listener:{x:0,z:0,yaw:0},source:{x:3,z:0},mode:'knock',knocks:0};
  const run=clip=>audio.update({...base,knockClip:clip});
  run(0);const n0=ctx.started.length;
  ctx.state='suspended';                       // the context is not running yet
  for(const t of [.62,.7,.8])run(t);assert.equal(ctx.started.length,n0,'nothing plays while audio is not ready');
  ctx.state='running';run(.9);assert.equal(ctx.started.length,n0+1,'plays as soon as audio is ready');
  for(const t of [.95,1,1.1,1.5,2.5])run(t);assert.equal(ctx.started.length,n0+1,'never doubles');
  for(const t of [0,.3])run(t);ctx.state='suspended';run(KNOCK_CLIP_RETRY_END+.05);ctx.state='running';
  run(1.5);assert.equal(ctx.started.length,n0+1,'too late in the loop: skipped, not played out of sync');
  for(const t of [2.9,0,.5,.65])run(t);assert.equal(ctx.started.length,n0+2,'the next loop plays normally');
 }finally{globalThis.fetch=realFetch;}
});
