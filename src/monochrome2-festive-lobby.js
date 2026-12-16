/**
 * Waiting-room decorations: Christmas until midnight UTC on 1 January 2027, New Year after it. Looks and local
 * fun only. The room's own colliders get a footprint for each tree, nothing else about movement changes.
 */
import * as THREE from 'three';
import {COLORS,rng,createTracker,canvasTexture,createTree,createPresent,wreathGeometry,createLightStrings,snowflakeTexture,createConfetti,createFestiveAudio,swagPoints} from './monochrome2-festive.js';
import {CAROLS,noteFreq} from './monochrome2-carols.js';
import {seasonPhase,msToNewYear,inCountdownWindow,formatClock} from './monochrome2-seasonal.js';

const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const TREE_SPOTS=Object.freeze([[-4.55,3.4,1],[4.35,-5.2,2]]);
const PRESENTS=Object.freeze([
 [[-.62,.5,.34,.3,0,.4],[-.12,.78,.28,.24,1,-.3],[.52,.55,.4,.34,2,.8],[-.82,-.12,.26,.22,4,.1]],
 [[-.62,.42,.36,.32,3,.2],[.02,.74,.3,.26,5,-.5],[.56,.46,.28,.24,0,.9]]
]);
/** Dot-matrix sign: the text is rasterised small, then drawn as glowing dots. */
function drawLed(g,w,h,text,color='#ff4a3a'){
 g.fillStyle='#120807';g.fillRect(0,0,w,h);
 const c=document.createElement('canvas');c.width=Math.max(8,Math.floor(w/6));c.height=Math.floor(h/6);
 const q=c.getContext('2d');q.fillStyle='#fff';const px=Math.max(6,Math.min(c.height-4,Math.floor(c.width*.94/(Math.max(1,text.length)*.6))));q.font='bold '+px+'px "Courier New",monospace';q.textAlign='center';q.textBaseline='middle';q.fillText(text,c.width/2,c.height/2+1);
 const d=q.getImageData(0,0,c.width,c.height).data;g.shadowColor=color;g.shadowBlur=8;
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const a=d[(y*c.width+x)*4+3]/255;g.fillStyle=a>.4?color:'#2a1210';g.globalAlpha=a>.4?1:.55;g.beginPath();g.arc(x*6+3,y*6+3,2.1,0,7);g.fill();}
 g.globalAlpha=1;g.shadowBlur=0;
}

