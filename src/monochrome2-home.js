import './monochrome2-home.css';

/**
 * Monochrome 2 home screen (shown after the edit). Single Player starts Level 0 exactly as before;
 * Multiplayer opens the existing Monochrome 2 lobby and returns here on Back. Nothing else lives here.
 */
export function showMonochrome2Home({onSingle,onMulti,onBack}={}){
 const root=document.createElement('main');
 root.className='m2-home';root.setAttribute('aria-label','Monochrome 2 home');
 root.innerHTML='<div class="m2-home-bg" aria-hidden="true"></div><div class="m2-home-hum" aria-hidden="true"></div>'
  +'<section class="m2-home-panel"><p class="m2-home-kicker">LEVEL 0 · THE BACKROOMS</p><h1>MONOCHROME <b>2</b></h1>'
  +'<nav><button type="button" data-single>Single Player</button><button type="button" data-multi>Multiplayer</button></nav>'
  +'<p class="m2-home-note">NO EXIT. KEEP QUIET. HEADPHONES RECOMMENDED.</p></section>';
 document.body.classList.add('overlay-open');document.body.append(root);
 let closed=false;
 const close=()=>{if(closed)return;closed=true;root.remove();document.body.classList.remove('overlay-open');};
 const single=root.querySelector('[data-single]'),multi=root.querySelector('[data-multi]');
 single.addEventListener('click',()=>{root.hidden=true;onSingle?.({back:()=>{root.hidden=false;single.focus();},close});});
 multi.addEventListener('click',()=>{root.hidden=true;onMulti?.({back:()=>{root.hidden=false;multi.focus();},close});});
 single.focus();
 return {root,close};
}
