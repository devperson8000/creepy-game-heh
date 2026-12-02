import {MONOCHROME2_EDIT} from './monochrome2-edit.js';
import {MONOCHROME2_RELEASE_AT,parseReleaseAt} from './monochrome2-release-time.js';
import {armRehearsal,disarmRehearsal,REHEARSAL_SEEN_KEY} from './monochrome2-rehearsal.js';
import {createIntroSeen} from './monochrome2-seen.js';
import {formatLocalRelease} from './monochrome2-countdown.js';

/** The launch rehearsal scenarios, the by-eye checklist, and the checks that only a browser can run. No CSS or page code here, so it is unit-tested. */
export const MANUAL_KEY='monochrome2.launch-manual-ticks';

/** Each scenario arms a rehearsal, sets what the browser remembers, and opens the real page a player would use. */
export const SCENARIOS=Object.freeze([
 {id:'first-visit',title:'First-time player — exact launch flow',mode:'server',open:'input',seen:'clear',path:'/',
  expect:['The homepage shows the Monochrome 2 release countdown.','At 60 seconds the fullscreen countdown takes over.','At zero the supply-run cinematic starts automatically in the same page.','Dialogue captions and TTS play in sequence; a click may be needed to unlock sound.','The current film reaches its title card and the player selects ENTER LEVEL 0.','The updated edit video plays full-screen, then Level 0 loads.']},
 {id:'outage',title:'First-time player — release API outage fallback',mode:'outage',open:'input',seen:'clear',path:'/',
  expect:['The countdown uses the release time built into the app.','It stays closed until the 15-second outage grace has passed.','The same first-visit cinematic and edit flow follows.']},
 {id:'returning',title:'Returning player — gameplay shortcut',mode:'server',open:0,seen:'mark',path:'/',
  expect:['The rehearsal clock is already open and the intro is marked as seen in this browser.','The player goes straight to Monochrome 2 gameplay.']},
 {id:'monochrome1',title:'Player still on Monochrome 1 when release opens',mode:'server',open:'input',seen:'clear',path:'/monochrome1',
  expect:['Monochrome 1 remains available.','At release, the page shows the Play Monochrome 2 option rather than pulling the player away.','Selecting it enters the first-visit Monochrome 2 flow.']},
]);

