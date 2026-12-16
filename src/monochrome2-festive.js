/** Shared builders for the Christmas and New Year decorations. Looks only: nothing here touches gameplay. */
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {gamePreferences} from './preferences.js';

export const COLORS=Object.freeze({red:0xc8202c,green:0x1f6b3a,gold:0xe6b84a,blue:0x2f73e0,white:0xffe9c0,pink:0xe864a4,silver:0xd5dbe6,navy:0x10183a});
export const BULBS=Object.freeze([0xff4a3a,0x62e08a,0xffc34a,0x5aa8ff]);
export function rng(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
/** Collects everything that needs dispose() so a phase swap or teardown leaks nothing. */
export function createTracker(){const items=[];const track=o=>{items.push(o);return o;};track.dispose=()=>{for(const o of items)o.dispose?.();items.length=0;};return track;}
export function canvasTexture(track,w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return track(t);}
const lit=(track,hex,extra={})=>track(new THREE.MeshStandardMaterial({color:hex,roughness:.8,...extra}));
const flat=(track,hex,extra={})=>track(new THREE.MeshBasicMaterial({color:hex,toneMapped:false,...extra}));
const glowTexture=track=>canvasTexture(track,64,64,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(255,255,255,.9)');r.addColorStop(.35,'rgba(255,255,255,.28)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,h);});
export const glowSprite=(track,color,scale,opacity=.5)=>{const s=new THREE.Sprite(track(new THREE.SpriteMaterial({map:glowTexture(track),color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false})));s.scale.set(scale,scale,1);return s;};

/** A catenary-ish swag between two points, sampled into `n+1` points. */
export function swagPoints(a,b,sag,n){const out=[];for(let i=0;i<=n;i++){const u=i/n,p=a.clone().lerp(b,u);p.y-=sag*4*u*(1-u);out.push(p);}return out;}

const MODES={
 warm:{colors:[0xffd49a,0xffd49a,0xffd49a,0xffd49a]},
 multi:{colors:BULBS},
 chase:{colors:BULBS},
 cold:{colors:[0xffffff,0xbfe0ff,0xffffff,0xbfe0ff]},
 gold:{colors:[0xfff2cf,0xffd36b,0xfff2cf,0xffd36b]}
};
export const TREE_MODES=Object.freeze(['warm','multi','chase','cold']);

/**
 * Strings of small bulbs along straight or swagging runs. Bulbs are instanced (one draw call per colour),
 * the wire is one line batch, and `deadChance` leaves some bulbs permanently dark.
 */
export function createLightStrings(track,runs,{spacing=.24,seed=7,deadChance=0,size=.03,wire=0x1d2a1c}={}){
 const r=rng(seed),lists=[[],[],[],[]],dead=[],lines=[];
 for(const {a,b,sag=0} of runs){
  const n=Math.max(1,Math.round(a.distanceTo(b)/spacing)),pts=swagPoints(a,b,sag,n);
  for(let i=0;i<pts.length;i++){
   if(i>0)lines.push(pts[i-1].x,pts[i-1].y,pts[i-1].z,pts[i].x,pts[i].y,pts[i].z);
   (r()<deadChance?dead:lists[(i+Math.floor(r()*2))%4]).push(pts[i]);
  }
 }
 const group=new THREE.Group(),geo=track(new THREE.SphereGeometry(size,6,5)),m=new THREE.Matrix4(),groups=[];
 const instanced=(list,material)=>{if(!list.length)return null;const mesh=new THREE.InstancedMesh(geo,material,list.length);list.forEach((p,i)=>mesh.setMatrixAt(i,m.makeTranslation(p.x,p.y,p.z)));mesh.instanceMatrix.needsUpdate=true;mesh.frustumCulled=false;group.add(mesh);return mesh;};
 lists.forEach((list,k)=>{const material=flat(track,BULBS[k]);groups.push({mesh:instanced(list,material),material});});
 instanced(dead,flat(track,0x2b2619));
 if(lines.length){const g=track(new THREE.BufferGeometry());g.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));const l=new THREE.LineSegments(g,track(new THREE.LineBasicMaterial({color:wire})));l.frustumCulled=false;group.add(l);}
 /** mode: a MODES key; intensity scales every bulb; `t` is seconds. */
 function update(t,mode='warm',intensity=1,stutter=1){
  const palette=(MODES[mode]??MODES.warm).colors;
  groups.forEach(({material},k)=>{
   let b=.72+.28*Math.sin(t*(1.7+k*.55)+k*1.9);
   if(mode==='chase')b=Math.floor(t*3)%4===k?1:.12;
   material.color.setHex(palette[k]);material.color.multiplyScalar(b*intensity*stutter);
  });
 }
 return {group,update};
}

