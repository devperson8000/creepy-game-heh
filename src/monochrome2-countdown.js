import {countdownParts} from './monochrome2-release.js';

export const RELEASE_DATE_COPY='WEDNESDAY 02 DECEMBER 2026 · 6:00 PM SYDNEY (AEDT)';
export const NEAR_MS=60000;
/** At the moment of release every open home screen would reload at once; this spreads them over a couple of seconds. */
export const OPEN_JITTER_MS=2000;

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad=n=>String(n).padStart(2,'0');

/** What the panel says for a given clock. `auto` means this page will open Monochrome 2 by itself. */
export function describeClock(clock,{auto=false}={}){
 if(!clock?.scheduled)return {state:'unscheduled',parts:null,showPlay:false,kicker:'MONOCHROME 2 / RELEASE SCHEDULE',title:'Monochrome 2 is coming.',copy:'RELEASE TIME TO BE ANNOUNCED'};
 if(clock.released)return auto
  ?{state:'opening',parts:{days:0,hours:0,minutes:0,seconds:0},showPlay:false,kicker:'MONOCHROME 2 / OPENING',title:'Monochrome 2 is opening.',copy:'ENTERING THE BACKROOMS'}
  :{state:'open',parts:{days:0,hours:0,minutes:0,seconds:0},showPlay:true,kicker:'MONOCHROME 2 / NOW OPEN',title:'Monochrome 2 is out.',copy:'LEVEL 0 · THE BACKROOMS'};
 // Rounded up, so the display reads 00:00:00:00 exactly when it opens, never a second early.
 const parts=countdownParts(Math.ceil(clock.remainingMs/1000)*1000);
 const near=clock.remainingMs<=NEAR_MS;
 return {state:near?'near':'waiting',parts,showPlay:false,kicker:near?'MONOCHROME 2 / OPENING SOON':'MONOCHROME 2 / RELEASE SCHEDULE',title:near?'Monochrome 2 is almost here.':'Monochrome 2 is coming.',copy:RELEASE_DATE_COPY};
}
/** The full-screen countdown shown for the last minute: one big number, and a line that says what is about to happen. */
export const STAGE_MS=60000;
export function describeStage(clock,{soundReady=true}={}){
 if(!clock?.scheduled)return null;
 if(clock.released||(Number.isFinite(clock.remainingMs)&&clock.remainingMs<=0))return {phase:'opening',seconds:0,number:'00',unit:'',kicker:'MONOCHROME 2',copy:'OPENING · THE SUPPLY RUN BEGINS',soundPrompt:false,urgent:true,announce:'Monochrome 2 is opening.'};
 if(!Number.isFinite(clock.remainingMs)||clock.remainingMs>STAGE_MS)return null;
 // Rounded up, so the stage reads 01 for the whole last second and reaches 00 only at the moment it opens.
 const seconds=Math.max(1,Math.ceil(clock.remainingMs/1000));
 return {
  phase:seconds<=10?'final':'minute',seconds,number:String(seconds).padStart(2,'0'),unit:seconds===1?'SECOND':'SECONDS',
  kicker:'MONOCHROME 2 OPENS IN',copy:'LEVEL 0 · THE BACKROOMS',
  soundPrompt:!soundReady,urgent:seconds<=10,
  // Spoken only at milestones, so a screen reader is not read a number every second.
  announce:[60,30,10,5,4,3,2,1].includes(seconds)?`Monochrome 2 opens in ${seconds} second${seconds===1?'':'s'}.`:null
 };
}
export const partsText=parts=>({days:pad(parts.days),hours:pad(parts.hours),minutes:pad(parts.minutes),seconds:pad(parts.seconds)});
export function spokenTime(parts){
 const unit=(n,w)=>n?`${n} ${w}${n===1?'':'s'}`:'';
 return [unit(parts.days,'day'),unit(parts.hours,'hour'),unit(parts.minutes,'minute'),unit(parts.seconds,'second')].filter(Boolean).join(', ')||'0 seconds';
}

/** "WED 2 DEC, 5:00 PM GMT" in the visitor's own time zone, or null when it would just repeat the Sydney line. */
export function formatLocalRelease(releaseAt,{locale,timeZone}={}){
 if(!Number.isFinite(releaseAt))return null;
 const make=zone=>new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZoneName:'short',...(zone?{timeZone:zone}:{})});
 try{
  const local=make(timeZone).format(releaseAt),sydney=make('Australia/Sydney').format(releaseAt);
  return local===sydney?null:local.toUpperCase();
 }catch{return null;}
}

/**
 * Ticks on the second boundary, tells the page when the time is up, then opens after a small random delay.
 * `read()` returns a clock (see monochrome2-clock.js). Timers are injected so it can be tested without waiting.
 */
export function createCountdown({read,onTick=()=>{},onOpening=()=>{},onOpen=()=>{},jitterMs=OPEN_JITTER_MS,random=Math.random,setTimer=setTimeout,clearTimer=clearTimeout}){
 let timer=null,stopped=true,opening=false;
 function tick(){
  timer=null;if(stopped)return;
  const clock=read();onTick(clock);
  if(clock.released){
   if(!opening){opening=true;onOpening(clock);timer=setTimer(()=>{timer=null;if(!stopped)onOpen(clock);},Math.floor(clamp(random(),0,.999)*jitterMs));}
   return;
  }
  const remaining=clock.remainingMs;
  const next=remaining===null?1000:remaining<=0?250:clamp((remaining%1000||1000)+8,40,1000);
  timer=setTimer(tick,next);
 }
 return {
  start(){if(!stopped)return;stopped=false;opening=false;tick();},
  stop(){stopped=true;clearTimer(timer);timer=null;},
  /** Re-read the clock now (the server answered, or the tab came back). */
  poke(){if(stopped||opening)return;clearTimer(timer);tick();}
 };
}

/** Stops a misbehaving clock from putting a player in a reload loop: at most `limit` automatic opens per minute. */
export function createAutoOpenGuard({storage=(()=>{try{return globalThis.sessionStorage;}catch{return null;}})(),now=Date.now,limit=3,windowMs=60000,key='monochrome2.auto-open'}={}){
 const recent=()=>{try{const list=JSON.parse(storage?.getItem(key)??'[]');return Array.isArray(list)?list.filter(t=>Number.isFinite(t)&&now()-t<windowMs):[];}catch{return [];}};
 return {allow:()=>recent().length<limit,record(){try{storage?.setItem(key,JSON.stringify([...recent(),now()]));}catch{}}};
}
