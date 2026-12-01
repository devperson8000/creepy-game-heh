import {MONOCHROME2_HOME} from './monochrome-entry.js';
import {runEntry,completeIntro} from './monochrome2-flow.js';
import {introSeen} from './monochrome2-seen.js';
import {prepareMonochrome2Edit} from './monochrome2-edit.js';
import {monochrome2Release} from './monochrome2-release.js';
import {createWarmer,LEVEL0_ASSETS} from './monochrome2-warm.js';
import {readRehearsal} from './monochrome2-rehearsal.js';

const TITLE='MONOCHROME 2 — In the Backrooms';

const fatal=error=>{
 console.error(error);
 const message=document.querySelector('#error');
 if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}
};
/** Same page, new address: `/` plus whatever the visit carried (an invite's ?join=, for one). */
const setAddress=path=>{try{history.replaceState(history.state,'',path+location.search+location.hash);}catch{}};

async function startPlay(){
 const {startMonochrome2Play}=await import('./monochrome2-play.js');
 return startMonochrome2Play({alreadyReleased:true});
}

/** Cinematic, then the edit, then Level 0 at `/`: required once after the release. */
async function introRequired(){
 document.title=TITLE;
 const {startMonochrome2Intro}=await import('./monochrome2-intro.js');
 const edit=prepareMonochrome2Edit();
 // While the cinematic plays, fetch what Level 0 needs so the cut into it is instant.
 void createWarmer({assets:LEVEL0_ASSETS,importers:[()=>import('./monochrome2-play.js')]}).warm();
 const runtime=startMonochrome2Intro({mandatory:true});
 window.monochrome2Intro=runtime;
 runtime.onFinish(()=>{
  completeIntro({runtime,edit,seen:introSeen,startPlay,setAddress}).then(({game})=>{window.monochrome2=game;}).catch(fatal);
 });
}

/** The cinematic as a preview before the release; its Enter button goes through the edit once the release opens. */
async function introPreview(){
 document.title=TITLE;
 const {startMonochrome2Intro}=await import('./monochrome2-intro.js');
 const runtime=startMonochrome2Intro();
 window.monochrome2Intro=runtime;
 const {installMonochrome2Handoff}=await import('./monochrome2-handoff.js');
 installMonochrome2Handoff(runtime,{enter:async rt=>{
  const {game}=await completeIntro({runtime:rt,edit:prepareMonochrome2Edit(),seen:introSeen,startPlay,setAddress});
  return game;
 }});
}

export function startFront({pathname=location.pathname}={}){
 // A launch rehearsal (armed on /testlaunch) shows a small pill so the pretend clock is never mistaken for the real one.
 if(readRehearsal())void import('./monochrome2-rehearsal-banner.js').then(({startRehearsalBanner})=>startRehearsalBanner({seen:introSeen})).catch(()=>{});
 // Development rehearsal (`?releaseIn=20`): start from a clean slate so the whole flow can be replayed.
 if(import.meta.env?.DEV&&new URLSearchParams(location.search).has('releaseIn'))introSeen.clear();
 return runEntry({
  pathname,release:monochrome2Release,seen:introSeen,setAddress,
  views:{
   monochrome1:()=>import('./main.js'),
   sealed:async()=>{const {waitForMonochrome2Release}=await import('./monochrome2-gate.js');await waitForMonochrome2Release(monochrome2Release);},
   introRequired,introPreview,
   play:async()=>{window.monochrome2=await startPlay();}
  }
 }).catch(fatal);
}
export {MONOCHROME2_HOME};