export function createTree(track,{height=2.5,radius=.9,seed=1,lightSize=.034}={}){
 const r=rng(seed),group=new THREE.Group(),k=height/2.5;
 const green=[lit(track,0x1f5a32,{flatShading:true,roughness:1}),lit(track,0x276b3a,{flatShading:true,roughness:1})];
 const trunk=new THREE.Mesh(track(new THREE.CylinderGeometry(.07*k+.02,.1*k+.02,.5*k,8)),lit(track,0x4a301b));trunk.position.y=.2*k;group.add(trunk);
 const layers=[[.3,1.05,1],[.85,.95,.78],[1.35,.9,.57],[1.8,.8,.37]];
 layers.forEach(([y,h,rr],i)=>{const c=new THREE.Mesh(track(new THREE.ConeGeometry(radius*rr,h*k,14,1)),green[i%2]);c.position.y=(y+h/2)*k;c.rotation.y=i*.6;group.add(c);});
 const top=2.5*k,surface=y=>Math.max(.04,radius*(1-(y-.3*k)/(top-.2*k)))+.015;
 // Light spiral, tinsel helix and baubles ride the cone surface.
 const spiral=(turns,n,lift=0,y0=.5*k,y1=top-.35*k)=>Array.from({length:n+1},(_,i)=>{const s=i/n,y=y0+(y1-y0)*s,rad=surface(y)+lift,a=s*turns*Math.PI*2;return new THREE.Vector3(Math.cos(a)*rad,y,Math.sin(a)*rad);});
 const run=spiral(6,70,.02),runs=run.slice(1).map((p,i)=>({a:run[i],b:p,sag:0}));
 const strings=createLightStrings(track,runs,{spacing:.16,seed:seed*13,size:lightSize});group.add(strings.group);
 const tin=spiral(5.2,90,.05,.55*k,top-.45*k);
 const tinsel=new THREE.Mesh(track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tin),180,.011,4)),lit(track,COLORS.gold,{emissive:0x5a3d0a,metalness:.85,roughness:.3}));group.add(tinsel);
 const ballGeo=track(new THREE.SphereGeometry(.07,10,8)),ballMat=lit(track,0xffffff,{metalness:.75,roughness:.22});
 const balls=new THREE.InstancedMesh(ballGeo,ballMat,30),m=new THREE.Matrix4(),pal=[COLORS.red,COLORS.gold,COLORS.blue,COLORS.silver,COLORS.pink].map(c=>new THREE.Color(c));
 for(let i=0;i<30;i++){const s=r(),y=.6*k+s*(top-1.2*k),a=r()*Math.PI*2,rad=surface(y)+.045;balls.setMatrixAt(i,m.makeTranslation(Math.cos(a)*rad,y,Math.sin(a)*rad));balls.setColorAt(i,pal[i%pal.length]);}
 balls.instanceMatrix.needsUpdate=true;if(balls.instanceColor)balls.instanceColor.needsUpdate=true;balls.frustumCulled=false;group.add(balls);
 // A few larger baubles hang on strings so they can be set swinging.
 const hero=[],heroGeo=track(new THREE.SphereGeometry(.1,14,10));
 for(let i=0;i<6;i++){
  const a=(i/6)*Math.PI*2+r()*.5,y=(.85+r()*1.0)*k,rad=surface(y)+.06,pivot=new THREE.Group();pivot.position.set(Math.cos(a)*rad,y,Math.sin(a)*rad);
  const ball=new THREE.Mesh(heroGeo,lit(track,[COLORS.red,COLORS.gold,COLORS.blue,COLORS.silver,COLORS.pink,COLORS.red][i],{metalness:.8,roughness:.18}));ball.position.y=-.16;
  const cap=new THREE.Mesh(track(new THREE.CylinderGeometry(.025,.025,.03,6)),lit(track,COLORS.gold,{metalness:.8}));cap.position.y=-.055;
  const thread=new THREE.Mesh(track(new THREE.CylinderGeometry(.003,.003,.07,3)),lit(track,0xcccccc));thread.position.y=-.015;
  pivot.add(ball,cap,thread);pivot.userData.swing={t:0,amp:0};ball.userData.pivot=pivot;group.add(pivot);hero.push({pivot,ball});
 }
 // Star.
 const shape=new THREE.Shape();for(let i=0;i<10;i++){const rr=i%2?.06:.14,a=Math.PI/2+i*Math.PI/5;i?shape.lineTo(Math.cos(a)*rr,Math.sin(a)*rr):shape.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);}
 const star=new THREE.Mesh(track(new THREE.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:false})),lit(track,COLORS.gold,{emissive:0xffb521,emissiveIntensity:1.1,metalness:.4,roughness:.35}));star.position.set(0,top+.1*k,-.02);group.add(star);
 const glow=glowSprite(track,0xffc07a,2.8*k+radius*1.2,.35);glow.position.y=top*.45;group.add(glow);
 const state={mode:0,flash:0};
 return {group,height:top,hero,star,glow,strings,
  get mode(){return TREE_MODES[state.mode];},
  nextMode(){state.mode=(state.mode+1)%TREE_MODES.length;state.flash=1;return TREE_MODES[state.mode];},
  swing(pivot){pivot.userData.swing={t:0,amp:.55};},
  update(t,dt,intensity=1){
   strings.update(t,TREE_MODES[state.mode],intensity*(1+state.flash*.8));state.flash=Math.max(0,state.flash-dt*2);
   star.rotation.y=t*.7;
   glow.material.opacity=(.3+.1*Math.sin(t*2.1))*intensity;
   for(const {pivot} of hero){const s=pivot.userData.swing;if(s.amp>.001){s.t+=dt;s.amp*=Math.pow(.18,dt);pivot.rotation.z=Math.sin(s.t*7)*s.amp;pivot.rotation.x=Math.cos(s.t*6)*s.amp*.6;}else pivot.rotation.set(0,0,0);}
  }};
}

