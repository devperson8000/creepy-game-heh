/**
 * Remembers, in this browser, that the player has watched the Monochrome 2 cinematic and the edit after it.
 * Bump `INTRO_VERSION` to make everyone watch a replaced edit again. Storage can be blocked or full, so
 * every access is guarded and a per-page memory flag keeps the same visit working either way.
 */
export const INTRO_SEEN_KEY='monochrome2.intro-seen';
export const INTRO_VERSION=1;

const guard=pick=>{try{return pick()??null;}catch{return null;}};

export function createIntroSeen({storage=guard(()=>globalThis.localStorage),session=guard(()=>globalThis.sessionStorage)}={}){
 let memory=false;
 const stored=()=>{
  try{const value=JSON.parse(storage?.getItem(INTRO_SEEN_KEY)??'null');return !!value&&value.version===INTRO_VERSION&&Number.isFinite(value.at);}
  catch{return false;}
 };
 const forVisit=()=>{try{return session?.getItem(INTRO_SEEN_KEY)==='1';}catch{return false;}};
 return {
  hasSeen:()=>memory||stored()||forVisit(),
  /** Finished the cinematic and the edit: remembered until `INTRO_VERSION` changes. */
  mark(now=Date.now()){memory=true;try{storage?.setItem(INTRO_SEEN_KEY,JSON.stringify({version:INTRO_VERSION,at:now}));}catch{}},
  /** The edit could not play: let them in for this visit only, so they still see it next time. */
  markForThisVisit(){memory=true;try{session?.setItem(INTRO_SEEN_KEY,'1');}catch{}},
  clear(){memory=false;try{storage?.removeItem(INTRO_SEEN_KEY);}catch{}try{session?.removeItem(INTRO_SEEN_KEY);}catch{}}
 };
}
export const introSeen=createIntroSeen();
