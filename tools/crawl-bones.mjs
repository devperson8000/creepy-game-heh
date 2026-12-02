import * as T from 'three';import fs from 'fs';import {setup,skin,boneLines} from './pose-plot.mjs';
const out={};
for(const [k,ph] of [['crawlA',0],['crawlB',1]]){
 const s=await setup();const f=new T.Vector3(0,0,-1),floor=0;
 const head=new T.Vector3(0,.6,0);
 const l=ph?{x:.2,y:floor+.1,z:-.28}:{x:.2,y:floor+.02,z:-.38},r=ph?{x:-.2,y:floor+.02,z:-.38}:{x:-.2,y:floor+.1,z:-.28};
 // actor frame: left = +X when facing +Z; here we face -Z so the suit's left is -X
 s.rig.crawl({head,forward:f,floor,hands:{left:new T.Vector3(-.2,l.y,l.z),right:new T.Vector3(.2,r.y,r.z)},kneeLift:{left:ph?0:.8,right:ph?.8:0}});
 out[k]={lift:0,lines:boneLines(s.root,s.model),pts:skin(s.root,s.model)};
}
fs.writeFileSync('/tmp/bones.json',JSON.stringify(out));