const GIFTS=[[COLORS.red,COLORS.gold],[COLORS.blue,COLORS.silver],[COLORS.green,COLORS.red],[COLORS.gold,COLORS.red],[COLORS.pink,COLORS.white],[COLORS.silver,COLORS.blue]];
export function createPresent(track,{w=.34,h=.3,d=.34,style=0}={}){
 const [wrap,ribbon]=GIFTS[style%GIFTS.length],group=new THREE.Group(),hb=h*.8,hl=h*.2;
 const wrapMat=lit(track,wrap,{roughness:.55}),ribMat=lit(track,ribbon,{roughness:.35,metalness:.3});
 const box=(bw,bh,bd,mat,x,y,z,parent=group)=>{const m=new THREE.Mesh(track(new THREE.BoxGeometry(bw,bh,bd)),mat);m.position.set(x,y,z);parent.add(m);return m;};
 const body=box(w,hb,d,wrapMat,0,hb/2,0);box(w*.18,hb+.004,d+.004,ribMat,0,hb/2,0);box(w+.004,hb+.004,d*.18,ribMat,0,hb/2,0);
 const lidPivot=new THREE.Group();lidPivot.position.set(0,hb,-d/2);group.add(lidPivot);
 const lid=box(w+.025,hl,d+.025,wrapMat,0,hl/2,d/2,lidPivot);box(w*.18,hl+.004,d+.03,ribMat,0,hl/2,d/2,lidPivot);box(w+.03,hl+.004,d*.18,ribMat,0,hl/2,d/2,lidPivot);
 const loopGeo=track(new THREE.TorusGeometry(.05,.012,6,12));
 for(const s of [-1,1]){const loop=new THREE.Mesh(loopGeo,ribMat);loop.position.set(s*.045,hl+.025,d/2);loop.rotation.set(0,s*.6,Math.PI/2*.2);lidPivot.add(loop);}
 const inner=new THREE.Mesh(track(new THREE.SphereGeometry(.07,10,8)),flat(track,0xfff1b0));inner.position.set(0,hb-.02,0);inner.visible=false;group.add(inner);
 const state={phase:'idle',t:0,angle:0};
 return {group,body,lid,state,
  open(){if(state.phase!=='idle')return false;state.phase='wobble';state.t=0;return true;},
  update(dt){
   if(state.phase==='idle')return;state.t+=dt;
   if(state.phase==='wobble'){group.rotation.z=Math.sin(state.t*45)*.07*(1-state.t/.45);if(state.t>=.45){group.rotation.z=0;state.phase='open';state.t=0;inner.visible=true;state.burst=true;}}
   else if(state.phase==='open'){state.angle=Math.min(1.9,state.angle+dt*9);lidPivot.rotation.x=-state.angle;inner.position.y=hb+.02+Math.sin(state.t*3)*.015;inner.scale.setScalar(1+.1*Math.sin(state.t*8));if(state.t>6)state.phase='closing';}
   else if(state.phase==='closing'){state.angle=Math.max(0,state.angle-dt*5);lidPivot.rotation.x=-state.angle;if(state.angle===0){state.phase='idle';inner.visible=false;}}
  }};
}

