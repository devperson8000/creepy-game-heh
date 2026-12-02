import * as T from 'three';import {setup,skin} from './pose-plot.mjs';
const k=process.argv[2];const s=await setup();const lift=s.rig.lying(k,1);
const mesh=[];s.model.traverse(o=>{if(o.isSkinnedMesh)mesh.push(o);});
const v=new T.Vector3();const arr=[];
for(const m of mesh){const n=m.geometry.attributes.position.count;for(let i=0;i<n;i++){m.getVertexPosition(i,v);v.applyMatrix4(m.matrixWorld);s.root.worldToLocal(v);arr.push([v.y,i,v.x,v.z]);}}
arr.sort((a,b)=>a[0]-b[0]);console.log('lift',lift,'n',arr.length);
console.log(arr.slice(0,8).map(a=>a.map(x=>+x.toFixed(3)).join(',')).join('\n'));
console.log('percentiles y',[0,.001,.01,.05].map(p=>arr[Math.floor(p*arr.length)][0].toFixed(3)));
