import './monochrome2-home.css';

/**
 * Monochrome 2 home screen. Keep the existing callbacks and { back, close } contract:
 * Single Player still opens its staging room and Multiplayer still opens the existing lobby.
 */
export function showMonochrome2Home({onSingle,onMulti,onBack}={}){
 const root=document.createElement('main');
 root.className='m2-home';
 root.setAttribute('aria-label','Monochrome 2 home');
 root.innerHTML=
  '<div class="m2-home-world" aria-hidden="true">'+
   '<div class="m2-room-ceiling"><i></i><i></i><i></i><i></i></div>'+
   '<div class="m2-room-wall m2-room-wall-left"></div>'+
   '<div class="m2-room-back-wall"><div class="m2-room-door"><i></i></div></div>'+
   '<div class="m2-room-wall m2-room-wall-right"></div>'+
   '<div class="m2-room-floor"></div>'+
   '<div class="m2-room-pipes"></div>'+
  '</div>'+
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
 let closed=false;
 const close=()=>{if(closed)return;closed=true;root.remove();document.body.classList.remove('overlay-open');};
 const back=button=>()=>{root.hidden=false;button.focus();};
 const single=root.querySelector('[data-single]'),multi=root.querySelector('[data-multi]');
 single.addEventListener('click',()=>{root.hidden=true;onSingle?.({back:back(single),close});});
 multi.addEventListener('click',()=>{root.hidden=true;onMulti?.({back:back(multi),close});});
 single.focus();
 return {root,close};
}
