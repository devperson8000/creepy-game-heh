import {MONOCHROME2_HOME} from './monochrome-entry.js';
import {runEntry,completeIntro} from './monochrome2-flow.js';
import {introSeen} from './monochrome2-seen.js';
import {prepareMonochrome2Edit} from './monochrome2-edit.js';
import {monochrome2Release} from './monochrome2-release.js';
import {createWarmer,LEVEL0_ASSETS} from './monochrome2-warm.js';
import {readRehearsal} from './monochrome2-rehearsal.js';
import {CLEAN_LAUNCH} from './launch-mode.js';
import {getSupplyRun} from './monochrome2-supply-run.js';
import {getCountdownStage} from './monochrome2-countdown-stage.js';

const TITLE='MONOCHROME 2 — In the Backrooms';
const fatal=error=>{
 console.error(error);
 const message=document.querySelector('#error');
 if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}
};
/** Same page, new address: `/` plus whatever the visit carried (an invite's ?join=, for one). */
const setAddress=path=>{try{history.replaceState(history.state,'',path+location.search+location.hash);}catch{}};
async function startLevel(){
 const {startMonochrome2Play}=await import('./monochrome2-play.js');
 return startMonochrome2Play({alreadyReleased:true});
}
/** After the edit (and for returning players): the Monochrome 2 home screen, then Level 0 or the existing lobby. */
async function startPlay(){
 if(new URLSearchParams(location.search).has('join'))return startLevel(); // an invite goes straight in, as before
 const {showMonochrome2Home}=await import('./monochrome2-home.js');
 return new Promise(resolve=>{
  const done=game=>resolve(game);
  showMonochrome2Home({
   onSingle:()=>startLevel().then(done).catch(fatal),
   onMulti:async({back,close})=>{
    const [{createBackroomsLobby},{startBackrooms}]=await Promise.all([import('./backrooms-lobby.js'),import('./backrooms.js')]);
    createBackroomsLobby({variant:'monochrome2',onClose:back,onStart:data=>{close();done(startBackrooms(document.querySelector('#scene'),{...data,variant:'monochrome2'}));}});
   }
  });
 });
}
/** Install the title-card handoff; after the player enters, play the edit before starting Level 0. */
async function wireFinish(runtime){
 const {installMonochrome2Handoff}=await import('./monochrome2-handoff.js');
 const edit=prepareMonochrome2Edit(); // preloads while the cinematic plays
 installMonochrome2Handoff(runtime,{start:async()=>{
  const {game}=await completeIntro({runtime,edit,seen:introSeen,startPlay,setAddress});
  return game;
 }});
}
/** At zero, open the supply run in this same page without a Play button or a full page reload. */
export async function openMonochrome2InPlace({closeHome}={}){
 try{
  await getSupplyRun().open({closeHome,afterBegin:runtime=>{
   document.title=TITLE;window.monochrome2Intro=runtime;setAddress(MONOCHROME2_HOME);
   void wireFinish(runtime).catch(fatal);
   getCountdownStage().hide({fade:true});
  }});
 }catch(error){console.error(error);location.assign('/');}
}
/** A fresh visitor after release gets the supply run automatically. */
async function introRequired(){
 document.title=TITLE;
 const {startMonochrome2Intro}=await import('./monochrome2-intro.js');
 const runtime=startMonochrome2Intro({supplyRun:true,autoplay:true});
 window.monochrome2Intro=runtime;
 void createWarmer({assets:LEVEL0_ASSETS,importers:[()=>import('./monochrome2-play.js')]}).warm();
 await wireFinish(runtime);
}
/** Before release, /monochrome2 remains a cinematic preview; entering after release uses the edit handoff. */
async function introPreview(){
 document.title=TITLE;
 const {startMonochrome2Intro}=await import('./monochrome2-intro.js');
 const runtime=startMonochrome2Intro();
 window.monochrome2Intro=runtime;
 await wireFinish(runtime);
}
export function startFront({pathname=location.pathname}={}){
 if(!CLEAN_LAUNCH&&readRehearsal())void import('./monochrome2-rehearsal-banner.js').then(({startRehearsalBanner})=>startRehearsalBanner({seen:introSeen})).catch(()=>{});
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
