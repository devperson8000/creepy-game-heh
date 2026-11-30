import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ASSETS,PLACES,resolvePlace,INTERACTIONS,targetIdOf,approachSpot,applyStage,STAGES,ENTITIES,STAGE,HAZMAT_CLIPS,BACTERIA_CLIPS,expectedBacteriaClip,DOWNED_BY,INTRO_SHOTS} from './monochrome2-test-catalog.js';
import {canMoveRound,roundTarget,createBackroomsRound} from './backrooms-round.js';
import {canWalkLevelZero} from './backrooms-layout.js';
import {PITFALLS,canWalkPit,isLowerRoute,gridX,gridZ} from './backrooms-pitfalls.js';
import {BACKROOMS_PLAYER_MODEL} from './backrooms-player-config.js';
import {createBackroomsPlayer} from './backrooms-player.js';
import {createBackroomsTeam} from './backrooms-team.js';
import {createHazmatPoseRig} from './hazmat-pose-rig.js';
import {createMonochrome2Actor} from './monochrome2-actor.js';
import {createBacteriaActor} from './monochrome2-bacteria-actor.js';
import {createRebuiltMonochrome} from './mechanical-head.js';
import {createJumpscare} from './jumpscare.js';
import {loadBacteriaJumpscare,BACTERIA_SCARE_DURATION} from './monochrome2-bacteria-jumpscare.js';
import {createNextLevelPeek,PEEK_SECONDS} from './next-level-peek.js';
import {createMonochrome2Telegraph} from './monochrome2-telegraph.js';
import {createMonsterAudio,MONSTER_SOUND_URL} from './monster-audio.js';
import {yawToward,VENT_STAGE,exitSolids,sphereHitsBox,EXIT_CAMERA_RADIUS,CRAWL_SEQUENCE,BUTTON_SEQUENCE} from './monochrome2-exit-layout.js';
import {planRope,ropeClimbPose,ropeHands,ROPE_CLIMB_SECONDS} from './monochrome2-rope.js';
import {lowerRoute,flashlightDistance,fallSites,STAIR_FOOT} from './backrooms-lower-route.js';
import {MONSTER_MODES} from './monochrome2-monster.js';
import {BACTERIA_MODES} from './monochrome2-bacteria.js';
import {tierFromRound,tierSpeed,tierCount,TEAM,BACTERIA} from './monochrome2-tuning.js';
import {initTeamPlayer,downPlayer,revivePlayer,tickTeam,settleTeam,teamWon,teamFailed} from './monochrome2-team.js';
import {downedPose} from './monochrome2-downed-pose.js';
import {sampleMonochrome2,sampleMonochrome2Actors,MONOCHROME2_DURATION,MONOCHROME2_DIALOGUE,monochrome2DialogueDuration} from './monochrome2-intro-timeline.js';

const cache=new Map();
const loadGLB=url=>{if(!cache.has(url))cache.set(url,new GLTFLoader().loadAsync(url).catch(e=>{cache.delete(url);throw e;}));return cache.get(url);};
async function decodeAudio(url){
 const res=await fetch(url);if(!res.ok)throw new Error(url+' → HTTP '+res.status);
 const Ctx=window.OfflineAudioContext||window.webkitOfflineAudioContext,buf=await new Ctx(1,1,44100).decodeAudioData(await res.arrayBuffer());
 let peak=0;const d=buf.getChannelData(0);for(let i=0;i<d.length;i+=17)peak=Math.max(peak,Math.abs(d[i]));
 return {duration:buf.duration,rate:buf.sampleRate,channels:buf.numberOfChannels,peak};
}
const base=lab=>(x,z)=>canWalkLevelZero(lab.world.map,x,z);
const T3=(suite,id,name,run,extra={})=>({suite,id:suite+'.'+id,name,run,...extra});
const finiteBox=(b,msg,ctx)=>{ctx.finite([b.min.x,b.min.y,b.min.z,b.max.x,b.max.y,b.max.z],msg);return b.max.y-b.min.y;};

