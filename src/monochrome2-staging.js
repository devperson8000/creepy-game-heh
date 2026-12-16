import * as THREE from 'three';
import {createBackroomsWorld} from './backrooms-world.js';
import {createBackroomsPlayer} from './backrooms-player.js';
import {BACKROOMS_PLAYER_MODEL} from './backrooms-player-config.js';
import {createPoseBuffer} from './coop-motion.js';
import {moveInWorld} from './level.js';
import {gamePreferences} from './preferences.js';
import {STAGE,createStageMotion,wallOpen,hasCrossed,broadcastZ,everyoneCrossed} from './monochrome2-staging-logic.js';
import {M2_STAGE_ORIGIN,M2_STAGE_YAW,roomToWorld,worldToRoom} from './monochrome2-start.js';
import {createApprovalStation} from './monochrome2-approval.js';
import {createLobbyFestive} from './monochrome2-festive-lobby.js';
import {createNewYearEvent} from './monochrome2-newyear-event.js';
import {syncSeasonClock,seasonPhase,msToNewYear,inCountdownWindow,formatClock} from './monochrome2-seasonal.js';
import {reducedMotion} from './preferences.js';
import './monochrome2-staging.css';

const canvasTex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;};
const HX=5.5,HZ=6.5; // room half extents (local x/z); the north face (z=-6.5) is Level 0's own west boundary wall

/**
 * The staging room: built inside the real Level 0 scene, outside its west boundary wall. That wall is the noclip
 * wall, so walking through it puts you in the actual map. Everything here is in room-local coordinates inside `group`.
 */
