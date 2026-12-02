import * as T from 'three';import fs from 'fs';
import {loadGlb} from './load-glb.mjs';
import {createHazmatBodyRig} from '../src/hazmat-body-rig.js';
const g=await loadGlb('public/models/backrooms/hazmat.glb');
export async function setup(){
 const g=await loadGlb('public/models/backrooms/hazmat.glb');
 const root=new T.Group(),model=g.scene;root.add(model);model.updateMatrixWorld(true);
 const box=new T.Box3().setFromObject(model),s=1.8/(box.max.y-box.min.y);model.scale.multiplyScalar(s);model.position.set(-(box.max.x+box.min.x)*s/2,-box.min.y*s,-(box.max.z+box.min.z)*s/2);
 root.updateMatrixWorld(true);
 const rig=createHazmatBodyRig(root,model);
 return {root,model,rig,g};
}
export function skin(root,model){
 root.updateMatrixWorld(true);const pts=[];const v=new T.Vector3();
 model.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.update();const n=o.geometry.attributes.position.count;for(let i=0;i<n;i+=3){o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld);root.worldToLocal(v);pts.push([v.x,v.y,v.z]);}}});
 return pts;
}
if(process.argv[1].endsWith('pose-plot.mjs')){
 const out={};
 for(const [name,fn] of [['back',r=>r.lying('back',1)],['side',r=>r.lying('side',1)]]){
  const s=await setup();if(!s.rig){console.log('no rig');process.exit(1);}
  let lift=0;if(fn)lift=fn(s.rig);
  const pts=skin(s.root,s.model);const ys=pts.map(p=>p[1]);
  out[name]={pts,lift,minY:Math.min(...ys),maxY:Math.max(...ys)};
  console.log(name,'lift',lift.toFixed(3),'minY',Math.min(...ys).toFixed(3),'maxY',Math.max(...ys).toFixed(3));
 }
 fs.writeFileSync('/tmp/poses.json',JSON.stringify(out));
}
export function boneLines(root,model){
 root.updateMatrixWorld(true);const out=[];const a=new T.Vector3(),b=new T.Vector3();
 model.traverse(o=>{if(o.isBone&&o.parent?.isBone&&!/Hand(Thumb|Index|Middle|Ring|Pinky)/.test(o.name)){o.parent.getWorldPosition(a);o.getWorldPosition(b);root.worldToLocal(a);root.worldToLocal(b);out.push([a.toArray(),b.toArray(),o.name]);}});
 return out;
}
