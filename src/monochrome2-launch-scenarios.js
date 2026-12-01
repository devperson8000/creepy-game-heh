import {MONOCHROME2_EDIT} from './monochrome2-edit.js';
import {MONOCHROME2_RELEASE_AT,parseReleaseAt} from './monochrome2-release-time.js';
import {armRehearsal,disarmRehearsal,REHEARSAL_SEEN_KEY} from './monochrome2-rehearsal.js';
import {createIntroSeen} from './monochrome2-seen.js';
import {formatLocalRelease} from './monochrome2-countdown.js';

/** The launch rehearsal scenarios, the by-eye checklist, and the checks that only a browser can run. No CSS or page code here, so it is unit-tested. */
export const MANUAL_KEY='monochrome2.launch-manual-ticks';

/** Each scenario arms a rehearsal, sets what the browser remembers, and opens the real page a player would use. */
export const SCENARIOS=Object.freeze([
 {id:'first-visit',title:'First-time player, everything healthy',mode:'server',open:'input',seen:'clear',path:'/',
  expect:['The Monochrome 1 home screen shows the countdown ticking, with the date and an "IN YOUR TIME" line.','At zero the panel says "Monochrome 2 is opening" and the page reloads by itself within about 2 seconds.','The cinematic start screen appears. PLAY CINEMATIC runs it with no replay button, ending on the title card.','The edit then plays full-screen on its own: no controls, no skip, with sound (or a CONTINUE button if the browser blocks sound).','Level 0 starts with the address bar showing /.','The "Original game" link on the start panel goes to /monochrome1.']},
 {id:'outage',title:'First-time player, release server is down',mode:'outage',open:'input',seen:'clear',path:'/',
  expect:['The countdown still runs (counting on the release time built into the app).','It opens about 15 seconds AFTER zero, not at zero.','Everything after that is the same as the healthy first visit.']},
 {id:'returning',title:'Returning player (has seen the intro)',mode:'server',open:0,seen:'mark',path:'/',
  expect:['/ goes straight to Level 0: no home screen, no cinematic, no edit.','The address bar shows /.']},
 {id:'old-link',title:'Old Monochrome 2 invite link, never seen the intro',mode:'server',open:0,seen:'clear',path:'/monochrome2/play?join=TEST',
  expect:['The cinematic and the edit run first, then Level 0.','The address ends up as /?join=TEST (the invite code survives the trip).','Open /monochrome2/play again afterwards: it moves you to / and goes straight to Level 0.']},
 {id:'monochrome1',title:'Someone on /monochrome1 when it opens',mode:'server',open:'input',seen:'clear',path:'/monochrome1',
  expect:['The countdown shows on the Monochrome 1 menu.','At zero the page does NOT reload: it says "Monochrome 2 is out" and shows a Play Monochrome 2 button.','The button takes you to / and into the cinematic.']},
 {id:'sealed',title:'Waiting on the sealed screen when it opens',mode:'server',open:'input',seen:'clear',path:'/monochrome2/play',
  expect:['The sealed screen shows the release label.','When it opens you go through the cinematic and the edit, never straight into the game.']},
 {id:'preview',title:'Preview before release (/monochrome2)',mode:'server',open:600,seen:'clear',path:'/monochrome2',
  expect:['The cinematic can be watched, and its ENTER LEVEL 0 button is disabled and shows the countdown.','If you wait for the opening and then press it, the edit plays first, then Level 0.']}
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
 {group:'Home screen',items:['The countdown digits tick every second and never jump or flicker','The date line and the "IN YOUR TIME" line read correctly','The last minute turns pale yellow, with no flashing','It looks right on a phone in portrait','It looks right on a phone in landscape']},
 {group:'Opening',items:['At zero the page reopens by itself within about 2 seconds','A tab in the background opens when you come back to it','A co-op waiting room is NOT pulled away at zero','/monochrome1 shows a Play button at zero instead of reloading']},
 {group:'Cinematic',items:['The start screen appears and PLAY CINEMATIC works','Sound plays','There is no replay button, and it ends on the title card','The edit starts by itself right after']},
 {group:'The edit',items:['It plays full-screen with no controls and cannot be skipped','Picture and sound stay in sync','If sound is blocked, the CONTINUE button works','After it ends, Level 0 appears within about a second','The hazmat at the end of the edit matches the character you spawn as']},
 {group:'Level 0',items:['The address bar shows /','The start panel appears and ENTER works','The Original game link goes to /monochrome1','The Bacteria appears and its jumpscare plays on a catch']},
 {group:'Returning and new visitors',items:['A second visit skips straight to Level 0','A private window shows the cinematic and the edit again']},
 {group:'Devices and networks',items:['Desktop Chrome','Safari','Firefox','iPhone','Android','Throttled to Slow 4G: the edit still starts within a few seconds']}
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

