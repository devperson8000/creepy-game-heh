/**
 * Which Monochrome a visit gets. The public entry points are / and /monochrome1.
 *
 *   /             Monochrome 1 until release; then Monochrome 2's cinematic,
 *                 required edit, and Level 0
 *   /monochrome1  Monochrome 1, always
 *
 * Old standalone Monochrome 2 URLs are retired; the release flow now lives at /.
 */
export const MONOCHROME1_PATH='/monochrome1';
export const MONOCHROME2_HOME='/';

const normalize=pathname=>{const p=String(pathname??'/');return p.length>1&&p.endsWith('/')?p.slice(0,-1):p;};

export function decideEntry({pathname,released,seen}={}){
 const p=normalize(pathname),isReleased=released===true,hasSeen=seen===true;
 if(p==='/monochrome1')return {view:'monochrome1'};
 if(p==='/'){
  if(!isReleased)return {view:'monochrome1'};
  return hasSeen?{view:'play'}:{view:'intro-required'};
 }
 return {view:'monochrome1'};
}

/** Paths the front router owns; other public games have their own entry. */
export const isFrontRouterPath=pathname=>{const p=normalize(pathname);return p==='/'||p==='/monochrome1';};
/** Only the root address needs to check the Monochrome 2 release clock. */
export const needsReleaseClock=pathname=>normalize(pathname)==='/';
