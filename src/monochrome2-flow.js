import {decideEntry,MONOCHROME2_HOME,needsReleaseClock,PREVIEW_BEFORE_RELEASE} from './monochrome-entry.js';
import {readReleaseClock} from './monochrome2-clock.js';

/** How long the front page waits to confirm the release before treating it as not released (it fails closed). */
export const RELEASE_CHECK_MS=2500;

/** Reads the server-confirmed release state without ever hanging the page. */
export async function readReleased(release,{timeoutMs=RELEASE_CHECK_MS,now=Date.now(),releaseAt}={}){
 let timer;
 try{
  await Promise.race([Promise.resolve(release.start()),new Promise(resolve=>{timer=setTimeout(resolve,timeoutMs);})]);
 }catch{}
 finally{clearTimeout(timer);}
 // The server clock wins. If it never answered (an outage on launch day), the release time baked into the build is
 // trusted on the device clock after a short grace, so a down API cannot lock everyone out. See monochrome2-clock.js.
 return readReleaseClock({sample:()=>release.sample(),now,...(releaseAt!==undefined?{releaseAt}:{})}).released;
}

/**
 * The front router. Decides the view for this address, then runs it.
 * `views` are injected (see entry.js): monochrome1, sealed, introRequired, introPreview, play.
 */
export async function runEntry({pathname,release,seen,views,setAddress=()=>{},previewBeforeRelease=PREVIEW_BEFORE_RELEASE,timeoutMs,clock={}}){
 const released=needsReleaseClock(pathname)?await readReleased(release,{timeoutMs,...clock}):false;
 let decision=decideEntry({pathname,released,seen:seen.hasSeen(),previewBeforeRelease});
 if(decision.view==='sealed'){
  // The sealed screen waits for the release; when it opens, decide again (an unseen player must see the cinematic first).
  await views.sealed();
  decision=decideEntry({pathname,released:true,seen:seen.hasSeen(),previewBeforeRelease});
 }
 if(decision.address)setAddress(decision.address);
 const view={'monochrome1':views.monochrome1,'intro-required':views.introRequired,'intro-preview':views.introPreview,'play':views.play}[decision.view];
 return {decision,result:await view(decision)};
}

/**
 * The cinematic and the edit are done: remember it, take over the address as `/`, and start Level 0 in this page.
 * An edit that could not play lets them in for this visit only.
 */
export async function completeIntro({runtime,edit,seen,startPlay,setAddress=()=>{}}){
 const outcome=await edit.play({onPlaying:()=>runtime?.dispose()});
 if(outcome==='failed')seen.markForThisVisit();else seen.mark();
 runtime?.dispose();
 setAddress(MONOCHROME2_HOME);
 return {outcome,game:await startPlay()};
}
