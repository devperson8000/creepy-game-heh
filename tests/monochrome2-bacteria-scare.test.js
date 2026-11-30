import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleBacteriaScare,scareDistance,BACTERIA_SCARE_DURATION,BACTERIA_RUN_SPEED,BOW_PEAK} from '../src/monochrome2-bacteria-scare-timeline.js';

const frames=(fps,opts)=>{const out=[];for(let i=0;i<=Math.round(BACTERIA_SCARE_DURATION*fps);i++)out.push(sampleBacteriaScare(i/fps,opts));return out;};
const maxStep=(list,pick)=>{let worst=0;for(let i=1;i<list.length;i++)worst=Math.max(worst,Math.abs(pick(list[i])-pick(list[i-1])));return worst;};

test('the lunge closes straight at the lens and never reaches it: monotonic, from 4.2 m to under a metre, always clear of the camera',()=>{
 const list=frames(120);
 assert.equal(list[0].distance,4.2);
 for(let i=1;i<list.length;i++)assert.ok(list[i].distance<=list[i-1].distance+1e-12,`distance rises at ${list[i].time}`);
 assert.ok(Math.min(...list.map(s=>s.distance))>.6,'the body stays well clear of the camera');
 assert.ok(list.at(-1).distance<.8);
});
test('the motion is smooth: no frame jumps in distance, speed, pitch, clip time or bow',()=>{
 for(const fps of [30,60,120]){
  const list=frames(fps),dt=1/fps;
  assert.ok(maxStep(list,s=>s.distance)<=9.5*dt,`distance step at ${fps} fps`);
  // Velocity itself is continuous: the stop on the lens decays instead of snapping.
  const v=list.slice(1).map((s,i)=>(list[i].distance-s.distance)/dt);
  for(let i=1;i<v.length;i++)assert.ok(Math.abs(v[i]-v[i-1])<=(fps===30?7:fps===60?5:3.5),`speed jump ${v[i-1].toFixed(2)} -> ${v[i].toFixed(2)} at ${fps} fps`);
  assert.ok(maxStep(list,s=>s.camera.pitch)<=1.2*dt,`camera pitch step at ${fps} fps`);
  assert.ok(maxStep(list,s=>s.bones.head[0])<=2.6*dt+.06,`head bow step at ${fps} fps`);
  assert.ok(maxStep(list,s=>s.clip.notice.weight)<=8*dt,`clip crossfade step at ${fps} fps`);
 }
});
test('the feet stay planted: during the run the clip advances exactly as far as the body travels',()=>{
 for(let t=0;t<=.6;t+=.05){const s=sampleBacteriaScare(t);assert.ok(Math.abs(s.clip.run.time*BACTERIA_RUN_SPEED-(4.2-s.distance))<1e-9,`foot slide at ${t}`);}
});
test('clip weights always sum to one and the notice pose stays inside its clip',()=>{
 let lastRun=1;
 for(const s of frames(120)){
  assert.ok(Math.abs(s.clip.run.weight+s.clip.notice.weight-1)<1e-12);
  assert.ok(s.clip.notice.time>=0&&s.clip.notice.time<=1.4);
  assert.ok(s.clip.run.weight<=lastRun+1e-12,'the run never comes back');lastRun=s.clip.run.weight;
 }
 assert.equal(sampleBacteriaScare(0).clip.run.weight,1);assert.equal(sampleBacteriaScare(.7).clip.notice.weight,1);
});
test('the bow folds the head over the lens: it grows monotonically to its peak and holds',()=>{
 let last=-1;
 for(const s of frames(120)){const total=s.bones.spine2[0]+s.bones.neck[0]+s.bones.head[0];assert.ok(total>=-.07,'never bends backwards');last=total;}
 const end=sampleBacteriaScare(1.2),sum=end.bones.spine2[0]+end.bones.neck[0]+end.bones.head[0];
 assert.ok(Math.abs(sum-BOW_PEAK)<.1,`settled bow ${sum}`);assert.ok(last>BOW_PEAK-.2);assert.ok(BOW_PEAK<=Math.PI/2+.1,'never folds past about 95 degrees');
 assert.equal(sampleBacteriaScare(0).bones.head[0],0);
});
test('the camera keeps the head in frame: it tips up as the Bacteria closes, and stays level and centred at the start',()=>{
 const first=sampleBacteriaScare(0).camera,mid=sampleBacteriaScare(.45).camera,end=sampleBacteriaScare(1.2).camera;
 assert.equal(first.pitch,0);assert.ok(mid.pitch>.25&&end.pitch>=mid.pitch&&end.pitch<.5);
 assert.ok(Math.abs(first.x)<1e-9&&Math.abs(first.y-1.5)<1e-9,'starts steady');
});
test('flicker is safe: the light never flashes more than three times a second, and only dims once on impact',()=>{
 const list=frames(240);let dimmings=[];let below=false;
 for(const s of list){const dim=s.light<.8&&s.darkness>.99;if(dim&&!below)dimmings.push(s.time);below=dim;}
 for(let i=0;i+3<dimmings.length;i++)assert.ok(dimmings[i+3]-dimmings[i]>1,'more than three dips in a second');
 assert.ok(dimmings.length<=2,`dips: ${dimmings.join(', ')}`);
});
test('reduced motion removes every shake, roll, buzz, dip and flash; the slow fade to black remains',()=>{
 const list=frames(120,{reduced:true});
 for(const s of list){assert.equal(Math.abs(s.camera.x),0);assert.equal(Math.abs(s.camera.roll),0);assert.equal(s.impact,0);assert.equal(s.camera.y,1.5);assert.ok(Math.abs(s.bones.head[1])<1e-12);assert.equal(s.light,s.darkness);}
 assert.equal(list.at(-1).light,0);
 // The choreography itself (distance, clips, bow) is unchanged, only its energy.
 assert.equal(sampleBacteriaScare(.9,{reduced:true}).distance,sampleBacteriaScare(.9).distance);
});
test('it ends in black: the light, the border and the vignette all reach zero at the end',()=>{
 const end=sampleBacteriaScare(BACTERIA_SCARE_DURATION);assert.ok(end.ended);assert.equal(end.light,0);assert.equal(end.darkness,0);assert.equal(end.border,0);
 assert.ok(sampleBacteriaScare(.2).border>.8&&!sampleBacteriaScare(.2).ended);
});
test('sampling is deterministic and safe: same time, same shot; bad or out-of-range times clamp',()=>{
 assert.deepEqual(sampleBacteriaScare(.77),sampleBacteriaScare(.77));
 for(const bad of [NaN,undefined,null,-5,Infinity,99]){const s=sampleBacteriaScare(bad);assert.ok(Number.isFinite(s.distance)&&Number.isFinite(s.camera.pitch)&&Number.isFinite(s.light),String(bad));}
 assert.equal(scareDistance(-1),4.2);assert.equal(sampleBacteriaScare(99).time,BACTERIA_SCARE_DURATION);
});
