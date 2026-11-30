import {MONOCHROME2_HOME} from './monochrome-entry.js';
import {runEntry,completeIntro} from './monochrome2-flow.js';
import {introSeen} from './monochrome2-seen.js';
import {prepareMonochrome2Edit} from './monochrome2-edit.js';
import {monochrome2Release} from './monochrome2-release.js';
import {createWarmer,LEVEL0_ASSETS} from './monochrome2-warm.js';

const TITLE='MONOCHROME 2 — In the Backrooms';

const fatal=error=>{
 console.error(error);
 const message=document.querySelector('#error');
 if(message){message.hidden=false;message.style.display='block';message.textContent='Monochrome could not start. Please reload the page.';}
};
/** Keep the root address and any invite query/hash while the intro hands over to Level 0. */
const setAddress=path=>{try{history.replaceState(history.state,'',path+location.search+location.hash);}catch{}};

async function startPlay(){
 const {startMonochrome2Play}=await import('./monochrome2-play.js');
 return startMonochrome2Play({alreadyReleased:true});
}

/** Cinematic, then the edit, then Level 0 at /: required once after release. */
async function introRequired(){
 document.title=TITLE;
 const {startMonochrome2Intro}=await import('./monochrome2-intro.js');
 const edit=prepareMonochrome2Edit();
 void createWarmer({assets:LEVEL0_ASSETS,importers:[()=>import('./monochrome2-play.js')]}).warm();
 const runtime=startMonochrome2Intro({mandatory:true});
 window.monochrome2Intro=runtime;
 runtime.onFinish(()=>{
  completeIntro({runtime,edit,seen:introSeen,startPlay,setAddress}).then(({game})=>{window.monochrome2=game;}).catch(fatal);
 });
}

export function startFront({pathname=location.pathname}={}){
 if(import.meta.env?.DEV&&new URLSearchParams(location.search).has('releaseIn'))introSeen.clear();
 return runEntry({
  pathname,release:monochrome2Release,seen:introSeen,setAddress,
  views:{
   monochrome1:()=>import('./main.js'),
   introRequired,
   play:async()=>{window.monochrome2=await startPlay();}
  }
 }).catch(fatal);
}
export {MONOCHROME2_HOME};
