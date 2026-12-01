import {isBackroomsPath} from './backrooms-route.js';
const normalize=path=>{const p=String(path??'/');return p.length>1&&p.endsWith('/')?p.slice(0,-1):p;};
const pathname=normalize(location.pathname);
const retiredPaths=new Set(['/monochrome2','/monochrome2/play','/secretroom','/sunnychen','/testhalloween']);
const isMonochrome2TestPath=pathname==='/testmonochrome2';
const isLaunchTestPath=pathname==='/testlaunch';
function showNotFound(){
 document.title='404 — Page not found';
 const scene=document.querySelector('#scene');if(scene)scene.hidden=true;
 document.querySelector('.hud')?.remove();document.querySelector('.touch-move')?.remove();
 const message=document.querySelector('#error');
 if(message){message.hidden=false;message.style.cssText='position:fixed;inset:0;z-index:1000;margin:0;padding:2rem;display:grid;place-items:center;background:#08090a;color:#e8e8e4;font:600 14px ui-monospace,monospace;letter-spacing:.2em;text-align:center;';message.textContent='404 · PAGE NOT FOUND';}
}
if(retiredPaths.has(pathname)){
 showNotFound();
}else if(isLaunchTestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate({target:'launch'})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';}});
}else if(isMonochrome2TestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 test gate could not load.';}});
}else if(isBackroomsPath(pathname)){
 import('./backrooms.js').then(({startBackrooms})=>{window.backrooms=startBackrooms(document.querySelector('#scene'));}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.style.display='block';message.hidden=false;message.textContent='Level 0 could not start. Please enable WebGL and reload.';}});
}else{
 void import('./monochrome-front.js').then(({startFront})=>startFront()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}});
}
