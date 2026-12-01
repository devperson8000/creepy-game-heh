import './monochrome2-launch-control.css';
import {runLaunchChecks,formatReport,summarize} from './monochrome2-launch-checks.js';
import {MONOCHROME2_RELEASE_AT,parseReleaseAt} from './monochrome2-release-time.js';
import {readRehearsal,REHEARSAL_SEEN_KEY,REHEARSAL_TTL_MS} from './monochrome2-rehearsal.js';
import {createIntroSeen} from './monochrome2-seen.js';
import {clockText} from './monochrome2-rehearsal-banner.js';
import {SCENARIOS,MANUAL_CHECKS,MANUAL_KEY,applyScenario,resetRehearsal,runBrowserChecks} from './monochrome2-launch-scenarios.js';

/**
 * LAUNCH CONTROL (password-protected, /testlaunch).
 * 1. Rehearse the whole launch on the real site with a pretend clock, in this browser only.
 * 2. Run every automated check against the deployed site.
 * 3. Tick through the things only a person can judge.
 */

/* ---------------------------------------------------------------- the page */
const h=(tag,props={},...children)=>{
 const node=document.createElement(tag);
 for(const [k,v] of Object.entries(props)){if(k==='class')node.className=v;else if(k==='text')node.textContent=v;else if(k.startsWith('on'))node.addEventListener(k.slice(2),v);else if(v===true)node.setAttribute(k,'');else if(v!==false&&v!=null)node.setAttribute(k,v);}
 for(const c of children.flat())if(c!=null)node.append(c.nodeType?c:document.createTextNode(c));
 return node;
};
const ICON={pass:'✔',warn:'!',fail:'✖'};
const sydney=ms=>new Date(ms).toLocaleString('en-AU',{timeZone:'Australia/Sydney',weekday:'long',day:'numeric',month:'long',hour:'numeric',minute:'2-digit',timeZoneName:'short'});

