import {isBackroomsPath} from './backrooms-route.js';
import {isSecretRoomPath} from './secretroom-route.js';
import {isSunnyChenPath} from './sunnychen-route.js';
import {isMonochrome2PlayPath} from './monochrome2-route.js';
const rawPath=location.pathname;
const pathname=rawPath.length>1&&rawPath.endsWith('/')?rawPath.slice(0,-1):rawPath;
const isMonochrome2Path=pathname==='/monochrome2';
const isMonochrome2TestPath=pathname==='/testmonochrome2';
const isMonochrome2LaunchTestPath=pathname==='/testlaunch';
if(isMonochrome2LaunchTestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate({target:'launch'})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 launch test could not load.';}});
}else if(isMonochrome2TestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 test gate could not load.';}});
}else if(isSunnyChenPath(pathname)){
 void import('./sunnychen.js').then(({startSunnyChen})=>{window.sunnyChen=startSunnyChen();}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Sunny Chen page could not load.';}});
}else if(isSecretRoomPath(pathname)){
 void import('./secretroom.js').then(({startSecretRoom})=>{const autoEnter=new URLSearchParams(location.search).get('entry')==='1';window.secretroom=startSecretRoom(document.querySelector('#scene'),{autostart:autoEnter});}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The secret room could not start. Please enable WebGL and reload.';}});
}else if(isMonochrome2PlayPath(pathname)){
 void import('./monochrome2-play.js').then(({startMonochrome2Play})=>startMonochrome2Play()).then(game=>{window.monochrome2=game;}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome 2 could not start. Please enable WebGL and reload.';}});
}else if(isMonochrome2Path){
 void import('./monochrome2-intro.js').then(async({startMonochrome2Intro})=>{const runtime=startMonochrome2Intro();window.monochrome2Intro=runtime;const {installMonochrome2Handoff}=await import('./monochrome2-handoff.js');installMonochrome2Handoff(runtime);}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.textContent='The MONOCHROME 2 intro could not start. Please enable WebGL and reload.';}});
}else if(pathname==='/'||pathname==='/monochrome1'){
 void import('./monochrome-front.js').then(({startFront})=>startFront({pathname})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}});
}else if(!isBackroomsPath(pathname)){
 void import('./main.js');
}else{
 import('./backrooms.js').then(({startBackrooms})=>{window.backrooms=startBackrooms(document.querySelector('#scene'));}).catch(error=>{console.error(error);const message=document.querySelector('#error');message.style.display='block';message.hidden=false;message.textContent='Level 0 could not start. Please enable WebGL and reload.';});
}
