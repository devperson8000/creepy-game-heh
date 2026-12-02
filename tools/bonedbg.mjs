import * as T from 'three';import {setup} from './pose-plot.mjs';
const k=process.argv[2];const s=await setup();const lift=s.rig.lying(k,1);
for(const n of ['Hips','Spine2','Head','LeftArm','LeftForeArm','LeftHand','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightFoot']){let b;s.model.traverse(o=>{if(o.name===n)b=o;});const p=s.root.worldToLocal(b.getWorldPosition(new T.Vector3()));console.log(n.padEnd(12),p.toArray().map(x=>x.toFixed(2)).join(' '));}
console.log('lift',lift.toFixed(3));
