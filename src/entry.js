import {isBackroomsPath} from './backrooms-route.js';
import {isSecretRoomPath} from './secretroom-route.js';
import {isSunnyChenPath} from './sunnychen-route.js';
const isMonochrome2TestPath=location.pathname==='/testmonochrome2'||location.pathname==='/testmonochrome2/';
const isLaunchTestPath=location.pathname==='/testlaunch'||location.pathname==='/testlaunch/';
if(isLaunchTestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate({target:'launch'})).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';}});
}else if(isMonochrome2TestPath){
 void import('./monochrome2-test-gate.js').then(({startMonochrome2TestGate})=>startMonochrome2TestGate()).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Monochrome 2 test gate could not load.';}});
}else if(isSunnyChenPath(location.pathname)){
 void import('./sunnychen.js').then(({startSunnyChen})=>{window.sunnyChen=startSunnyChen();}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The Sunny Chen page could not load.';}});
}else if(isSecretRoomPath(location.pathname)){
 void import('./secretroom.js').then(({startSecretRoom})=>{const autoEnter=new URLSearchParams(location.search).get('entry')==='1';window.secretroom=startSecretRoom(document.querySelector('#scene'),{autostart:autoEnter});}).catch(error=>{console.error(error);const message=document.querySelector('#error');if(message){message.hidden=false;message.style.display='block';message.textContent='The secret room could not start. Please enable WebGL and reload.';}});
}else if(!isBackroomsPath(location.pathname)){
 void import('./monochrome-front.js').then(({startFront})=>startFront());
}else{
 import('./backrooms.js').then(({startBackrooms})=>{window.backrooms=startBackrooms(document.querySelector('#scene'));}).catch(error=>{console.error(error);const message=document.querySelector('#error');message.style.display='block';message.hidden=false;message.textContent='Level 0 could not start. Please enable WebGL and reload.';});
}