export function startLaunchControl({fetcher=globalThis.fetch?.bind(globalThis)}={}){
 document.body.classList.add('m2-launch-open');
 const root=h('main',{class:'m2-launch'});document.body.append(root);

 /* status */
 const realLine=h('p',{class:'lc-big',text:'…'}),realSub=h('p',{class:'lc-sub',text:'Reading the release server…'});
 const rehLine=h('p',{class:'lc-big',text:'—'}),rehSub=h('p',{class:'lc-sub'});
 let offset=0,serverAt=parseReleaseAt(MONOCHROME2_RELEASE_AT),apiOk=null;
 async function pollReal(){
  try{
   const sent=Date.now(),response=await fetcher('/api/monochrome2-release',{cache:'no-store'}),data=await response.json(),received=Date.now();
   if(!response.ok||!Number.isFinite(data.serverNow))throw new Error('bad');
   offset=data.serverNow-(sent+received)/2;serverAt=parseReleaseAt(data.releaseAt)??serverAt;apiOk=true;
  }catch{apiOk=false;}
 }
 const seen=createIntroSeen({key:REHEARSAL_SEEN_KEY});
 function drawStatus(){
  const now=Date.now()+offset;
  if(serverAt===null)realLine.textContent='NO RELEASE TIME SET';
  else realLine.textContent=now>=serverAt?'OPEN':clockText(serverAt-now);
  realSub.textContent=(serverAt===null?'':sydney(serverAt)+' · ')+(apiOk===null?'reading the release server…':apiOk?'release server OK':'release server UNREACHABLE (the app would use its built-in time)');
  const state=readRehearsal();
  if(!state){rehLine.textContent='NOT ARMED';rehSub.textContent='Real visitors and the real clock. Pick a scenario below to rehearse.';return;}
  const open=Date.now()>=state.releaseAt;
  rehLine.textContent=open?'OPEN':clockText(state.releaseAt-Date.now());
  rehSub.textContent=`${state.mode==='outage'?'release server DOWN':'release server healthy'} · intro ${seen.hasSeen()?'seen':'not seen'} · ends in ${clockText(state.until-Date.now())}`;
 }

 /* scenarios */
 const secondsInput=h('input',{id:'lc-seconds',type:'number',min:'0',max:'3600',value:'30',inputmode:'numeric'});
 const scenarioCards=SCENARIOS.map(s=>h('article',{class:'lc-card'},
  h('h3',{text:s.title}),
  h('ul',{},s.expect.map(line=>h('li',{text:line}))),
  h('button',{type:'button',class:'lc-go',text:'REHEARSE THIS ↗',onclick:()=>{
   const seconds=Math.min(3600,Math.max(0,Number(secondsInput.value)||0));
   const {path}=applyScenario(s,{seconds});location.assign(path);
  }})));

 /* automated checks */
 const results=[],list=h('div',{class:'lc-results'}),summaryLine=h('p',{class:'lc-summary',text:'Not run yet.'});
 const runButton=h('button',{type:'button',class:'lc-run',text:'RUN ALL CHECKS'});
 const copyButton=h('button',{type:'button',class:'lc-copy',text:'COPY REPORT',disabled:true});
 const renderResult=r=>list.append(h('div',{class:'lc-result','data-status':r.status},h('span',{class:'lc-icon',text:ICON[r.status]}),h('span',{class:'lc-name',text:r.name}),h('span',{class:'lc-group',text:r.group}),h('span',{class:'lc-detail',text:r.detail||''})));
 runButton.addEventListener('click',async()=>{
  runButton.disabled=true;copyButton.disabled=true;list.replaceChildren();results.length=0;summaryLine.textContent='Running…';
  const take=r=>{results.push(r);renderResult(r);};
  try{
   await runLaunchChecks({base:location.origin,fetcher,onResult:take});
   await runBrowserChecks({onResult:take});
  }catch(error){take({group:'system',id:'crash',name:'The checks crashed',status:'fail',detail:error.message});}
  const s=summarize(results);
  summaryLine.textContent=`${s.pass} passed · ${s.warn} warnings · ${s.fail} failed · ${s.ready?'READY FOR LAUNCH':'NOT READY'}`;summaryLine.dataset.ready=String(s.ready);
  runButton.disabled=false;copyButton.disabled=false;
 });
 copyButton.addEventListener('click',async()=>{
  const text=formatReport(results,{title:'MONOCHROME 2 LAUNCH CHECK · '+location.origin});
  try{await navigator.clipboard.writeText(text);copyButton.textContent='COPIED';}catch{const area=h('textarea',{class:'lc-fallback'});area.value=text;root.append(area);area.select();copyButton.textContent='SELECT + COPY';}
  setTimeout(()=>{copyButton.textContent='COPY REPORT';},2000);
 });

 /* manual checklist */
 let ticks={};try{ticks=JSON.parse(localStorage.getItem(MANUAL_KEY)||'{}');}catch{}
 const total=MANUAL_CHECKS.reduce((n,g)=>n+g.items.length,0),progress=h('p',{class:'lc-summary'});
 const saveTicks=()=>{try{localStorage.setItem(MANUAL_KEY,JSON.stringify(ticks));}catch{}progress.textContent=`${Object.values(ticks).filter(Boolean).length} of ${total} ticked`;};
 const manual=MANUAL_CHECKS.map(g=>h('fieldset',{class:'lc-group-box'},h('legend',{text:g.group}),g.items.map(item=>{
  const box=h('input',{type:'checkbox'});box.checked=!!ticks[item];box.addEventListener('change',()=>{ticks[item]=box.checked;saveTicks();});
  return h('label',{class:'lc-tick'},box,h('span',{text:item}));
 })));
 saveTicks();

 root.append(
  h('header',{class:'lc-head'},h('p',{class:'lc-kicker',text:'MONOCHROME 2 / LAUNCH CONTROL'}),h('h1',{text:'LAUNCH TEST'}),
   h('p',{class:'lc-lede',text:'Rehearse the whole launch on the real site, check the deployment, and tick off what only a person can judge. Rehearsals only affect this browser, last 45 minutes, and keep their own "seen the intro" memory, so launch day is untouched.'})),
  h('section',{class:'lc-status'},
   h('div',{class:'lc-tile'},h('p',{class:'lc-label',text:'REAL RELEASE'}),realLine,realSub),
   h('div',{class:'lc-tile'},h('p',{class:'lc-label',text:'REHEARSAL IN THIS BROWSER'}),rehLine,rehSub)),
  h('section',{},h('h2',{text:'1 · REHEARSE THE LAUNCH'}),
   h('div',{class:'lc-row'},h('label',{for:'lc-seconds',text:'Opens after (seconds)'}),secondsInput,
    h('button',{type:'button',class:'lc-reset',text:'RESET REHEARSAL',onclick:()=>{resetRehearsal();drawStatus();}})),
   h('p',{class:'lc-sub',text:'Each scenario opens the real page a player would use. A small REHEARSAL pill (bottom left) shows the pretend clock and lets you exit.'}),
   h('div',{class:'lc-cards'},scenarioCards)),
  h('section',{},h('h2',{text:'2 · AUTOMATED CHECKS'}),
   h('p',{class:'lc-sub',text:'Release server and time, every route, caching, the edit file (streaming layout, size, format), the launch logic itself, and this browser.'}),
   h('div',{class:'lc-row'},runButton,copyButton),summaryLine,list),
  h('section',{},h('h2',{text:'3 · BY EYE'}),progress,h('div',{class:'lc-manual'},manual),
   h('button',{type:'button',class:'lc-reset',text:'CLEAR TICKS',onclick:()=>{ticks={};saveTicks();for(const b of root.querySelectorAll('.lc-tick input'))b.checked=false;}})),
  h('footer',{class:'lc-foot'},h('a',{href:'/',text:'Open / as a player'}),' · ',h('a',{href:'/monochrome1',text:'/monochrome1'}),' · ',h('a',{href:'/testmonochrome2',text:'Test lab'}),' · ',h('span',{text:'Rehearsal lasts '+REHEARSAL_TTL_MS/60000+' min'}))
 );
 void pollReal().then(drawStatus);
 const poll=setInterval(pollReal,10000),tick=setInterval(drawStatus,500);drawStatus();
 return {root,stop(){clearInterval(poll);clearInterval(tick);root.remove();document.body.classList.remove('m2-launch-open');}};
}
