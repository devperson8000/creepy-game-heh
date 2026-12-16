/**
 * The Christmas and New Year schedule. One shared moment for everyone: midnight UTC at the start of 1 January 2027.
 * Before it the game wears its Christmas decorations; after it, the New Year ones and the Party Room.
 * The clock follows the server (see syncSeasonClock) so a wrong device clock cannot change what anyone sees.
 */
export const NEW_YEAR_AT='2027-01-01T00:00:00Z';
export const NEW_YEAR_MS=Date.parse(NEW_YEAR_AT);
/** The wall sign and the security monitor count down for this long before midnight. */
export const COUNTDOWN_WINDOW_MS=12*3600*1000;
/** The midnight scene runs from this many seconds before midnight to this many seconds after. */
export const SCENE_LEAD_S=10,SCENE_TAIL_S=16;

// `?season=christmas|countdown|midnight|newyear` previews a phase without waiting for the date.
const PREVIEWS={christmas:-30*864e5,countdown:-3*36e5,midnight:-(SCENE_LEAD_S+2)*1e3,newyear:36e5};
const preview=(()=>{try{const p=new URLSearchParams(globalThis.location?.search??'').get('season');return p&&Object.hasOwn(PREVIEWS,p)?{base:NEW_YEAR_MS+PREVIEWS[p],t0:performance.now()}:null;}catch{return null;}})();
let offset=0,syncing=null;

export const seasonNow=()=>preview?preview.base+(performance.now()-preview.t0):Date.now()+offset;
/** Learn how far this device's clock is from the server's. Safe to call often; resolves even when offline. */
export function syncSeasonClock(fetcher=globalThis.fetch){
 if(preview)return Promise.resolve();
 syncing??=(async()=>{try{const a=Date.now(),res=await fetcher('/api/monochrome2-release',{cache:'no-store'}),body=await res.json(),b=Date.now();if(Number.isFinite(body?.serverNow))offset=body.serverNow-(a+b)/2;}catch{}})();
 return syncing;
}
export const seasonPhase=(now=seasonNow())=>now<NEW_YEAR_MS?'christmas':'newyear';
export const msToNewYear=(now=seasonNow())=>NEW_YEAR_MS-now;
export const inCountdownWindow=(now=seasonNow())=>{const m=msToNewYear(now);return m>0&&m<=COUNTDOWN_WINDOW_MS;};
/** Seconds since midnight; negative before it. */
export const sceneTime=(now=seasonNow())=>(now-NEW_YEAR_MS)/1000;
export const sceneActive=(now=seasonNow())=>{const t=sceneTime(now);return t>=-SCENE_LEAD_S&&t<SCENE_TAIL_S;};
export function formatClock(ms){const s=Math.max(0,Math.ceil(ms/1000)),p=n=>String(n).padStart(2,'0');return p(Math.floor(s/3600))+':'+p(Math.floor(s/60)%60)+':'+p(s%60);}
/** One-time intros are remembered per device. */
export const introSeen=key=>{try{return localStorage.getItem('m2.ny.'+key)==='1';}catch{return false;}};
export const markIntroSeen=key=>{try{localStorage.setItem('m2.ny.'+key,'1');}catch{}};
