/** Where decorations go in the Level 0 map. Pure geometry on the existing layout: no walls are added or moved. */
import {canWalkLevelZero} from './backrooms-layout.js';
import {rng} from './monochrome2-festive.js';

/** Objectives, spawns and exits. Lone decorations keep clear of these so nothing reads as a pickup or hint. */
export const KEEP_CLEAR=Object.freeze([[-7,13],[-27.2,14],[-6,12],[18,6],[25,-37],[24,25],[-23,-19],[41,-16],[21.2,-30],[42.4,-25]]);
/** The Party Room: the hall in the north-west corner of the map and the chamber south of it. */
export const PARTY=Object.freeze({x:-20,z:-38.4,minX:-27.6,maxX:-14.7,minZ:-41.6,maxZ:-33.2,table:{x:-20,z:-41.15},clock:{x:-14.11,z:-37.2}});
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

/** Long straight wall faces with open floor on one side: [{ax,az,bx,bz,nx,nz}] with (nx,nz) pointing into the open side. */
export function wallFaces(map,{minLength=7,offset=.17}={}){
 const faces=[];
 for(const w of map.walls){
  const horizontal=w.w>=minLength&&w.d<1,vertical=w.d>=minLength&&w.w<1;if(!horizontal&&!vertical)continue;
  for(const side of [-1,1]){
   const nx=vertical?side:0,nz=horizontal?side:0,half=(vertical?w.w:w.d)/2+offset;
   const mx=w.x+nx*(vertical?half+.6:0),mz=w.z+nz*(horizontal?half+.6:0);
   if(!canWalkLevelZero(map,mx,mz,.3))continue;
   const len=horizontal?w.w:w.d,x0=horizontal?w.x-len/2+.35:w.x+nx*half,x1=horizontal?w.x+len/2-.35:w.x+nx*half;
   const z0=vertical?w.z-len/2+.35:w.z+nz*half,z1=vertical?w.z+len/2-.35:w.z+nz*half;
   faces.push({ax:x0,az:z0,bx:x1,bz:z1,nx,nz,length:len-.7});
  }
 }
 return faces;
}
/** The nearest wall to a floor point, and where to stand a decoration .75 m off it. */
export function snapToWall(map,x,z,reach=2.2){
 let best=null;
 for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])for(let d=.1;d<=reach;d+=.1){
  if(!canWalkLevelZero(map,x+dx*d,z+dz*d,.3)){if(!best||d<best.d)best={d,dx,dz};break;}
 }
 if(!best)return null;
 const px=x+best.dx*(best.d+.3-.75),pz=z+best.dz*(best.d+.3-.75);
 return canWalkLevelZero(map,px,pz,.5)?{x:px,z:pz,nx:-best.dx,nz:-best.dz}:null;
}
/** Spread-out spots against walls, away from objectives and the Party Room. */
export function pickSites(map,{count=6,seed=21,minGap=13,clear=9}={}){
 const r=rng(seed),pool=[];
 for(let x=-27;x<=40;x+=2)for(let z=-40;z<=28;z+=2){
  if(!canWalkLevelZero(map,x,z,.8))continue;
  if(KEEP_CLEAR.some(p=>dist(p,[x,z])<clear)||dist([PARTY.x,PARTY.z],[x,z])<14)continue;
  const s=snapToWall(map,x,z);if(s&&!KEEP_CLEAR.some(p=>dist(p,[s.x,s.z])<clear))pool.push(s);
 }
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
 const chosen=[];
 while(chosen.length<count){
  let best=null,bestScore=-1;
  for(const c of pool){const score=chosen.length?Math.min(...chosen.map(p=>dist([p.x,p.z],[c.x,c.z]))):99;if(score>bestScore){best=c;bestScore=score;}}
  if(!best||bestScore<(chosen.length?minGap:0))break;chosen.push(best);pool.splice(pool.indexOf(best),1);
 }
 return chosen;
}
