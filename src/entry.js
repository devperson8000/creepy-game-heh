import {isBackroomsPath} from './backrooms-route.js';

const rawPath=location.pathname;
const pathname=rawPath.length>1&&rawPath.endsWith('/')?rawPath.slice(0,-1):rawPath;
const REMOVED_PATHS=new Set([
 '/monochrome2',
 '/monochrome2/play',
 '/testhalloween',
 '/sunnychen',
 '/secretroom'
]);

function showNotFound(){
 document.title='404 — MONOCHROME';
 const page=document.createElement('main');
 page.setAttribute('role','main');
 page.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px;background:#08090a;color:#e8e9e2;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;text-align:center;';
 const eyebrow=document.createElement('p');
 eyebrow.textContent='MONOCHROME / 404';
 eyebrow.style.cssText='font-size:11px;letter-spacing:.28em;color:#a4a99c;';
 const heading=document.createElement('h1');
 heading.textContent='PAGE NOT FOUND';
 heading.style.cssText='margin:0;font-size:clamp(30px,7vw,64px);font-weight:500;letter-spacing:.08em;';
 const link=document.createElement('a');
 link.href='/';
 link.textContent='RETURN TO THE GAME';
 link.style.cssText='margin-top:12px;color:#e8e9e2;font-size:12px;letter-spacing:.14em;text-underline-offset:5px;';
 page.append(eyebrow,heading,link);
 document.body.replaceChildren(page);
}

const isMonochrome2TestPath=pathname==='/testmonochrome2';
if(REMOVED_PATHS.has(pathname)){
 showNotFound();
}else if(isMonochrome2TestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 test gate could not load.';}});
}else if(isBackroomsPath(location.pathname)){
 import('./backrooms.js').then(({startBackrooms})=>{window.backrooms=startBackrooms(document.querySelector('#scene'));}).catch(error=>{console.error(error);const message=document.querySelector('#error');message.style.display='block';message.hidden=false;message.textContent='Level 0 could not start. Please enable WebGL and reload.';});
}else{
 void import('./monochrome-front.js').then(({startFront})=>startFront()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}});
}
