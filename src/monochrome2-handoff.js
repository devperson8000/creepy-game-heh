import {monochrome2Release} from './monochrome2-release.js';
import {gateLabel} from './monochrome2-gate.js';

/**
 * Adds "ENTER LEVEL 0" to the title card of the cinematic when it is watched as a preview (before the release).
 * Once the release clock allows, clicking it goes through the same gate as everyone else: the edit plays,
 * the player is marked as having seen it, and Level 0 starts in the same page. `enter(runtime)` does that;
 * `monochrome-front.js` supplies it.
 */
export function installMonochrome2Handoff(runtime,{enter}={}){
 const host=document.querySelector('.m2-title-inner');if(!host||typeof enter!=='function')return {dispose(){}};
 const button=document.createElement('button');button.type='button';button.className='m2-replay m2-enter';
 host.append(button);
 const draw=s=>{button.textContent=gateLabel(s);button.disabled=!s.released;};
 const off=monochrome2Release.subscribe(draw);draw(monochrome2Release.sample());void monochrome2Release.start();
 let entering=false;
 button.addEventListener('click',async()=>{
  if(entering||!monochrome2Release.released)return;entering=true;button.disabled=true;
  try{window.monochrome2=await enter(runtime);}
  catch(error){console.error(error);location.assign('/');}
 });
 return {dispose(){off();button.remove();}};
}
