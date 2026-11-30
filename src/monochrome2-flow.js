import {decideEntry,MONOCHROME2_HOME,needsReleaseClock} from './monochrome-entry.js';
import {readReleaseClock} from './monochrome2-clock.js';

export const RELEASE_CHECK_MS=2500;

export async function readReleased(release,{timeoutMs=RELEASE_CHECK_MS,now=Date.now(),releaseAt}={}){
 let timer;
 try{
  await Promise.race([Promise.resolve(release.start()),new Promise(resolve=>{timer=setTimeout(resolve,timeoutMs);})]);
 }catch{}
 finally{clearTimeout(timer);}
 return readReleaseClock({sample:()=>release.sample(),now,...(releaseAt!==undefined?{releaseAt}:{})}).released;
}

/** The public front router only chooses the root release flow or the original game. */
export async function runEntry({pathname,release,seen,views,setAddress=()=>{},timeoutMs,clock={}}){
 const released=needsReleaseClock(pathname)?await readReleased(release,{timeoutMs,...clock}):false;
 const decision=decideEntry({pathname,released,seen:seen.hasSeen()});
 if(decision.address)setAddress(decision.address);
 const view={'monochrome1':views.monochrome1,'intro-required':views.introRequired,'play':views.play}[decision.view];
 return {decision,result:await view(decision)};
}

/** The cinematic and edit finish; start Level 0 at the root without a reload. */
export async function completeIntro({runtime,edit,seen,startPlay,setAddress=()=>{}}){
 const outcome=await edit.play({onPlaying:()=>runtime?.dispose()});
 if(outcome==='failed')seen.markForThisVisit();else seen.mark();
 runtime?.dispose();
 setAddress(MONOCHROME2_HOME);
 return {outcome,game:await startPlay()};
}
