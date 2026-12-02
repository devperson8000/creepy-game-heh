/**
 * Launch rehearsal: pretend Monochrome 2 opens at a time you choose, in this browser only, on the real site.
 * It is armed from the password-protected `/testlaunch` page and lasts 45 minutes (or until you exit it). While it
 * is armed, `/`, `/monochrome1` and `/monochrome2` behave exactly as they will on launch day, against the pretend
 * clock, and the "seen the intro" memory is kept apart from the real one so a rehearsal never spoils launch day.
 * Nobody else is affected: the state lives in this browser's localStorage and no server reads it.
 *
 * Modes: `server` (the release server answers normally) and `outage` (it never answers, so the page must fall
 * back to the release time built into the app, as it would if the API went down on launch day).
 */
export const REHEARSAL_KEY='monochrome2.launch-rehearsal';
export const REHEARSAL_SEEN_KEY='monochrome2.rehearsal.intro-seen';
export const REHEARSAL_TTL_MS=45*60*1000;
export const REHEARSAL_MODES=Object.freeze(['server','outage']);

import {CLEAN_LAUNCH} from './launch-mode.js';
const local=()=>{try{return globalThis.localStorage??null;}catch{return null;}};

/** The armed rehearsal, or null. An expired one is removed. */
export function readRehearsal({storage=local(),now=Date.now()}={}){
 if(CLEAN_LAUNCH)return null;
 try{
  const raw=storage?.getItem(REHEARSAL_KEY);if(!raw)return null;
  const value=JSON.parse(raw);
  const valid=value&&Number.isFinite(value.releaseAt)&&Number.isFinite(value.until)&&REHEARSAL_MODES.includes(value.mode);
  if(!valid||value.until<=now){storage.removeItem(REHEARSAL_KEY);return null;}
  return {releaseAt:value.releaseAt,until:value.until,mode:value.mode};
 }catch{return null;}
}
/** Arms a rehearsal that opens `releaseInMs` from now (0 means already open). */
export function armRehearsal({releaseInMs,mode='server',now=Date.now(),ttlMs=REHEARSAL_TTL_MS,storage=local()}={}){
 if(!Number.isFinite(releaseInMs)||releaseInMs<0)throw new RangeError('releaseInMs must be zero or more');
 if(!REHEARSAL_MODES.includes(mode))throw new RangeError('unknown rehearsal mode');
 const releaseAt=now+releaseInMs,state={releaseAt,until:Math.max(now,releaseAt)+ttlMs,mode};
 storage.setItem(REHEARSAL_KEY,JSON.stringify(state));
 return state;
}
export function disarmRehearsal({storage=local()}={}){try{storage?.removeItem(REHEARSAL_KEY);}catch{}}
/** The release time the app should count down to: the rehearsal's while armed, otherwise `fallback`. */
export const rehearsalReleaseTime=(fallback,options)=>readRehearsal(options)?.releaseAt??fallback;