/** Arms a scenario and returns the path to open. Pure apart from storage, so it can be tested. */
export function applyScenario(scenario,{seconds=30,now=Date.now(),storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 const openInSeconds=scenario.open==='input'?seconds:scenario.open;
 const state=armRehearsal({releaseInMs:Math.max(0,openInSeconds)*1000,mode:scenario.mode,now,storage});
 const seen=createIntroSeen({storage,session,key:REHEARSAL_SEEN_KEY});
 seen.clear();if(scenario.seen==='mark')seen.mark(now);
 return {state,path:scenario.path};
}
export function resetRehearsal({storage=globalThis.localStorage,session=globalThis.sessionStorage}={}){
 disarmRehearsal({storage});createIntroSeen({storage,session,key:REHEARSAL_SEEN_KEY}).clear();
}

export const MANUAL_CHECKS=Object.freeze([
 {group:'Countdown and release',items:['Homepage countdown is accurate and ticks smoothly','Fullscreen countdown takes over at exactly 60 seconds','The final ten seconds are legible and do not flash excessively','At zero, the supply-run film starts automatically without a page reload','A background tab starts when the player returns']},
 {group:'Supply run and dialogue',items:['The supply-run scene starts without an extra Play button when audio is already unlocked','All eight dialogue lines appear in the correct order','Each caption appears and disappears in sync with its spoken line','Muting silences speech but captions remain readable','The film pauses while the tab is hidden and resumes at the same moment','Current build reaches the title card and shows ENTER LEVEL 0']},
 {group:'Updated edit',items:['Updated 1080p edit is the file that loads','Video fills the screen without player controls','Picture and audio stay in sync','CONTINUE works if the browser blocks autoplay with sound','After the edit ends, Level 0 loads']},
 {group:'Level 0 gameplay',items:['Level 0 loads with no missing models or textures','Player movement, camera and collision work','Single-player entry works','Multiplayer entry and party joining work','Players can see and interact with other party members']},
 {group:'Hazmat and monster encounters',items:['Hazmat downed pose on Monochrome catch lies naturally on the back','Hazmat downed pose on Bacteria catch curls naturally on the side','Hands, feet and body stay on the floor without clipping','Revive transition blends cleanly','Bacteria chase sound plays at the right time','Door-knocking sound plays for knocks','Bacteria jumpscare uses Bacteria visual and sound','Monochrome jumpscare uses Monochrome visual and sound','Repeated encounters do not stack or leave sounds playing']},
 {group:'Ending and teaser',items:['Final vent uses the same hazmat suit as gameplay','Hands plant naturally while crawling','Camera follows the vent crawl smoothly','Final screen fades to black','COMING SOON / MONOCHROME 3 / THE POOL ROOMS appears']},
 {group:'Devices and privacy',items:['Desktop Chrome','Safari','Firefox','iPhone portrait and landscape','Android where supported','Test-only pages require their password and are not exposed in clean launch build']}
]);

/* ---------------------------------------------------------------- browser-only checks */
export async function runBrowserChecks({doc=document,win=window,edit=MONOCHROME2_EDIT,onResult=()=>{}}={}){
 const G='browser',out=[];
 const add=(status,id,name,detail)=>{const r={group:G,id,name,status,detail};out.push(r);onResult(r);};
 const storageWorks=(storage,label)=>{try{const k='m2.launch.probe';storage.setItem(k,'1');const ok=storage.getItem(k)==='1';storage.removeItem(k);ok?add('pass','storage-'+label,label+' works','Read and write succeeded.'):add('fail','storage-'+label,label+' works','Wrote but could not read back.');}catch(error){add('warn','storage-'+label,label+' works',`Blocked (${error.name}). The intro would replay on every visit in this browser.`);}};
 storageWorks(win.localStorage,'localStorage');storageWorks(win.sessionStorage,'sessionStorage');
 add(win.isSecureContext?'pass':'warn','secure','Secure context (https)',win.isSecureContext?'Yes.':'No: some browser features are limited.');
 try{const c=doc.createElement('canvas');const gl=c.getContext('webgl2')||c.getContext('webgl');add(gl?'pass':'fail','webgl','WebGL available',gl?(c.getContext('webgl2')?'WebGL 2':'WebGL 1'):'No WebGL: Level 0 cannot run on this device.');}catch(error){add('fail','webgl','WebGL available',error.message);}
 add(win.AudioContext||win.webkitAudioContext?'pass':'fail','audio','Web Audio available','The cinematic and Level 0 need it.');
 const probe=doc.createElement('video');
 const support=probe.canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"');
 add(support?'pass':'fail','codec','This browser can play the edit format (H.264 + AAC)',support||'No support.');
 const policy=win.navigator?.getAutoplayPolicy?.('mediaelement');
 add(policy==='allowed'?'pass':policy?'warn':'pass','autoplay','Autoplay with sound',policy?`Policy: ${policy}. ${policy==='allowed'?'':'The edit shows a CONTINUE button if sound is blocked.'}`:'Not reported by this browser; the CONTINUE button covers a block.');
 if(edit?.src){
  add(...await new Promise(resolve=>{
   const video=doc.createElement('video');let done=false;
   const finish=(...args)=>{if(done)return;done=true;clearTimeout(timer);video.removeAttribute('src');video.load?.();resolve(args);};
   const timer=setTimeout(()=>finish('fail','edit-load','The edit loads and reports its length',`No metadata within 15 s from ${edit.src}.`),15000);
   video.preload='metadata';video.muted=true;
   video.addEventListener('loadedmetadata',()=>finish(video.duration>1?'pass':'fail','edit-load','The edit loads and reports its length',`${video.duration.toFixed(1)} s · ${video.videoWidth}×${video.videoHeight}`));
   video.addEventListener('error',()=>finish('fail','edit-load','The edit loads and reports its length',`The browser could not load ${edit.src}.`));
   video.src=edit.src;
  }));
 }
 const connection=win.navigator?.connection;
 add('pass','network','Connection',connection?`${connection.effectiveType||'unknown'}${connection.saveData?' · data-saver ON (warming is skipped)':''}`:'Not reported by this browser.');
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone,at=parseReleaseAt(MONOCHROME2_RELEASE_AT);
 add('pass','timezone','Your time zone',`${zone} · release shown as ${formatLocalRelease(at)||'the same as Sydney'}`);
 add('pass','display','Screen',`${win.innerWidth}×${win.innerHeight} @${win.devicePixelRatio}x · ${win.matchMedia?.('(pointer: coarse)').matches?'touch':'mouse'} · reduced motion ${win.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'ON':'off'}`);
 return out;
}

