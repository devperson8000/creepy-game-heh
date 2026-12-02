import {monochrome2Release} from './monochrome2-release.js';
import {readReleaseClock} from './monochrome2-clock.js';
import {createCountdown,createAutoOpenGuard,describeClock,describeStage,partsText,spokenTime,formatLocalRelease} from './monochrome2-countdown.js';
import {getCountdownStage} from './monochrome2-countdown-stage.js';
import {unlockMonochrome2Audio,userHasInteracted} from './monochrome2-audio-unlock.js';
import {getSupplyRun} from './monochrome2-supply-run.js';
import {createWarmer,shouldWarm} from './monochrome2-warm.js';

const el=(tag,className,text)=>{const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=text;return n;};
const UNITS=[['days','DAYS'],['hours','HOURS'],['minutes','MIN'],['seconds','SEC']];

/**
 * The home-screen panel: a live countdown to Monochrome 2. When it reaches zero a home screen at `/` opens
 * Monochrome 2 by itself (the cinematic, then the edit); anywhere else, or in a co-op waiting room, it shows a
 * Play button instead so nobody is pulled out of something they are doing.
 */
export function createReleasePanel({canOpen=()=>true,isHome=()=>location.pathname==='/',open=()=>location.assign('/'),release=monochrome2Release,guard=createAutoOpenGuard(),now=Date.now,timers={},stage=getCountdownStage({onUnlock:()=>unlockMonochrome2Audio(),onHidden:()=>{getSupplyRun().release();}}),prepare=()=>{getSupplyRun().prepare().catch(error=>console.warn('The supply run could not be prepared:',error));},interacted=userHasInteracted,warmer=createWarmer({importers:[()=>import('./monochrome2-intro.js'),()=>import('./monochrome2-play.js')]})}={}){
 const node=el('aside','lobby-coming-soon');node.setAttribute('aria-label','Upcoming Monochrome update');
 const meta=el('div','lobby-coming-soon-meta'),kicker=el('span','lobby-coming-soon-kicker');
 const bars=el('span','lobby-coming-soon-signal');bars.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)bars.append(el('i'));
 meta.append(kicker,bars);
 const title=el('h2');
 const timer=el('div','lobby-countdown');timer.setAttribute('role','timer');timer.setAttribute('aria-live','off');
 const cells={};
 UNITS.forEach(([unit,label],i)=>{
  if(i){const sep=el('span','lobby-countdown-sep',':');sep.setAttribute('aria-hidden','true');timer.append(sep);}
  const cell=el('span','lobby-countdown-cell'),value=el('b','','00');cell.append(value,el('i','',label));cells[unit]=value;timer.append(cell);
 });
 const copy=el('p','lobby-coming-soon-copy'),local=el('p','lobby-coming-soon-local');local.hidden=true;
 const play=el('button','lobby-button lobby-button-primary lobby-play-monochrome2','Play Monochrome 2');play.type='button';play.id='lobby-play-monochrome2';play.hidden=true;
 play.addEventListener('click',()=>open());
 const footer=el('div','lobby-coming-soon-footer');footer.append(el('span','','LEVEL 0'),el('span','','ARCHIVE 02'));
 node.append(meta,title,timer,copy,local,footer,play);

 const read=()=>readReleaseClock({sample:()=>release.sample(),now:now()});
 const willOpen=()=>isHome()&&canOpen()&&guard.allow();
 let lastMinute='',lastLocal=null,disposed=false,waitingForVisible=false,stagePrepared=false;
 function draw(clock){
  const view=describeClock(clock,{auto:willOpen()});
  node.dataset.state=view.state;kicker.textContent=view.kicker;title.textContent=view.title;copy.textContent=view.copy;
  timer.hidden=!view.parts;play.hidden=!view.showPlay;
  if(view.parts){
   const text=partsText(view.parts);for(const [unit]of UNITS)if(cells[unit].textContent!==text[unit])cells[unit].textContent=text[unit];
   const minute=`${text.days}${text.hours}${text.minutes}`;
   if(minute!==lastMinute){lastMinute=minute;timer.setAttribute('aria-label','Monochrome 2 opens in '+spokenTime(view.parts));}
  }
  if(clock.releaseAt!==lastLocal){
   lastLocal=clock.releaseAt;const text=formatLocalRelease(clock.releaseAt);
   local.hidden=!text||view.state==='open'||view.state==='opening';if(text)local.textContent='IN YOUR TIME · '+text;
  }
 }
 function navigate(){
  if(disposed)return;
  if(!willOpen()){draw(read());return;}
  if(document.visibilityState!=='visible'){waitingForVisible=true;return;}   // a hidden tab opens when its player comes back
  guard.record();open();
 }
 // The last minute takes over the whole screen, but only where this page will open Monochrome 2 by itself.
 function drawStage(clock){
  const view=willOpen()?describeStage(clock,{soundReady:interacted()}):null;
  // The first time the stage shows, start loading the supply run and hold it, so it can begin the instant the time is up.
  if(view&&!stagePrepared){stagePrepared=true;prepare();}
  if(view)stage.show(view);else stage.hide();
 }
 const countdown=createCountdown({
  read,jitterMs:0,...timers,   // opening in place needs no spreading: nothing is fetched at zero
  onTick:clock=>{draw(clock);drawStage(clock);if(shouldWarm(clock)&&!warmer.started)void warmer.warm();},
  onOpen:navigate
 });
 const onVisible=()=>{
  if(document.visibilityState!=='visible')return;
  if(waitingForVisible){waitingForVisible=false;navigate();}else countdown.poke();
 };
 const off=release.subscribe(()=>countdown.poke());
 document.addEventListener('visibilitychange',onVisible);
 draw(read());countdown.start();void release.start();
 return {node,dispose(){disposed=true;countdown.stop();off();document.removeEventListener('visibilitychange',onVisible);stage.hide();}};
}
