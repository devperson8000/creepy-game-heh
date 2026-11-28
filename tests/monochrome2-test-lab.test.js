import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {PLACES,resolvePlace,applyStage,INTERACTIONS,targetIdOf,approachSpot,ASSETS,ASSET_SOURCE_FILES,ENTITIES,STAGE,STAGES,BACTERIA_CLIPS,HAZMAT_CLIPS,INTRO_SHOTS,firstMonochromeVisit} from '../src/monochrome2-test-catalog.js';
import {createBackroomsRound,canMoveRound,roundTarget} from '../src/backrooms-round.js';
import {createLevelZero,canWalkLevelZero} from '../src/backrooms-layout.js';
import {canWalkPit,PITFALLS} from '../src/backrooms-pitfalls.js';
import {MONSTER_MODES} from '../src/monochrome2-monster.js';
import {BACTERIA_MODES} from '../src/monochrome2-bacteria.js';
import {sampleMonochrome2} from '../src/monochrome2-intro-timeline.js';
import {runTests,summarize,formatReport,TestFailure} from '../src/monochrome2-test-runner.js';

const map=createLevelZero(),base=(x,z)=>canWalkLevelZero(map,x,z);
const glb=f=>{const b=readFileSync(new URL('../public'+f,import.meta.url)),len=b.readUInt32LE(12);return JSON.parse(b.subarray(20,20+len).toString());};

test('every lab place is a standable spot at the progress it needs',()=>{
 for(const p of PLACES){const q=resolvePlace(p),r=applyStage(createBackroomsRound(),q.stage);assert.ok(canMoveRound(r,q.x,q.z,base,{y:q.y}),p.id+' is not standable');}
 assert.equal(new Set(PLACES.map(p=>p.id)).size,PLACES.length);
});
test('the lab covers every map area and each end of the route',()=>{
 for(const a of map.areas)assert.ok(PLACES.some(p=>Math.hypot(p.x-a.x,p.z-a.z)<1),'area '+a.name+' has no place');
 for(const id of ['pit-beams-middle','pit-exit-door','vent-mouth','flashlight-table','stair-top','alt-door','house-kitchen','house-vent'])assert.ok(PLACES.some(p=>p.id===id),id);
});
test('every interaction can be approached and shows its prompt',()=>{
 const ids=new Set();
 for(const i of INTERACTIONS){
  const r=applyStage(createBackroomsRound(),i.stage),t=[...r.parts,r.ladder,r.key,r.door,r.flashlight,r.rope,r.pitExitDoor,r.ventButton,r.vent,r.altDoor].find(x=>x.id===targetIdOf(i));
  assert.ok(t,i.id);ids.add(targetIdOf(i));if(i.climbing)continue;
  const y=i.layer==='lower'?PITFALLS.floorY:0,sp=approachSpot(t,(x,z)=>canMoveRound(r,x,z,base,{y}));assert.ok(sp,i.id);
  const got=roundTarget(r,{x:sp.x,z:sp.z,y},sp.yaw,()=>true);assert.equal(got?.id,targetIdOf(i),i.id);assert.match(got.label,i.expect,i.id);
 }
 for(const id of ['part-1','part-2','part-3','part-4','ladder','key','door','flashlight','rope','pit-exit-door','vent-button','vent','alt-door'])assert.ok(ids.has(id),'no lab test for interaction '+id);
});
test('assets: every file exists, clips match the models, and no asset URL used by Monochrome 2 is missing from the lab',()=>{
 for(const a of ASSETS.filter(a=>a.url))assert.ok(existsSync(new URL('../public'+a.url,import.meta.url)),a.url);
 for(const a of ASSETS.filter(a=>a.kind==='model')){const names=glb(a.url).animations.map(c=>c.name);for(const c of a.clips)assert.ok(names.includes(c),a.url+' lacks clip '+c);assert.deepEqual([...names].sort(),[...a.clips].sort(),a.url+' has clips the lab does not test');}
 const known=new Set(ASSETS.map(a=>a.url).filter(Boolean));
 for(const f of ASSET_SOURCE_FILES){const src=readFileSync(new URL('../src/'+f,import.meta.url),'utf8');for(const m of src.matchAll(/['"`](\/(?:models|audio|images)\/[A-Za-z0-9_./-]+\.(?:glb|mp3|wav|png|webp))['"`]/g))assert.ok(known.has(m[1]),f+' uses '+m[1]+' which the lab does not test');}
 assert.deepEqual([...BACTERIA_CLIPS].sort(),glb('/models/backrooms/bacteria.glb').animations.map(c=>c.name).sort());
 assert.deepEqual(HAZMAT_CLIPS.map(c=>c.clip).sort(),glb('/models/backrooms/hazmat.glb').animations.map(c=>c.name).sort());
});
test('entities: every slot and behaviour is covered',()=>{
 assert.deepEqual(ENTITIES.map(e=>e.id),['monochrome','monochrome-lower','bacteria']);
 assert.deepEqual(ENTITIES[0].modes,MONSTER_MODES);assert.deepEqual(ENTITIES[2].modes,BACTERIA_MODES);
 for(const e of ENTITIES)for(const m of e.modes)assert.ok(m in e.speeds,e.id+' has no show speed for '+m);
});
test('stage spots are clear floor and the intro timeline hits every shot',()=>{
 const u=STAGE.upper;for(const p of [u.player,u.actor])assert.ok(canWalkLevelZero(map,p.x,p.z,.6));
 const l=STAGE.lower;for(const p of [l.player,l.actor])assert.ok(canWalkPit(p.x,p.z,PITFALLS.floorY));
 const shots=new Set();for(let t=0;t<=78;t+=.05)shots.add(sampleMonochrome2(t).shot);assert.deepEqual([...shots].sort(),[...INTRO_SHOTS].sort());
 const v=firstMonochromeVisit();assert.ok(v.start>=300&&v.end>v.start);assert.equal(STAGES.length,7);
});
test('runner: pass, fail, skip, timeout and cleanup',async()=>{
 const frames=new Set(),env={onFrame:f=>{frames.add(f);return()=>frames.delete(f);},paused:()=>false,realNow:()=>performance.now(),shot:async()=>null,reset:async()=>{}};
 const timer=setInterval(()=>{for(const f of [...frames])f(.05);},5);let cleaned=0;
 const tests=[
  {id:'a',suite:'s',name:'ok',run:async c=>{c.cleanup(()=>cleaned++);await c.sim(.2);c.expect(true);}},
  {id:'b',suite:'s',name:'bad',run:async c=>{c.equal(1,2,'num');}},
  {id:'c',suite:'s',name:'skip',run:c=>c.skip('nope')},
  {id:'d',suite:'s',name:'boom',run:()=>{throw new Error('x');}},
  {id:'e',suite:'s',name:'slow',timeout:.05,run:()=>new Promise(()=>{})}
 ];
 const res=await runTests(tests,env);clearInterval(timer);
 assert.deepEqual(res.map(r=>r.status),['pass','fail','skip','error','fail']);assert.equal(cleaned,1);
 assert.equal(summarize(res).bad,3);assert.match(formatReport(tests,res),/\[FAIL\] bad .*expected 2, got 1/);
});
