// Self-contained glTF/GLB reader + skeletal animation sampler (no three.js required).
import {mat4,quat,clamp} from './math.js';
const COMP={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const NCOMP={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
export function parseGLB(buf){
  const dv=new DataView(buf);if(dv.getUint32(0,true)!==0x46546C67)throw new Error('Not a GLB');
  let off=12,json=null,bin=null;
  while(off<buf.byteLength){const len=dv.getUint32(off,true),type=dv.getUint32(off+4,true);
    const chunk=buf.slice(off+8,off+8+len);
    if(type===0x4E4F534A)json=JSON.parse(new TextDecoder().decode(chunk));else if(type===0x004E4942)bin=chunk;off+=8+len;}
  return {json,bin};
}
function readAccessor({json,bin},index){
  const a=json.accessors[index],bv=json.bufferViews[a.bufferView],n=NCOMP[a.type],T=COMP[a.componentType];
  const base=(bv.byteOffset||0)+(a.byteOffset||0),stride=bv.byteStride&&bv.byteStride!==n*T.BYTES_PER_ELEMENT?bv.byteStride:0;
  if(!stride)return new T(bin.slice(base,base+a.count*n*T.BYTES_PER_ELEMENT));
  const out=new T(a.count*n),dv=new DataView(bin);
  for(let i=0;i<a.count;i++)for(let k=0;k<n;k++){const p=base+i*stride+k*T.BYTES_PER_ELEMENT;
    out[i*n+k]=T===Float32Array?dv.getFloat32(p,true):T===Uint16Array?dv.getUint16(p,true):T===Uint8Array?dv.getUint8(p):dv.getUint32(p,true);}
  return out;
}
export function buildModel(glb){
  const {json}=glb,nodes=json.nodes.map((n,i)=>({i,name:n.name||('node'+i),children:n.children||[],parent:-1,
    t:n.translation||[0,0,0],r:n.rotation||[0,0,0,1],s:n.scale||[1,1,1],mesh:n.mesh,skin:n.skin}));
  nodes.forEach(n=>n.children.forEach(c=>{nodes[c].parent=n.i;}));
  const roots=json.scenes[json.scene||0].nodes;
  // topological order so world matrices can be built in one pass
  const order=[],walk=i=>{order.push(i);nodes[i].children.forEach(walk);};roots.forEach(walk);
  const meshNode=nodes.find(n=>n.mesh!==undefined),skinDef=json.skins[meshNode.skin];
  const prim=json.meshes[meshNode.mesh].primitives[0],at=prim.attributes;
  const mesh={positions:readAccessor(glb,at.POSITION),normals:readAccessor(glb,at.NORMAL),uvs:readAccessor(glb,at.TEXCOORD_0),
    joints:readAccessor(glb,at.JOINTS_0),weights:readAccessor(glb,at.WEIGHTS_0),indices:readAccessor(glb,prim.indices)};
  const skin={joints:skinDef.joints,ibm:readAccessor(glb,skinDef.inverseBindMatrices)};
  const clips={};
  for(const a of json.animations||[]){
    const channels=a.channels.map(c=>{const s=a.samplers[c.sampler];
      return {node:c.target.node,path:c.target.path,interp:s.interpolation||'LINEAR',times:readAccessor(glb,s.input),values:readAccessor(glb,s.output)};});
    clips[a.name]={name:a.name,duration:Math.max(...channels.map(c=>c.times[c.times.length-1])),channels};
  }
  const mat=json.materials[prim.material||0],pbr=mat.pbrMetallicRoughness||{};
  const texSrc=t=>t==null?null:json.images[json.textures[t.index].source];
  const imgs={base:texSrc(pbr.baseColorTexture),normal:texSrc(mat.normalTexture),mr:texSrc(pbr.metallicRoughnessTexture)};
  const images={};for(const[k,im]of Object.entries(imgs))if(im){const bv=json.bufferViews[im.bufferView];images[k]={mime:im.mimeType,bytes:new Uint8Array(glb.bin,bv.byteOffset||0,bv.byteLength)};}
  return {nodes,roots,order,mesh,skin,clips,images,material:{roughness:pbr.roughnessFactor??1,metallic:pbr.metallicFactor??1,base:pbr.baseColorFactor||[1,1,1,1]},meshNode};
}
// ---- animation sampling -------------------------------------------------
function sampleChannel(ch,time,dur,out){
  const T=ch.times,n=T.length,comps=ch.path==='rotation'?4:3;
  let t=dur>0?((time%dur)+dur)%dur:0;
  let i=0;while(i<n-2&&t>=T[i+1])i++;
  if(n===1||t<=T[0]){for(let k=0;k<comps;k++)out[k]=ch.values[k];return out;}
  const t0=T[i],t1=T[i+1],f=t1>t0?clamp((t-t0)/(t1-t0),0,1):0;
  if(ch.interp==='STEP'){for(let k=0;k<comps;k++)out[k]=ch.values[i*comps+k];return out;}
  if(ch.path==='rotation'){const q=quat.slerp(ch.values.subarray(i*4,i*4+4),ch.values.subarray((i+1)*4,(i+1)*4+4),f);for(let k=0;k<4;k++)out[k]=q[k];}
  else for(let k=0;k<3;k++)out[k]=ch.values[i*3+k]*(1-f)+ch.values[(i+1)*3+k]*f;
  return out;
}
/** Local TRS pose for every node at `time` of `clip` (looping). */
export function samplePose(model,clip,time){
  const pose=model.nodes.map(n=>({t:n.t.slice(),r:n.r.slice(),s:n.s.slice()}));
  if(!clip)return pose;
  const tmp=[0,0,0,0];
  for(const ch of clip.channels){sampleChannel(ch,time,clip.duration,tmp);const p=pose[ch.node];
    if(ch.path==='rotation')p.r=[tmp[0],tmp[1],tmp[2],tmp[3]];else if(ch.path==='translation')p.t=[tmp[0],tmp[1],tmp[2]];else p.s=[tmp[0],tmp[1],tmp[2]];}
  return pose;
}
export function blendPoses(a,b,w){
  if(w<=0)return a;if(w>=1)return b;
  return a.map((p,i)=>({t:p.t.map((v,k)=>v+(b[i].t[k]-v)*w),s:p.s.map((v,k)=>v+(b[i].s[k]-v)*w),r:quat.slerp(p.r,b[i].r,w)}));
}
export function worldMatrices(model,pose,rootMatrix=null){
  const W=new Array(model.nodes.length);
  for(const i of model.order){const n=model.nodes[i],p=pose[i],local=mat4.compose(p.t,p.r,p.s);
    W[i]=n.parent<0?(rootMatrix?mat4.multiply(rootMatrix,local):local):mat4.multiply(W[n.parent],local);}
  return W;
}
export function jointMatrices(model,W,out){
  const J=model.skin.joints,n=J.length;out=out||new Float32Array(n*16);const tmp=new Float32Array(16);
  for(let j=0;j<n;j++){mat4.multiply(W[J[j]],model.skin.ibm.subarray(j*16,j*16+16),tmp);out.set(tmp,j*16);}
  return out;
}
export const nodeByName=(model,name)=>model.nodes.find(n=>n.name===name);
