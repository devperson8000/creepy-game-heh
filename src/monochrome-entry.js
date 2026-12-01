/**
 * Which Monochrome a visit gets. Pure (no DOM, no network) so the whole release flow is unit-testable.
 *
 *   /                  Monochrome 1 until the release time, then Monochrome 2
 *   /monochrome1       Monochrome 1, always
 *   /monochrome2       the cinematic (a preview before the release)
 *   /monochrome2/play  Level 0 (kept as an alias so old invite links still work)
 *
 * After the release, nobody enters Level 0 until they have watched the cinematic and the edit once
 * (`seen`). Once they have, every Monochrome 2 address lands on Level 0 at `/`.
 */
export const MONOCHROME1_PATH='/monochrome1';
export const MONOCHROME2_HOME='/';
/** Before the release, `/monochrome2` still lets people watch the cinematic (its Enter button counts down). */
export const PREVIEW_BEFORE_RELEASE=true;

const normalize=pathname=>{const p=String(pathname??'/');return p.length>1&&p.endsWith('/')?p.slice(0,-1):p;};

/** The views the entry can show: monochrome1, intro-required, intro-preview, sealed, play. */
export function decideEntry({pathname,released,seen,previewBeforeRelease=PREVIEW_BEFORE_RELEASE}){
 const p=normalize(pathname),isReleased=released===true,hasSeen=seen===true;
 if(p==='/monochrome1')return {view:'monochrome1'};
 if(p==='/'){
  if(!isReleased)return {view:'monochrome1'};
  return hasSeen?{view:'play'}:{view:'intro-required'};
 }
 if(p==='/monochrome2'){
  if(!isReleased)return {view:previewBeforeRelease?'intro-preview':'sealed'};
  return hasSeen?{view:'play',address:MONOCHROME2_HOME}:{view:'intro-required'};
 }
 if(p==='/monochrome2/play'){
  if(!isReleased)return {view:'sealed'};
  return hasSeen?{view:'play',address:MONOCHROME2_HOME}:{view:'intro-required'};
 }
 return {view:'monochrome1'};
}

/** Paths the front router owns (everything else on this app has its own entry). */
export const isFrontRouterPath=pathname=>{const p=normalize(pathname);return p==='/'||p==='/monochrome1'||p==='/monochrome2'||p==='/monochrome2/play';};
/** Only these need the release clock; `/monochrome1` never waits for the network. */
export const needsReleaseClock=pathname=>normalize(pathname)!=='/monochrome1';