/** Monochrome's visits are scheduled from a random source that keeps running across resets, so find the window by scanning forward. */
export function seekMonochromeVisit(lab,{from=300,to=1500}={}){
 const e=lab.encounter;
 for(let t=from;t<to;t+=4){lab.time=t;lab.simulate(.05);if(e.entityState.mode!=='dormant')return t;}
 return null;
}
export function buildSuites(lab,{spawnRig,switchRig}={}){
 const tests=[],add=t=>tests.push(t);
 const roundTargetFor=(r,id)=>[...r.parts,r.ladder,r.key,r.door,r.flashlight,r.rope,r.pitExitDoor,r.ventButton,r.vent,r.altDoor].find(t=>t.id===id);
 const spotFor=(r,t,y)=>approachSpot(t,(x,z)=>canMoveRound(r,x,z,base(lab),{y})&&(y<-.25||x>=41.5||(canWalkLevelZero(lab.world.map,x,z,.5)&&lab.encounter.simulation.clear({x,z},t))));
 const go=async(ctx,p,{frames=3}={})=>{const q=resolvePlace(p);applyStage(lab.round,q.stage);lab.teleport(q);await ctx.frames(frames);return q;};
 const stageAt=async(ctx,layer)=>{const s=STAGE[layer];if(layer==='lower')applyStage(lab.round,'door');lab.teleport(s.player);await ctx.frames(3);return s;};
 const puppet=(ctx,fn)=>ctx.cleanup(lab.onBeforeRender(fn));
 const analyser=ctx=>{const c=lab.context;if(!c||!lab.master)ctx.skip('The game audio has not started: click any lab button first.');const a=c.createAnalyser();a.fftSize=2048;lab.master.connect(a);ctx.cleanup(()=>{try{lab.master.disconnect(a);}catch{}});const buf=new Float32Array(a.fftSize);return ()=>{a.getFloatTimeDomainData(buf);let s=0;for(const v of buf)s+=v*v;return Math.sqrt(s/buf.length);};};
 const ensureAudio=ctx=>{if(!lab.context)ctx.skip('The game audio context does not exist yet.');return lab.context.resume().then(()=>{if(lab.context.state!=='running')ctx.skip('Browser blocked audio (click a lab button first).');});};

 /* ============================== ASSETS ============================== */
 for(const a of ASSETS.filter(a=>a.kind==='model'))add(T3('assets',a.id,a.url,async ctx=>{
  const gltf=await loadGLB(a.url),clips=gltf.animations.map(c=>c.name);let skinned=0,bones=[];
  gltf.scene.traverse(o=>{if(o.isSkinnedMesh)skinned++;if(o.isBone)bones.push(o.name);});
  for(const c of a.clips)ctx.expect(clips.includes(c),'missing animation clip "'+c+'" (has '+clips.join(', ')+')');
  ctx.expect(skinned>0,'no skinned mesh');
  const h=finiteBox(new T.Box3().setFromObject(gltf.scene),'model bounds',ctx);
  ctx.note(a.used+' · clips: '+clips.join(', ')+' · '+bones.length+' bones · native height '+h.toFixed(2)+' m');
  if(a.bones)for(const b of a.bones)ctx.expect(bones.some(n=>new RegExp(b+'(\\d+)?$','i').test(n.replace(/[^a-z0-9]/gi,''))),'bone "'+b+'" not found');
  if(a.id==='hazmat-suit'){
   const {clone}=await import('three/addons/utils/SkeletonUtils.js'),m=clone(gltf.scene),g=new T.Group();g.add(m);
   const rig=createHazmatPoseRig(g,m);ctx.expect(rig,'the hazmat pose rig could not bind to the skeleton');
   for(const gait of ['idle','walk','run','crouchwalk'])rig.update(1/60,gait);ctx.finite(rig.state,'pose rig state');
  }
 }));
 add(T3('assets','jumpscare-mouth','/images/jumpscare-mouth.png',async ctx=>{
  const img=new Image();img.src='/images/jumpscare-mouth.png';await img.decode();
  ctx.expect(img.naturalWidth>0&&img.naturalHeight>0,'image has no size');ctx.note(img.naturalWidth+'×'+img.naturalHeight+' px');
 }));
 for(const a of ASSETS.filter(a=>a.kind==='audio'))add(T3('assets',a.id,a.url,async ctx=>{
  const r=await decodeAudio(a.url);ctx.expect(r.duration>.1,'audio is empty');ctx.expect(r.peak>.002,'audio is silent');
  ctx.note(a.used+' · '+r.duration.toFixed(2)+' s · '+r.rate+' Hz · '+r.channels+' ch · peak '+r.peak.toFixed(2));
 }));
 add(T3('assets','metal-head','Procedural: metal-head body',async ctx=>{
  const rig=createRebuiltMonochrome();ctx.cleanup(()=>rig.dispose());
  rig.sample({time:1,travel:2,walk:1,jaw:.6});const h=finiteBox(new T.Box3().setFromObject(rig.root),'body bounds',ctx);
  ctx.expect(h>2.5&&h<5,'unexpected body height '+h.toFixed(2));ctx.note('native height '+h.toFixed(2)+' m (shown at 2.5 m)');
 }));
 add(T3('assets','jumpscare-scene','Procedural: metallic jumpscare scene',async ctx=>{
  const j=createJumpscare({metallic:true});ctx.cleanup(()=>j.dispose());ctx.expect(j.start(),'did not start');
  let peak=0;for(let t=0;t<2.2;t+=1/30){j.update(1/30);peak=Math.max(peak,j.borderOpacity);}
  ctx.expect(!j.active,'jumpscare never finished');ctx.expect(peak>.5,'jumpscare border never appeared');ctx.note('peak border opacity '+peak.toFixed(2));
 }));
 add(T3('assets','jumpscare-bacteria','Procedural: Bacteria lunge jumpscare',async ctx=>{
  const j=await loadBacteriaJumpscare(ENTITIES[2].slot.modelUrl);ctx.cleanup(()=>j.dispose());ctx.expect(j.start(),'did not start');
  let peak=0;for(let t=0;t<BACTERIA_SCARE_DURATION+.3;t+=1/30){j.update(1/30);peak=Math.max(peak,j.borderOpacity);}
  ctx.expect(!j.active,'Bacteria jumpscare never finished');ctx.expect(peak>.5,'border never appeared');ctx.note('peak border opacity '+peak.toFixed(2)+' · '+BACTERIA_SCARE_DURATION+' s');
 }));
 add(T3('assets','next-level-peek','Procedural: next-level peek room',async ctx=>{
  const p=createNextLevelPeek();ctx.cleanup(()=>p.dispose());for(let t=0;t<=PEEK_SECONDS;t+=.25)ctx.finite(p.update(t),'peek pose');ctx.expect(p.scene.children.length>0,'empty scene');
 }));
 add(T3('assets','level-textures','Procedural: Level 0 textures',async ctx=>{
  const s=lab.world.surfaces;for(const k of ['carpetTexture','ceilingTexture'])ctx.expect(s[k]?.image?.width>0,k+' missing');ctx.expect(s.wall?.map?.image?.width>0,'wallpaper missing');
  ctx.expect(lab.world.scene.children.length>5,'world scene is empty');
 }));
 add(T3('assets','synth','Procedural: servo whine, foley and hum',async ctx=>{
  const c=lab.context;ctx.expect(c,'game AudioContext was never created');
  const t=createMonochrome2Telegraph(c,c.destination);ctx.cleanup(()=>t.dispose());
  const mix=t.update({listener:{x:0,y:1.6,z:0,yaw:0},source:{x:5,y:1.4,z:0},distance:5,mode:'chase',speed:9,delta:.1});ctx.expect(mix?.audible,'telegraph silent at 5 m');
  ctx.expect(lab.interactionAudio,'interaction foley not created');
 }));

 /* ============================== PLACES ============================== */
 for(const p of PLACES)add(T3('places',p.id,p.name,async ctx=>{
  const q=await go(ctx,p);const pl=lab.player;
  ctx.expect(canMoveRound(lab.round,pl.x,pl.z,base(lab),pl),'the spot is inside a wall or off the walkable floor');
  ctx.near(pl.y,q.y,.35,'floor height');
  const eye=lab.camera.position;ctx.finite([eye.x,eye.y,eye.z],'camera');ctx.near(eye.y-pl.y,1.68,.12,'eye height');
  const ray=new T.Raycaster(eye.clone(),lab.camera.getWorldDirection(new T.Vector3()),.05,80),hit=ray.intersectObjects(lab.world.scene.children,true)[0];
  ctx.expect(hit,'looking at nothing (void): no geometry within 80 m');
  ctx.note('standing at '+pl.x.toFixed(1)+', '+pl.z.toFixed(1)+(q.layer==='lower'?' (dark layer)':'')+' · nearest surface '+hit.distance.toFixed(1)+' m');
  await ctx.shot(p.name);
 }));
 add(T3('places','lower-routes','Dark layer: every fall site has a route out',async ctx=>{
  const sites=fallSites();ctx.expect(sites.length>20,'too few fall sites ('+sites.length+')');let worst=0,worstFlash=0;
  for(const s of sites){const r=lowerRoute(s);ctx.expect(r,'no route to the stairs from '+s.x.toFixed(1)+', '+s.z.toFixed(1));worst=Math.max(worst,r.distance);const f=flashlightDistance(s);ctx.expect(Number.isFinite(f),'flashlight unreachable from '+s.x.toFixed(1)+', '+s.z.toFixed(1));worstFlash=Math.max(worstFlash,f);}
  ctx.note(sites.length+' fall sites · longest walk to the stairs '+worst.toFixed(0)+' m · to the flashlight '+worstFlash.toFixed(0)+' m');
 }));

 /* ============================== ENTITIES ============================== */
 const monoActor=async(ctx,slot)=>{const a=await createMonochrome2Actor(lab.world.scene,slot);ctx.cleanup(()=>a.dispose());return a;};
 const monoPuppet=async(ctx,layer,mode,speed=0)=>{
  const s=await stageAt(ctx,layer),ent=layer==='lower'?ENTITIES[1]:ENTITIES[0],actor=await monoActor(ctx,ent.slot);
  const st={x:s.actor.x,z:s.actor.z,yaw:Math.PI/2,mode,speed,t:0,dir:1};
  puppet(ctx,dt=>{st.t+=dt;if(st.speed>0){st.z+=st.dir*st.speed*dt*.6;if(Math.abs(st.z-s.actor.z)>2){st.dir*=-1;}st.yaw=st.dir>0?Math.PI:0;}actor.update({x:st.x,z:st.z,y:s.actor.y,yaw:st.yaw,mode:st.mode,visible:true},dt);});
  return {actor,st,s};
 };
 for(const ent of ENTITIES.filter(e=>e.id!=='bacteria'))add(T3('entities',ent.id+'-actor',ent.name+': model loads and stands at the right height',async ctx=>{
  const {actor}=await monoPuppet(ctx,ent.layer,'patrol');await ctx.sim(.5);
  ctx.expect(actor.root.visible,'actor invisible in patrol');const h=finiteBox(new T.Box3().setFromObject(actor.root),'bounds',ctx);
  ctx.near(h,ent.slot.height,ent.slot.height*.2,'height');ctx.note((actor.imported?'imported model':'rebuilt metal-head (no model file set)')+' · '+h.toFixed(2)+' m tall');await ctx.shot(ent.name);
 }));
 for(const ent of ENTITIES.filter(e=>e.id!=='bacteria'))add(T3('entities',ent.id+'-modes',ent.name+': every behaviour ('+MONSTER_MODES.join(', ')+')',async ctx=>{
  const {actor,st}=await monoPuppet(ctx,ent.layer,'dormant');
  for(const m of MONSTER_MODES){st.mode=m;st.speed=ent.speeds[m];if(m==='attack')actor.clack();await ctx.sim(.9);
   ctx.equal(actor.root.visible,m!=='dormant','visibility in '+m);ctx.finite(actor.root.position,m+' position');
   if(m==='chase'||m==='attack')await ctx.shot(ent.name+' · '+m);}
  ctx.note('walked and posed in all '+MONSTER_MODES.length+' modes');
 }));
 const bacteriaActor=async ctx=>{const a=await createBacteriaActor(lab.world.scene,ENTITIES[2].slot);ctx.cleanup(()=>a.dispose());return a;};
 const bacteriaPuppet=async ctx=>{
  const s=await stageAt(ctx,'upper'),actor=await bacteriaActor(ctx),st={x:s.actor.x,z:s.actor.z,yaw:Math.PI/2,mode:'roam',speed:0};
  puppet(ctx,dt=>actor.update({x:st.x,z:st.z,yaw:st.yaw,mode:st.mode,speed:st.speed,visible:true},dt));return {actor,st};
 };
 add(T3('entities','bacteria-actor','Bacteria: model loads, rigged, right height',async ctx=>{
  const {actor}=await bacteriaPuppet(ctx);await ctx.sim(.5);ctx.expect(actor.root.visible,'invisible');
  for(const c of BACTERIA_CLIPS)ctx.expect(actor.actions.has(c),'missing clip '+c);
  const h=finiteBox(new T.Box3().setFromObject(actor.root),'bounds',ctx);ctx.near(h,ENTITIES[2].slot.height,.5,'height');ctx.note(h.toFixed(2)+' m tall · clips: '+[...actor.actions.keys()].join(', '));await ctx.shot('Bacteria');
 }));
 add(T3('entities','bacteria-modes','Bacteria: every behaviour ('+BACTERIA_MODES.join(', ')+')',async ctx=>{
  const {actor,st}=await bacteriaPuppet(ctx);
  for(const m of BACTERIA_MODES){st.mode=m;st.speed=ENTITIES[2].speeds[m];await ctx.sim(.8);
   ctx.equal(actor.root.visible,m!=='absent','visibility in '+m);ctx.equal(actor.clip,expectedBacteriaClip(m,st.speed),'clip in '+m);
   if(m==='notice'||m==='chase'||m==='knock')await ctx.shot('Bacteria · '+m);}
 }));
 add(T3('entities','bacteria-clips','Bacteria: every animation clip plays',async ctx=>{
  const {actor,st}=await bacteriaPuppet(ctx);
  const drive={idle:['roam',0],walk:['roam',2],run:['chase',7.6],search:['search',0],notice:['notice',0],knock:['knock',0]};
  for(const c of BACTERIA_CLIPS){const [m,sp]=drive[c];st.mode=m;st.speed=sp;await ctx.sim(.6);const a=actor.actions.get(c);
   ctx.equal(actor.clip,c,'selected clip');ctx.expect(a.time>0||a.isRunning(),c+' is not advancing');}
 }));

 add(T3('entities','ai-schedule','AI timers: Bacteria arrives at 3 minutes, Monochrome visits later',async ctx=>{
  const e=lab.encounter;ctx.expect(e.bacteriaOnline,'the Bacteria model is not online');
  await stageAt(ctx,'upper');lab.simulate(2);ctx.equal(e.bacteriaMode,'absent','Bacteria before 3 min');ctx.equal(e.entityState.mode,'dormant','Monochrome before his visit');
  lab.time=BACTERIA.spawnDelay+1;lab.simulate(4);ctx.expect(e.bacteriaMode!=='absent','Bacteria never appeared after 180 s');ctx.expect(e.bacteriaState.knocks>=1,'no arrival knock');
  const at=seekMonochromeVisit(lab);ctx.expect(at!==null,'Monochrome never started a visit');let gone=null;for(let t=at;t<at+200&&gone===null;t+=4){lab.time=t;lab.simulate(.05);if(e.entityState.mode==='dormant')gone=t;}
  ctx.expect(gone!==null,'Monochrome never withdrew after his visit');
  ctx.note('Bacteria knocks '+e.bacteriaState.knocks+' · Monochrome visit about '.concat(at.toFixed(0),'–',gone.toFixed(0),' s'));
 }));
 const aiScenario=(name,get,release,layer)=>add(T3('entities','ai-'+name,name+': hears a noise, sees you, loses you',async ctx=>{
  const e=lab.encounter,s=await stageAt(ctx,layer);release(ctx);const st=get(e);
  const place=(dx)=>{st.x=s.player.x+dx;st.z=s.player.z;st.yaw=Math.PI/2*-1;};
  lab.simulate(.5);
  place(layer==='lower'?4.5:14);st.mode=name==='Bacteria'?'roam':'patrol';st.path=[];
  e.simulation.noise({x:s.player.x,z:s.player.z,radius:34,type:'sprint',playerId:'solo',urgent:false});
  lab.simulate(.3);ctx.oneOf(st.mode,['investigate','chase','notice','knock'],'reaction to a loud noise');
  place(layer==='lower'?4.5:6);st.yaw=-Math.PI/2;st.mode=name==='Bacteria'?'roam':'patrol';st.path=[];lab.simulate(2.5);
  ctx.oneOf(st.mode,['chase','notice','attack'],'reaction to seeing the player');await ctx.shot(name+' · '+st.mode);
  lab.teleport(layer==='lower'?{...STAGE.lower.player,x:44,z:-14}:{x:-20,z:20,y:0,yaw:0});lab.simulate(9);
  ctx.oneOf(st.mode,['search','patrol','investigate','roam','absent','chase'],'after losing the player');ctx.note('ends in '+st.mode);
 },{timeout:60}));
 aiScenario('Monochrome',e=>e.simulation.state,ctx=>{ctx.expect(seekMonochromeVisit(lab)!==null,'no Monochrome visit found');},'upper');
 aiScenario('Bacteria',e=>e.bacteriaSimulation.state,()=>{lab.time=BACTERIA.spawnDelay+1;},'upper');
 aiScenario('Lower Monochrome',e=>e.lowerSimulation.state,()=>{applyStage(lab.round,'door');},'lower');

 /* ============================== ANIMATIONS ============================== */
 add(T3('animations','hazmat-clips','Hazmat suit: idle, walk, run, crouch, crouch-walk',async ctx=>{
  const s=await stageAt(ctx,'upper');lab.setThirdPerson(false);
  const rig=createBackroomsPlayer(lab.world.scene,{url:BACKROOMS_PLAYER_MODEL});ctx.cleanup(()=>rig.dispose());await rig.ready;ctx.expect(rig.model,'suit did not load');
  const fake={x:s.actor.x,y:0,z:s.actor.z,speed:0,sprint:false,crouch:false};let moving=0;
  puppet(ctx,dt=>{fake.z+=Math.sin(moving+=dt*.8)*.01;rig.update(fake,dt,{yaw:Math.PI/2,thirdPerson:true});});
  for(const c of HAZMAT_CLIPS){Object.assign(fake,{speed:c.speed,sprint:c.sprint,crouch:c.crouch});await ctx.sim(.7);ctx.equal(rig.clip,c.clip,'clip for '+JSON.stringify(c));
   if(c.clip==='run'){await ctx.sim(.5);ctx.expect(rig.poseRig.state.fist>.5,'hands do not clench while running');await ctx.shot('Hazmat · run');}
   if(c.clip==='idle')ctx.expect(rig.poseRig.state.fist<.3,'hands clenched while idle');}
 }));
 add(T3('animations','hazmat-third-person','Your own suit in third person, walking',async ctx=>{
  await stageAt(ctx,'upper');ctx.expect(lab.survivor.model,'the player suit has not loaded');lab.setThirdPerson(true);ctx.cleanup(()=>lab.setThirdPerson(false));
  lab.press('KeyW');ctx.cleanup(()=>lab.release('KeyW'));await ctx.sim(1.2);ctx.expect(lab.survivor.root.visible,'suit hidden in third person');ctx.equal(lab.survivor.clip,'walk','walking clip');await ctx.shot('Third person walk');
 }));
 add(T3('animations','ladder-build','Ladder: sections slide into place, parts disappear when taken',async ctx=>{
  await go(ctx,PLACES[6]);const o=lab.objectives;applyStage(lab.round,'parts');lab.round.installed=0;lab.round.repaired=false;
  await ctx.sim(.6);ctx.expect(lab.round.parts.every(p=>!o.views.get(p.id).group.visible),'taken parts are still visible on the floor');
  for(let i=1;i<=4;i++){lab.round.installed=i;lab.round.repaired=i===4;await ctx.sim(.7);ctx.expect(o.sections[i-1].visible,'section '+i+' did not appear');}
  await ctx.shot('Ladder complete');
 }));
 const findGroup=(x,z,y)=>{let g=null;lab.objectives.root.traverse(o=>{if(o.isGroup&&Math.abs(o.position.x-x)<.02&&Math.abs(o.position.z-z)<.02&&(y===undefined||Math.abs(o.position.y-y)<.02))g=o;});return g;};
 add(T3('animations','doors','Doors and vent grate swing open',async ctx=>{
  await go(ctx,PLACES.find(p=>p.id==='pit-door-west'));const r=lab.round;
  const pit=findGroup(42,-16.98),exit=findGroup(74,-16.88),alt=findGroup(42,-25.9,PITFALLS.floorY),flap=findGroup(79.9,-16);
  ctx.expect(pit,'pit door not found');ctx.expect(exit,'exit door not found');ctx.expect(alt,'lower door not found');
  ctx.near(pit.rotation.y,0,.05,'pit door starts closed');
  Object.assign(r,{doorOpen:true,upperExitOpen:true,altDoorOpen:true,ventOpen:true});await ctx.sim(2.5);
  ctx.near(pit.rotation.y,Math.PI/2,.15,'pit door open');ctx.near(exit.rotation.y,Math.PI/2,.15,'exit door open');ctx.near(alt.rotation.y,Math.PI/2,.15,'lower door open');
  if(flap)ctx.expect(Math.abs(flap.rotation.z)>1,'vent grate did not swing');
  await ctx.shot('Doors open');
 }));
 add(T3('animations','pit-lights','Pit room lights sweep on when the door opens',async ctx=>{
  await go(ctx,PLACES.find(p=>p.id==='pit-door-west'));lab.round.doorOpen=false;await ctx.sim(.3);await ctx.shot('Before');
  lab.round.doorOpen=true;await ctx.sim(.5);await ctx.shot('Flickering sweep');await ctx.sim(2.5);await ctx.shot('All lit');
 }));
 add(T3('animations','rope','Rescue rope: lowered, climbed hand over hand, lifted onto the beam',async ctx=>{
  applyStage(lab.round,'door');let plan=null,rescuer=null;
  for(const x of gridX())for(const z of gridZ()){if(plan)break;const v={x:64,z:-24,y:PITFALLS.floorY},p=planRope({x,z},v);if(p){plan=p;rescuer={x,z};}}
  ctx.expect(plan,'no beam position can lower a rope to the landing site');
  lab.round.ropes.push({playerId:'lab',...plan,at:lab.time});
  const start={x:64,y:PITFALLS.floorY,z:-24},ref={lip:plan.lip,hang:plan.hang,outward:plan.outward};
  lab.teleport({...start,yaw:yawToward(start,plan.hang)});
  let t=0,ys=[];const off=lab.onFrame(dt=>{t+=dt;const p=ropeClimbPose(ref,t+1.6,{x:start.x,z:start.z});lab.player.x=p.x;lab.player.y=p.y;lab.player.z=p.z;lab.round.velocity=0;lab.cine.holdHands(ropeHands({...ref,hang:plan.hang},t+1.6,p.y));ys.push(p.y);});
  ctx.cleanup(()=>{off();lab.cine.holdHands(null);});
  await ctx.sim(2);await ctx.shot('Rope hanging');await ctx.sim(ROPE_CLIMB_SECONDS-3);await ctx.shot('Climbing');
  await ctx.until(()=>t+1.6>=ROPE_CLIMB_SECONDS,{sim:6,message:'climb did not finish'});
  ctx.near(lab.player.y,0,.2,'ends on the beam');ctx.expect(Math.max(...ys)>-1,'never rose');ctx.note('rescuer on beam '+rescuer.x.toFixed(1)+', '+rescuer.z.toFixed(1));
 },{timeout:60}));
 const gallery=async(ctx,defs)=>{
  const s=await stageAt(ctx,'upper'),team=createBackroomsTeam(lab.world.scene,'lab-local');ctx.cleanup(()=>team.dispose());
  const players={};defs.forEach((d,i)=>{players['p'+i]={id:'p'+i,name:d.name??'Friend '+(i+1),x:s.actor.x+(d.dx??0),y:0,z:s.actor.z+i*1.6-1.6,yaw:Math.PI/2,pitch:0,speed:0,sprint:false,crouch:false,downed:false,lost:false,downedFor:0,balance:null,...d};});
  puppet(ctx,dt=>team.update(players,dt));return {team,players};
 };
 add(T3('animations','downed-poses','Downed teammates: slammed flat by Monochrome, curled by the Bacteria',async ctx=>{
  const {team,players}=await gallery(ctx,DOWNED_BY.map(by=>({downed:true,downedBy:by,downedFor:20,name:by})));
  await ctx.sim(1.5);
  for(const [i,by]of DOWNED_BY.entries()){const a=team.actors.get('p'+i);ctx.expect(a?.custom,'hazmat actor missing');const want=downedPose(by,1);ctx.near(a.root.rotation.x,want.rx,.12,by+' fall angle');ctx.expect(a.ring?.visible,'no revive ring around '+by+' victim');}
  await ctx.shot('Downed: Monochrome (left) and Bacteria (right)');
  players.p0.downed=false;await ctx.sim(2.5);ctx.near(team.actors.get('p0').root.rotation.x,0,.12,'getting up after a revive');
 }));
 add(T3('animations','bleed-ring','Revive ring empties as the bleed-out timer runs, kneeling rescuer leans in',async ctx=>{
  const {team,players}=await gallery(ctx,[{downed:true,downedBy:'Monochrome',name:'Down',dx:0},{crouch:true,name:'Rescuer',dx:.9}]);
  players.p1.z=players.p0.z+.6;players.p1.x=players.p0.x+.2;await ctx.sim(1);const a=team.actors.get('p0');const full=a.ringFraction;
  players.p0.downedFor=TEAM.bleedOutSeconds*.8;await ctx.sim(.5);ctx.expect(a.ringFraction<full-.5,'ring did not drain ('+full+' → '+a.ringFraction+')');
  ctx.expect(Math.abs(team.actors.get('p1').root.rotation.x)>.05,'rescuer does not lean toward the victim');await ctx.shot('Ring at 20% with rescuer');
 }));
 add(T3('animations','second-player','Second rig: spawn Player 2 and swap control',async ctx=>{
  spawnRig();await ctx.sim(.5);ctx.expect(lab.testPlayer,'Player 2 was not created');
  switchRig();await ctx.sim(.2);ctx.expect(lab.player===lab.testPlayer,'control did not switch');const x0=lab.player.x,z0=lab.player.z;
  lab.press('KeyW');await ctx.sim(1);lab.release('KeyW');ctx.expect(Math.hypot(lab.player.x-x0,lab.player.z-z0)>1,'Player 2 does not move');await ctx.shot('Controlling Player 2');
  switchRig();await ctx.sim(.2);ctx.expect(lab.player===lab.primaryPlayer,'control did not return');
 }));

 /* ============================== GAMEPLAY ============================== */
 add(T3('gameplay','prompts','Every interaction shows the right prompt',async ctx=>{
  for(const i of INTERACTIONS){
   const r=applyStage(lab.round,i.stage),t=roundTargetFor(r,targetIdOf(i)),y=i.layer==='lower'?PITFALLS.floorY:0;
   if(i.climbing){r.climbing=true;r.ladderHeight=.9;lab.look(0,.2);await ctx.frames(3);}
   else{const sp=spotFor(r,t,y);ctx.expect(sp,'no standing spot near '+i.id);lab.teleport({...sp,y});await ctx.frames(3);}
   const text=lab.el('[data-target]').textContent;ctx.expect(i.expect.test(text),i.id+': prompt reads "'+text+'"');
   if(!i.climbing){const hold=lab.m2layer.holdSeconds({id:targetIdOf(i),duration:.45});ctx.expect(hold>0,'no hold time');}
  }
  ctx.note(INTERACTIONS.length+' prompts checked on the live HUD');
 },{timeout:90}));
 const holdTest=i=>add(T3('gameplay','hold-'+i.id,'Hold F: '+i.id+(i.note?' ('+i.note+')':''),async ctx=>{
  const r=applyStage(lab.round,i.stage),t=roundTargetFor(r,targetIdOf(i)),y=i.layer==='lower'?PITFALLS.floorY:0;
  let finished=false;lab.state.onCinematicFinished=()=>{finished=true;lab.recover();};
  if(i.climbing){r.climbing=true;r.ladderHeight=.9;lab.look(0,.2);}
  else{const sp=spotFor(r,t,y);ctx.expect(sp,'no standing spot');lab.teleport({...sp,y});}
  await ctx.frames(3);lab.press('KeyF');ctx.cleanup(()=>lab.release('KeyF'));
  if(i.id==='vent'){await ctx.until(()=>finished,{sim:20,message:'the vent crawl never finished'});ctx.note('crawl, black, next-level peek, end');}
  else{await ctx.until(()=>i.done(r),{sim:8,message:'holding F never completed '+i.id});lab.release('KeyF');if(i.cutscene==='button'){await ctx.until(()=>!lab.cine.active,{sim:8,message:'button cutscene did not end'});ctx.expect(r.ventOpen,'vent not open after the button');}}
  lab.release('KeyF');await ctx.shot(i.id);
 },{timeout:60}));
 INTERACTIONS.forEach(holdTest);
 add(T3('gameplay','full-run','Complete run with real input: parts → ladder → key → door → exit door → vent',async ctx=>{
  const r=applyStage(lab.round,'fresh');let finished=false;lab.state.onCinematicFinished=()=>{finished=true;lab.recover();};
  const holdAt=async(id,y,done,prep)=>{const t=roundTargetFor(r,id),sp=spotFor(r,t,y);ctx.expect(sp,'no spot for '+id);lab.teleport({...sp,y});prep?.();await ctx.frames(3);lab.press('KeyF');await ctx.until(done,{sim:8,message:'step "'+id+'" never completed'});lab.release('KeyF');await ctx.frames(2);};
  const tiers=[];const mark=()=>tiers.push(tierFromRound(r));
  for(const p of r.parts)await holdAt(p.id,0,()=>p.taken);ctx.equal(r.collected,4,'all four sections collected');
  await holdAt('ladder',0,()=>r.repaired);ctx.equal(r.installed,4,'ladder fully fitted');mark();
  await holdAt('ladder',0,()=>r.climbing&&r.ladderHeight>.75);lab.release('KeyF');await ctx.frames(2);
  lab.press('KeyF');await ctx.until(()=>r.hasKey,{sim:6,message:'key never taken'});lab.release('KeyF');mark();
  await holdAt('door',0,()=>r.doorOpen);mark();
  await holdAt('rope',0,()=>r.hasRope);
  await holdAt('pit-exit-door',0,()=>r.upperExitOpen);mark();
  await holdAt('vent-button',0,()=>r.ventOpen);await ctx.until(()=>!lab.cine.active,{sim:8,message:'button cutscene did not end'});
  await holdAt('vent',0,()=>finished);
  ctx.expect(tiers.every((v,i)=>i===0||v>tiers[i-1]),'monster tier did not rise with progress: '+tiers.join(' → '));ctx.note('tiers '+tiers.join(' → ')+' · reached the end of the vent');
 },{timeout:240}));
 add(T3('gameplay','tiers','Progress raises Monochrome: tiers and chase speed',async ctx=>{
  const exp={fresh:0,parts:0,ladder:4,key:5,door:6,exit:7,vent:7};let last=-1;
  for(const s of STAGES){const t=tierFromRound(applyStage(lab.round,s));ctx.equal(t,exp[s],'tier at '+s);const sp=tierSpeed('chase',t);ctx.expect(sp>=last,'chase speed fell at '+s);last=sp;}
  ctx.expect(tierCount===7,'tier count changed');ctx.note('chase speed '+tierSpeed('chase',0).toFixed(1)+' → '+tierSpeed('chase',7).toFixed(1)+' m/s');
 }));
 add(T3('gameplay','noise-meter','Noise meter reads quiet, sneaking, walking, running, loud',async ctx=>{
  const L=lab.m2layer,names=['QUIET','SNEAKING','WALKING','RUNNING','LOUD'];
  const cases=[[{},0,0],[{crouch:true,speed:1},0,1],[{speed:5},0,2],[{speed:9,sprint:true},0,3],[{},4,4]];
  for(const [p,voice,lvl]of cases){L.frame({dt:0,player:{downed:false,crouch:false,speed:0,sprint:false,...p},voice,paused:true});ctx.equal(L.hud.querySelector('b[data-level]').textContent,names[lvl],'meter text');}
 }));
 add(T3('gameplay','battery','Flashlight battery drains, flickers low, dies and switches off',async ctx=>{
  lab.round.hasTorch=true;lab.player.battery=.2;lab.setTorch(true);await ctx.sim(.4);
  ctx.expect(lab.root.querySelector('.br-battery').classList.contains('br-battery-low'),'no low-battery warning at 20%');
  lab.player.battery=.06;await ctx.until(()=>!lab.torchOn,{sim:8,message:'torch stayed on with a dead battery'});ctx.near(lab.player.battery,0,.001,'battery empty');
 }));
 add(T3('gameplay','fall','Falling through a shaft lands in the dark layer',async ctx=>{
  applyStage(lab.round,'door');const s=fallSites()[Math.floor(fallSites().length/2)];lab.teleport({x:s.x,z:s.z,y:0,yaw:0});
  await ctx.until(()=>lab.player.y<=PITFALLS.floorY+.1,{sim:4,message:'never reached the lower floor'});
  await ctx.until(()=>lab.round.fell,{sim:2,message:'round.fell not set'});ctx.expect(isLowerRoute(lab.player.x,lab.player.z,lab.player.y),'landed outside the lower route');await ctx.shot('Landed in the dark');
 }));
 add(T3('gameplay','beam-wobble','Standing on a beam without correcting makes you fall',async ctx=>{
  applyStage(lab.round,'door');lab.teleport({x:55.6,z:-16,y:0,yaw:-Math.PI/2});lab.state.timeScale=2;await ctx.sim(2);
  await ctx.until(()=>lab.player.y<-1,{sim:60,message:'never fell off the beam in 60 s of doing nothing'});await ctx.until(()=>lab.round.fell,{sim:3,message:'fall not recorded'});
 },{timeout:90}));
 const walkTo=async(ctx,goal,{sim=25,radius:rad=.6}={})=>{
  const p=lab.player;let best=Infinity,since=0,stuck=null;
  const off=lab.onFrame(dt=>{const dx=goal.x-p.x,dz=goal.z-p.z;if(Math.hypot(dx,dz)>rad){lab.look(yawToward(p,goal),0);lab.press('KeyW');}else lab.release('KeyW');});
  ctx.cleanup(()=>{off();lab.release('KeyW');});
  await ctx.until(()=>{const d=Math.hypot(goal.x-p.x,goal.z-p.z);if(d<best-.05){best=d;since=0;}else since+=.1;if(since>=5){stuck=d;return true;}return d<=rad;},{sim,message:'did not reach the goal',every:3});
  off();lab.release('KeyW');return stuck===null;
 };
 add(T3('gameplay','lower-walk','Follow the arrows: walk from the landing, past the stairs, up to the exit door',async ctx=>{
  applyStage(lab.round,'door');const from=PITFALLS.lowerSpawn;lab.teleport({...from,yaw:0});await ctx.frames(3);
  const route=lowerRoute(from);ctx.expect(route,'no route');
  for(const w of route.path)await walkTo(ctx,w,{sim:30,radius:.9});
  ctx.expect(await walkTo(ctx,{x:STAIR_FOOT.x,z:-17.4},{sim:14}),'got stuck on the stairs at '+lab.player.x.toFixed(1)+', '+lab.player.z.toFixed(1));ctx.expect(lab.player.y>-1,'did not climb the stairs (y '+lab.player.y.toFixed(1)+')');await ctx.shot('Top of the stairs');
  ctx.note('walked '+route.distance.toFixed(0)+' m along the guide');
 },{timeout:150}));
 const catchTest=(by)=>add(T3('gameplay','catch-'+by.toLowerCase(),by+' catches you: jumpscare, signal lost',async ctx=>{
  const e=lab.encounter;await stageAt(ctx,'upper');lab.state.god=false;lab.player.reviveGraceUntil=0;
  const p=lab.player,fx=-Math.sin(lab.yaw),fz=-Math.cos(lab.yaw);
  if(by==='Monochrome'){ctx.expect(seekMonochromeVisit(lab)!==null,'no Monochrome visit found');const m=e.simulation.state;m.x=p.x+fx*1.1;m.z=p.z+fz*1.1;m.mode='patrol';m.yaw=lab.yaw+Math.PI;}
  else{ctx.expect(e.bacteriaOnline,'Bacteria offline');lab.time=BACTERIA.spawnDelay+1;lab.simulate(.2);const m=e.bacteriaSimulation.state;Object.assign(m,{x:p.x+fx*1.2,z:p.z+fz*1.2,mode:'chase',appeared:true,yaw:lab.yaw+Math.PI,lastSeen:{x:p.x,z:p.z}});}
  await ctx.until(()=>lab.captured,{sim:5,message:by+' never caught the player'});ctx.equal(lab.caughtBy,by,'who caught you');
  await ctx.sim(.3);if(by==='Monochrome')ctx.expect(lab.m2layer.scareActive,'metal jumpscare is not playing');await ctx.shot(by+' catch');lab.recover();
 },{timeout:40}));
 DOWNED_BY.forEach(catchTest);
 add(T3('gameplay','downed-view','Downed view: floor-level camera and DOWNED banner',async ctx=>{
  await stageAt(ctx,'upper');const p=lab.player;p.downed=true;p.downedBy='Bacteria';ctx.cleanup(()=>{p.downed=false;});
  await ctx.sim(.6);ctx.expect(!lab.root.querySelector('.m2-downed').hidden,'DOWNED banner hidden');ctx.expect(lab.camera.position.y<.6,'camera is not on the floor');await ctx.shot('Downed');
  p.downed=false;await ctx.sim(.3);ctx.expect(lab.root.querySelector('.m2-downed').hidden,'banner stayed after getting up');
 }));
 add(T3('gameplay','team-rules','Co-op rules: down, revive, bleed out, lost, win and fail',async ctx=>{
  const mk=n=>{const s={elapsed:0,round:{phase:'playing'},players:{}};for(let i=0;i<n;i++)s.players['p'+i]=initTeamPlayer({id:'p'+i,name:'P'+i,x:i*.5,z:0,y:0,yaw:0});return s;};
  let s=mk(2);ctx.expect(downPlayer(s,s.players.p0,0,'Monochrome'),'could not down');ctx.expect(!downPlayer(s,s.players.p0),'downed twice');
  ctx.expect(revivePlayer(s,'p1','p0'),'teammate could not revive');ctx.equal(s.players.p0.revives,1,'revive counter');
  downPlayer(s,s.players.p0);revivePlayer(s,'p1','p0');downPlayer(s,s.players.p0);ctx.expect(s.players.p0.lost,'third down must be final');
  s=mk(2);downPlayer(s,s.players.p0);tickTeam(s,TEAM.bleedOutSeconds+1);ctx.expect(s.players.p0.lost,'bleed-out did not make them lost');
  s.players.p1.exitReady=true;ctx.expect(teamWon(s),'the rest should win once the downed one is lost');ctx.equal(settleTeam(s),'won','settle');
  s=mk(2);downPlayer(s,s.players.p0);downPlayer(s,s.players.p1);ctx.expect(teamFailed(s),'everyone down must fail the round');ctx.equal(settleTeam(s),'dead','settle');
  s=mk(1);downPlayer(s,s.players.p0);ctx.equal(settleTeam(s),'dead','solo: one hit ends it');
 }));

 /* ============================== CINEMATICS ============================== */
 const solidsWatch=ctx=>{const boxes=exitSolids(),bad=[];ctx.cleanup(lab.onAfterRender(()=>{if(!lab.cine.active)return;const p=lab.camera.position;if(p.x<73.5)return;for(const b of boxes)if(sphereHitsBox(p,EXIT_CAMERA_RADIUS,b)){bad.push(p.x.toFixed(2)+','+p.y.toFixed(2)+','+p.z.toFixed(2));break;}}));return bad;};
 add(T3('cinematics','button','Exit cutscene 1: press the release button, push the grate',async ctx=>{
  applyStage(lab.round,'exit');const q=resolvePlace(PLACES.find(p=>p.id==='vent-button'));lab.teleport(q);await ctx.frames(3);const bad=solidsWatch(ctx);
  ctx.expect(lab.interact('vent-button'),'button not accepted');ctx.expect(lab.cine.active,'cutscene did not start');
  await ctx.sim(2.2);await ctx.shot('Pressing the button');await ctx.sim(BUTTON_SEQUENCE.seconds);await ctx.until(()=>!lab.cine.active,{sim:4,message:'cutscene did not end'});
  ctx.equal(bad.length,0,'camera went through a wall at '+bad[0]);ctx.near(lab.player.x,VENT_STAGE.x,.2,'ends at the vent');ctx.expect(lab.round.ventOpen,'vent not open');
 }));
 add(T3('cinematics','crawl','Exit cutscene 2: crawl through the vent, fade, next-level peek',async ctx=>{
  applyStage(lab.round,'vent');lab.teleport({...resolvePlace(PLACES.find(p=>p.id==='vent-mouth'))});await ctx.frames(3);const bad=solidsWatch(ctx);
  let finished=false;lab.state.onCinematicFinished=()=>{finished=true;lab.recover();};
  ctx.expect(lab.interact('vent'),'vent not accepted');const seen=new Set();
  const off=lab.onFrame(()=>seen.add(lab.cine.stage));ctx.cleanup(off);
  await ctx.sim(2);await ctx.shot('Crawling');await ctx.until(()=>lab.cine.stage==='peek',{sim:12,message:'never reached the peek room'});await ctx.sim(2);await ctx.shot('Next level peek');
  await ctx.until(()=>finished,{sim:12,message:'cutscene never finished'});
  for(const s of ['crawl','black','peek'])ctx.expect(seen.has(s),'stage "'+s+'" never played');ctx.equal(bad.length,0,'camera went through a wall at '+bad[0]);
 },{timeout:90}));
 add(T3('cinematics','rope-throw','Rescuer hand animation: lowering the rope',async ctx=>{
  applyStage(lab.round,'door');lab.teleport({x:55.6,z:-16,y:0,yaw:0,pitch:-.3});await ctx.frames(3);lab.cine.playThrow();await ctx.sim(.7);await ctx.shot('Throwing');await ctx.sim(1.2);
 }));
 add(T3('cinematics','jumpscare','Monochrome jumpscare: metal face, saw-maw, sound',async ctx=>{
  await stageAt(ctx,'upper');lab.encounter.audio?.jumpscare?.();lab.m2layer.scare();await ctx.sim(.35);ctx.expect(lab.m2layer.scareActive,'scare did not start');await ctx.shot('Jumpscare');
  await ctx.until(()=>!lab.m2layer.scareActive,{sim:4,message:'jumpscare never ended'});
 }));
 add(T3('cinematics','hurt','Bacteria hit: red flash',async ctx=>{
  await stageAt(ctx,'upper');lab.m2layer.hurt();await ctx.sim(.2);ctx.expect(!lab.root.querySelector('.m2-scare-border').hidden,'flash not shown');await ctx.shot('Hurt flash');await ctx.sim(1);
 }));
 add(T3('cinematics','intro-timeline','/monochrome2 introduction: every shot, no broken numbers, dialogue timed',async ctx=>{
  const shots=new Set();for(let t=0;t<=MONOCHROME2_DURATION;t+=.05){const s=sampleMonochrome2(t);shots.add(s.shot);ctx.finite(s,'sample at '+t.toFixed(2));ctx.finite(sampleMonochrome2Actors(t),'actors at '+t.toFixed(2));}
  for(const sh of INTRO_SHOTS)ctx.expect(shots.has(sh),'shot "'+sh+'" never occurs');
  for(const c of MONOCHROME2_DIALOGUE)ctx.expect(monochrome2DialogueDuration(c)>0,'dialogue cue has no duration');
  ctx.note(INTRO_SHOTS.length+' shots over '+MONOCHROME2_DURATION+' s · '+MONOCHROME2_DIALOGUE.length+' dialogue cues');
 }));

 /* ============================== AUDIO ============================== */
 add(T3('audio','context','Audio engine is running (hum, mute switch)',async ctx=>{
  await ensureAudio(ctx);const m=lab.master,g0=m.gain.value;ctx.expect(g0>0,'master gain is 0');
  lab.root.querySelector('[data-action="sound"]').click();await ctx.sim(.5);ctx.expect(m.gain.value<.02,'mute did not silence the master');
  lab.root.querySelector('[data-action="sound"]').click();await ctx.sim(.5);ctx.near(m.gain.value,g0,.02,'unmute');
 }));
 add(T3('audio','hum','Level 0 fluorescent hum is audible',async ctx=>{await ensureAudio(ctx);const rms=analyser(ctx);await ctx.sim(.6);const v=rms();ctx.expect(v>.0005,'no signal on the master bus (rms '+v.toFixed(5)+')');ctx.note('rms '+v.toFixed(4));}));
 add(T3('audio','telegraph','Servo whine and jaw clicks grow as he approaches (34 m → 2 m)',async ctx=>{
  await ensureAudio(ctx);const c=lab.context,bus=c.createGain(),an=c.createAnalyser();an.fftSize=2048;bus.connect(lab.master);bus.connect(an);ctx.cleanup(()=>{bus.disconnect();});
  const buf=new Float32Array(an.fftSize),level=()=>{an.getFloatTimeDomainData(buf);let m=0;for(const v of buf)m=Math.max(m,Math.abs(v));return m;};
  let clicks=0;const t=createMonochrome2Telegraph(c,bus,{onClick:()=>clicks++});ctx.cleanup(()=>t.dispose());
  let prev=0;for(const d of [30,22,14,8,3]){const m=t.mix({distance:d,mode:'chase',speed:9});ctx.expect(m.whineGain>prev,'whine does not grow at '+d+' m');prev=m.whineGain;}
  let d=34,peakFar=0,peakNear=0,phase='far';
  const off=lab.onFrame(dt=>{d=Math.max(2,d-dt*7);t.update({listener:{x:0,y:1.6,z:0,yaw:0},source:{x:0,y:1.4,z:-d},distance:d,mode:'chase',speed:9,delta:dt});const v=level();if(d>24)peakFar=Math.max(peakFar,v);else if(d<8)peakNear=Math.max(peakNear,v);});ctx.cleanup(off);
  await ctx.until(()=>d<=2.5,{sim:12,message:'sweep did not finish'});await ctx.sim(.5);
  ctx.expect(clicks>=3,'only '+clicks+' jaw clicks');ctx.expect(peakNear>peakFar,'not louder when near ('+peakFar.toFixed(4)+' → '+peakNear.toFixed(4)+')');ctx.note(clicks+' clicks · peak '+peakFar.toFixed(4)+' → '+peakNear.toFixed(4));
 },{timeout:40}));
 add(T3('audio','foley','Pickup and ladder-build taps',async ctx=>{
  await ensureAudio(ctx);const rms=analyser(ctx),p=lab.player;let peak=0;const off=lab.onFrame(()=>{peak=Math.max(peak,rms());});ctx.cleanup(off);
  for(const k of ['pickup','build']){lab.interactionAudio.play(k,{x:p.x,y:1,z:p.z});await ctx.sim(.4);}ctx.expect(peak>.001,'no signal from the foley (peak '+peak.toFixed(5)+')');
 }));
 add(T3('audio','noclip-cue','Intro noclip build-up plays',async ctx=>{
  await ensureAudio(ctx);const c=lab.context,rms=analyser(ctx),res=await fetch('/audio/monochrome2/noclip-build-12s.mp3'),buf=await c.decodeAudioData(await res.arrayBuffer()),src=c.createBufferSource(),g=c.createGain();
  g.gain.value=.5;src.buffer=buf;src.connect(g);g.connect(lab.master);src.start();ctx.cleanup(()=>{try{src.stop();}catch{}g.disconnect();});
  let peak=0;const off=lab.onFrame(()=>{peak=Math.max(peak,rms());});ctx.cleanup(off);await ctx.sim(1.5);ctx.expect(peak>.002,'cue is silent on the bus');
 }));
 const standalone=(id,name,fn)=>add(T3('audio',id,name,async ctx=>{
  const a=createMonsterAudio(MONSTER_SOUND_URL,{maze:true,metallic:true,onError:e=>ctx.note('audio error: '+(e?.message??e)),onScareError:e=>ctx.note('scare audio error: '+(e?.message??e))});ctx.cleanup(()=>a.dispose());
  const ok=await a.resume();if(!ok)ctx.skip('Browser would not start a second audio context (click a lab button first).');await fn(ctx,a);
 },{timeout:40}));
 standalone('monster-call','Monochrome\'s metallic call is audible near him, silent far away',async(ctx,a)=>{
  const sp={listener:{x:0,y:1.6,z:0,yaw:0},source:{x:3,y:1.4,z:0},occluded:false};
  for(let i=0;i<40;i++){a.update(3,true,.05,sp);await ctx.frames(1);}
  await ctx.sim(1);for(let i=0;i<30;i++){a.update(3,true,.1,sp);await ctx.frames(1);}
  ctx.expect(a.volume>0,'volume stayed 0 at 3 m');for(let i=0;i<10;i++)a.update(60,true,.1,sp);ctx.equal(a.volume,0,'volume at 60 m');
 });
 standalone('jumpscare-sound','Jumpscare sound starts',async(ctx,a)=>{await ctx.sim(.8);ctx.expect(a.playJumpscare(),'jumpscare sound refused to start');await ctx.sim(.6);});

 return tests;
}
