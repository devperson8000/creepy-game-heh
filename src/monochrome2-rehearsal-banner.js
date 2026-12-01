import {readRehearsal,disarmRehearsal} from './monochrome2-rehearsal.js';

const pad=n=>String(n).padStart(2,'0');
export const clockText=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return `${pad(Math.floor(s/3600))}:${pad(Math.floor(s%3600/60))}:${pad(s%60)}`;};

/** What the banner says for a rehearsal state, so a tester always knows the clock is pretend. */
export function describeRehearsal(state,{now=Date.now(),seen=false}={}){
 if(!state)return {active:false,text:'REHEARSAL ENDED'};
 const open=now>=state.releaseAt;
 return {active:true,text:`REHEARSAL · ${state.mode==='outage'?'API DOWN':'LIVE'} · ${open?'OPEN':'opens in '+clockText(state.releaseAt-now)} · intro ${seen?'seen':'not seen'}`};
}

/** A small pill on every page while a launch rehearsal is armed: shows the pretend clock, links back, and exits. */
export function startRehearsalBanner({seen,now=Date.now,doc=document,storage,reload=()=>location.reload(),control='/testlaunch'}={}){
 const options=storage?{storage}:{};
 const box=doc.createElement('div');box.className='m2-rehearsal-banner';box.setAttribute('role','status');
 box.style.cssText='position:fixed;left:10px;bottom:10px;z-index:2147483647;display:flex;gap:6px;align-items:center;max-width:calc(100vw - 20px);padding:6px 8px;background:rgba(8,10,8,.82);border:1px solid #5a6a5e;color:#cfe0c6;font:10px/1.3 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.12em;';
 const label=doc.createElement('span');label.style.cssText='cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';label.title='Click to collapse';
 const link=doc.createElement('a');link.href=control;link.textContent='CONTROL';
 const exit=doc.createElement('button');exit.type='button';exit.textContent='EXIT';
 for(const n of [link,exit])n.style.cssText='color:#f0dc9a;background:none;border:1px solid #5a6a5e;padding:3px 7px;font:inherit;letter-spacing:inherit;cursor:pointer;text-decoration:none;';
 box.append(label,link,exit);doc.body.append(box);
 let collapsed=false,timer=null,stopped=false;
 const draw=()=>{
  const view=describeRehearsal(readRehearsal(options),{now:now(),seen:!!seen?.hasSeen?.()});
  label.textContent=collapsed?'◂ R':view.text;link.hidden=exit.hidden=collapsed;
  if(!view.active&&!stopped){stopped=true;clearInterval(timer);}
 };
 label.addEventListener('click',()=>{collapsed=!collapsed;draw();});
 exit.addEventListener('click',()=>{disarmRehearsal(options);reload();});
 timer=setInterval(draw,500);draw();
 return {box,stop(){stopped=true;clearInterval(timer);box.remove();}};
}
