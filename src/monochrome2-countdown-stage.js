/**
 * (Its stylesheet, monochrome2-countdown-stage.css, is imported by lobby-menu.js so this module stays testable in Node.)
 * The last minute: the home screen gives way to one huge full-screen number. It is shared by the whole page, so the
 * menu re-rendering (which rebuilds its panel) does not make it flicker: hiding waits a moment, and showing again
 * inside that moment simply keeps it.
 */
const el=(doc,tag,className,text)=>{const node=doc.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
export const HIDE_DELAY_MS=160;
export const FADE_MS=750;

export function createCountdownStage({doc=document,setTimer=(fn,ms)=>setTimeout(fn,ms),clearTimer=id=>clearTimeout(id),onUnlock=()=>{},onHidden=()=>{}}={}){
 const node=el(doc,'div','m2-stage');node.setAttribute('role','timer');node.setAttribute('aria-label','Time until Monochrome 2 opens');node.hidden=true;
 const inner=el(doc,'div','m2-stage-inner');
 const kicker=el(doc,'p','m2-stage-kicker'),number=el(doc,'div','m2-stage-number','60'),unit=el(doc,'p','m2-stage-unit'),copy=el(doc,'p','m2-stage-copy');
 const sound=el(doc,'button','m2-stage-sound','CLICK ANYWHERE FOR SOUND');sound.type='button';sound.hidden=true;
 const live=el(doc,'p','m2-stage-live');live.setAttribute('aria-live','assertive');live.setAttribute('role','status');
 number.setAttribute('aria-hidden','true');
 inner.append(kicker,number,unit,copy,sound);node.append(inner,live);
 let visible=false,hideTimer=null,lastNumber='';
 const activate=()=>{try{onUnlock();}catch{}sound.hidden=true;};
 node.addEventListener('pointerdown',activate);node.addEventListener('keydown',activate);
 return {
  node,
  get visible(){return visible;},
  /** Show (or keep showing) the stage with the given view from describeStage(). */
  show(view){
   if(!view)return;
   const leaving=hideTimer!==null;
   if(leaving){clearTimer(hideTimer);hideTimer=null;}
   if(leaving&&visible)node.classList.add('is-on');   // a fade that was under way is cancelled
   if(!visible){
    visible=true;if(!node.isConnected)(doc.body??doc).append(node);node.hidden=false;
    // Next frame, so the fade-in runs from the hidden state.
    (doc.defaultView?.requestAnimationFrame??(fn=>fn()))(()=>{if(visible)node.classList.add('is-on');});
    doc.documentElement?.classList?.add('m2-stage-open');
   }
   node.dataset.phase=view.phase;kicker.textContent=view.kicker;unit.textContent=view.unit;copy.textContent=view.copy;
   if(view.number!==lastNumber){lastNumber=view.number;number.textContent=view.number;node.classList.remove('is-tick');void node.offsetWidth;node.classList.add('is-tick');}
   sound.hidden=!view.soundPrompt;
   if(view.announce&&live.textContent!==view.announce)live.textContent=view.announce;
  },
  /** Leave the stage: after a short grace by default (so a menu re-render does not flash it), or fading out. */
  hide({immediate=false,fade=false}={}){
   if(!visible)return;
   const finish=()=>{hideTimer=null;visible=false;node.classList.remove('is-on');node.hidden=true;node.remove();doc.documentElement?.classList?.remove('m2-stage-open');lastNumber='';try{onHidden();}catch{}};
   if(hideTimer!==null)clearTimer(hideTimer);
   if(immediate){hideTimer=null;finish();}
   else if(fade){node.classList.remove('is-on');hideTimer=setTimer(finish,FADE_MS);}   // dissolves into whatever is underneath
   else hideTimer=setTimer(finish,HIDE_DELAY_MS);
  },
  dispose(){if(hideTimer!==null){clearTimer(hideTimer);hideTimer=null;}visible=false;node.remove();doc.documentElement?.classList?.remove('m2-stage-open');}
 };
}

let shared=null;
/** The one stage for this page. */
export function getCountdownStage(options){return shared??=createCountdownStage(options);}
export function resetSharedStageForTests(){shared?.dispose();shared=null;}
