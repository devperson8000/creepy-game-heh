/**
 * The edit that follows the Monochrome 2 cinematic: the original hazmat survivor goes through the
 * no-clip wall into the Backrooms and becomes the new Monochrome 2 character.
 *
 * The file is `public/video/monochrome2-edit.mp4` (H.264 + AAC, remuxed so it streams: metadata at the front).
 * To replace it, overwrite that file (or add a new one and change `src`); `tests/monochrome2-launch-test.test.js`
 * checks that the file exists, is an MP4, streams, and is under the 90 MB uploader limit. While `src` is null
 * nothing plays and the flow carries straight on.
 * The player cannot skip it: no controls, no seeking, no click-through. If it fails to load or start within
 * `startTimeoutMs` the player is let in for this visit and sees it again next time.
 */
export const MONOCHROME2_EDIT=Object.freeze({src:'/video/monochrome2-edit.mp4',poster:null,startTimeoutMs:15000});

const OVERLAY='position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;align-items:center;justify-content:center;';
const VIDEO='width:100%;height:100%;object-fit:contain;background:#000;';
const CONTINUE='position:absolute;left:50%;bottom:9vh;transform:translateX(-50%);padding:14px 28px;background:#000;color:#e8e3c8;border:1px solid #e8e3c8;font:12px "Courier New",monospace;letter-spacing:.24em;cursor:pointer;';

/** Preloads the edit while the cinematic plays, so the cut to it is instant. */
export function prepareMonochrome2Edit({config=MONOCHROME2_EDIT,doc=globalThis.document,host=doc?.body}={}){
 if(!config?.src||!doc)return {configured:false,play:async()=>'absent',dispose(){}};
 const overlay=doc.createElement('div'),video=doc.createElement('video');
 overlay.className='m2-edit';overlay.style.cssText=OVERLAY;overlay.setAttribute('role','presentation');
 video.style.cssText=VIDEO;video.preload='auto';video.playsInline=true;video.controls=false;video.disablePictureInPicture=true;video.muted=false;video.src=config.src;
 if(config.poster)video.poster=config.poster;
 video.setAttribute('playsinline','');video.setAttribute('controlslist','nodownload noplaybackrate nofullscreen');
 for(const type of ['contextmenu','click','dblclick','keydown'])overlay.addEventListener(type,event=>event.preventDefault());
 overlay.append(video);
 let started=null,done=false,button=null,watchdog=null;
 const dispose=()=>{
  done=true;clearTimeout(watchdog);overlay.remove();
  try{video.pause();video.removeAttribute('src');video.load?.();}catch{}
 };
 /** Resolves 'played' once it ends, or 'failed' if it could not start or errored. */
 function play({onPlaying}={}){
  if(started)return started;
  started=new Promise(resolve=>{
   const finish=outcome=>{if(done)return;dispose();resolve(outcome);};
   video.addEventListener('ended',()=>finish('played'));
   video.addEventListener('error',()=>finish('failed'));
   video.addEventListener('playing',()=>{clearTimeout(watchdog);button?.remove();button=null;try{onPlaying?.();}catch(error){console.error(error);}},{once:true});
   host.append(overlay);
   watchdog=setTimeout(()=>{if(video.paused&&!button)finish('failed');},config.startTimeoutMs??15000);
   const attempt=()=>{try{const result=video.play();return result?.then?result:Promise.resolve();}catch(error){return Promise.reject(error);}};
   attempt().catch(()=>{
    // The browser refused to start it with sound: one click starts it, and that click cannot skip anything.
    if(done)return;clearTimeout(watchdog);
    button=doc.createElement('button');button.type='button';button.textContent='CONTINUE';button.style.cssText=CONTINUE;
    button.addEventListener('click',event=>{event.stopPropagation();button.disabled=true;attempt().catch(()=>finish('failed'));});
    overlay.append(button);
   });
  });
  return started;
 }
 return {configured:true,play,dispose};
}
