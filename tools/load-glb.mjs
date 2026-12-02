import fs from 'fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
/** Node-side loader: drops textures (no canvas in node) so only skeleton, skin and clips are needed. */
export function loadGlb(path){
 const b=fs.readFileSync(path);const jlen=b.readUInt32LE(12);const json=JSON.parse(b.slice(20,20+jlen).toString());
 delete json.textures;delete json.images;delete json.samplers;
 for(const m of json.materials||[]){for(const k of Object.keys(m)){if(/Texture$/.test(k))delete m[k];}if(m.pbrMetallicRoughness){for(const k of Object.keys(m.pbrMetallicRoughness))if(/Texture$/.test(k))delete m.pbrMetallicRoughness[k];}if(m.extensions)delete m.extensions;}
 delete json.extensionsUsed;delete json.extensionsRequired;
 let js=Buffer.from(JSON.stringify(json));while(js.length%4)js=Buffer.concat([js,Buffer.from(' ')]);
 const rest=b.slice(20+jlen);const total=12+8+js.length+rest.length;
 const head=Buffer.alloc(20);head.writeUInt32LE(0x46546C67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(total,8);head.writeUInt32LE(js.length,12);head.writeUInt32LE(0x4E4F534A,16);
 const out=Buffer.concat([head,js,rest]);
 const ab=out.buffer.slice(out.byteOffset,out.byteOffset+out.byteLength);
 return new Promise((res,rej)=>new GLTFLoader().parse(ab,'',res,rej));
}
