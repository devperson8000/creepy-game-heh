// Pure choreography: walking distance/speed, curious head motion, camera orbit. Deterministic in t.
import {clamp,lerp,smooth,smoother} from './math.js';
export const FPS=60,DURATION=16.5;
export const WALL={x:29,z:1.2,thick:.30,zNear:-1.0,zFar:3.4,crackZ:1.2,height:2.8,xFar:36};
export const STEP=.45,N_STEPS=12,S_END=STEP*N_STEPS,X_START=WALL.x+3.4;
const KEYS=[[0,0],[1.0,0],[3.0,1],[5.2,.95],[7.4,.70],[9.4,.70],[10.2,.62],[14.2,0]];
const g=t=>{if(t<=KEYS[0][0])return KEYS[0][1];for(let i=0;i<KEYS.length-1;i++){const[a,va]=KEYS[i],[b,vb]=KEYS[i+1];if(t<=b)return lerp(va,vb,smooth((t-a)/(b-a)));}return 0;};
// integrate once; scale so the walk covers exactly N_STEPS steps and ends on a feet-together passing pose
const DT=1/1200,TAB=[];{let s=0;for(let i=0;i*DT<=DURATION+.001;i++){TAB.push(s);s+=g(i*DT)*DT;}}
const V=S_END/TAB[Math.round(KEYS[KEYS.length-1][0]/DT)];
export const speedAt=t=>V*g(t);
export const distAt=t=>{const f=clamp(t,0,DURATION)/DT,i=Math.min(Math.floor(f),TAB.length-2);return V*lerp(TAB[i],TAB[i+1],f-i);};
export const rootX=t=>X_START-distAt(t);
const tOfX=x=>{let lo=0,hi=DURATION;for(let i=0;i<40;i++){const m=(lo+hi)/2;if(rootX(m)>x)lo=m;else hi=m;}return hi;};
// body spans roughly -0.25..+0.28 m around the root along the walking direction
export const T_CROSS_START=tOfX(WALL.x+WALL.thick/2+.28),T_CROSS_END=tOfX(WALL.x-WALL.thick/2-.25),T_CROSS_MID=(T_CROSS_START+T_CROSS_END)/2;
export const T_WALK_END=KEYS[KEYS.length-1][0];
const bump=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
/** curious head/torso motion (radians) in the character frame: +pitch = look down */
export function lookAt(t){
  const env=bump(t,1.0,2.4,T_WALK_END-1.2,T_WALK_END+.4);
  const peer=bump(t,2.2,4.6,T_CROSS_START-.4,T_CROSS_START+.9);            // peering up at the seam
  const pitch=env*(.05*Math.sin((t-1)*.9)-.20*peer+.07*Math.sin((t-6)*.7)*bump(t,5,6,T_CROSS_START,T_CROSS_START+.8));
  const yaw=env*(.17*Math.sin((t-1.4)*.95)+.10*Math.sin((t+.8)*.43));
  const roll=env*(.12*Math.sin((t-2.0)*.72)*bump(t,2,3,T_CROSS_START+.5,T_CROSS_START+1.5));
  const post=bump(t,T_CROSS_END+.3,T_CROSS_END+1.6,T_WALK_END-1.0,T_WALK_END+.6);
  const scan=post*(.34*Math.sin((t-T_CROSS_END)*.8)+.10*Math.sin((t-T_CROSS_END)*1.7));
  const upLook=post*(-.09);
  const lean=env*.075*bump(t,2.4,T_CROSS_START-.6,T_CROSS_START+.4,T_CROSS_START+1.4);
  return {pitch:pitch+upLook,yaw:yaw+scan,roll,lean};
}
const hermite=(p0,m0,p1,m1,u)=>{const u2=u*u,u3=u2*u;return (2*u3-3*u2+1)*p0+(u3-2*u2+u)*m0+(-2*u3+3*u2)*p1+(u3-u2)*m1;};
const D2R=Math.PI/180;
/** camera orbit about the wall: theta>0 = behind-left of the walker (Monochrome-1 side), 0 = pure profile */
export function cameraAt(t){
  const T0=0,T1=T_CROSS_MID,T2=DURATION;
  const th=t<=T1?hermite(36*D2R,0,0,-1.1*D2R,(t-T0)/(T1-T0))*1:hermite(0,-1.1*D2R*(T2-T1),-33*D2R,0,(t-T1)/(T2-T1));
  // (second segment slopes are expressed per-unit-u, so scale the first slope by the segment length)
  const thFix=t<=T1?hermite(36*D2R,0,0,-1.1*D2R*(T1-T0),(t-T0)/(T1-T0)):hermite(0,-1.1*D2R*(T2-T1),-33*D2R,0,(t-T1)/(T2-T1));
  const R=lerp(10.8,9.0,smooth(t/T1))+(t>T1?lerp(0,.7,smooth((t-T1)/(T2-T1))):0);
  const wx=WALL.x,wz=WALL.z,xr=rootX(t);
  const follow=lerp(.5,.72,smooth((t-T_CROSS_END)/3));
  const tx=wx+(xr-wx)*follow,ty=lerp(1.08,1.02,smooth(t/DURATION)),tz=wz;
  const h=lerp(1.55,1.34,smooth(t/T1))+(t>T1?lerp(0,.06,smooth((t-T1)/(T2-T1))):0);
  return {pos:[tx+R*Math.sin(thFix),h,tz-R*Math.cos(thFix)],target:[tx,ty,tz],fov:lerp(23,20,smooth(t/DURATION))*D2R,theta:thFix};
}
export const fadeAt=t=>smooth(t/.7);
