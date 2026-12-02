import * as THREE from 'three';
import {createFinalePlayer} from './finale-player.js';
import {loadPlayerAvatarAsset} from './player-avatar.js';
import {FINALE_SURFACE_EXIT_PLAYBACK_TIME} from './finale-state.js';
import './finale.css';
import './monochrome1-prologue.css';

const wait=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));

/**
 * Plays the reusable Monochrome 1 elevator finale as the automatic prologue
 * to Monochrome 2. It stops on the first step out of the elevator, before the
 * original "YOU ESCAPED. TOGETHER." title, then hands off under a black fade.
 */
export async function playMonochrome1Prologue({container=document.querySelector('#scene'),onContinue=()=>{}}={}){
 document.body.classList.add('monochrome1-prologue-active');
 const curtain=document.createElement('section');
 curtain.className='m1-prologue-curtain';
 curtain.setAttribute('aria-label','Monochrome 1 escape');
 const loading=document.createElement('div');
 loading.className='m1-prologue-loading';
 loading.innerHTML='<span>MONOCHROME</span><small>PREPARING THE ASCENT</small>';
 curtain.append(loading);
 document.body.append(curtain);

 let renderer=null,finale=null,cutting=false,settled=false,resolveCompletion;
 const completion=new Promise(resolve=>{resolveCompletion=resolve;});
 const disposePlayback=()=>{
  renderer?.setAnimationLoop(null);
  finale?.dispose();finale=null;
  if(renderer){
   renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();renderer=null;
  }
 };
 const removePageHide=()=>window.removeEventListener('pagehide',handlePageHide);
 const handlePageHide=()=>{
  if(settled)return;
  settled=true;disposePlayback();curtain.remove();document.body.classList.remove('monochrome1-prologue-active');resolveCompletion(false);
 };
 window.addEventListener('pagehide',handlePageHide,{once:true});

 const continueToSupplyRun=()=>{
  if(settled)return;
  settled=true;
  try{onContinue();}catch(error){console.error('Monochrome 2 supply run could not start after the prologue.',error);}
  document.body.classList.remove('monochrome1-prologue-active');
  curtain.classList.add('is-transparent');
  window.setTimeout(()=>{
   curtain.remove();removePageHide();resolveCompletion(true);
  },1100);
 };

 const cutToMessage=async()=>{
  if(cutting||settled)return;
  cutting=true;
  disposePlayback();
  curtain.classList.remove('is-transparent');
  await wait(1100);
  if(settled)return;
  const message=document.createElement('section');
  message.className='m1-prologue-message';
  message.setAttribute('role','status');
  message.setAttribute('aria-live','polite');
  message.innerHTML='<div class="m1-prologue-message__inner"><span class="m1-prologue-eyebrow">MONOCHROME 1</span><h1>YOU ESCAPED.</h1><span class="m1-prologue-rule" aria-hidden="true"></span><p>but there is more.</p></div>';
  curtain.replaceChildren(message);
  requestAnimationFrame(()=>message.classList.add('is-visible'));
  await wait(2350);
  if(settled)return;
  message.classList.remove('is-visible');
  await wait(350);
  continueToSupplyRun();
 };

 try{
  if(!container)throw new Error('The Monochrome 1 prologue has no scene container.');
  const asset=await loadPlayerAvatarAsset();
  if(settled)return false;
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.4));
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  // createFinalePlayer receives this renderer as borrowed, so it intentionally
  // does not mount the canvas itself. Mount it in the shared full-screen scene.
  container.append(renderer.domElement);

  const cast=[
   {id:'m1-prologue-runner',name:'Survivor 1',slot:0},
   {id:'m1-prologue-button',name:'Survivor 2',slot:1}
  ];
  finale=createFinalePlayer({
   container,renderer,asset,cast,
   runnerId:cast[0].id,buttonId:cast[1].id,
   endAt:FINALE_SURFACE_EXIT_PLAYBACK_TIME,
   showEndingTitle:false,
   onComplete:()=>{void cutToMessage();}
  });
  const startAt=performance.now();
  renderer.setAnimationLoop(()=>{
   if(!cutting&&!settled)finale?.sample((performance.now()-startAt)/1000);
  });
  requestAnimationFrame(()=>curtain.classList.add('is-transparent'));
  await wait(1150);
  if(!cutting&&!settled)loading.remove();
 }catch(error){
  console.warn('The Monochrome 1 prologue could not load; continuing to the Monochrome 2 supply run.',error);
  disposePlayback();
  if(!settled){
   const fallback=document.createElement('div');
   fallback.className='m1-prologue-message is-visible';
   fallback.textContent='preparing the next descent';
   curtain.replaceChildren(fallback);
   await wait(900);
   continueToSupplyRun();
  }
 }
 return completion;
}
