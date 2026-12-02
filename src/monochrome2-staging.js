import * as THREE from 'three';
import {createPoseBuffer} from './coop-motion.js';
import {moveInWorld} from './level.js';
import {gamePreferences} from './preferences.js';
import {STAGE,createStageMotion,wallOpen,hasCrossed,broadcastZ,everyoneCrossed} from './monochrome2-staging-logic.js';
import './monochrome2-staging.css';

const tex=(w,h,draw,repeat)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;if(repeat)t.repeat.set(...repeat);return t;};
const noise=(g,w,h,n,rgb,a)=>{for(let i=0;i<n;i++){g.fillStyle=`rgba(${rgb},${Math.random()*a})`;g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3);}};

/** The Backrooms-style room every Monochrome 2 run starts in, ending at the one-way noclip wall. */
function buildStage(){
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x2b2810);scene.fog=new THREE.Fog(0x3a3512,6,22);
 const disposables=[],colliders=[];
 const std=o=>{const m=new THREE.MeshStandardMaterial(o);disposables.push(m);return m;};
 const add=(geo,mat,x,y,z,ry=0)=>{disposables.push(geo);const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.rotation.y=ry;m.castShadow=false;m.receiveShadow=true;scene.add(m);return m;};
 const box=(w,h,d,mat,x,y,z,solid=false,ry=0)=>{if(solid)colliders.push({x,z,halfX:(ry?d:w)/2,halfZ:(ry?w:d)/2});return add(new THREE.BoxGeometry(w,h,d),mat,x,y,z,ry);};
 const wallpaper=tex(256,256,(g,w,h)=>{g.fillStyle='#b5a642';g.fillRect(0,0,w,h);for(let x=0;x<w;x+=32){g.fillStyle='rgba(120,105,30,.28)';g.fillRect(x,0,10,h);g.fillStyle='rgba(235,220,120,.12)';g.fillRect(x+14,0,3,h);}noise(g,w,h,500,'70,60,10',.12);const s=g.createLinearGradient(0,0,0,h);s.addColorStop(0,'rgba(60,50,5,.0)');s.addColorStop(1,'rgba(60,50,5,.35)');g.fillStyle=s;g.fillRect(0,0,w,h);},[4,1]);
 const carpet=tex(256,256,(g,w,h)=>{g.fillStyle='#6e6330';g.fillRect(0,0,w,h);noise(g,w,h,5000,'40,34,10',.4);noise(g,w,h,2000,'150,135,70',.18);},[6,7]);
 const ceiling=tex(128,128,(g,w,h)=>{g.fillStyle='#a79c68';g.fillRect(0,0,w,h);g.strokeStyle='rgba(60,50,15,.7)';g.lineWidth=3;g.strokeRect(0,0,w,h);noise(g,w,h,300,'80,70,20',.2);},[5,6]);
 const wallMat=std({map:wallpaper,roughness:.95}),floorMat=std({map:carpet,roughness:1}),ceilMat=std({map:ceiling,roughness:1});
 const trim=std({color:0x4a4118,roughness:.9}),wood=std({color:0x5a4220,roughness:.8}),fabric=std({color:0x6b5a2a,roughness:1}),metal=std({color:0x77785f,roughness:.6,metalness:.3}),cardboard=std({color:0x9a7a45,roughness:1});
 const hx=5.5,hz=6.5,H=3.2;
 add(new THREE.PlaneGeometry(hx*2,hz*2+3),floorMat,0,0,-1.5).rotation.x=-Math.PI/2;
 add(new THREE.PlaneGeometry(hx*2,hz*2+3),ceilMat,0,H,-1.5).rotation.x=Math.PI/2;
 box(.2,H,hz*2,wallMat,-hx,H/2,0);box(.2,H,hz*2,wallMat,hx,H/2,0);box(hx*2,H,.2,wallMat,0,H/2,hz);
 box(hx*2-4,H,.2,wallMat,-3.75,H/2,-hz);box(hx*2-4,H,.2,wallMat,3.75,H/2,-hz); // north wall, with the noclip panel between
 for(const [x,z,w,d] of [[-hx+.12,0,.06,hz*2],[hx-.12,0,.06,hz*2],[0,hz-.12,hx*2,.06]])box(w,.18,d,trim,x,.09,z); // baseboards
 // The noclip panel: a slightly different, older wall with the hairline light strip down its middle.
 const panelMat=std({map:wallpaper,color:0xcfc080,roughness:1,transparent:true,opacity:1});
 const panel=box(4,H,.2,panelMat,0,H/2,STAGE.wallZ);
 const hairMat=new THREE.MeshBasicMaterial({color:0xffd99a,transparent:true,opacity:.5,toneMapped:false,depthWrite:false});disposables.push(hairMat);
 const hair=add(new THREE.BoxGeometry(.0022,H-.15,.006),hairMat,0,H/2,STAGE.wallZ+.105);
 const glowMat=new THREE.MeshBasicMaterial({map:tex(64,8,(g,w,h)=>{const r=g.createLinearGradient(0,0,w,0);r.addColorStop(0,'rgba(255,217,154,0)');r.addColorStop(.5,'rgba(255,217,154,1)');r.addColorStop(1,'rgba(255,217,154,0)');g.fillStyle=r;g.fillRect(0,0,w,h);}),transparent:true,opacity:.18,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});disposables.push(glowMat);
 add(new THREE.PlaneGeometry(.16,H-.15),glowMat,0,H/2,STAGE.wallZ+.106);
 const hairLight=new THREE.PointLight(0xffd7a1,.25,5,2);hairLight.position.set(0,1.6,STAGE.wallZ+.5);scene.add(hairLight);
 // The space beyond the wall: pale, empty, and closed behind you.
 const beyond=std({color:0xe8dfb0,roughness:1,side:THREE.BackSide,emissive:0xe8dfb0,emissiveIntensity:.55});
 add(new THREE.BoxGeometry(4,H,3),beyond,0,H/2,-8);
 const beyondLight=new THREE.PointLight(0xfff2c0,1.2,7,2);beyondLight.position.set(0,2.4,-8);scene.add(beyondLight);
 // Furniture and clutter (collidable).
 box(.9,.45,2.2,fabric,2.4,.3,1.5,true);box(.2,.6,2.2,fabric,1.95,.7,1.5);box(.5,.4,1,wood,3.5,.2,1.5,true);
 box(.7,.9,1.1,wood,4.9,.45,1.5,true);box(.55,.45,.6,std({color:0x1c1d18,roughness:.5}),4.85,1.12,1.5);
 const staticTv=std({map:tex(64,64,(g,w,h)=>{for(let i=0;i<900;i++){const v=Math.random()*200|0;g.fillStyle=`rgb(${v},${v},${v*.9|0})`;g.fillRect(Math.random()*w,Math.random()*h,2,2);}}),emissive:0x666655,emissiveIntensity:.8});
 add(new THREE.PlaneGeometry(.42,.34),staticTv,4.55,1.14,1.5,-Math.PI/2);
 for(let i=0;i<3;i++)box(.55,1.25,.45,metal,-5.1,.62,-3.2+i*.6,true,Math.PI/2);
 box(.9,.7,.8,cardboard,-4.6,.35,-5.2,true);box(.8,.55,.7,cardboard,-3.7,.28,-5.4,true);box(.7,.45,.6,cardboard,-4.55,.92,-5.2);
 box(.55,H,.55,wallMat,-2.4,H/2,-2.6,true);
 box(1.4,.08,.7,wood,3.8,.78,-4.8);box(.08,.78,.6,wood,3.2,.39,-4.8,true);box(.08,.78,.6,wood,4.4,.39,-4.8,true);
 const poster=(text,x,y,z,ry)=>add(new THREE.PlaneGeometry(.9,1.2),std({map:tex(180,240,(g,w,h)=>{g.fillStyle='#d8cf9a';g.fillRect(0,0,w,h);g.fillStyle='#2a2408';g.font='bold 26px Courier New';g.textAlign='center';text.split('/').forEach((l,i)=>g.fillText(l,w/2,70+i*34));g.strokeStyle='#2a2408';g.strokeRect(8,8,w-16,h-16);}),roughness:1}),x,y,z,ry);
 poster('KEEP/MOVING',-hx+.12,1.7,3.2,Math.PI/2);poster('DO NOT/STOP/FOR THE/HUMMING',hx-.12,1.7,-1.5,-Math.PI/2);poster('LEVEL 0/IS NOT/AN EXIT',-1.8,1.7,hz-.12,Math.PI);
 // Fluorescent panels, one of them failing.
 const panelGlow=new THREE.MeshBasicMaterial({color:0xfff1b8,toneMapped:false});disposables.push(panelGlow);
 const lights=[];
 for(const [x,z] of [[-2.8,-3.5],[2.8,-3.5],[-2.8,0],[2.8,0],[-2.8,3.5],[2.8,3.5]]){box(1.4,.05,.55,panelGlow,x,H-.04,z);}
 for(const [x,z] of [[-2.8,3.5],[2.8,0],[-2.8,-3.5]]){const l=new THREE.PointLight(0xfff0b0,14,13,1.6);l.position.set(x,H-.4,z);scene.add(l);lights.push(l);}
 scene.add(new THREE.HemisphereLight(0xcdbf70,0x3a3210,.55));
 return {scene,colliders,hair,hairMat,glowMat,hairLight,panelMat,lights,spawn:slot=>({x:-3+(slot%4)*2,z:4.9,yaw:0,pitch:0}),
  dispose(){for(const d of disposables)d.dispose?.();scene.traverse(o=>{o.geometry?.dispose?.();});}};
}

