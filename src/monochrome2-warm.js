/**
 * Warms the browser cache for Monochrome 2 while a player waits, so the cinematic starts instantly when it opens.
 * It starts only in the last quarter hour, never on a data-saver or slow connection, and never competes with the page.
 */
export const WARM_WINDOW_MS=15*60*1000;
export const INTRO_ASSETS=Object.freeze(['/models/hazmat-survivor.glb','/models/backrooms/hazmat.glb','/audio/monochrome2/noclip-build-12s.mp3']);
export const LEVEL0_ASSETS=Object.freeze(['/models/backrooms/bacteria.glb','/audio/monster.mp3','/audio/jumpscare.mp3','/images/jumpscare-mouth.png']);
export const HOME_ASSETS=Object.freeze([...INTRO_ASSETS,...LEVEL0_ASSETS]);

export function shouldWarm({remainingMs,connection=globalThis.navigator?.connection}={}){
 if(!Number.isFinite(remainingMs)||remainingMs>WARM_WINDOW_MS)return false;
 if(connection?.saveData)return false;
 return !['slow-2g','2g','3g'].includes(connection?.effectiveType);
}

/** Runs once: first the code chunks, then the assets one at a time at low priority. Failures are ignored. */
export function createWarmer({fetcher=globalThis.fetch?.bind(globalThis),assets=HOME_ASSETS,importers=[]}={}){
 let run=null;
 async function work(){
  for(const load of importers){try{await load();}catch{}}
  if(typeof fetcher!=='function')return;
  for(const url of assets){
   try{const response=await fetcher(url,{priority:'low'});if(response?.ok)await response.arrayBuffer();}catch{}
  }
 }
 return {warm(){return run??=work();},get started(){return run!==null;}};
}
