/**
 * Monochrome 2 opens on a timer: Wednesday 2 December 2026, 6:00 PM Sydney (AEDT), the time the Monochrome 1 menu
 * advertises. The MONOCHROME2_RELEASE_AT environment variable (Vercel project settings, or the shell for
 * `npm run dev`) overrides the constant below without a code change, e.g. `2026-12-05T20:00:00+11:00`; set the
 * constant to null to keep the gate sealed. The server clock is authoritative.
 */
export const MONOCHROME2_RELEASE_AT='2026-12-02T18:00:00+11:00';
export const MONOCHROME2_RELEASE_VERSION='monochrome2-level0-1';
/** Parse a configured release time; anything that is not a real date means "not scheduled". */
export function parseReleaseAt(value){
 if(value===null||value===undefined||value==='')return null;
 const t=typeof value==='number'?value:Date.parse(String(value));
 return Number.isFinite(t)?t:null;
}
export function monochrome2ReleaseStatus(now=Date.now(),releaseAt=MONOCHROME2_RELEASE_AT){
 const at=parseReleaseAt(releaseAt);
 return {version:MONOCHROME2_RELEASE_VERSION,releaseAt:at,scheduled:at!==null,serverNow:now,released:at!==null&&now>=at};
}
