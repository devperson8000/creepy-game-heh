// Distance-locked, stride-scaled walking for a skinned glTF rig.
//  * The clip phase is a function of DISTANCE travelled, so the planted foot never slides.
//  * Steps are shortened (two-bone leg IK on scaled foot targets) so a slow, curious walk
//    keeps a natural cadence instead of giant slow-motion strides.
//  * Idle <-> walk blends happen only at (near) zero speed, from/to the feet-together passing pose.
import {mat4,quat,clamp,lerp,smooth} from './math.js';
import {samplePose,blendPoses,worldMatrices,jointMatrices,nodeByName} from './glb.js';
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(a[0],a[1],a[2]);
const norm=a=>{const l=len(a)||1;return [a[0]/l,a[1]/l,a[2]/l];};
const pos=(W,i)=>[W[i][12],W[i][13],W[i][14]];
const conj=q=>[-q[0],-q[1],-q[2],q[3]];
function rotOf(M){ // unit quaternion of a column-major matrix with uniform scale
  const sx=Math.hypot(M[0],M[1],M[2])||1,sy=Math.hypot(M[4],M[5],M[6])||1,sz=Math.hypot(M[8],M[9],M[10])||1;
  const m00=M[0]/sx,m10=M[1]/sx,m20=M[2]/sx,m01=M[4]/sy,m11=M[5]/sy,m21=M[6]/sy,m02=M[8]/sz,m12=M[9]/sz,m22=M[10]/sz;
  const tr=m00+m11+m22;let x,y,z,w;
  if(tr>0){const s=Math.sqrt(tr+1)*2;w=s/4;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s;}
  else if(m00>m11&&m00>m22){const s=Math.sqrt(1+m00-m11-m22)*2;w=(m21-m12)/s;x=s/4;y=(m01+m10)/s;z=(m02+m20)/s;}
  else if(m11>m22){const s=Math.sqrt(1+m11-m00-m22)*2;w=(m02-m20)/s;x=(m01+m10)/s;y=s/4;z=(m12+m21)/s;}
  else{const s=Math.sqrt(1+m22-m00-m11)*2;w=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=s/4;}
  return quat.normalize([x,y,z,w]);
}
function fromTo(a,b){ // shortest rotation taking unit vector a to b
  const d=dot(a,b);
  if(d>.999999)return [0,0,0,1];
  if(d<-.999999){const ax=Math.abs(a[0])<.9?[1,0,0]:[0,1,0];const c=norm([a[1]*ax[2]-a[2]*ax[1],a[2]*ax[0]-a[0]*ax[2],a[0]*ax[1]-a[1]*ax[0]]);return [c[0],c[1],c[2],0];}
  const c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  return quat.normalize([c[0],c[1],c[2],1+d]);
}
const clonePose=p=>p.map(n=>({t:n.t.slice(),r:n.r.slice(),s:n.s.slice()}));
function meanQuat(list){let acc=[0,0,0,0];const ref=list[0];for(const q of list){const s=(q[0]*ref[0]+q[1]*ref[1]+q[2]*ref[2]+q[3]*ref[3])<0?-1:1;for(let k=0;k<4;k++)acc[k]+=q[k]*s;}return quat.normalize(acc);}