/**
 * Mounts the staging room. `client`/`room` are given for multiplayer (members, ready flags, poses over the
 * existing waiting-room channel) and left out for Single Player. Crossing the open wall calls onCross once.
 */
export function createMonochrome2Staging({client=null,getRoom=()=>null,onCross=()=>{},onAllCrossed=()=>{},onReady=null,onLeave=null,onInvite=null,onBack=null,voicePanel=null}={}){
 const single=!client,world=buildStage();
 const root=document.createElement('div');root.className='m2-stage';document.body.append(root);
 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;root.append(renderer.domElement);
 const camera=new THREE.PerspectiveCamera(68,1,.05,40);camera.rotation.order='YXZ';
 const room=()=>getRoom();
 const motion=createStageMotion({open:()=>wallOpen({single,room:room()}),colliders:world.colliders});
 const me=()=>room()?.members.find(p=>p.id===client?.id);
 const own={...world.spawn(me()?.slot??0),moving:false};
 const hud=document.createElement('div');hud.className='m2-stage-hud';
 hud.innerHTML='<div class="m2-stage-top"><strong>MONOCHROME 2</strong><span data-code></span></div><ul class="m2-stage-roster" data-roster></ul><div class="m2-stage-actions"></div><p class="m2-stage-hint" data-hint></p><div class="m2-stage-white" data-white></div>';
 root.append(hud);
 const hint=hud.querySelector('[data-hint]'),roster=hud.querySelector('[data-roster]'),actions=hud.querySelector('.m2-stage-actions'),white=hud.querySelector('[data-white]');
 const btn=(label,fn,cls='')=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.addEventListener('click',fn);actions.append(b);return b;};
 let readyBtn=null;
 if(single){if(onBack)btn('← Back',()=>onBack());}
 else{readyBtn=btn('Ready',()=>{const m=me();onReady?.(!m?.ready);},'m2-stage-ready');if(onInvite)btn('Invite friends',()=>onInvite());btn('Leave',()=>onLeave?.());if(voicePanel)hud.append(voicePanel);}
 const keys=new Set(),abort=new AbortController(),opt={signal:abort.signal};
 let msg='',msgUntil=0,drag=null,disposed=false,last=performance.now(),clock=0,sendClock=0,crossedAt=null,fired=false,audio=null,wasOpen=false;
 const avatars=new Map(),poses=new Map(),remoteZ=new Map();let startSentAt=-Infinity;let assetPromise=null,asset=null,avatarLib=null;
 if(!single){assetPromise=import('./player-avatar.js').then(async lib=>{avatarLib=lib;asset=await lib.loadPlayerAvatarAsset();}).catch(()=>{});}
 const unsub=client?.subscribe?.(e=>{if(e.type==='waitingPose'&&room()?.members.some(m=>m.id===e.playerId)){remoteZ.set(e.playerId,e.pose.z);if(!poses.has(e.playerId))poses.set(e.playerId,createPoseBuffer({delay:.13,adaptive:true}));poses.get(e.playerId).push(performance.now()/1000,{...e.pose,height:0,status:'alive'});}});
 function hum(){if(audio||!window.AudioContext)return;try{const c=new AudioContext(),g=c.createGain();g.gain.value=.05*(gamePreferences().volume??1);g.connect(c.destination);for(const f of [60,120.5,181]){const o=c.createOscillator();o.frequency.value=f;const v=c.createGain();v.gain.value=f===60?.6:.2;o.connect(v);v.connect(g);o.start();}audio={c,g};}catch{}}
 const look=(x,y)=>{const s=.0021*(gamePreferences().sensitivity??1);own.yaw-=x*s;own.pitch=Math.max(-1.3,Math.min(1.3,own.pitch-y*s));};
 renderer.domElement.addEventListener('click',()=>{hum();renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});},opt);
 document.addEventListener('mousemove',e=>{if(document.pointerLockElement===renderer.domElement)look(e.movementX,e.movementY);},opt);
 renderer.domElement.addEventListener('pointerdown',e=>{if(!document.pointerLockElement){drag={x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);}},opt);
 renderer.domElement.addEventListener('pointermove',e=>{if(drag){look(e.clientX-drag.x,e.clientY-drag.y);drag={x:e.clientX,y:e.clientY};}},opt);
 for(const t of ['pointerup','pointercancel'])renderer.domElement.addEventListener(t,()=>{drag=null;},opt);
 document.addEventListener('keydown',e=>{if(e.target.closest?.('input,textarea'))return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){keys.add(e.code);e.preventDefault();hum();}},opt);
 document.addEventListener('keyup',e=>keys.delete(e.code),opt);window.addEventListener('blur',()=>keys.clear(),opt);
 const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();};resize();window.addEventListener('resize',resize,opt);
 function drawRoster(){
  const r=room();if(single||!r)return;
  hud.querySelector('[data-code]').textContent=r.code?'ROOM '+r.code:'';
  roster.replaceChildren(...r.members.map(m=>{const li=document.createElement('li');li.textContent=m.name+(m.id===r.ownerId?' ♛':'');const s=document.createElement('b');s.textContent=m.ready?'READY':'NOT READY';s.className=m.ready?'on':'';li.append(s);return li;}));
  const m=me();if(readyBtn){readyBtn.textContent=m?.ready?'Not ready':'Ready';readyBtn.hidden=false;}
 }
 let rosterKey='';
 const frame=now=>{
  if(disposed)return;
  const dt=Math.min(.1,(now-last)/1000);last=now;clock+=dt;sendClock+=dt;
  const r=room(),open=wallOpen({single,room:r});
  const input={forward:Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),right:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))};
  const before={x:own.x,z:own.z};
  if(crossedAt===null||!single)for(let left=dt;left>0;left-=.025)Object.assign(own,moveInWorld(own,input,own.yaw,Math.min(.025,left),motion.canMove,2.5));
  own.moving=Math.hypot(own.x-before.x,own.z-before.z)>.001;
  if(motion.update(own.x,own.z)){crossedAt=clock;}
  if(crossedAt!==null){const p=Math.min(1,(clock-crossedAt)/1.1);white.style.opacity=String(p*p);if(p>=1&&!fired&&single){fired=true;try{onCross();}catch(e){console.error(e);}}}
  camera.position.set(own.x,1.65,own.z);camera.rotation.set(own.pitch,own.yaw,0,'YXZ');
  // The wall: the hairline glows brighter once it is open and the panel thins out as you near it.
  const near=Math.max(0,1-Math.abs(own.z-STAGE.wallZ)/3);
  world.hairMat.opacity=(open?.95:.38+.12*Math.sin(clock*1.7))*(.7+.3*Math.sin(clock*9.1)*Math.sin(clock*2.3)+.0);
  world.glowMat.opacity=open?.42:.16;world.hairLight.intensity=open?1.3:.25;
  world.panelMat.opacity=open?1-.65*near:1;
  if(open&&!wasOpen&&audio){/* soft rise when the wall opens */try{const o=audio.c.createOscillator(),g=audio.c.createGain();o.frequency.setValueAtTime(90,audio.c.currentTime);o.frequency.exponentialRampToValueAtTime(260,audio.c.currentTime+1.4);g.gain.setValueAtTime(.0001,audio.c.currentTime);g.gain.exponentialRampToValueAtTime(.08,audio.c.currentTime+.3);g.gain.exponentialRampToValueAtTime(.0001,audio.c.currentTime+1.6);o.connect(g);g.connect(audio.c.destination);o.start();o.stop(audio.c.currentTime+1.7);}catch{}}
  wasOpen=open;
  world.lights[0].intensity=13+(Math.sin(clock*37)>.93?-9:0)+Math.sin(clock*3)*.6;
  if(!single&&r){
   const key=JSON.stringify([r.members.map(m=>[m.id,m.name,m.ready]),r.ownerId,r.code]);if(key!==rosterKey){rosterKey=key;drawRoster();}
   if(sendClock>.12){sendClock=0;client.send('waitingPose',{pose:{...own,z:broadcastZ(own.z,motion.crossed),torch:false}});}
   if(motion.crossed&&r.ownerId===client.id&&clock-startSentAt>3){
    const done=new Set(r.members.filter(m=>m.id===client.id||hasCrossed(remoteZ.get(m.id))).map(m=>m.id));
    if(everyoneCrossed(r,done)){startSentAt=clock;onAllCrossed();}
   }
   if(asset&&avatarLib){for(const m of r.members){if(m.id===client.id)continue;if(!avatars.has(m.id)){const a=avatarLib.createPlayerAvatar(asset,m);avatars.set(m.id,a);world.scene.add(a.root);}avatars.get(m.id).update({...(poses.get(m.id)?.sample(now/1000)??{...world.spawn(m.slot),torch:false,status:'alive'}),interpolated:true},dt);}
    for(const [id,a] of avatars)if(!r.members.some(m=>m.id===id)){a.dispose();avatars.delete(id);poses.delete(id);}}
  }
  hint.textContent=clock<msgUntil?msg:motion.crossed?(single?'':'Waiting for everyone to cross…'):open?'The wall is open. Walk through it together.':single?'':'The wall stays sealed until everyone is ready.';
  renderer.render(world.scene,camera);requestAnimationFrame(frame);
 };
 requestAnimationFrame(frame);
 return {root,own,get crossed(){return motion.crossed;},refresh(){rosterKey='';},say(text){msg=text;msgUntil=clock+5;},
  dispose(){if(disposed)return;disposed=true;abort.abort();unsub?.();for(const a of avatars.values())a.dispose();if(document.pointerLockElement===renderer.domElement)document.exitPointerLock?.();try{audio?.c.close();}catch{}world.dispose();renderer.dispose();root.remove();}};
}