export function createLobbyFestive({group,H,HX,HZ,colliders,lights=[],reduced=()=>false}){
 const rootGroup=new THREE.Group();group.add(rootGroup);
 const audio=createFestiveAudio(),confettiTrack=createTracker(),confetti=createConfetti(confettiTrack);group.add(confetti.points);
 const ray=new THREE.Raycaster();ray.far=3.4;
 const lampBase=lights.map(l=>l.color.clone());
 const track=createTracker();
 let phase=null,built=null,clock=0,phaseTimer=0,signKey='',monitor=null,monitorKit=null;

 // The LED sign on the north wall is shared by both phases.
 const signCanvas=document.createElement('canvas');signCanvas.width=960;signCanvas.height=120;
 const signTex=track(new THREE.CanvasTexture(signCanvas));signTex.colorSpace=THREE.SRGBColorSpace;
 const sign=new THREE.Mesh(track(new THREE.PlaneGeometry(2.2,.275)),track(new THREE.MeshBasicMaterial({map:signTex,toneMapped:false})));
 sign.position.set(3.1,1.95,-HZ+.04);rootGroup.add(sign);
 const signFrame=new THREE.Mesh(track(new THREE.BoxGeometry(2.3,.35,.03)),track(new THREE.MeshStandardMaterial({color:0x1b1b17,roughness:.6})));signFrame.position.set(3.1,1.95,-HZ+.016);rootGroup.add(signFrame);
 function updateSign(){
  let text,color;
  if(phase==='newyear'){text='HAPPY NEW YEAR 2027';color='#ffd36b';}
  else if(inCountdownWindow()){text='NEW YEAR IN '+formatClock(msToNewYear());color='#7dffa0';}
  else{const alt=Math.floor(clock/5)%2;text=alt?'HAPPY HOLIDAYS':'MERRY CHRISTMAS';color=alt?'#7dffa0':'#ff4a3a';}
  if(text===signKey)return;signKey=text;drawLed(signCanvas.getContext('2d'),960,120,text,color);signTex.needsUpdate=true;
 }

 function buildScene(kind){
  const t=createTracker(),holder=new THREE.Group(),targets=[],solids=[],updaters=[],extra=[];rootGroup.add(holder);
  const act=(obj,label,run)=>obj.traverse(o=>{if(o.isMesh){o.userData.act={label,run};targets.push(o);}});
  const solid=(x,z,hx,hz)=>{const c={x,z,halfX:hx,halfZ:hz};colliders.push(c);solids.push(c);};
  const invisible=t(new THREE.MeshBasicMaterial({visible:false}));
  const mat=(hex,o={})=>t(new THREE.MeshStandardMaterial({color:hex,roughness:.8,...o}));
  const box=(w,h,d,m,x,y,z,parent=holder)=>{const mesh=new THREE.Mesh(t(new THREE.BoxGeometry(w,h,d)),m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;};
  const wallRuns=[];
  const swags=(ax,ay,az,bx,by,bz,count,sag=.16)=>{for(let i=0;i<count;i++){const u0=i/count,u1=(i+1)/count;wallRuns.push({a:V(ax+(bx-ax)*u0,ay,az+(bz-az)*u0),b:V(ax+(bx-ax)*u1,by,az+(bz-az)*u1),sag});}};
  const yTop=H-.3;
  swags(-HX+.06,yTop,-HZ+.3,-HX+.06,yTop,HZ-.3,5);swags(HX-.06,yTop,-HZ+.3,HX-.06,yTop,HZ-.3,5);
  if(kind==='christmas')swags(-HX+.3,yTop,HZ-.06,HX-.3,yTop,HZ-.06,4);swags(-HX+.3,yTop,-HZ+.06,-.55,yTop,-HZ+.06,2);swags(.55,yTop,-HZ+.06,HX-.3,yTop,-HZ+.06,2);
  const wall=createLightStrings(t,wallRuns,{spacing:.24,seed:11});holder.add(wall.group);
  const toss=(x,y,z,o)=>confetti.burst(x,y,z,o);

  if(kind==='christmas'){
   const trees=[],pointLights=[];
   TREE_SPOTS.forEach(([x,z,seed],i)=>{
    const tree=createTree(t,{height:2.5,radius:.9,seed});tree.group.position.set(x,0,z);holder.add(tree.group);trees.push(tree);solid(x,z,.75,.75);
    const proxy=new THREE.Mesh(t(new THREE.CylinderGeometry(.5,.5,2.4,8)),invisible);proxy.position.set(x,1.2,z);holder.add(proxy);
    act(proxy,'Click to change the tree lights',()=>{tree.nextMode();audio.chime();});
    for(const h of tree.hero)act(h.ball,'Click to swing the bauble',()=>{tree.swing(h.pivot);audio.tinkle();});
    const light=new THREE.PointLight(0xffb870,1.5,5.5,2);light.position.set(x,1.3,z);group.add(light);pointLights.push(light);extra.push(light);
    PRESENTS[i].forEach(([dx,dz,w,h,style,ry])=>{
     const p=createPresent(t,{w,h,d:w*.9,style});p.group.position.set(x+dx,0,z+dz);p.group.rotation.y=ry;holder.add(p.group);
     act(p.group,'Click to open the present',()=>{if(p.open())audio.jingle();});
     updaters.push(dt=>{p.update(dt);if(p.state.burst){p.state.burst=false;toss(x+dx,h+.1,z+dz,{n:70,speed:1.8,up:2.6});audio.chime();}});
    });
   });
   // Wreaths: one instanced mesh.
   const wg=t(wreathGeometry()),wm=mat(0xffffff,{vertexColors:true,roughness:.85}),spots=[[-HX+.03,1.95,-1.4,Math.PI/2],[HX-.03,1.95,.15,-Math.PI/2],[-3.6,1.9,HZ-.03,Math.PI],[3.7,1.9,HZ-.03,Math.PI],[-3.2,1.9,-HZ+.03,0]];
   const wreaths=new THREE.InstancedMesh(wg,wm,spots.length),m4=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(1.15,1.15,1.15);
   spots.forEach(([x,y,z,ry],i)=>{q.setFromEuler(new THREE.Euler(0,ry,0));wreaths.setMatrixAt(i,m4.compose(V(x,y,z),q,s));});wreaths.frustumCulled=false;holder.add(wreaths);
   // Stockings on a short rope along the east wall.
   const rope=swagPoints(V(HX-.07,2.35,-1.5),V(HX-.07,2.35,1.0),.12,12);
   const ropeGeo=t(new THREE.BufferGeometry().setFromPoints(rope));holder.add(new THREE.Line(ropeGeo,t(new THREE.LineBasicMaterial({color:0x6b4a2a}))));
   const red=mat(COLORS.red),white=mat(0xf2eadb);
   [.1,.28,.5,.72,.9].forEach((u,i)=>{
    const y=2.35-.12*4*u*(1-u),z=-1.5+2.5*u,g=new THREE.Group();g.position.set(HX-.09,y,z);
    const leg=box(.06,.26,.1,i%2?mat(COLORS.green):red,0,-.15,0,g),foot=box(.06,.08,.15,i%2?mat(COLORS.green):red,0,-.3,.03,g);void leg;void foot;
    box(.075,.05,.115,white,0,-.03,0,g);holder.add(g);
   });
   // Paper snowflakes on threads.
   const flakeMat=t(new THREE.MeshBasicMaterial({map:snowflakeTexture(t),transparent:true,side:THREE.DoubleSide,depthWrite:false,opacity:.9})),flakeGeo=t(new THREE.PlaneGeometry(.34,.34)),r=rng(5),flakes=[],threads=[];
   for(let i=0;i<12;i++){const x=(r()*2-1)*(HX-.8),z=(r()*2-1)*(HZ-.8),len=.25+r()*.45,f=new THREE.Mesh(flakeGeo,flakeMat);f.position.set(x,H-len,z);f.rotation.x=r()*.4-.2;f.userData.spin=.2+r()*.4;flakes.push(f);holder.add(f);threads.push(x,H,z,x,H-len,z);}
   const tg=t(new THREE.BufferGeometry());tg.setAttribute('position',new THREE.Float32BufferAttribute(threads,3));holder.add(new THREE.LineSegments(tg,t(new THREE.LineBasicMaterial({color:0xcfd3c0,transparent:true,opacity:.5}))));
   updaters.push((dt,time)=>{for(const f of flakes){f.rotation.y+=dt*f.userData.spin;f.position.y+=Math.sin(time*.8+f.position.x)*.0004;}});
   // Mistletoe over the way through the wall.
   const mist=new THREE.Group();mist.position.set(0,H-.4,-5.3);holder.add(mist);
   for(let i=0;i<5;i++){const leaf=new THREE.Mesh(t(new THREE.SphereGeometry(.07,6,5)),mat(0x2f7a3a));leaf.scale.set(1,.45,.6);leaf.position.set(Math.cos(i*1.3)*.1,Math.sin(i*2.1)*.04,Math.sin(i*1.3)*.1);leaf.rotation.y=i;mist.add(leaf);}
   for(let i=0;i<3;i++){const berry=new THREE.Mesh(t(new THREE.SphereGeometry(.022,6,5)),mat(0xf2f2e6));berry.position.set((i-1)*.05,-.04,.03);mist.add(berry);}
   box(.012,.4,.012,mat(0x6b4a2a),0,.2,0,mist);const bow=box(.07,.035,.02,red,0,-.01,.07,mist);void bow;
   // The table by the sofa: music box and snow globe.
   const woodDark=mat(0x5a2a1e),brass=mat(COLORS.gold,{metalness:.8,roughness:.3});
   const mb=new THREE.Group();mb.position.set(4,.4,-3.02);holder.add(mb);
   box(.2,.09,.14,woodDark,0,.045,0,mb);const lidMb=box(.2,.012,.14,woodDark,0,0,0,mb);lidMb.position.set(0,.092,-.07);lidMb.geometry.translate(0,0,.07);
   box(.12,.015,.05,brass,.0,.098,.01,mb);
   const dancer=new THREE.Group();dancer.position.set(-.04,.1,0);mb.add(dancer);
   const dress=new THREE.Mesh(t(new THREE.ConeGeometry(.032,.06,10)),mat(0xe864a4));dress.position.y=.03;const head=new THREE.Mesh(t(new THREE.SphereGeometry(.013,8,6)),mat(0xf3d9c0));head.position.y=.073;dancer.add(dress,head);
   const song={index:-1,note:0,next:0};
   act(mb,()=>song.index<0?'Click to wind the music box':'Playing: '+CAROLS[song.index].name+'. Click for the next',()=>{
    if(!audio.ensure())return;
    song.index=song.index+1>=CAROLS.length?-1:song.index+1;song.note=0;song.next=audio.ctx.currentTime+.08;
    if(song.index<0)return;audio.tinkle();
   });
   updaters.push(dt=>{
    const playing=song.index>=0&&audio.ctx;
    dancer.rotation.y+=dt*(playing?2.4:0);lidMb.rotation.x=THREE.MathUtils.lerp(lidMb.rotation.x,playing?-1.2:0,Math.min(1,dt*8));
    if(!playing)return;
    const now=audio.ctx.currentTime,c=CAROLS[song.index];if(song.next<now-.5)song.next=now;
    while(song.index>=0&&song.next<now+.35){const [n,b]=c.notes[song.note];audio.pluck(noteFreq(n),song.next,{len:Math.max(.6,b*c.unit*1.6),gain:.9,type:'sine',partial:4});song.next+=b*c.unit;if(++song.note>=c.notes.length){song.index=-1;break;}}
   });
   const globe=new THREE.Group();globe.position.set(4,.4,-2.55);holder.add(globe);
   box(.12,.04,.12,woodDark,0,.02,0,globe);
   const glass=new THREE.Mesh(t(new THREE.SphereGeometry(.085,16,12)),t(new THREE.MeshStandardMaterial({color:0xcfe8ff,transparent:true,opacity:.2,roughness:.05,depthWrite:false})));glass.position.y=.125;globe.add(glass);
   const inTree=new THREE.Mesh(t(new THREE.ConeGeometry(.026,.07,8)),mat(0x1f6b3a));inTree.position.y=.078;globe.add(inTree);
   const N=70,fp=new Float32Array(N*3),fv=new Float32Array(N*3),fg=t(new THREE.BufferGeometry()),rr=rng(3);
   for(let i=0;i<N;i++){fp.set([(rr()-.5)*.1,.05+rr()*.01,(rr()-.5)*.1],i*3);}
   fg.setAttribute('position',new THREE.BufferAttribute(fp,3).setUsage(THREE.DynamicDrawUsage));
   const flakesPts=new THREE.Points(fg,t(new THREE.PointsMaterial({color:0xffffff,size:.007,transparent:true,depthWrite:false})));flakesPts.position.y=0;flakesPts.frustumCulled=false;globe.add(flakesPts);
   let shake=0;
   act(globe,'Click to shake the snow globe',()=>{shake=3.2;audio.tinkle();for(let i=0;i<N;i++)fv.set([(Math.random()-.5)*.35,Math.random()*.3,(Math.random()-.5)*.35],i*3);});
   updaters.push((dt,time)=>{
    shake=Math.max(0,shake-dt);
    for(let i=0;i<N;i++){const k=i*3;
     if(shake>0){fv[k]+=(Math.random()-.5)*.8*dt;fv[k+2]+=(Math.random()-.5)*.8*dt;fv[k+1]+=(Math.random()-.5)*.6*dt;}
     fv[k+1]-=.05*dt;fv[k]*=1-1.6*dt;fv[k+2]*=1-1.6*dt;fv[k+1]*=1-1.1*dt;
     fp[k]+=fv[k]*dt;fp[k+1]+=fv[k+1]*dt;fp[k+2]+=fv[k+2]*dt;
     const cx=fp[k],cy=fp[k+1]-.125+.0,cz=fp[k+2],d=Math.hypot(cx,cy,cz);
     if(d>.075){const s=.075/d;fp[k]*=s;fp[k+1]=(cy*s)+.125;fp[k+2]*=s;}
     if(fp[k+1]<.055){fp[k+1]=.055;fv[k+1]=0;}
    }
    fg.attributes.position.needsUpdate=true;void time;
   });
   updaters.push((dt,time)=>{
    const mode=trees[0].mode;
    trees.forEach((tree,i)=>{tree.update(time+i*1.3,dt,1);const l=pointLights[i];l.intensity=1.2+.5*Math.sin(time*2.3+i)+(tree.mode==='chase'?.6*(Math.floor(time*3)%2):0);l.color.setHex({warm:0xffb870,multi:0xffd6a8,chase:0xffc0a0,cold:0xa9d0ff}[tree.mode]);});
    wall.update(time,mode,.85);
   });
   lights.forEach((l,i)=>l.color.copy(lampBase[i]).lerp(new THREE.Color(0xffc690),.4));
  }else{
   // New Year: gold lights, streamers, balloons, confetti and a banner.
   const banner=new THREE.Mesh(t(new THREE.PlaneGeometry(3.4,.5)),t(new THREE.MeshBasicMaterial({transparent:true,toneMapped:false,map:canvasTexture(t,1024,150,(g,w,h)=>{
    g.clearRect(0,0,w,h);const grad=g.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#16204f');grad.addColorStop(1,'#0a1030');g.fillStyle=grad;g.fillRect(0,0,w,h);
    g.strokeStyle='#e6b84a';g.lineWidth=6;g.strokeRect(6,6,w-12,h-12);g.fillStyle='#ffd36b';g.shadowColor='#ffb521';g.shadowBlur=14;g.textAlign='center';g.textBaseline='middle';g.font='bold 88px Georgia,serif';g.fillText('HAPPY NEW YEAR',w/2,h/2-6);
    g.font='24px Georgia,serif';g.fillStyle='#d5dbe6';g.fillText('✦  2027  ✦',w/2,h-26);})})));
   banner.position.set(0,2.5,HZ-.015);banner.rotation.y=Math.PI;holder.add(banner);
   const r=rng(17),palette=[COLORS.red,COLORS.gold,COLORS.blue,COLORS.pink,COLORS.silver,0x62e08a];
   const ribbons=[];
   for(let i=0;i<8;i++){const a=V((r()*2-1)*(HX-1),H-.04,(r()*2-1)*(HZ-1)),b=V((r()*2-1)*(HX-1),H-.04,(r()*2-1)*(HZ-1));const pts=swagPoints(a,b,.35+r()*.25,18);ribbons.push(new THREE.Mesh(t(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,.006,3)),mat(palette[i%palette.length],{emissive:palette[i%palette.length],emissiveIntensity:.15})));}
   ribbons.forEach(m=>holder.add(m));
   // Balloons in the corners where the trees stood; click to pop.
   const balloons=[];
   TREE_SPOTS.forEach(([x,z])=>{
    const weight=new THREE.Mesh(t(new THREE.CylinderGeometry(.04,.05,.05,8)),mat(0x333333));weight.position.set(x,.025,z);holder.add(weight);
    for(let i=0;i<7;i++){
     const a=i/7*Math.PI*2,rad=.12+r()*.22,c=palette[i%palette.length],b=new THREE.Mesh(t(new THREE.SphereGeometry(.17,14,10)),mat(c,{roughness:.22,metalness:.05}));
     b.scale.set(1,1.22,1);const home=V(x+Math.cos(a)*rad,1.75+r()*.7,z+Math.sin(a)*rad);b.position.copy(home);b.userData.home=home;b.userData.phase=r()*6;holder.add(b);
     const sg=t(new THREE.BufferGeometry()),sl=new THREE.Line(sg,t(new THREE.LineBasicMaterial({color:0xdddddd,transparent:true,opacity:.6})));holder.add(sl);
     const item={b,sl,sg,anchor:V(x,.05,z),popped:0};balloons.push(item);
     act(b,'Click to pop the balloon',()=>{if(item.popped>0)return;item.popped=9;b.visible=false;sl.visible=false;toss(b.position.x,b.position.y,b.position.z,{n:80,speed:2,up:1.4});audio.pop();});
    }
   });
   updaters.push((dt,time)=>{
    for(const it of balloons){
     if(it.popped>0){it.popped-=dt;if(it.popped<=0){it.b.visible=true;it.sl.visible=true;}continue;}
     const h=it.b.userData.home,ph=it.b.userData.phase;it.b.position.set(h.x+Math.sin(time*.6+ph)*.04,h.y+Math.sin(time*.9+ph)*.04,h.z+Math.cos(time*.5+ph)*.04);
     it.sg.setFromPoints([it.anchor,V(it.b.position.x,it.b.position.y-.2,it.b.position.z)]);
    }
    wall.update(time,'gold',.9);
   });
   // Floor confetti, party hats and a horn on the table.
   const bits=new THREE.InstancedMesh(t(new THREE.PlaneGeometry(.045,.028)),t(new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false})),220),m4=new THREE.Matrix4(),q=new THREE.Quaternion();
   for(let i=0;i<220;i++){q.setFromEuler(new THREE.Euler(-Math.PI/2,0,r()*6.28));bits.setMatrixAt(i,m4.compose(V((r()*2-1)*(HX-.4),.007,(r()*2-1)*(HZ-.4)),q,V(1,1,1)));bits.setColorAt(i,new THREE.Color(palette[i%palette.length]));}
   bits.instanceMatrix.needsUpdate=true;bits.instanceColor.needsUpdate=true;bits.frustumCulled=false;holder.add(bits);
   const hatGeo=t(new THREE.ConeGeometry(.045,.13,10));
   [[3.82,-3.0,0],[3.85,-2.7,1],[4.15,-3.1,2]].forEach(([x,z,i])=>{const h=new THREE.Mesh(hatGeo,mat(palette[i*2%palette.length]));h.position.set(x,.465,z);h.rotation.z=(i-1)*.25;holder.add(h);});
   const hornPivot=new THREE.Group();hornPivot.position.set(4.12,.42,-2.45);hornPivot.rotation.y=.6;holder.add(hornPivot);
   const horn=new THREE.Mesh(t(new THREE.ConeGeometry(.03,.2,8)),mat(COLORS.pink));horn.rotation.z=-Math.PI/2;horn.position.x=.1;hornPivot.add(horn);
   act(horn,'Click to blow the party horn',()=>{audio.horn();toss(4.1,.55,-2.45,{n:90,speed:2.2,up:2});});
  }
  return {holder,targets,updaters,solids,extra,track:t,
   dispose(){rootGroup.remove(holder);t.dispose();for(const c of solids){const i=colliders.indexOf(c);if(i>=0)colliders.splice(i,1);}for(const l of extra){group.remove(l);l.dispose?.();}lights.forEach((l,i)=>l.color.copy(lampBase[i]));}};
 }

 /** The security monitor gets a Santa hat and holly, then a party hat after midnight. */
 function dressMonitor(){
  monitorKit?.dispose();monitorKit=null;if(!monitor)return;
  const t=createTracker(),kit=new THREE.Group(),mat=(hex,o={})=>t(new THREE.MeshStandardMaterial({color:hex,roughness:.8,...o}));
  if(phase==='christmas'){
   const hat=new THREE.Mesh(t(new THREE.ConeGeometry(.15,.32,12)),mat(COLORS.red));hat.position.set(.1,1.8,.05);hat.rotation.z=.28;kit.add(hat);
   const brim=new THREE.Mesh(t(new THREE.TorusGeometry(.15,.035,6,16)),mat(0xf2eadb));brim.rotation.x=Math.PI/2;brim.position.set(.1,1.655,.05);kit.add(brim);
   const pom=new THREE.Mesh(t(new THREE.SphereGeometry(.04,8,6)),mat(0xf2eadb));pom.position.set(.2,1.93,.05);kit.add(pom);
   for(let i=0;i<3;i++){const leaf=new THREE.Mesh(t(new THREE.SphereGeometry(.05,6,5)),mat(0x1f6b3a));leaf.scale.set(1,.3,.55);leaf.position.set(.36,.915,.46+i*.04);leaf.rotation.y=i*.8;kit.add(leaf);}
   for(let i=0;i<3;i++){const b=new THREE.Mesh(t(new THREE.SphereGeometry(.014,6,5)),mat(0xd0202a));b.position.set(.34+i*.02,.935,.44+i*.03);kit.add(b);}
  }else{
   const hat=new THREE.Mesh(t(new THREE.ConeGeometry(.11,.3,12)),mat(COLORS.gold,{emissive:0x6b4a10,emissiveIntensity:.4}));hat.position.set(.1,1.8,.05);hat.rotation.z=-.2;kit.add(hat);
   const pom=new THREE.Mesh(t(new THREE.SphereGeometry(.035,8,6)),mat(COLORS.pink));pom.position.set(.07,1.96,.05);kit.add(pom);
  }
  monitor.add(kit);monitorKit={dispose(){monitor?.remove(kit);t.dispose();}};
 }

 function setPhase(next){
  if(next===phase)return;built?.dispose();phase=next;built=buildScene(next);signKey='';updateSign();dressMonitor();
 }
 setPhase(seasonPhase());

 const ndcOf=ndc=>ndc??{x:0,y:0};
 function pick(camera,ndc){
  if(!built)return null;camera.updateMatrixWorld(true);ray.setFromCamera(ndcOf(ndc),camera);
  const hit=ray.intersectObjects(built.targets,false)[0];return hit?.object.userData.act??null;
 }
 return {
  update(dt,time,player,camera){
   clock+=dt;phaseTimer+=dt;
   if(phaseTimer>.5){phaseTimer=0;setPhase(seasonPhase());}
   updateSign();confetti.update(dt);
   for(const u of built.updaters)u(dt,clock,player,camera);
  },
  /** Label of whatever the crosshair (or pointer) is on, or ''. */
  hover(camera,ndc){const a=pick(camera,ndc);return a?(typeof a.label==='function'?a.label():a.label):'';},
  click(camera,ndc){const a=pick(camera,ndc);if(!a)return false;a.run();return true;},
  dress(group){monitor=group;dressMonitor();},
  dispose(){built?.dispose();monitorKit?.dispose();track.dispose();confettiTrack.dispose();group.remove(confetti.points);group.remove(rootGroup);audio.close();}
 };
}
