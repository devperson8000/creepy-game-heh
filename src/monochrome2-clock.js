import {MONOCHROME2_RELEASE_AT,parseReleaseAt} from './monochrome2-release-time.js';
import {rehearsalReleaseTime} from './monochrome2-rehearsal.js';

/** If the release server cannot be reached, the device clock is trusted this long after the release time. */
export const DEVICE_GRACE_MS=15000;

/**
 * One answer to "when does Monochrome 2 open?" for the home-screen countdown and for the entry gate.
 * The server clock wins whenever it has been heard from. If it cannot be reached (an outage on launch day must not
 * lock everyone out, and the gate only hides the page), the release time baked into the build is counted down on
 * the device clock, with a short grace so a fast clock cannot open it early.
 */
export function readReleaseClock({sample,now=Date.now(),releaseAt=rehearsalReleaseTime(MONOCHROME2_RELEASE_AT)}={}){
 let s=null;try{s=sample?.()??null;}catch{}
 if(s?.released===true)return {source:'server',scheduled:true,released:true,remainingMs:0,releaseAt:s.releaseAt??parseReleaseAt(releaseAt)};
 if(s?.confirmed&&s.scheduled&&Number.isFinite(s.remainingMs))return {source:'server',scheduled:true,released:false,remainingMs:Math.max(0,s.remainingMs),releaseAt:s.releaseAt??null};
 if(s?.confirmed&&!s.scheduled)return {source:'server',scheduled:false,released:false,remainingMs:null,releaseAt:null};
 const at=parseReleaseAt(releaseAt);
 if(at===null)return {source:'none',scheduled:false,released:false,remainingMs:null,releaseAt:null};
 return {source:'device',scheduled:true,released:now>=at+DEVICE_GRACE_MS,remainingMs:Math.max(0,at-now),releaseAt:at};
}
