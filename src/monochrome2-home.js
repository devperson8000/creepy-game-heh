import * as T from 'three';
import {createBackroomsWorld} from './backrooms-world.js';
import './monochrome2-home.css';
import {decorateMonochrome2Home} from './monochrome2-home-festive.js';

/**
 * Render a still from the real Level 0 world for the menu backdrop.
 * This deliberately uses the same world builder, textures, lighting and spawn as gameplay.
 */
function renderLevelZeroBackdrop(image){
 let world,renderer;
 try{
  world=createBackroomsWorld();
  renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true,powerPreference:'low-power'});
  renderer.setPixelRatio(1);
  const width=window.innerWidth||1280,height=window.innerHeight||720;
  const scale=Math.min(1.25,1800/Math.max(width,height));
  const renderWidth=Math.max(1,Math.round(width*scale));
  const renderHeight=Math.max(1,Math.round(height*scale));
  renderer.setSize(renderWidth,renderHeight,false);
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.12;

  const pose=world.map.spawn;
  const viewer={x:pose.x,z:pose.z,y:0};
  const camera=new T.PerspectiveCamera(68,renderWidth/renderHeight,.06,120);
  camera.position.set(pose.x,1.68,pose.z);
  camera.rotation.order='YXZ';
  camera.rotation.set(0,pose.yaw,0);
  world.update(0,viewer,true,1,false);
  renderer.render(world.scene,camera);
  image.src=renderer.domElement.toDataURL('image/jpeg',.93);
 }catch(error){
  console.warn('Could not render the Level 0 menu backdrop.',error);
 }finally{
  world?.dispose();
  renderer?.dispose();
  renderer?.forceContextLoss();
 }
}

/**
 * Monochrome 2 home screen. Keep the existing callbacks and { back, close } contract:
 * Single Player still opens its staging room and Multiplayer still opens the existing lobby.
 */
export function showMonochrome2Home({onSingle,onMulti,onBack}={}){
 const root=document.createElement('main');
 root.className='m2-home';
 root.setAttribute('aria-label','Monochrome 2 home');
 root.innerHTML=
  '<img class="m2-home-background" alt="" aria-hidden="true">'+
  '<div class="m2-home-atmosphere" aria-hidden="true"></div>'+
  '<section class="m2-home-menu" aria-label="Monochrome 2 menu">'+
   '<div class="m2-home-sign-edge" aria-hidden="true"></div>'+
   '<div class="m2-home-sign-meta"><span>LEVEL 0</span><span>NO EXIT FOUND</span></div>'+
   '<p class="m2-home-kicker">YOU HAVE ENTERED</p>'+
   '<h1>MONOCHROME <em>2</em></h1>'+
   '<p class="m2-home-world-name">THE BACKROOMS</p>'+
   '<div class="m2-home-divider"><i></i></div>'+
   '<p class="m2-home-description">The halls keep going. The lights keep humming. Something is moving out there.</p>'+
   '<nav class="m2-home-options" aria-label="Choose game mode">'+
    '<button type="button" class="m2-home-option m2-home-option-primary" data-single>'+
     '<span class="m2-home-option-number">01</span>'+
     '<span class="m2-home-option-copy"><strong>Single Player</strong><small>ENTER THE HALLS ALONE</small></span>'+
     '<span class="m2-home-option-arrow" aria-hidden="true">↗</span>'+
    '</button>'+
    '<button type="button" class="m2-home-option" data-multi>'+
     '<span class="m2-home-option-number">02</span>'+
     '<span class="m2-home-option-copy"><strong>Multiplayer</strong><small>FIND YOUR WAY TOGETHER</small></span>'+
     '<span class="m2-home-option-arrow" aria-hidden="true">↗</span>'+
    '</button>'+
   '</nav>'+
   '<div class="m2-home-sign-footer"><span>KEEP MOVING</span><span>DON’T FOLLOW THE HUM</span></div>'+
  '</section>'+
  '<div class="m2-home-corner-note" aria-hidden="true"><span>PROPERTY OF NO ONE</span><i></i><span>ROOM COUNT: UNKNOWN</span></div>';
 document.body.classList.add('overlay-open');
 document.body.append(root);
 decorateMonochrome2Home(root);
 renderLevelZeroBackdrop(root.querySelector('.m2-home-background'));

 let closed=false;
 const close=()=>{if(closed)return;closed=true;root.remove();document.body.classList.remove('overlay-open');};
 const back=button=>()=>{root.hidden=false;button.focus();};
 const single=root.querySelector('[data-single]'),multi=root.querySelector('[data-multi]');
 single.addEventListener('click',()=>{root.hidden=true;onSingle?.({back:back(single),close});});
 multi.addEventListener('click',()=>{root.hidden=true;onMulti?.({back:back(multi),close});});
 single.focus();
 return {root,close};
}
