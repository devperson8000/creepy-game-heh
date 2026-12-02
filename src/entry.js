import {isBackroomsPath} from './backrooms-route.js';
import {isSecretRoomPath} from './secretroom-route.js';
import {isSunnyChenPath} from './sunnychen-route.js';
import {isMonochrome2PlayPath} from './monochrome2-route.js';
import {CLEAN_LAUNCH} from './launch-mode.js';
const rawPath=location.pathname;
const pathname0=rawPath.length>1&&rawPath.endsWith('/')?rawPath.slice(0,-1):rawPath;
const pathname=CLEAN_LAUNCH&&(pathname0==='/testmonochrome2'||pathname0==='/testlaunch')?'/':pathname0;
const isMonochrome2Path=pathname==='/monochrome2';
const isMonochrome2TestPath=!CLEAN_LAUNCH&&pathname==='/testmonochrome2';
const isMonochrome2LaunchTestPath=!CLEAN_LAUNCH&&pathname==='/testlaunch';
// In the clean launch build, private test URLs resolve to the normal game instead of exposing test interfaces.
if(CLEAN_LAUNCH&&(pathname0==='/testmonochrome2'||pathname0==='/testlaunch'))history.replaceState(null,'','/');
if(isMonochrome2LaunchTestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate({target:'launch'})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 launch test could not load.';}});
}else if(isMonochrome2TestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 test gate could not load.';}});
}else if(isSunnyChenPath(pathname)){
 void import('./sunnychen.js').then(({startSunnyChen})=>{window.sunnyChen=startSunnyChen();}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Sunny Chen page could not load.';}});
}else if(isSecretRoomPath(pathname)){
 void import('./secretroom.js').then(({startSecretRoom})=>{const autoEnter=new URLSearchParams(location.search).get('entry')==='1';window.secretroom=startSecretRoom(document.querySelector('#scene'),{autostart:autoEnter});}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The secret room could not start. Please enable WebGL and reload.';}});
}else if(pathname==='/'||pathname==='/monochrome1'||isMonochrome2Path||isMonochrome2PlayPath(pathname)){
 void import('./monochrome-front.js').then(({startFront})=>startFront({pathname})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}});
}else if(!isBackroomsPath(pathname)){
 void import('./main.js');
}else{
 import('./backrooms.js').then(({startBackrooms})=>{window.backrooms=startBackrooms(document.querySelector('#scene'));}).catch(error=>{console.error(error);const message=document.querySelector('#error');message.style.display='block';message.hidden=false;message.textContent='Level 0 could not start. Please enable WebGL and reload.';});
}