/** One merged, vertex-coloured wreath (leaves, berries, bow) that faces +z; instance it to hang many. */
export function wreathGeometry(){
 const parts=[],paint=(g,hex)=>{const c=new THREE.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b;}g.setAttribute('color',new THREE.BufferAttribute(a,3));return g;};
 const base=new THREE.TorusGeometry(.24,.065,8,22);parts.push(paint(base,0x1b5430));
 const inner=new THREE.TorusGeometry(.24,.05,6,18);inner.rotateZ(.3).translate(0,0,.025);parts.push(paint(inner,0x2a7a3e));
 for(let i=0;i<8;i++){const a=i/8*Math.PI*2+.3,b=new THREE.SphereGeometry(.026,6,5);b.translate(Math.cos(a)*.24,Math.sin(a)*.24,.06);parts.push(paint(b,0xd0202a));}
 for(const s of [-1,1]){const loop=new THREE.BoxGeometry(.15,.065,.025);loop.rotateZ(s*.5).translate(s*.075,-.235,.075);parts.push(paint(loop,0xb81c28));const tail=new THREE.BoxGeometry(.05,.16,.02);tail.rotateZ(s*.25).translate(s*.05,-.34,.06);parts.push(paint(tail,0xa11722));}
 const knot=new THREE.SphereGeometry(.03,6,5);knot.translate(0,-.235,.085);parts.push(paint(knot,0xb81c28));
 const merged=mergeGeometries(parts);for(const p of parts)p.dispose();return merged;
}

export function snowflakeTexture(track){
 return canvasTexture(track,128,128,(g,w,h)=>{
  g.translate(w/2,h/2);g.strokeStyle='#ffffff';g.lineWidth=3.5;g.lineCap='round';
  for(let i=0;i<6;i++){g.save();g.rotate(i*Math.PI/3);g.beginPath();g.moveTo(0,0);g.lineTo(0,-54);for(const y of [-18,-32,-44]){const l=(54+y)*.45;g.moveTo(0,y);g.lineTo(-l,y-l*.7);g.moveTo(0,y);g.lineTo(l,y-l*.7);}g.stroke();g.restore();}
 });
}

