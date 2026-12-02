import './monochrome2-home.css';

/**
 * Monochrome 2 home screen. The two mode buttons deliberately retain their existing
 * callbacks and { back, close } contract so the single-player staging room and
 * multiplayer lobby continue to open exactly as before.
 */
export function showMonochrome2Home({onSingle,onMulti,onBack}={}){
 const root=document.createElement('main');
 root.className='m2-home';
 root.setAttribute('aria-label','Monochrome 2 home');
 root.innerHTML=
  '<div class="m2-home-world" aria-hidden="true">'+
   '<div class="m2-home-corridor"></div>'+
   '<div class="m2-home-door"><i></i></div>'+
   '<div class="m2-home-floor"></div>'+
   '<div class="m2-home-light"></div>'+
  '</div>'+
  '<div class="m2-home-vignette" aria-hidden="true"></div>'+
  '<div class="m2-home-shell">'+
   '<header class="m2-home-header">'+
    '<div class="m2-home-brand"><span class="m2-home-mark">M</span><span>MONOCHROME ARCHIVE<small>FIELD RECORDING / 002</small></span></div>'+
    '<div class="m2-home-signal"><i></i><span>TRANSMISSION ACTIVE</span><b>LEVEL 0</b></div>'+
   '</header>'+
   '<div class="m2-home-content">'+
    '<section class="m2-home-copy">'+
     '<p class="m2-home-kicker">THE BACKROOMS <span>/</span> SECTOR 00</p>'+
     '<h1>MONOCHROME<span class="m2-home-two">2</span></h1>'+
     '<div class="m2-home-rule"><i></i></div>'+
     '<p class="m2-home-tagline">YOU ARE NOT WHERE YOU LEFT.</p>'+
     '<p class="m2-home-description">The lights are still on. The halls are still changing. Find your way through Level 0.</p>'+
     '<div class="m2-home-coordinates"><span>LOCATION <b>UNKNOWN</b></span><span>EXIT <b>NOT FOUND</b></span></div>'+
    '</section>'+
    '<nav class="m2-home-modes" aria-label="Choose game mode">'+
     '<p class="m2-home-select-label">SELECT ENTRY POINT</p>'+
     '<button type="button" class="m2-home-mode" data-single>'+
      '<span class="m2-home-mode-index">01 <i>/</i> SOLO</span>'+
      '<span class="m2-home-mode-main"><strong>Single Player</strong><i aria-hidden="true"></i></span>'+
      '<span class="m2-home-mode-detail">Enter the halls alone.</span>'+
     '</button>'+
     '<button type="button" class="m2-home-mode" data-multi>'+
      '<span class="m2-home-mode-index">02 <i>/</i> CO-OP</span>'+
      '<span class="m2-home-mode-main"><strong>Multiplayer</strong><i aria-hidden="true"></i></span>'+
      '<span class="m2-home-mode-detail">Find your team. Stay together.</span>'+
     '</button>'+
     '<p class="m2-home-mode-foot">ALL PATHS LEAD SOMEWHERE.</p>'+
    '</nav>'+
   '</div>'+
   '<footer class="m2-home-footer"><span>MONOCHROME 2 <i>—</i> IN THE BACKROOMS</span><span>HEADPHONES RECOMMENDED <b>●</b></span></footer>'+
  '</div>';
 document.body.classList.add('overlay-open');
 document.body.append(root);
 let closed=false;
 const close=()=>{if(closed)return;closed=true;root.remove();document.body.classList.remove('overlay-open');};
 const back=button=>()=>{root.hidden=false;button.focus();};
 const single=root.querySelector('[data-single]'),multi=root.querySelector('[data-multi]');
 single.addEventListener('click',()=>{root.hidden=true;onSingle?.({back:back(single),close});});
 multi.addEventListener('click',()=>{root.hidden=true;onMulti?.({back:back(multi),close});});
 single.focus();
 return {root,close};
}
