import * as T from 'three';import {loadGlb} from './load-glb.mjs';
const g=await loadGlb(process.argv[2]);const m=g.scene;m.updateMatrixWorld(true);
console.log('box',new T.Box3().setFromObject(m).min.toArray().map(v=>+v.toFixed(2)),new T.Box3().setFromObject(m).max.toArray().map(v=>+v.toFixed(2)));
m.traverse(o=>{if(o.isBone){const p=o.getWorldPosition(new T.Vector3());console.log(o.name.padEnd(30),o.parent?.name?.padEnd(24),p.toArray().map(v=>+v.toFixed(3)).join(' '));}});
console.log('scene',m.scale.toArray(),m.rotation.toArray(),m.children.map(c=>c.name+':'+c.type));
g.animations.forEach(a=>console.log('clip',a.name,a.duration.toFixed(2)));
