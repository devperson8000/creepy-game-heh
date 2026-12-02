import fs from 'fs';import {setup,skin,boneLines} from './pose-plot.mjs';
const kinds=process.argv.slice(2);const out={};
for(const k of kinds){const s=await setup();const lift=s.rig.lying(k,1);out[k]={lift,lines:boneLines(s.root,s.model),pts:skin(s.root,s.model)};}
fs.writeFileSync('/tmp/bones.json',JSON.stringify(out));
