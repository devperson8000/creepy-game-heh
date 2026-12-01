// Page glue: loads both hazmat suits + the Level Zero map, then renders deterministic frames on demand.
import {mat4,smooth,clamp} from './math.js';
import {parseGLB,buildModel} from './glb.js';
import {GaitRig,M1_CFG,M2_CFG} from './gait.js';
import {Renderer} from './renderer.js';
import {buildLevelZero,hex} from './level-zero.js';
import * as TL from './timeline.js';
const q=new URLSearchParams(location.search),W=+q.get('w')||1920,H=+q.get('h')||1080;
const canvas=document.getElementById('c');canvas.width=W;canvas.height=H;
const fetchModel=async u=>buildModel(parseGLB(await (await fetch(u)).arrayBuffer()));
const NL=6,HEIGHT=2.8;
async function init(){
  const r=new Renderer(canvas,W,H),gl=r.gl;
  const [m1,m2]=await Promise.all([fetchModel('/public/models/hazmat-survivor.glb'),fetchModel('/public/models/backrooms/hazmat.glb')]);
  const rig1=new GaitRig(m1,M1_CFG),rig2=new GaitRig(m2,M2_CFG);
  const sk1=await r.skinnedModel(m1),sk2=await r.skinnedModel(m2);
  const lz=buildLevelZero({noclip:TL.WALL});
  const texMap={wallpaper:lz.tex.wallpaper,carpet:lz.tex.carpet,ceiling:lz.tex.ceiling,lightmap:lz.tex.lightmap,concrete:lz.tex.concrete};
  const statics=lz.groups.filter(g=>g.count).map(g=>({...g,mesh:r.staticMesh(g),glTex:g.tex?r.texFromCanvas(texMap[g.tex].image):null,repeat:g.repeat}));
  // crack glow quad on the Monochrome-1 face of the wall
  const gz=lz.glow,gx=gz.x,hw=gz.width/2,gq={p:[],n:[],uv:[]};
  const P=[[gx,0,gz.z-hw],[gx,0,gz.z+hw],[gx,gz.height,gz.z+hw],[gx,gz.height,gz.z-hw]],UV=[[0,0],[1,0],[1,1],[0,1]];
  for(const i of[0,1,2,0,2,3]){gq.p.push(...P[i]);gq.n.push(1,0,0);gq.uv.push(...UV[i]);}
  const glowMesh=r.staticMesh(gq);
  const panels=[...lz.panels].sort((a,b)=>Math.hypot(a.x-TL.WALL.x,a.z-TL.WALL.z)-Math.hypot(b.x-TL.WALL.x,b.z-TL.WALL.z)).slice(0,NL);
  const lights=new Float32Array(NL*4),lightColors=new Float32Array(NL*3),warm=hex(0xffedb5),cold=hex(0xc4d4c9);
  const landing=[[TL.WALL.x+1.5,2.35,TL.WALL.z,9],[TL.WALL.x+4.4,2.35,TL.WALL.z,8],[TL.WALL.x+.3,1.5,TL.WALL.zNear-1.6,7]];
  landing.forEach((l,i)=>{lights.set(l,i*4);lightColors.set(cold,i*3);});
  panels.slice(0,NL-landing.length).forEach((p,k)=>{const i=k+landing.length;lights.set([p.x,HEIGHT-.19,p.z,17*p.base],i*4);lightColors.set(warm,i*3);});
  const frames=Math.round(TL.DURATION*TL.FPS);
  // ---- per-frame state (poses) + smoothed ground contact so feet never float or sink
  const state=[];
  const stateAt=i=>{
    const t=i/TL.FPS,s=TL.distAt(t),v=TL.speedAt(t),look=TL.lookAt(t);
    const p1=rig1.pose(s,v,t,look),p2=rig2.pose(s,v,t,look);
    return {t,s,v,p1,p2,J1:Float32Array.from(rig1.joints(p1.pose)),J2:Float32Array.from(rig2.joints(p2.pose))};
  };
  const min1=[],min2=[];
  for(let i=0;i<frames;i++){const st=stateAt(i);min1.push(-rig1.skinBounds(st.J1).minY);min2.push(-rig2.skinBounds(st.J2).minY);}
  const smoothArr=(a,sig)=>{const R=Math.ceil(sig*3),k=[];let ks=0;for(let j=-R;j<=R;j++){const w=Math.exp(-j*j/(2*sig*sig));k.push(w);ks+=w;}
    return a.map((_,i)=>{let s=0;for(let j=-R;j<=R;j++)s+=a[clamp(i+j,0,a.length-1)]*k[j+R];return s/ks;});};
  const g1=smoothArr(min1,5),g2=smoothArr(min2,5);
  const Lcol=hex(0xffedb5),sky=hex(0xf0e5b3).map(v=>v*1.25/Math.PI*.30),ground=hex(0x6e5934).map(v=>v*1.25/Math.PI*.30);
  const fog=hex(0xa39b79);
  const shadowL=(()=>{const d=[-.2,1,-.3],l=Math.hypot(...d);return d.map(v=>v/l);})();
  const shadowVP=(()=>{const c=[TL.WALL.x,.9,TL.WALL.z],eye=c.map((v,i)=>v+shadowL[i]*10),V=mat4.lookAt(eye,c,[0,0,1]),Pm=mat4.ortho(-4.4,4.4,-4.4,4.4,.5,22);return mat4.multiply(Pm,V);})();
  async function render(i){
    i=clamp(i,0,frames-1);const st=stateAt(i),t=st.t,cam=TL.cameraAt(t);
    const proj=mat4.perspective(cam.fov,W/H,.05,120),view=mat4.lookAt(cam.pos,cam.target),VP=mat4.multiply(proj,view);
    const xr=TL.rootX(t),clip1=TL.WALL.x+TL.WALL.thick/2-.01,clip2=TL.WALL.x-TL.WALL.thick/2+.01;
    const approach=smooth((TL.X_START-xr)/3.0);
    const place=(y)=>mat4.fromYaw(-Math.PI/2,xr,y,TL.WALL.z);
    const chars=[
      {sk:sk1,joints:st.J1,place:place(g1[i]),clipX:clip1,clipSign:-1,visible:xr+.55>clip1,rough:.88,metal:0,normalK:.5,fill:[.035,.04,.055],tint:[1,1,1]},
      {sk:sk2,joints:st.J2,place:place(g2[i]),clipX:clip2,clipSign:1,visible:xr-.55<clip2,rough:1,metal:1,normalK:1,fill:[0,0,0],tint:[1,1,1]}];
    const s={slab:[TL.WALL.x,TL.WALL.thick/2,TL.WALL.zNear,TL.WALL.zFar],VP,cam:cam.pos,lights,lightColors,cool:[TL.WALL.x-.2,TL.WALL.xFar,TL.WALL.zNear-.3,TL.WALL.zFar+.3],coolSky:hex(0x9fb2a6).map(v=>v*.26),coolGround:hex(0x2b3430).map(v=>v*.22),crack:[TL.WALL.x+TL.WALL.thick/2+.55,1.35,TL.WALL.crackZ,0.30+0.55*approach],crackColor:[1,.80,.52],
      sky,ground,fogColor:fog,fogDensity:.014,shadowVP,shadowStrength:.5,
      post:{threshold:1.05,upK:1.0,exposure:1.0,bloom:.38,fade:TL.fadeAt(t),vignette:.35}};
    const glowAlpha=.22+.28*approach;
    r.render(s,chars,statics,{mesh:glowMesh,color:[1,.78,.46],alpha:glowAlpha});
    return t;
  }
  window.renderFrame=async i=>{await render(i);return true;};
  window.prof=async()=>{const t=()=>performance.now();let a=t();await render(100);const px=r.readFrame();const rd=t()-a;a=t();await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res();fr.readAsDataURL(new Blob([px]));});return {render_plus_readpixels:rd,b64:t()-a};};
  window.getFrameB64=()=>new Promise(res=>{const px=r.readFrame(),fr=new FileReader();fr.onload=()=>res(fr.result.slice(fr.result.indexOf(',')+1));fr.readAsDataURL(new Blob([px]));});
  window.FRAMES=frames;window.ready=true;
  window.info={fit1:rig1.fit,fit2:rig2.fit,crossing:[TL.T_CROSS_START,TL.T_CROSS_END]};
}
init().catch(e=>{window.initError=String(e&&e.stack||e);console.error(e);});