/** Burst of paper confetti with a little gravity. */
export function createConfetti(track,{count=140}={}){
 const geo=track(new THREE.BufferGeometry()),pos=new Float32Array(count*3).fill(-100),col=new Float32Array(count*3),vel=new Float32Array(count*3),life=new Float32Array(count);
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));geo.setAttribute('color',new THREE.BufferAttribute(col,3));
 const points=new THREE.Points(geo,track(new THREE.PointsMaterial({size:.055,vertexColors:true,transparent:true,depthWrite:false,toneMapped:false})));points.frustumCulled=false;
 const palette=[COLORS.red,COLORS.gold,COLORS.blue,COLORS.pink,COLORS.silver,0x62e08a].map(c=>new THREE.Color(c));let cursor=0;
 return {points,
  burst(x,y,z,{n=90,speed=2.6,up=2.2}={}){
   for(let k=0;k<n;k++){const i=cursor++%count,a=Math.random()*Math.PI*2,s=speed*(.3+Math.random()*.7),c=palette[(Math.random()*palette.length)|0];
    pos.set([x,y,z],i*3);vel.set([Math.cos(a)*s,up*(.4+Math.random()),Math.sin(a)*s],i*3);col.set([c.r,c.g,c.b],i*3);life[i]=2.2+Math.random()*1.6;}
   geo.attributes.color.needsUpdate=true;
  },
  update(dt){
   for(let i=0;i<count;i++){if(life[i]<=0)continue;life[i]-=dt;
    if(life[i]<=0){pos[i*3+1]=-100;continue;}
    vel[i*3+1]-=3.4*dt;vel[i*3]*=1-1.2*dt;vel[i*3+2]*=1-1.2*dt;
    pos[i*3]+=vel[i*3]*dt;pos[i*3+1]+=vel[i*3+1]*dt;pos[i*3+2]+=vel[i*3+2]*dt;
    if(pos[i*3+1]<.012){pos[i*3+1]=.012;vel[i*3]=vel[i*3+1]=vel[i*3+2]=0;life[i]-=dt*1.5;}}
   geo.attributes.position.needsUpdate=true;
  }};
}

/** Small WebAudio kit: plucks, bells, a pop and a party horn. Created on the first interaction. */
export function createFestiveAudio(){
 let ctx=null;
 const volume=()=>.14*(gamePreferences().volume??1);
 const ensure=()=>{if(!ctx&&globalThis.AudioContext){try{ctx=new AudioContext();}catch{}}void ctx?.resume?.();return ctx;};
 const env=(g,at,peak,len)=>{g.gain.setValueAtTime(.0001,at);g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+len);};
 function pluck(freq,at=ctx?.currentTime??0,{len=.9,gain=1,type='triangle',partial=3}={}){
  if(!ctx||!freq)return;
  const o=ctx.createOscillator(),p=ctx.createOscillator(),g=ctx.createGain(),pg=ctx.createGain();
  o.type=type;o.frequency.value=freq;p.type='sine';p.frequency.value=freq*partial;pg.gain.value=.28;env(g,at,volume()*gain,len);
  o.connect(g);p.connect(pg);pg.connect(g);g.connect(ctx.destination);o.start(at);p.start(at);o.stop(at+len+.05);p.stop(at+len+.05);
 }
 const chime=()=>{if(!ensure())return;const t=ctx.currentTime;[1318.5,1760,2093].forEach((f,i)=>pluck(f,t+i*.07,{len:1.2,gain:.7,type:'sine',partial:2.76}));};
 const tinkle=()=>{if(!ensure())return;pluck(2300+Math.random()*900,ctx.currentTime,{len:.7,gain:.6,type:'sine',partial:2.4});};
 const jingle=()=>{if(!ensure())return;const t=ctx.currentTime;for(let i=0;i<7;i++)pluck(2400+Math.random()*1600,t+i*.055,{len:.35,gain:.45,type:'sine',partial:2.2});};
 const pop=()=>{if(!ensure())return;const n=Math.floor(ctx.sampleRate*.14),b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3);const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=b;g.gain.value=volume()*3;s.connect(g);g.connect(ctx.destination);s.start();};
 const horn=()=>{if(!ensure())return;const t=ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(300,t);o.frequency.linearRampToValueAtTime(470,t+.5);f.type='lowpass';f.frequency.value=1500;env(g,t,volume()*.9,.6);o.connect(f);f.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+.65);};
 const bell=(freq=523.25,delay=0)=>{if(!ensure())return;pluck(freq,ctx.currentTime+delay,{len:2.6,gain:1.1,type:'sine',partial:2.76});};
 return {ensure,get ctx(){return ctx;},pluck,chime,tinkle,jingle,pop,horn,bell,close(){try{void ctx?.close();}catch{}ctx=null;}};
}
