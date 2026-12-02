import test from 'node:test';
import assert from 'node:assert/strict';
import {wireFinish} from '../src/monochrome2-finish.js';

const fakeRuntime=()=>{const l=[];return {onFinish:f=>l.push(f),finish:()=>l.forEach(f=>f())};};
const tick=()=>new Promise(r=>setTimeout(r,5));
test('Supply Run: the finish event runs the edit once, then hands the game on',async()=>{
 const rt=fakeRuntime(),calls=[];
 await wireFinish(rt,{auto:true,run:async()=>{calls.push('edit');return 'game';},onGame:g=>calls.push('home:'+g)});
 assert.deepEqual(calls,[],'nothing before the finish event');
 rt.finish();rt.finish();await tick();
 assert.deepEqual(calls,['edit','home:game']);
});
test('Supply Run: a failing edit reports instead of hanging',async()=>{
 const rt=fakeRuntime();let err=null;
 await wireFinish(rt,{auto:true,run:async()=>{throw new Error('boom');},onError:e=>{err=e;}});
 rt.finish();await tick();assert.equal(err?.message,'boom');
});
test('preview keeps the title-card handoff and never auto-plays',async()=>{
 const rt=fakeRuntime();let installed=null,ran=0;
 await wireFinish(rt,{auto:false,run:async()=>{ran++;},installHandoff:async()=>(r,o)=>{installed=o;}});
 rt.finish();await tick();assert.equal(ran,0);assert.equal(typeof installed.start,'function');
});