function buildStage(){
 const level=createBackroomsWorld(),scene=level.scene,H=level.map.height;
 const group=new THREE.Group();group.position.set(M2_STAGE_ORIGIN.x,0,M2_STAGE_ORIGIN.z);group.rotation.y=M2_STAGE_YAW;scene.add(group);
 const own=[],colliders=[];
 const std=o=>{const m=new THREE.MeshStandardMaterial({roughness:1,...o});own.push(m);return m;};
 const mesh=(geo,mat,x,y,z,ry=0)=>{own.push(geo);const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.receiveShadow=true;group.add(m);return m;};
 const box=(w,h,d,mat,x,y,z,solid=false)=>{if(solid)colliders.push({x,z,halfX:w/2,halfZ:d/2});return mesh(new THREE.BoxGeometry(w,h,d),mat,x,y,z);};
 const paper=level.surfaces.wall,trim=std({color:0x72623c}),rail=std({color:0xaaa58c,metalness:.1,roughness:.8});
 // Walls use the map's own wallpaper with the same per-face UV scale, skirting and top rail, so they match the maze exactly.
 const wall=(w,d,x,z,[dx,dz],len)=>{
  const g=new THREE.BoxGeometry(w,H+.02,d),uv=g.attributes.uv;
  for(let f=0;f<6;f++){const span=f<2?d:w;for(let i=0;i<4;i++){const n=f*4+i;uv.setXY(n,uv.getX(n)*span/2.4,uv.getY(n));}}
  mesh(g,paper,x,H/2-.01,z);
  // Skirting and top rail on the room side only: 13 mm proud of the wallpaper, overlapping it by 5 mm.
  const fx=x+dx*w/2,fz=z+dz*d/2,cx=fx+dx*.004,cz=fz+dz*.004,tx=dx?.018:len,tz=dx?len:.018;
  box(tx,.15,tz,trim,cx,.075,cz);box(tx,.035,tz,rail,cx,H-.0175,cz);
 };
 // west, east (run along z) and south (runs along x); corners overlap, nothing is coplanar.
 wall(.22,HZ*2+.22,-HX-.11,.11,[1,0],HZ*2+.22);
 wall(.22,HZ*2+.22,HX+.11,.11,[-1,0],HZ*2+.22);
 wall(HX*2+.44,.22,0,HZ+.11,[0,-1],HX*2);
 // Carpet and ceiling reuse the map's textures at the map's scale.
 const carpet=level.surfaces.carpetTexture.clone();carpet.repeat.set(HX,HZ);carpet.needsUpdate=true;own.push(carpet);
 const floor=mesh(new THREE.PlaneGeometry(HX*2+.1,HZ*2+.1),std({map:carpet,bumpMap:carpet,bumpScale:.018}),0,0,.05);floor.rotation.x=-Math.PI/2;
 const tile=level.surfaces.ceilingTexture.clone();tile.repeat.set(HX*.83,HZ*.83);tile.needsUpdate=true;own.push(tile);
 const ceil=mesh(new THREE.PlaneGeometry(HX*2+.1,HZ*2+.1),std({map:tile,bumpMap:tile,bumpScale:.012}),0,H,.05);ceil.rotation.x=Math.PI/2;
 // Ceiling lamps seated flush, one failing.
 const housing=std({color:0x827e66}),glow=new THREE.MeshBasicMaterial({color:0xfff1b8,toneMapped:false});own.push(glow);
 const lamps=[];
 for(const [x,z] of [[-2.7,-3.7],[2.7,-3.7],[-2.7,0],[2.7,0],[-2.7,3.7],[2.7,3.7]]){box(1.13,.045,.61,housing,x,H-.0225,z);for(const o of [-.18,0,.18])box(1.05,.03,.06,glow,x,H-.055,z+o);lamps.push({x,z});}
 const lights=[];for(const [x,z] of [[-2.7,3.7],[2.7,0],[-2.7,-3.7]]){const l=new THREE.PointLight(0xfff0b0,5,10,1.5);l.position.set(x,H-.35,z);group.add(l);lights.push(l);}
 // Furniture and clutter, all clear of the walls and each other.
 const wood=std({color:0x5a4220}),fabric=std({color:0x6b5a2a}),metal=std({color:0x8b8d72,roughness:.6,metalness:.3}),card=std({color:0x9a7a45}),dark=std({color:0x1c1d18,roughness:.5});
 box(.95,.42,2.1,fabric,2.9,.27,-2.8,true);box(.18,.55,2.1,fabric,2.43,.7,-2.8);box(.95,.3,.18,fabric,2.9,.5,-3.78);box(.95,.3,.18,fabric,2.9,.5,-1.82);
 box(.6,.4,1.0,wood,4.0,.2,-2.8,true);
 box(.6,.8,1.1,wood,5.0,.4,-2.8,true);box(.5,.45,.55,dark,5.0,1.025,-2.8);
 const tvScreen=std({map:canvasTex(64,64,(g,w,h)=>{for(let i=0;i<1200;i++){const v=Math.random()*210|0;g.fillStyle=`rgb(${v},${v},${v*.92|0})`;g.fillRect(Math.random()*w,Math.random()*h,2,2);}}),emissive:0x77776a,emissiveIntensity:.9});
 mesh(new THREE.PlaneGeometry(.38,.3),tvScreen,4.745,1.04,-2.8,-Math.PI/2);
 for(let i=0;i<3;i++)box(.55,1.3,.46,metal,-5.2,.65,-4.5+i*.6,i===0);
 colliders.push({x:-5.2,z:-3.9,halfX:.28,halfZ:.9});
 const cooler=mesh(new THREE.CylinderGeometry(.2,.2,.9,16),metal,-5.05,.45,-1.4);colliders.push({x:-5.05,z:-1.4,halfX:.25,halfZ:.25});
 mesh(new THREE.CylinderGeometry(.17,.17,.4,16),std({color:0x7fa6b4,transparent:true,opacity:.6}),-5.05,1.1,-1.4);
 box(.7,.05,1.6,wood,-5.1,.75,1.6);box(.06,.72,1.5,wood,-5.4,.36,1.6);box(.06,.72,1.5,wood,-4.8,.36,1.6);colliders.push({x:-5.1,z:1.6,halfX:.38,halfZ:.85});
 box(.4,.34,.4,dark,-5.15,.95,1.9);const mon=std({color:0x112211,emissive:0x2f4a30,emissiveIntensity:.7});box(.02,.24,.3,mon,-4.94,.97,1.9);
 box(.4,.05,.4,fabric,-4.1,.45,1.6);box(.05,.5,.4,fabric,-3.9,.72,1.6);colliders.push({x:-4.1,z:1.6,halfX:.28,halfZ:.28});
 box(.9,.7,.8,card,-4.7,.35,5.6,true);box(.8,.55,.7,card,-3.7,.275,5.75,true);box(.7,.45,.6,card,-4.65,.925,5.6);
 // Posters and a notice board, flat on the wall faces (1 cm proud so they never fight the wallpaper).
 const note=(lines,w,h)=>std({map:canvasTex(180,240,(g,cw,ch)=>{g.fillStyle='#d8cf9a';g.fillRect(0,0,cw,ch);g.strokeStyle='#2a2408';g.lineWidth=3;g.strokeRect(8,8,cw-16,ch-16);g.fillStyle='#2a2408';g.font='bold 26px Courier New';g.textAlign='center';lines.forEach((l,i)=>g.fillText(l,cw/2,80+i*36));})});
 mesh(new THREE.PlaneGeometry(.9,1.2),note(['KEEP','MOVING']),-HX+.01,1.65,3.4,Math.PI/2);
 mesh(new THREE.PlaneGeometry(.9,1.2),note(['DO NOT','STOP FOR','THE HUM']),HX-.01,1.65,1.6,-Math.PI/2);
 mesh(new THREE.PlaneGeometry(.9,1.2),note(['LEVEL 0','IS NOT','AN EXIT']),-1.8,1.65,HZ-.01,Math.PI);
 const board=std({map:canvasTex(256,160,(g,w,h)=>{g.fillStyle='#6b4b25';g.fillRect(0,0,w,h);g.fillStyle='#b99d62';g.fillRect(8,8,w-16,h-16);for(let i=0;i<7;i++){g.fillStyle=['#e6e0b4','#d9d29a','#ede7c4'][i%3];g.fillRect(16+(i%4)*58,18+Math.floor(i/4)*68+(i%2)*6,48,58);g.fillStyle='#4a3e18';for(let l=0;l<4;l++)g.fillRect(22+(i%4)*58,28+Math.floor(i/4)*68+l*10,34,2);}})});
 mesh(new THREE.PlaneGeometry(1.4,.88),board,1.6,1.55,HZ-.01,Math.PI);
 // Soft stains on the carpet (polygon-offset decals).
 const stain=new THREE.MeshBasicMaterial({map:canvasTex(128,128,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(45,36,12,.38)');r.addColorStop(1,'rgba(45,36,12,0)');g.fillStyle=r;g.fillRect(0,0,w,h);}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});own.push(stain);
 for(const [x,z,s] of [[-1.2,1.4,2.2],[3.4,4.2,1.6],[-3.8,-1.3,1.3]])mesh(new THREE.PlaneGeometry(s,s),stain,x,.004,z).rotation.x=-Math.PI/2;
 // The hairline: the trailer's stairwell crack (0.0022 m wide, warm white), centred on the wall, room side only.
 const hairMat=new THREE.MeshBasicMaterial({color:0xffd99a,transparent:true,opacity:.5,toneMapped:false,depthWrite:false});own.push(hairMat);
 mesh(new THREE.BoxGeometry(.0022,H-.34,.004),hairMat,0,(H-.34)/2+.17,-HZ+.003);
 const glowMat=new THREE.MeshBasicMaterial({map:canvasTex(64,8,(g,w,h)=>{const r=g.createLinearGradient(0,0,w,0);r.addColorStop(0,'rgba(255,217,154,0)');r.addColorStop(.5,'rgba(255,217,154,1)');r.addColorStop(1,'rgba(255,217,154,0)');g.fillStyle=r;g.fillRect(0,0,w,h);}),transparent:true,opacity:.18,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});own.push(glowMat);
 mesh(new THREE.PlaneGeometry(.18,H-.34),glowMat,0,(H-.34)/2+.17,-HZ+.0015);
 const hairLight=new THREE.PointLight(0xffd7a1,.25,5,2);hairLight.position.set(0,1.5,-HZ+.5);group.add(hairLight);
 const festive=createLobbyFestive({group,H,HX,HZ,colliders,lights,reduced:()=>reducedMotion()});
 return {level,scene,group,colliders,lights,hairMat,glowMat,hairLight,festive,
  spawn:slot=>({x:-3+(slot%4)*2,z:4.1,yaw:0,pitch:0}),
  dispose(){festive.dispose();for(const o of own)o.dispose?.();level.dispose();}};
}

/**
 * Mounts the staging room. `client` is given for multiplayer (members, ready flags, avatars over the waiting-room
 * pose channel) and left out for Single Player. Single Player hands over (onCross) a few steps past the wall, already
 * standing in the map; multiplayer asks the lobby to start (onAllCrossed) once everyone has crossed.
 */
export function createMonochrome2Staging({client=null,getRoom=()=>null,onCross=()=>{},onAllCrossed=()=>{},onReady=null,onLeave=null,onInvite=null,onBack=null,voicePanel=null,onAnswerRequest=()=>{}}={}){
 const single=!client,world=buildStage(),lvl=world.level;
 const root=document.createElement('div');root.className='m2-stage';document.body.append(root);
 void syncSeasonClock();const ny=createNewYearEvent({root,reduced:()=>reducedMotion()});
 const ptr={x:0,y:0};
 const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.outputColorSpace=THREE.SRGBColorSpace;root.append(renderer.domElement);
 const camera=new THREE.PerspectiveCamera(68,1,.06,120);camera.rotation.order='YXZ';world.group.add(camera);
 const room=()=>getRoom();
 const beyond=(x,z)=>{const w=roomToWorld(x,z);return w.x<-29.6?Math.abs(x)<STAGE.doorHalf-.3:lvl.canMove(w.x,w.z);};
 const motion=createStageMotion({open:()=>wallOpen({single,room:room()}),colliders:world.colliders,beyond});
 const me=()=>room()?.members.find(p=>p.id===client?.id);
 const own={...world.spawn(me()?.slot??0),moving:false};
 const hud=document.createElement('div');hud.className='m2-stage-hud';
 hud.innerHTML='<div class="m2-stage-top"><strong>MONOCHROME 2</strong><span data-code></span></div><ul class="m2-stage-roster" data-roster></ul><div class="m2-stage-actions"></div><p class="m2-stage-hint" data-hint></p>';
 root.append(hud);
 const hint=hud.querySelector('[data-hint]'),roster=hud.querySelector('[data-roster]'),actions=hud.querySelector('.m2-stage-actions');
 const btn=(label,fn,cls='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.addEventListener('click',fn);actions.append(b);return b;};
 let readyBtn=null,viewBtn=null,thirdPersonView=true;
 const updateViewButton=()=>{if(viewBtn)viewBtn.textContent='View: '+(thirdPersonView?'Third person':'First person');};
 const toggleView=()=>{thirdPersonView=!thirdPersonView;updateViewButton();};
 if(single){if(onBack)btn('← Back',()=>onBack());viewBtn=btn('View: Third person',toggleView);}
 else{readyBtn=btn('Ready',()=>onReady?.(!me()?.ready),'m2-stage-ready');if(onInvite)btn('Invite friends',()=>onInvite());btn('Leave',()=>onLeave?.());viewBtn=btn('View: Third person',toggleView);if(voicePanel)hud.append(voicePanel);}
 const keys=new Set(),abort=new AbortController(),opt={signal:abort.signal};
 let msg='',msgUntil=0,drag=null,dragged=0,disposed=false,last=performance.now(),clock=0,sendClock=0,handed=false,audio=null,wasOpen=false,startSentAt=-Infinity,rosterKey='';
 const avatars=new Map(),poses=new Map(),remoteZ=new Map();
 const selfAvatar=createBackroomsPlayer(world.group,{url:BACKROOMS_PLAYER_MODEL,onError:()=>{if(!disposed){msg='The new hazmat suit could not load.';msgUntil=clock+5;}}});
 const unsub=client?.subscribe?.(e=>{if(e.type==='waitingPose'&&room()?.members.some(m=>m.id===e.playerId)){remoteZ.set(e.playerId,e.pose.z);if(!poses.has(e.playerId))poses.set(e.playerId,createPoseBuffer({delay:.13,adaptive:true}));poses.get(e.playerId).push(performance.now()/1000,{...e.pose,height:0,status:'alive'});}});
 function hum(){if(audio||!window.AudioContext)return;try{const c=new AudioContext(),g=c.createGain();g.gain.value=.05*(gamePreferences().volume??1);g.connect(c.destination);for(const f of [60,120.5,181]){const o=c.createOscillator();o.frequency.value=f;const v=c.createGain();v.gain.value=f===60?.6:.2;o.connect(v);v.connect(g);o.start();}audio={c,g};}catch{}}
 const look=(x,y)=>{const s=.0021*(gamePreferences().sensitivity??1);own.yaw-=x*s;own.pitch=Math.max(-1.3,Math.min(1.3,own.pitch-y*s));};
 function updateStageCamera(){
  if(!thirdPersonView){camera.position.set(own.x,1.65,own.z);camera.rotation.set(own.pitch,own.yaw,0,'YXZ');return;}
  const back=1.85,shoulder=.42;
  const cameraX=own.x+Math.sin(own.yaw)*back+Math.cos(own.yaw)*shoulder;
  const cameraZ=own.z+Math.cos(own.yaw)*back-Math.sin(own.yaw)*shoulder;
  camera.position.set(THREE.MathUtils.clamp(cameraX,-5.05,5.05),2.15,THREE.MathUtils.clamp(cameraZ,-6.05,6.05));
  camera.rotation.set(own.pitch-.18,own.yaw,0,'YXZ');
 }
 const ndcOf=e=>{const b=renderer.domElement.getBoundingClientRect();return {x:((e.clientX-b.left)/b.width)*2-1,y:-(((e.clientY-b.top)/b.height)*2-1)};};
 renderer.domElement.addEventListener('click',e=>{hum();if(approval?.busy)return;if(dragged<8&&approval?.aimed(own)){approval.open();return;}if(dragged<8)world.festive.click(camera,document.pointerLockElement?null:ndcOf(e));try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});}catch{}},opt);
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement)look(e.movementX,e.movementY);},opt);
 renderer.domElement.addEventListener('pointerdown',e=>{dragged=0;if(!document.pointerLockElement){drag={x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);}},opt);
 renderer.domElement.addEventListener('pointermove',e=>{ptr.x=e.clientX;ptr.y=e.clientY;if(drag){dragged+=Math.abs(e.clientX-drag.x)+Math.abs(e.clientY-drag.y);look(e.clientX-drag.x,e.clientY-drag.y);drag={x:e.clientX,y:e.clientY};}},opt);
 for(const t of ['pointerup','pointercancel'])renderer.domElement.addEventListener(t,()=>{drag=null;},opt);
 document.addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea'))return;if(approval?.key(e))return;if((e.code==='KeyE'||e.code==='Enter')&&!e.target.closest?.('button')&&approval?.aimed(own)){e.preventDefault();approval.open();return;}if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);e.preventDefault();hum();}},opt);
 document.addEventListener('keyup',e=>keys.delete(e.code),opt);window.addEventListener('blur',()=>keys.clear(),opt);
 const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};resize();window.addEventListener('resize',resize,opt);
 const approval=single?null:createApprovalStation({world,camera,root,client,getRoom,answer:onAnswerRequest,onOpen:()=>{keys.clear();drag=null;},idleNote:()=>seasonPhase()==='newyear'?'HAPPY NEW YEAR 2027':inCountdownWindow()?'NEW YEAR IN '+formatClock(msToNewYear()):null});
 world.festive.dress(approval?.group??null);
 function drawRoster(){
  const r=room();if(single||!r)return;
  hud.querySelector('[data-code]').textContent=r.code?'ROOM '+r.code:'';
  roster.replaceChildren(...r.members.map(m=>{const li=document.createElement('li');li.textContent=m.name+(m.id===r.ownerId?' ♛':'');const s=document.createElement('b');s.textContent=m.ready?'READY':'NOT READY';s.className=m.ready?'on':'';li.append(s);return li;}));
  if(readyBtn)readyBtn.textContent=me()?.ready?'Not ready':'Ready';
 }
 const frame=now=>{
  if(disposed)return;
  const dt=Math.min(.1,(now-last)/1000);last=now;clock+=dt;sendClock+=dt;
  const r=room(),open=wallOpen({single,room:r});
  const input={forward:Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),right:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))};
  const before={x:own.x,z:own.z};
  for(let left=dt;left>0;left-=.025)Object.assign(own,moveInWorld(own,input,own.yaw,Math.min(.025,left),motion.canMove,2.5));
  const ownSpeed=dt>0?Math.hypot(own.x-before.x,own.z-before.z)/dt:0;
  own.moving=ownSpeed>.05;
  motion.update(own.x,own.z);
  const w=roomToWorld(own.x,own.z);
  selfAvatar.update({x:own.x,y:0,z:own.z,speed:ownSpeed,sprint:false,crouch:false},dt,{yaw:own.yaw,pitch:own.pitch,thirdPerson:thirdPersonView});
  updateStageCamera();
  approval?.update(dt,clock,own);
  world.festive.update(dt,clock,own,camera);ny.update();
  // Single Player: a few steps into the map, hand over to the game at exactly this spot and heading.
  if(single&&motion.crossed&&w.x>=-28.3&&!handed){handed=true;try{onCross({x:w.x,z:w.z,yaw:own.yaw+M2_STAGE_YAW});}catch(e){console.error(e);}}
  const open01=open?1:0;
  world.hairMat.opacity=(open01?.95:.4+.12*Math.sin(clock*1.7))*(.85+.15*Math.sin(clock*9.1)*Math.sin(clock*2.3));
  world.glowMat.opacity=open01?.42:.16;world.hairLight.intensity=open01?1.3:.25;
  if(open&&!wasOpen&&audio){try{const o=audio.c.createOscillator(),g=audio.c.createGain(),t=audio.c.currentTime;o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(260,t+1.4);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.08,t+.3);g.gain.exponentialRampToValueAtTime(.0001,t+1.6);o.connect(g);g.connect(audio.c.destination);o.start();o.stop(t+1.7);}catch{}}
  wasOpen=open;
  world.lights[0].intensity=5+(Math.sin(clock*37)>.93?-3.5:0)+Math.sin(clock*3)*.25;
  lvl.update(clock,{x:w.x,z:w.z,y:0},false);
  if(!single&&r){
   const key=JSON.stringify([r.members.map(m=>[m.id,m.name,m.ready]),r.ownerId,r.code]);if(key!==rosterKey){rosterKey=key;drawRoster();}
   if(sendClock>.12){sendClock=0;client.send('waitingPose',{pose:{...own,z:broadcastZ(own.z,motion.crossed),torch:false}});}
   if(motion.crossed&&r.ownerId===client.id&&clock-startSentAt>3){
    const done=new Set(r.members.filter(m=>m.id===client.id||hasCrossed(remoteZ.get(m.id))).map(m=>m.id));
    if(everyoneCrossed(r,done)){startSentAt=clock;onAllCrossed();}
   }
   const present=new Set();
   for(const m of r.members){
    if(m.id===client.id)continue;
    present.add(m.id);
    let avatar=avatars.get(m.id);
    if(!avatar){avatar=createBackroomsPlayer(world.group,{url:BACKROOMS_PLAYER_MODEL,onError:()=>{if(!disposed){msg='A teammate hazmat suit could not load.';msgUntil=clock+5;}}});avatars.set(m.id,avatar);}
    const pose=poses.get(m.id)?.sample(now/1000)??{...world.spawn(m.slot),height:0,moving:false};
    avatar.update({x:pose.x,y:pose.height??0,z:pose.z,speed:pose.moving?2.5:0,sprint:false,crouch:false},dt,{yaw:pose.yaw,pitch:pose.pitch,thirdPerson:true});
   }
   for(const [id,avatar] of avatars)if(!present.has(id)){avatar.dispose();avatars.delete(id);poses.delete(id);remoteZ.delete(id);}
  }
  const festiveHint=approval?.busy||approval?.aimed(own)?'':world.festive.hover(camera,document.pointerLockElement||!ptr.x?null:ndcOf({clientX:ptr.x,clientY:ptr.y}));
  hint.textContent=approval?.busy?'':approval?.aimed(own)?'':festiveHint||(clock<msgUntil?msg:motion.crossed?(single?'':'Waiting for everyone to cross…'):open?'The wall is open. Walk through the light.':single?'':'The wall stays sealed until everyone is ready.');
  renderer.render(world.scene,camera);requestAnimationFrame(frame);
 };
 requestAnimationFrame(frame);
 return {root,own,get crossed(){return motion.crossed;},refresh(){rosterKey='';},say(text){msg=text;msgUntil=clock+5;},
  /** `freeze` leaves the last frame on screen briefly so the hand-over to the game has no flash or gap. */
  dispose({freeze=false}={}){
   if(disposed)return;disposed=true;
   if(freeze){try{renderer.render(world.scene,camera);const img=new Image();img.className='m2-stage-freeze';img.src=renderer.domElement.toDataURL('image/jpeg',.85);document.body.append(img);setTimeout(()=>{img.style.opacity='0';setTimeout(()=>img.remove(),500);},900);}catch{}}
   abort.abort();approval?.dispose();ny.dispose();unsub?.();selfAvatar.dispose();for(const a of avatars.values())a.dispose();if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.();try{audio?.c.close();}catch{}world.dispose();renderer.dispose();root.remove();}};
}
