/**
 * Remembers, in this browser, that the player has watched the Monochrome 2 cinematic and the edit after it.
 * Bump `INTRO_VERSION` to make everyone watch a replaced edit again. Storage can be blocked or full, so
 * every access is guarded and a per-page memory flag keeps the same visit working either way.
 */
import {readRehearsal,REHEARSAL_SEEN_KEY} from './monochrome2-rehearsal.js';

export const INTRO_SEEN_KEY='monochrome2.intro-seen';
export const INTRO_VERSION=1;

const guard=pick=>{try{return pick()??null;}catch{return null;}};

export function createIntroSeen({storage=guard(()=>globalThis.localStorage),session=guard(()=>globalThis.sessionStorage),key=INTRO_SEEN_KEY}={}){
 let memory=false;
 const stored=()=>{
  try{const value=JSON.parse(storage?.getItem(key)??'null');return !!value&&value.version===INTRO_VERSION&&Number.isFinite(value.at);}
  catch{return false;}
 };
 const forVisit=()=>{try{return session?.getItem(key)==='1';}catch{return false;}};
 return {
  hasSeen:()=>memory||stored()||forVisit(),
  /** Finished the cinematic and the edit: remembered until `INTRO_VERSION` changes. */
  mark(now=Date.now()){memory=true;try{storage?.setItem(key,JSON.stringify({version:INTRO_VERSION,at:now}));}catch{}},
  /** The edit could not play: let them in for this visit only, so they still see it next time. */
  markForThisVisit(){memory=true;try{session?.setItem(key,'1');}catch{}},
  clear(){memory=false;try{storage?.removeItem(key);}catch{}try{session?.removeItem(key);}catch{}}
 };
}
// While a launch rehearsal is armed, its own memory is used, so rehearsing never marks the real one.
export const introSeen=createIntroSeen({key:readRehearsal()?REHEARSAL_SEEN_KEY:INTRO_SEEN_KEY});