export class GaitRig{
  constructor(model,cfg){
    this.model=model;this.cfg=cfg;
    const m=model,idx=n=>nodeByName(m,n).i;
    this.walk=m.clips[cfg.walk];this.idle=m.clips[cfg.idle];this.D=this.walk.duration;
    this.hips=idx(cfg.hips);
    this.legs={L:{thigh:idx(cfg.legs.L.thigh),shin:idx(cfg.legs.L.shin),foot:idx(cfg.legs.L.foot)},R:{thigh:idx(cfg.legs.R.thigh),shin:idx(cfg.legs.R.shin),foot:idx(cfg.legs.R.foot)}};
    this.legSet=new Set([...Object.values(this.legs.L),...Object.values(this.legs.R)]);
    if(cfg.legs.L.toe)for(const s of['L','R']){const t=idx(cfg.legs[s].toe);this.legs[s].toe=t;}
    // --- fit scale (height) from the idle pose
    const idle0=samplePose(m,this.idle,0),W=worldMatrices(m,idle0),J=jointMatrices(m,W);
    const b=this.skinBounds(J);this.fit=cfg.height/(b.maxY-b.minY);
    this.rootScale=mat4.compose([0,0,0],[0,0,0,1],[this.fit,this.fit,this.fit]);
    // --- sample the walk clip
    const N=240;this.N=N;this.samples=[];
    for(let i=0;i<=N;i++){const tau=this.D*i/N,pose=samplePose(m,this.walk,tau),Wk=worldMatrices(m,pose,this.rootScale);
      this.samples.push({tau,pose,L:pos(Wk,this.legs.L.foot),R:pos(Wk,this.legs.R.foot),hips:pos(Wk,this.hips)});}
    const cyc=this.samples.slice(0,N);
    this.cz=cyc.reduce((a,s)=>a+s.L[2],0)/N;
    this.minY={L:Math.min(...cyc.map(s=>s.L[1])),R:Math.min(...cyc.map(s=>s.R[1]))};
    // foot velocity along the walk direction -> 'planted' weight (feet are only flattened while planted)
    this.vz={};this.vst={};
    for(const side of['L','R']){const arr=[];for(let i=0;i<N;i++){const a=this.samples[(i+N-1)%N][side][2],b=this.samples[(i+1)%N][side][2];arr.push((b-a)/(2*this.D/N));}
      this.vz[side]=arr;const low=arr.filter((v,i)=>this.samples[i][side][1]<this.minY[side]+.02).map(v=>-v).sort((x,y)=>x-y);this.vst[side]=low[Math.floor(low.length/2)]||1;}
    // mean rotations of animated, non-leg nodes (amplitude scaling reference)
    this.mean={};const animated=new Set(this.walk.channels.map(c=>c.node));
    for(const n of animated){if(this.legSet.has(n))continue;
      this.mean[n]={r:meanQuat(cyc.map(s=>s.pose[n].r)),t:[0,1,2].map(k=>cyc.reduce((a,s)=>a+s.pose[n].t[k],0)/N)};}
    // --- mid-stance of the left foot: z crosses the foot-centre while moving backwards (= passing pose)
    let tau0=null;
    for(let i=0;i<N;i++){const a=this.samples[i].L[2]-this.cz,c=this.samples[i+1].L[2]-this.cz;
      if(a>0&&c<=0){tau0=this.samples[i].tau+this.D/N*(a/(a-c));break;}}
    this.tau0=tau0;
    {const wa=worldMatrices(m,samplePose(m,this.walk,tau0),this.rootScale),wb=worldMatrices(m,samplePose(m,this.walk,tau0+this.D/2),this.rootScale);
     this.flatRot={L:rotOf(wa[this.legs.L.foot]),R:rotOf(wb[this.legs.R.foot])};
     if(cfg.flatIdle){const wi=worldMatrices(m,samplePose(m,this.idle,0),this.rootScale);this.flatRot={L:rotOf(wi[this.legs.L.foot]),R:rotOf(wi[this.legs.R.foot])};}}
    this.idle0=samplePose(m,this.idle,0);
    this.torsoNodes=cfg.torsoRe?m.nodes.filter(n=>cfg.torsoRe.test(n.name)&&this.mean[n.i]).map(n=>n.i):[];
    this.armNodes=cfg.armRe?m.nodes.filter(n=>cfg.armRe.test(n.name)&&this.mean[n.i]).map(n=>n.i):[];
    // --- distance table over one gait cycle starting a quarter-cycle before mid-stance
    const M=720,start=tau0-this.D/4,rows=[];
    const footZ=(side,tau)=>{const p=samplePose(m,this.walk,tau),Wk=worldMatrices(m,p,this.rootScale);return pos(Wk,this.legs[side].foot)[2];};
    let prev=null,sacc=0;const unitInc=[];
    for(let j=0;j<=M;j++){const tau=start+this.D*j/M,side=(j<M/2)?'L':'R';
      const z=footZ(side,tau);
      if(prev&&prev.side===side)unitInc.push(Math.max(1e-4,prev.z-z));
      else if(prev)unitInc.push(Math.max(1e-4,prev.zNext-footZ(side,prev.tau)));
      rows.push({tau});prev={side,z,tau,zNext:footZ(side,tau)};}
    // unit-k cumulative distance
    const cum=[0];for(let j=0;j<M;j++)cum.push(cum[j]+(unitInc[j]??unitInc[unitInc.length-1]));
    this.S1=cum[M];this.k=2*cfg.step/this.S1;this.table=rows.map((r,j)=>({tau:r.tau,s:cum[j]*this.k}));
    this.S=this.table[M].s;
    // distance (within the cycle) at which the passing pose occurs
    this.sPass=this.D/4/this.D*0; // placeholder, set below
    const j0=Math.round(M/4);this.sPass=this.table[j0].s;
    // --- ground offsets (lowest vertex on the floor)
    this.groundIdle=-this.skinBounds(this.jointsFor(idle0)).minY;
    const mins=[];for(let i=0;i<12;i++){const tau=this.tau0+this.D*i/12;
      const p=this.gaitPose(tau);mins.push(this.skinBounds(this.jointsFor(p)).minY);}
    mins.sort((a,b)=>a-b);this.groundGait=-mins[Math.floor(mins.length/2)];
    this.tmpJ=new Float32Array(m.skin.joints.length*16);
    this.fingerInfo={};this.fingerNodes=[];
    if(cfg.fingers){const amt={Thumb:[8,14,10],Index:[12,20,14],Middle:[16,24,16],Ring:[20,28,18],Pinky:[24,32,20]};
      for(const n of m.nodes){const mm=/Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/.exec(n.name);if(mm){this.fingerInfo[n.i]=amt[mm[1]][+mm[2]-1]*cfg.fingers.k;this.fingerNodes.push(n.i);}}}
  }
  jointsFor(pose){return jointMatrices(this.model,worldMatrices(this.model,pose,this.rootScale));}
  skinBounds(J){
    const P=this.model.mesh.positions,Jn=this.model.mesh.joints,Wt=this.model.mesh.weights;let minY=1e9,maxY=-1e9;
    for(let v=0;v<P.length/3;v++){let y=0;const px=P[v*3],py=P[v*3+1],pz=P[v*3+2];
      for(let k=0;k<4;k++){const w=Wt[v*4+k];if(!w)continue;const j=Jn[v*4+k]*16;y+=w*(J[j+1]*px+J[j+5]*py+J[j+9]*pz+J[j+13]);}
      if(y<minY)minY=y;if(y>maxY)maxY=y;}
    return {minY,maxY};
  }
  /** clip time for a travelled distance (phase 0 == left-foot mid-stance, the feet-together passing pose) */
  tauAt(dist){
    const u=((dist+this.sPass)%this.S+this.S)%this.S,T=this.table;let lo=0,hi=T.length-1;
    while(hi-lo>1){const mid=(lo+hi)>>1;if(T[mid].s<=u)lo=mid;else hi=mid;}
    const f=T[hi].s>T[lo].s?(u-T[lo].s)/(T[hi].s-T[lo].s):0;
    return T[lo].tau+(T[hi].tau-T[lo].tau)*f;
  }
  stanceW(side,tau){const N=this.N,f=((tau/this.D)%1+1)%1*N,i=Math.floor(f)%N,j=(i+1)%N,u=f-Math.floor(f);
    const v=-(this.vz[side][i]*(1-u)+this.vz[side][j]*u)/this.vst[side];return smooth(clamp((v-.35)/.4,0,1));}
  gaitPose(tauIn){
    const m=this.model,cfg=this.cfg,tau=((tauIn%this.D)+this.D)%this.D;
    const base=samplePose(m,this.walk,tau),W0=worldMatrices(m,base,this.rootScale),pose=clonePose(base);
    for(const n in this.mean){const i=+n;if(i===this.hips){
        const mt=this.mean[n].t;pose[i].t=[mt[0]+(base[i].t[0]-mt[0])*cfg.bob,mt[1]+(base[i].t[1]-mt[1])*cfg.bob,mt[2]+(base[i].t[2]-mt[2])*cfg.bob];}
      pose[i].r=quat.slerp(this.mean[n].r,base[i].r,cfg.amp);}
    // relax the arms toward the natural hanging pose (the clip carries them forward like a jog)
    const swing=(nodes,k)=>{for(const n of nodes){const d=quat.mul(conj(this.mean[n].r),pose[n].r);pose[n].r=quat.mul(this.idle0[n].r,quat.slerp([0,0,0,1],d,k));}};
    if(cfg.swing){if(cfg.armRe)swing(this.armNodes,cfg.armSwing);if(cfg.torsoRe)swing(this.torsoNodes,cfg.torsoSwing);}
    else{
      if(cfg.armRe){for(const n of this.armNodes){pose[n].r=quat.slerp(this.idle0[n].r,pose[n].r,cfg.armWalk);}}
      if(cfg.torsoRe){for(const n of this.torsoNodes){pose[n].r=quat.slerp(this.idle0[n].r,pose[n].r,cfg.torsoWalk);}}
    }
    if(cfg.hipLift){const par=m.nodes[this.hips].parent,Wp=par>=0?worldMatrices(m,pose,this.rootScale)[par]:this.rootScale,sc=Math.hypot(Wp[4],Wp[5],Wp[6])||1;pose[this.hips].t[1]+=cfg.hipLift/sc;}
    const W1=worldMatrices(m,pose,this.rootScale);
    this.reach=[];
    for(const side of['L','R']){
      const lg=this.legs[side],H0=pos(W0,lg.thigh),K0=pos(W0,lg.shin),A0=pos(W0,lg.foot),H=pos(W1,lg.thigh),K1=pos(W1,lg.shin),A1=pos(W1,lg.foot);
      const l1=len(sub(K0,H0)),l2=len(sub(A0,K0));
      const hh=A0[1]-this.minY[side],wf=cfg.flat?this.stanceW(side,tau)*(1-smooth(clamp((hh-.015)/.10,0,1))):0;
      const T=[A0[0],lerp(this.minY[side]+hh*cfg.lift,this.minY[side],wf),this.cz+(A0[2]-this.cz)*this.k];
      let u=sub(T,H),d=len(u);this.reach.push(d/(l1+l2));const dm=Math.min(Math.max(d,Math.abs(l1-l2)*1.001+1e-4),(l1+l2)*.9985);u=mul(norm(u),1);const uh=u;
      const Tc=add(H,mul(uh,dm));
      const u0=norm(sub(A0,H0));let pole=sub(sub(K0,H0),mul(u0,dot(sub(K0,H0),u0)));if(len(pole)<1e-5)pole=[0,0,1];
      pole=sub(pole,mul(uh,dot(pole,uh)));pole=norm(pole);
      const a=(l1*l1-l2*l2+dm*dm)/(2*dm),h=Math.sqrt(Math.max(l1*l1-a*a,0)),K=add(add(H,mul(uh,a)),mul(pole,h));
      const qThigh1=rotOf(W1[lg.thigh]),qShin1=rotOf(W1[lg.shin]);
      const delta=fromTo(norm(sub(K1,H)),norm(sub(K,H)));
      const thighNew=quat.mul(delta,qThigh1);
      const rot=v=>{const q=delta,[x,y,z]=v,tx=2*(q[1]*z-q[2]*y),ty=2*(q[2]*x-q[0]*z),tz=2*(q[0]*y-q[1]*x);return [x+q[3]*tx+q[1]*tz-q[2]*ty,y+q[3]*ty+q[2]*tx-q[0]*tz,z+q[3]*tz+q[0]*ty-q[1]*tx];};
      const Acur=add(H,rot(sub(A1,H)));
      const delta2=fromTo(norm(sub(Acur,K)),norm(sub(Tc,K)));
      const shinNew=quat.mul(delta2,quat.mul(delta,qShin1));
      const hipsParent=rotOf(W1[m.nodes[lg.thigh].parent]);
      pose[lg.thigh].r=quat.mul(conj(hipsParent),thighNew);
      pose[lg.shin].r=quat.mul(conj(thighNew),shinNew);
      pose[lg.foot].r=quat.mul(conj(shinNew),quat.slerp(rotOf(W0[lg.foot]),this.flatRot[side],wf));
      // keep the clip's toe/heel helper locals (already in `pose` from base)
    }
    return pose;
  }
  /** Final local pose. dist = metres travelled, speed = m/s, tIdle = clock for idle breathing. */
  applyFingers(poseIn){
    const c=this.cfg.fingers;if(!c)return poseIn;const pose=clonePose(poseIn);
    for(const n of this.fingerNodes){const f=this.fingerInfo[n];pose[n].r=quat.mul(pose[n].r,quat.axisAngle(1,0,0,c.sign*f*Math.PI/180));}
    return pose;
  }
  pose(dist,speed,tIdle,look=null){
    const wg=smooth(speed/this.cfg.blendSpeed);
    const idle=samplePose(this.model,this.idle,tIdle%this.idle.duration);
    let pose=wg<=0?idle:blendPoses(idle,this.gaitPose(this.tauAt(dist)),wg);
    if(look)pose=this.applyLook(pose,look);
    pose=this.applyFingers(pose);
    return {pose,ground:lerp(this.groundIdle,this.groundGait,wg),wg};
  }
  /** Additive world-axis rotations (character frame: +Z forward, +X left, +Y up) on named bones. */
  applyLook(poseIn,look){
    const pose=clonePose(poseIn),m=this.model;
    const apply=(boneName,pitch,yaw,roll)=>{
      if(!boneName||(!pitch&&!yaw&&!roll))return;const i=nodeByName(m,boneName).i,W=worldMatrices(m,pose,this.rootScale);
      const Rw=quat.mul(quat.axisAngle(0,1,0,yaw),quat.mul(quat.axisAngle(1,0,0,pitch),quat.axisAngle(0,0,1,roll)));
      const par=m.nodes[i].parent,Qp=par>=0?rotOf(W[par]):[0,0,0,1];
      pose[i].r=quat.mul(conj(Qp),quat.mul(Rw,quat.mul(Qp,pose[i].r)));};
    const c=this.cfg;
    apply(c.lean,look.lean||0,0,0);
    apply(c.neck,(look.pitch||0)*.4,(look.yaw||0)*.4,(look.roll||0)*.4);
    apply(c.head,(look.pitch||0)*.6,(look.yaw||0)*.6,(look.roll||0)*.6);
    return pose;
  }
  joints(pose){return jointMatrices(this.model,worldMatrices(this.model,pose,this.rootScale),this.tmpJ);}
}
export const M1_CFG={flat:true,flatIdle:true,torsoRe:/^spine\.00[1-6]$/,torsoWalk:.3,hipLift:.04,armRe:/(shoulder|upper_arm|forearm|hand)\./,armWalk:.5,walk:'Walk',idle:'Idle',hips:'spine',height:1.8,step:.45,amp:.55,bob:.6,lift:.85,blendSpeed:.07,
  legs:{L:{thigh:'thigh.L',shin:'shin.L',foot:'foot.L',toe:'toe.L'},R:{thigh:'thigh.R',shin:'shin.R',foot:'foot.R',toe:'toe.R'}},
  head:'spine.006',neck:'spine.005',lean:'spine.001'};
export const M2_CFG={hipLift:.055,flat:true,flatIdle:true,swing:true,armSwing:.85,torsoSwing:.8,fingers:{sign:1,k:1},torsoRe:/^(Spine|Spine1|Spine2|Neck|Head)$/,torsoWalk:.3,armRe:/(Shoulder|Arm|ForeArm|Hand)/,armWalk:.45,walk:'walk',idle:'idle',hips:'Hips',height:1.8,step:.45,amp:.55,bob:.6,lift:.85,blendSpeed:.07,
  legs:{L:{thigh:'LeftUpLeg',shin:'LeftLeg',foot:'LeftFoot',toe:'LeftToeBase'},R:{thigh:'RightUpLeg',shin:'RightLeg',foot:'RightFoot',toe:'RightToeBase'}},
  head:'Head',neck:'Neck',lean:'Spine1'};
