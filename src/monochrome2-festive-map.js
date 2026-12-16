/**
 * Map decorations. Christmas (until midnight UTC, 1 Jan 2027) is eerie on purpose: dim, stuttering fairy lights,
 * wreaths hung where nobody would hang them, lone trees in empty rooms. After midnight the Party Room opens in
 * the north-west hall. Everything is scenery: no walls, colliders, pickups or monsters are touched.
 */
import * as THREE from 'three';
import {COLORS,rng,createTracker,canvasTexture,createTree,createPresent,wreathGeometry,createLightStrings,createConfetti,createFestiveAudio,glowSprite,swagPoints} from './monochrome2-festive.js';
import {seasonPhase,sceneActive,introSeen,markIntroSeen} from './monochrome2-seasonal.js';
import {wallFaces,pickSites,PARTY} from './monochrome2-festive-sites.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);

export function createMapFestive({world,event=null,reduced=()=>false}){
 const scene=world.scene,map=world.map,H=map.height,audio=createFestiveAudio(),r0=rng(2026);
 let phase=null,built=null,phaseTimer=0,introAt=0,last=0;

 function buildChristmas(){
  const t=createTracker(),holder=new THREE.Group(),updaters=[];scene.add(holder);
  const faces=wallFaces(map).filter(()=>r0()<.55).slice(0,18);
  // Fairy lights along the tops of corridor walls: dim, partly dead, flickering.
  const runsA=[],runsB=[];
  faces.forEach((f,i)=>{
   const len=Math.hypot(f.bx-f.ax,f.bz-f.az),n=Math.max(1,Math.round(len/2.4));
   for(let k=0;k<n;k++){const u0=k/n,u1=(k+1)/n,run={a:V(f.ax+(f.bx-f.ax)*u0,H-.3,f.az+(f.bz-f.az)*u0),b:V(f.ax+(f.bx-f.ax)*u1,H-.3,f.az+(f.bz-f.az)*u1),sag:.26};(i%3?runsA:runsB).push(run);}
  });
  const warm=createLightStrings(t,runsA,{spacing:.3,seed:3,deadChance:.24}),multi=createLightStrings(t,runsB,{spacing:.3,seed:4,deadChance:.3});
  holder.add(warm.group,multi.group);
  updaters.push((time)=>{const stutter=(Math.sin(time*31)+Math.sin(time*17.3+1))>1.7?.2:1;warm.update(time,'warm',.55,stutter);multi.update(time,'multi',.38,Math.sin(time*.7)>.6?.3:stutter);});
  // Wreaths in places they do not belong, some crooked.
  const wg=t(wreathGeometry()),wm=t(new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.9}));
  const picks=faces.filter((_,i)=>i%2===0).slice(0,10),wreaths=new THREE.InstancedMesh(wg,wm,picks.length),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
  picks.forEach((f,i)=>{const u=.2+.6*r0(),x=f.ax+(f.bx-f.ax)*u+f.nx*.03,z=f.az+(f.bz-f.az)*u+f.nz*.03,s=1.1+r0()*.5;
   q.setFromEuler(new THREE.Euler(0,Math.atan2(f.nx,f.nz),(r0()-.5)*(i%3?.1:.7)));wreaths.setMatrixAt(i,m4.compose(V(x,1.55+r0()*.35,z),q,V(s,s,s)));});
  wreaths.frustumCulled=false;holder.add(wreaths);
  // Lone trees and presents against walls in empty rooms.
  const sites=pickSites(map,{count:6,seed:21}),trees=[];
  sites.forEach((s,i)=>{
   const tree=createTree(t,{height:1.5+r0()*.4,radius:.5,seed:30+i,lightSize:.026});tree.group.position.set(s.x,0,s.z);tree.group.rotation.y=r0()*6;holder.add(tree.group);trees.push({tree,live:i%2===1});
   const tx=-s.nz,tz=s.nx,n=1+(i%2);
   for(let k=0;k<n;k++){const p=createPresent(t,{w:.26+r0()*.12,h:.2+r0()*.1,d:.26,style:i+k});p.group.position.set(s.x+tx*(.55+k*.4)+s.nx*.05,0,s.z+tz*(.55+k*.4)+s.nz*.05);p.group.rotation.y=r0()*3;holder.add(p.group);}
   const bauble=new THREE.Mesh(t(new THREE.SphereGeometry(.07,10,8)),t(new THREE.MeshStandardMaterial({color:COLORS.red,metalness:.7,roughness:.2})));bauble.position.set(s.x-tx*.6+s.nx*.5,.07,s.z-tz*.6+s.nz*.5);holder.add(bauble);
  });
  updaters.push((time,dt)=>{trees.forEach(({tree,live},i)=>{const flick=live?(.25+.2*Math.sin(time*2.9+i)+(Math.sin(time*23+i*5)>.9?-.25:0)):0;tree.update(time+i,dt,Math.max(0,flick));tree.glow.material.opacity=Math.max(0,flick*.5);});});
  // Slow snow around the player.
  const N=170,pos=new Float32Array(N*3),spread=18,sg=t(new THREE.BufferGeometry());
  for(let i=0;i<N;i++)pos.set([(r0()-.5)*spread,r0()*3.2,(r0()-.5)*spread],i*3);
  sg.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  const snow=new THREE.Points(sg,t(new THREE.PointsMaterial({color:0xf2f4ff,size:.032,transparent:true,opacity:.38,depthWrite:false,sizeAttenuation:true})));snow.frustumCulled=false;holder.add(snow);
  updaters.push((time,dt,player)=>{
   snow.position.set(player.x,0,player.z);
   if(!reduced())for(let i=0;i<N;i++){const k=i*3;pos[k+1]-=dt*(.18+.1*((i*7)%5)/5);pos[k]+=Math.sin(time*.4+i)*dt*.05;if(pos[k+1]<0)pos[k+1]+=3.2;}
   sg.attributes.position.needsUpdate=true;
  });
  return {holder,updaters,dispose(){scene.remove(holder);t.dispose();}};
 }

 function buildPartyRoom(){
  const t=createTracker(),holder=new THREE.Group(),updaters=[],r=rng(99);scene.add(holder);
  const mat=(hex,o={})=>t(new THREE.MeshStandardMaterial({color:hex,roughness:.85,...o}));
  const box=(w,h,d,m,x,y,z,parent=holder)=>{const mesh=new THREE.Mesh(t(new THREE.BoxGeometry(w,h,d)),m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
  const faded=[0x9a4a4a,0xb8a24e,0x4f6fa8,0xa6667f,0xa9aeb6,0x5e9a70];
  // Banner along the north wall, one flag fallen to the floor.
  const word='HAPPY NEW YEAR',skip=word.indexOf('YEAR')+1;
  const bannerTex=canvasTexture(t,1536,220,(g,w,h)=>{
   g.clearRect(0,0,w,h);const letters=word.split(''),cell=w/letters.length;
   letters.forEach((ch,i)=>{if(ch===' ')return;if(i===skip)return;const x=i*cell+cell/2,sag=Math.sin(i/letters.length*Math.PI)*30;
    g.fillStyle=['#8c3b43','#b89a45','#3f5d93','#8d4f6a'][i%4];g.beginPath();g.moveTo(x-cell*.46,12+sag);g.lineTo(x+cell*.46,12+sag);g.lineTo(x,h-14+sag);g.closePath();g.fill();
    g.fillStyle='#f1e4b9';g.font='bold 92px Georgia,serif';g.textAlign='center';g.fillText(ch,x,98+sag);});
   g.strokeStyle='#d8caa0';g.lineWidth=3;g.beginPath();for(let x=0;x<=w;x+=16){const y=6+Math.sin(x/w*Math.PI)*30;x?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();
  });
  const banner=new THREE.Mesh(t(new THREE.PlaneGeometry(5.6,.8)),t(new THREE.MeshBasicMaterial({map:bannerTex,transparent:true,side:THREE.DoubleSide,toneMapped:false,color:0xd8d0b8})));
  banner.position.set(-20,2.28,-41.84);holder.add(banner);
  const fallen=new THREE.Mesh(t(new THREE.PlaneGeometry(.28,.34)),t(new THREE.MeshBasicMaterial({map:canvasTexture(t,128,160,(g,w,h)=>{g.fillStyle='#3f5d93';g.beginPath();g.moveTo(6,10);g.lineTo(w-6,10);g.lineTo(w/2,h-8);g.closePath();g.fill();g.fillStyle='#f1e4b9';g.font='bold 74px Georgia,serif';g.textAlign='center';g.fillText('E',w/2,86);}),transparent:true,color:0xb0a890})));
  fallen.rotation.x=-Math.PI/2;fallen.rotation.z=.7;fallen.position.set(-18.4,.008,-40.7);holder.add(fallen);
  // Streamers.
  for(let i=0;i<10;i++){const a=V(PARTY.minX+1+r()*(PARTY.maxX-PARTY.minX-2),H-.05,PARTY.minZ+.5+r()*5),b=V(PARTY.minX+1+r()*(PARTY.maxX-PARTY.minX-2),H-.05,PARTY.minZ+.5+r()*5);
   holder.add(new THREE.Mesh(t(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swagPoints(a,b,.4+r()*.5,16)),24,.007,3)),mat(faded[i%faded.length],{emissive:faded[i%faded.length],emissiveIntensity:.08})));}
  // Balloons: some still afloat with cut strings, some gone soft on the floor.
  const balloons=[],ballGeo=t(new THREE.SphereGeometry(.16,12,9));
  for(let i=0;i<10;i++){const b=new THREE.Mesh(ballGeo,mat(faded[i%faded.length],{roughness:.35}));b.scale.set(1,1.2,1);const home=V(PARTY.minX+1.5+r()*(PARTY.maxX-PARTY.minX-3),H-.28-r()*.25,PARTY.minZ+.9+r()*5.4);b.position.copy(home);b.userData.home=home;b.userData.phase=r()*6;holder.add(b);
   const len=.6+r()*1.1,sg=t(new THREE.BufferGeometry().setFromPoints([V(0,-.18,0),V(.04,-.18-len,.03)])),sl=new THREE.Line(sg,t(new THREE.LineBasicMaterial({color:0xcfcab8,transparent:true,opacity:.55})));b.add(sl);balloons.push(b);}
  for(let i=0;i<7;i++){const b=new THREE.Mesh(ballGeo,mat(faded[(i+2)%faded.length],{roughness:.5}));b.scale.set(1.1,.12,.8);b.position.set(PARTY.minX+1.5+r()*(PARTY.maxX-PARTY.minX-3),.025,PARTY.minZ+1.6+r()*5.5);b.rotation.y=r()*6;holder.add(b);}
  updaters.push(time=>{for(const b of balloons){const h=b.userData.home,p=b.userData.phase;b.position.set(h.x+Math.sin(time*.3+p)*.05,h.y+Math.sin(time*.5+p)*.03,h.z+Math.cos(time*.25+p)*.05);}});
  // Confetti, trodden in.
  const bits=new THREE.InstancedMesh(t(new THREE.PlaneGeometry(.05,.03)),t(new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0xffffff})),340),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
  for(let i=0;i<340;i++){q.setFromEuler(new THREE.Euler(-Math.PI/2,0,r()*6.28));bits.setMatrixAt(i,m4.compose(V(PARTY.minX+.5+r()*(PARTY.maxX-PARTY.minX-1),.006,PARTY.minZ+.4+r()*(PARTY.maxZ-PARTY.minZ-.8)),q,V(1,1,1)));bits.setColorAt(i,new THREE.Color(faded[i%faded.length]));}
  bits.instanceMatrix.needsUpdate=true;bits.instanceColor.needsUpdate=true;bits.frustumCulled=false;holder.add(bits);
  // The buffet table, cake, cups and bottles.
  const wood=mat(0x5b4a38),cloth=mat(0xb9b09a,{roughness:1}),tx=PARTY.table.x,tz=PARTY.table.z;
  box(4.8,.05,.82,cloth,tx,.77,tz);for(const dx of [-2.2,2.2])for(const dz of [-.33,.33])box(.06,.75,.06,wood,tx+dx,.375,tz+dz);
  const cake=new THREE.Group();cake.position.set(tx,.795,tz);holder.add(cake);
  [[.26,.12,0xd9c7c0],[.19,.1,0xb89a9a],[.12,.09,0xd9c7c0]].reduce((y,[rad,hh,c])=>{const tier=new THREE.Mesh(t(new THREE.CylinderGeometry(rad,rad,hh,16)),mat(c,{roughness:.6}));tier.position.y=y+hh/2;cake.add(tier);return y+hh;},0);
  const flames=[];for(let i=0;i<5;i++){const a=i/5*Math.PI*2,cx=Math.cos(a)*.07,cz=Math.sin(a)*.07;const c=new THREE.Mesh(t(new THREE.CylinderGeometry(.006,.006,.07,5)),mat(0xe8dfc8));c.position.set(cx,.38,cz);cake.add(c);
   const f=glowSprite(t,0xffa65a,.11,.9);f.position.set(cx,.44,cz);cake.add(f);flames.push(f);}
  const cupGeo=t(new THREE.CylinderGeometry(.04,.03,.09,8)),hatGeo=t(new THREE.ConeGeometry(.05,.14,10));
  for(let i=0;i<8;i++){const cup=new THREE.Mesh(cupGeo,mat(i%2?0xb44a4a:0xe5dccb));cup.position.set(tx-2+i*.58+(r()-.5)*.1,.842,tz+(r()-.5)*.3);holder.add(cup);}
  for(let i=0;i<4;i++){const hat=new THREE.Mesh(hatGeo,mat(faded[i]));hat.position.set(tx-1.8+i*1.1,.87,tz+.2);hat.rotation.z=(r()-.5)*.8;hat.rotation.x=(r()-.5)*.4;holder.add(hat);}
  for(const dx of [1.5,1.82]){const bottle=new THREE.Mesh(t(new THREE.CylinderGeometry(.04,.045,.3,10)),mat(0x1d3a2a,{roughness:.25,metalness:.3}));bottle.position.set(tx+dx,.945,tz-.1);bottle.rotation.z=dx>1.6?1.5:0;if(dx>1.6)bottle.position.y=.82;holder.add(bottle);}
  // Mirror ball and its cold, wandering light.
  const ballMat=mat(0xcdd2dc,{metalness:.5,roughness:.25,flatShading:true,emissive:0x3a4666,emissiveIntensity:.7});
  const ball=new THREE.Mesh(t(new THREE.IcosahedronGeometry(.3,1)),ballMat);ball.position.set(-19.8,2.05,-37.6);holder.add(ball);
  holder.add(new THREE.Line(t(new THREE.BufferGeometry().setFromPoints([V(-19.8,H,-37.6),V(-19.8,2.3,-37.6)])),t(new THREE.LineBasicMaterial({color:0x999999}))));
  const sparkle=glowSprite(t,0x9db4ff,1.2,.35);sparkle.position.copy(ball.position);holder.add(sparkle);
  // The clock that stopped at 11:59; it strikes twelve when someone walks up to the table.
  const clockCanvas=document.createElement('canvas');clockCanvas.width=clockCanvas.height=256;
  const clockTex=t(new THREE.CanvasTexture(clockCanvas));clockTex.colorSpace=THREE.SRGBColorSpace;
  const drawClock=minute=>{const g=clockCanvas.getContext('2d');g.fillStyle='#e8e0c8';g.beginPath();g.arc(128,128,122,0,7);g.fill();g.strokeStyle='#3a3226';g.lineWidth=8;g.stroke();
   g.fillStyle='#3a3226';g.font='bold 26px Georgia,serif';g.textAlign='center';g.textBaseline='middle';for(let i=1;i<=12;i++){const a=i/12*Math.PI*2-Math.PI/2;g.fillText(String(i),128+Math.cos(a)*92,128+Math.sin(a)*92);}
   const hand=(frac,len,w)=>{const a=frac*Math.PI*2-Math.PI/2;g.lineWidth=w;g.beginPath();g.moveTo(128,128);g.lineTo(128+Math.cos(a)*len,128+Math.sin(a)*len);g.stroke();};
   hand((11+minute/60)/12,60,9);hand(minute/60,92,5);g.fillStyle='#3a3226';g.beginPath();g.arc(128,128,8,0,7);g.fill();clockTex.needsUpdate=true;};
  drawClock(59);
  const clock=new THREE.Mesh(t(new THREE.CircleGeometry(.42,28)),t(new THREE.MeshBasicMaterial({map:clockTex,color:0xcfc8b4,toneMapped:false})));
  clock.position.set(PARTY.clock.x,1.85,PARTY.clock.z);clock.rotation.y=-Math.PI/2;holder.add(clock);
  const confetti=createConfetti(t,{count:260});scene.add(confetti.points);
  // Lights that fall back on the world's own pool.
  const candle=world.registerLight({x:tx,y:1.35,z:tz+.4,color:0xffa65a,base:.3}),cold=world.registerLight({x:-19.8,y:2.3,z:-37.6,color:0x9db4ff,base:.24,phase:2});
  const state={cool:0,minute:59,strike:0};
  function trigger(){
   if(state.cool>0)return false;state.cool=90;state.strike=2.4;
   if(audio.ensure()){[392,523.25,659.25].forEach((f,i)=>audio.bell(f,i*.5));audio.horn();}
   for(const x of [-22,-20,-18])confetti.burst(x,H-.2,-38.6,{n:80,speed:1.7,up:.4});
   event?.card({kicker:'MIDNIGHT',title:'Happy New Year',body:'The clock finally struck twelve.',ms:5200,sting:false});
   return true;
  }
  updaters.push((time,dt,player)=>{
   confetti.update(dt);state.cool=Math.max(0,state.cool-dt);
   ball.rotation.y=time*.35;sparkle.material.opacity=.28+.12*Math.sin(time*3.1);
   flames.forEach((f,i)=>{f.material.opacity=.7+.25*Math.sin(time*13+i*2)*Math.sin(time*7.3+i);f.scale.setScalar(.1+.015*Math.sin(time*11+i));});
   candle.base=.26+.06*Math.sin(time*9.7)*Math.sin(time*5.1);
   cold.x=-19.8+Math.cos(time*.5)*3.2;cold.z=-37.6+Math.sin(time*.5)*1.6;
   if(state.strike>0){state.strike=Math.max(0,state.strike-dt);drawClock(state.strike>0?59+Math.min(1,(1-state.strike/2.4)*2.2):59);}
   if(Math.hypot(player.x-tx,player.z-tz-.9)<2.1&&sceneActive()===false)trigger();
  });
  return {holder,updaters,trigger,dispose(){scene.remove(holder);scene.remove(confetti.points);t.dispose();candle.x=cold.x=1e6;candle.base=cold.base=0;}};
 }

 function setPhase(next){
  if(next===phase)return;built?.dispose();phase=next;built=next==='christmas'?buildChristmas():buildPartyRoom();
 }
 setPhase(seasonPhase());
 return {
  update(time,dt,player){
   phaseTimer+=dt;
   if(phaseTimer>.5){phaseTimer=0;setPhase(seasonPhase());}
   for(const u of built.updaters)u(time,dt,player);
   // First visit after midnight: introduce the Party Room once.
   if(phase==='newyear'&&event&&!introSeen('map')&&!sceneActive()){introAt+=dt;if(introAt>3){markIntroSeen('map');event.card({kicker:'NEW IN LEVEL 0',title:'The Party Room',body:'Somewhere in the north-west, someone left the party running.',ms:8000});}}
   void last;
  },
  get phase(){return phase;},
  /** For tests and the preview lab. */
  triggerParty(){return built?.trigger?.()??false;},
  dispose(){built?.dispose();built=null;audio.close();}
 };
}
