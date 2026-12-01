// Builds the real Monochrome 2 Level Zero map (same walls, ceiling grid, light layout and textures as
// src/backrooms-world.js) as plain triangle groups, plus the authored no-clip wall.
import {createLevelZero,canWalkLevelZero} from '../../src/backrooms-layout.js';
import {makeLevelZeroTextures} from './level-zero-textures.js';
const FACES=[ // normal, u axis, v axis (u x v = normal => CCW from outside)
  {n:[1,0,0],u:[0,0,-1],v:[0,1,0]},{n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
  {n:[0,1,0],u:[1,0,0],v:[0,0,-1]},{n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
  {n:[0,0,1],u:[1,0,0],v:[0,1,0]},{n:[0,0,-1],u:[-1,0,0],v:[0,1,0]}];
class Group{
  constructor(name,props){this.name=name;Object.assign(this,props);this.p=[];this.n=[];this.uv=[];}
  box(w,h,d,x,y,z,uScale=null){
    const half=[w/2,h/2,d/2];
    FACES.forEach((f,fi)=>{
      const hn=Math.abs(f.n[0])*half[0]+Math.abs(f.n[1])*half[1]+Math.abs(f.n[2])*half[2];
      const hu=Math.abs(f.u[0])*half[0]+Math.abs(f.u[1])*half[1]+Math.abs(f.u[2])*half[2];
      const hv=Math.abs(f.v[0])*half[0]+Math.abs(f.v[1])*half[1]+Math.abs(f.v[2])*half[2];
      const c=[x+f.n[0]*hn,y+f.n[1]*hn,z+f.n[2]*hn];
      const corner=(su,sv)=>[c[0]+f.u[0]*hu*su+f.v[0]*hv*sv,c[1]+f.u[1]*hu*su+f.v[1]*hv*sv,c[2]+f.u[2]*hu*su+f.v[2]*hv*sv];
      const q=[corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)],su=uScale?(fi<2?uScale.x:uScale.z):1;
      const uvq=[[0,0],[su,0],[su,1],[0,1]];
      for(const i of [0,1,2,0,2,3]){this.p.push(...q[i]);this.n.push(...f.n);this.uv.push(uvq[i][0],uvq[i][1]);}
    });
  }
  quad(a,b,c,d,n,uvs){for(const [i,k]of[[a,0],[b,1],[c,2],[a,0],[c,2],[d,3]]){this.p.push(...i);this.n.push(...n);this.uv.push(...uvs[k]);}}
  get count(){return this.p.length/3;}
}
export function buildLevelZero({noclip}){
  const map=createLevelZero(),tex=makeLevelZeroTextures(),rand=tex.rand,H=map.height;
  const g={
    paper:new Group('paper',{tex:'wallpaper',base:[1,1,1]}),
    trim:new Group('trim',{base:hex(0x72623c)}),
    rail:new Group('rail',{base:hex(0xaaa58c)}),
    floor:new Group('floor',{tex:'carpet',base:[1,1,1],repeat:[36,36]}),
    ceil:new Group('ceil',{tex:'ceiling',base:[1,1,1],repeat:[60,60]}),
    housing:new Group('housing',{base:hex(0x827e66)}),
    lamp:new Group('lamp',{tex:'lightmap',base:hex(0xcdd6b6),emis:hex(0xe5edc5),emisK:1.9,emisTex:true}),
    lampDim:new Group('lampDim',{tex:'lightmap',base:hex(0xcdd6b6),emis:hex(0xe5edc5),emisK:.08,emisTex:true}),
    socket:new Group('socket',{base:hex(0xc2b78b)}),hole:new Group('hole',{base:hex(0x3d3724)}),
    wallC:new Group('wallC',{tex:'concrete',base:hex(0x535b55),repeat:[1.5,1]}),
    sideC:new Group('sideC',{tex:'concrete',base:hex(0x343c39),repeat:[4,1]}),
    floorC:new Group('floorC',{tex:'concrete',base:hex(0x4e514c),repeat:[3,3]}),
    ceilC:new Group('ceilC',{base:hex(0x252b28)}),
    crack:new Group('crack',{base:[.02,.015,.01],emis:[1,.851,.604],emisK:5.5,emisTex:false})
  };
  const inCorr=(x,z,pad=0)=>x>noclip.x-pad&&x<noclip.xFar+pad&&z>noclip.zNear-pad&&z<noclip.zFar+pad;
  // the one column that would stand inside the landing is left out
  const walls=map.walls.filter(w=>!(w.w<1.2&&w.d<1.2&&(inCorr(w.x,w.z,.7)||(w.x>23.5&&w.x<36&&w.z>-7&&w.z<.5))));
  for(const w of walls){
    const g0=g.paper;g0.box(w.w,H+.02,w.d,w.x,H/2-.01,w.z,{x:w.d/2.4,z:w.w/2.4});
    g.trim.box(w.w+.026,.15,w.d+.026,w.x,.065,w.z);g.rail.box(w.w+.018,.035,w.d+.018,w.x,H-.018,w.z);
  }
  g.floor.box(72,.1,72,6,-.055,-6);g.ceil.box(72,.08,72,6,H+.04,-6);
  for(let x=-30;x<=42;x+=1.2)g.rail.box(.018,.018,72,x,H-.016,-6);
  for(let z=-42;z<=30;z+=1.2)g.rail.box(72,.018,.018,6,H-.016,z);
  const panels=[];
  for(let x=-27;x<41;x+=4.8)for(let z=-39;z<29;z+=4.8){
    if(!canWalkLevelZero(map,x,z,.7)||rand()<.13)continue;
    const dark=(x<-17&&z<-6&&z>-17)||(z<-28&&x>18&&rand()<.6),base=dark?.13:.9+rand()*.16;
    const phase=rand()*10;
    // the half of the map on the Monochrome-1 side of the no-clip wall is unpowered
    if(inCorr(x,z,.7))continue; // the landing has its own ceiling
    const off=x>noclip.x+.2,b=off?.06:base,m=(dark||off)?g.lampDim:g.lamp;
    g.housing.box(1.13,.045,.61,x,H-.04,z);
    for(const o of[-.18,0,.18])m.box(1.05,.035,.06,x,H-.075,z+o);
    panels.push({x,z,base:b,phase});
  }
  g.lamp.box(1.1,.035,.6,-23,H-.07,-17);
  // --- the no-clip wall (as at the foot of the stairs in the Monochrome 2 intro, but wider for walking room)
  const zc=(noclip.zNear+noclip.zFar)/2,zs=noclip.zFar-noclip.zNear,xb=noclip.x+noclip.thick/2,len=noclip.xFar-xb;
  g.wallC.box(noclip.thick,H,zs,noclip.x,H/2,zc,{x:zs/3,z:1});
  g.sideC.box(len,H,.2,xb+len/2,H/2,noclip.zFar+.1,{x:len/3,z:len/3});
  g.sideC.box(.2,H,zs+.4,noclip.xFar+.1,H/2,zc,{x:zs/3,z:zs/3});
  g.floorC.box(len,.02,zs,xb+len/2,.011,zc,{x:1,z:1});
  g.ceilC.box(len,.04,zs,xb+len/2,H-.02,zc);

  for(const w of walls.filter(w=>w.w>7&&w.d<1))for(const side of[-1,1]){
    g.socket.box(.12,.18,.025,w.x+.7,.32,w.z+side*(w.d/2+.014));
    for(const dx of[-.025,.025])g.hole.box(.012,.039,.028,w.x+.7+dx,.33,w.z+side*(w.d/2+.027));
  }
  // --- the crack: a thin, slightly irregular warm seam on the Monochrome-1 face of the no-clip wall
  // the trailer's crack: a single straight, hairline seam of pale gold light, floor to ceiling
  const fx=noclip.x+noclip.thick/2+.0012,cz=noclip.crackZ,cw=.0026;
  g.crack.quad([fx,0,cz+cw],[fx,0,cz-cw],[fx,H,cz-cw],[fx,H,cz+cw],[1,0,0],[[0,0],[1,0],[1,1],[0,1]]);
  const glow={x:fx+.0005,z:cz,height:H,width:.50};
  {const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#f2f2f0';x.fillRect(0,0,256,256);let sd=704;
   const rnd=()=>{sd=(Math.imul(sd,1664525)+1013904223)>>>0;return sd/4294967296;};
   for(let i=0;i<9000;i++){const v=rnd()<.5?'rgba(20,28,24,.07)':'rgba(255,255,250,.08)';x.fillStyle=v;x.fillRect(rnd()*256,rnd()*256,1+rnd()*2,1+rnd()*2);}
   for(let i=0;i<14;i++){x.fillStyle='rgba(30,40,34,.035)';x.beginPath();x.ellipse(rnd()*256,rnd()*256,10+rnd()*30,6+rnd()*18,rnd()*3,0,7);x.fill();}
   tex.concrete={image:c};}
  return {map,tex,groups:Object.values(g),panels,glow,height:H,
    lampBase:panels};
}
const hex=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255].map(v=>Math.pow(v,2.2));
export {hex};
