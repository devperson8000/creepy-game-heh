import './monochrome2-test-lab.css';
import {buildSuites,seekMonochromeVisit} from './monochrome2-test-suites.js';
import {runTests,summarize,formatReport} from './monochrome2-test-runner.js';
import {PLACES,resolvePlace,applyStage,STAGES} from './monochrome2-test-catalog.js';
import {BACTERIA} from './monochrome2-tuning.js';

const SUITES=[['assets','ASSETS'],['places','PLACES'],['entities','ENTITIES'],['animations','ANIMATIONS'],['gameplay','GAMEPLAY'],['cinematics','CINEMATICS'],['audio','AUDIO']];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/** The /testmonochrome2 lab: one drawer with every test, a run-everything button, manual tools and a report. */
export function installMonochrome2TestLab(lab,{spawnRigPlayer,switchRigControl}={}){
 const tests=buildSuites(lab,{spawnRig:spawnRigPlayer,switchRig:switchRigControl}),results=new Map(),rows=new Map();
 let abort=null,running=false,tab='tools',last=[];
 const toggle=document.createElement('button');toggle.className='m2lab-toggle';toggle.textContent='TEST LAB · L';
 const panel=document.createElement('aside');panel.className='m2lab';panel.hidden=true;
 panel.innerHTML=`<header><h2><span>MONOCHROME 2 · TEST LAB</span><button data-a="close">✕</button></h2>
 <button class="m2-go" data-a="all">▶ RUN EVERY TEST (${tests.length})</button><div class="m2-bar"><i></i></div>
 <div class="m2-sum"><span class="m2-pass" data-s="pass">0 passed</span><span class="m2-fail" data-s="bad">0 failed</span><span class="m2-skip" data-s="skip">0 skipped</span><span data-s="now"></span></div>
 <div class="m2-tool"><button data-a="stop" disabled>■ Stop</button><button data-a="copy">Copy report</button><button data-a="download">Download report</button></div></header>
 <nav></nav><div class="m2-body"></div>`;
 document.body.append(toggle,panel);
 const q=s=>panel.querySelector(s),body=q('.m2-body'),nav=q('nav');
 const tabs=[['tools','TOOLS'],...SUITES];
 nav.innerHTML=tabs.map(([id,l])=>`<button data-tab="${id}">${l}</button>`).join('');
 const open=v=>{panel.hidden=!v;toggle.hidden=v;if(v){document.exitPointerLock?.();draw();}};
 toggle.onclick=()=>open(true);
 const key=e=>{if(e.code==='KeyL'&&!e.repeat&&!e.target.closest?.('input,select,textarea')){open(panel.hidden);}};document.addEventListener('keydown',key);

 const env={
  onFrame:fn=>lab.onFrame(fn),paused:()=>lab.paused,realNow:()=>performance.now(),lastDt:()=>.033,skipManual:false,
  shot:()=>lab.shot(),
  async reset(){
   const s=lab.state;Object.assign(s,{god:true,timeScale:1,freezeAI:false,onCinematicFinished:null});
   lab.resetWorld();lab.setThirdPerson(false);lab.cine.holdHands(null);lab.keys.clear();lab.resume();await new Promise(r=>setTimeout(r,0));
  }
 };
 function summary(){const s=summarize([...results.values()]);q('[data-s=pass]').textContent=s.pass+' passed';q('[data-s=bad]').textContent=s.bad+' failed';q('[data-s=skip]').textContent=s.skip+' skipped';q('.m2-bar i').style.width=(running?100*results.size/Math.max(1,last.length||tests.length):0)+'%';}
 function rowHtml(t){
  const r=results.get(t.id),st=r?r.status:'';
  return `<div class="m2-row ${st}" data-id="${t.id}"><span class="m2-dot"></span><div><div>${esc(t.name)}</div>${r?.message?`<div class="m2-msg">${esc(r.message)}</div>`:''}${(r?.notes||[]).map(n=>`<div class="m2-note">· ${esc(n)}</div>`).join('')}${r?.shots?.length?`<div class="m2-shots">${r.shots.map(s=>`<img title="${esc(s.label)}" alt="${esc(s.label)}" src="${s.url}">`).join('')}</div>`:''}</div><button data-run="${t.id}" ${running?'disabled':''}>Run</button></div>`;
 }
 function drawTools(){
  const places=PLACES.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  body.innerHTML=`<div class="m2-suite">TEST TOOLS</div>
  <div class="m2-tool"><label><input type="checkbox" data-t="god" ${lab.state.god?'checked':''}> Cannot be caught</label><label><input type="checkbox" data-t="freeze"> Freeze monsters</label><label>Speed <select data-t="scale">${[0,.25,1,2,4].map(v=>`<option ${v===lab.state.timeScale?'selected':''}>${v}</option>`).join('')}</select></label></div>
  <div class="m2-tool"><button data-t="third">Third person</button><button data-t="vhs">VHS</button><button data-t="torch">Torch</button><button data-t="p2">Spawn Player 2</button><button data-t="p2sw">Swap to Player 2</button></div>
  <div class="m2-suite">GO TO A PLACE</div><div class="m2-tool"><select data-t="place">${places}</select><button data-t="go">Teleport</button></div>
  <div class="m2-suite">UNLOCK PROGRESS</div><div class="m2-tool">${STAGES.map(s=>`<button data-stage="${s}">${s}</button>`).join('')}</div>
  <div class="m2-suite">TIME AND MONSTERS</div><div class="m2-tool"><button data-t="t180">Jump to Bacteria (${BACTERIA.spawnDelay} s)</button><button data-t="tvisit">Jump to Monochrome visit</button><button data-t="skip30">Fast-forward 30 s</button><button data-t="reset">Reset round</button></div>
  <div class="m2-suite">CUTSCENES AND SCARES</div><div class="m2-tool"><button data-t="scare">Monochrome jumpscare</button><button data-t="bscare">Bacteria jumpscare</button><button data-t="hurt">Bacteria hit (red flash)</button><button data-t="intro">Open intro cinematic ↗</button></div>
  <p class="m2-note">L toggles this panel. Esc frees the mouse. Each test tab has Run buttons per item and a suite button.</p>`;
 }
 function drawSuite(id){
  const list=tests.filter(t=>t.suite===id);
  body.innerHTML=`<div class="m2-suite"><span>${id.toUpperCase()} · ${list.length} tests</span><button data-suite="${id}" ${running?'disabled':''}>Run all ${id}</button></div>`+list.map(rowHtml).join('');
 }
 function draw(){nav.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));tab==='tools'?drawTools():drawSuite(tab);summary();}
 function update(t){const el=body.querySelector(`[data-id="${t.id}"]`);if(el){el.outerHTML=rowHtml(t);}summary();}
 async function run(list){
  if(running)return;running=true;abort=new AbortController();last=list;if(list.length>1)for(const t of list)results.delete(t.id);
  q('[data-a=stop]').disabled=false;lab.state.keepRunning=true;lab.resume();draw();
  await runTests(list,env,{signal:abort.signal,
   onStart:t=>{q('[data-s=now]').textContent='▶ '+t.name.slice(0,40);const el=body.querySelector(`[data-id="${t.id}"]`);el?.classList.add('run');},
   onResult:(t,r)=>{results.set(t.id,r);update(t);}});
  lab.state.keepRunning=false;running=false;q('[data-a=stop]').disabled=true;q('[data-s=now]').textContent='';await env.reset();lab.halt();draw();
 }
 const report=()=>formatReport(tests,tests.map(t=>results.get(t.id)).filter(Boolean),{build:navigator.userAgent.split(' ').slice(-2).join(' ')});
 panel.addEventListener('click',e=>{
  const b=e.target.closest('button,img');if(!b)return;const d=b.dataset;
  if(b.tagName==='IMG'){const z=document.createElement('div');z.className='m2-zoom';z.innerHTML=`<img src="${b.src}">`;z.onclick=()=>z.remove();document.body.append(z);return;}
  if(d.a==='close')open(false);
  else if(d.a==='all')run(tests.filter(t=>!t.manual));
  else if(d.a==='stop')abort?.abort();
  else if(d.a==='copy')navigator.clipboard?.writeText(report());
  else if(d.a==='download'){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([report()],{type:'text/markdown'}));a.download='monochrome2-test-report.md';a.click();}
  else if(d.tab){tab=d.tab;draw();}
  else if(d.run)run([tests.find(t=>t.id===d.run)]);
  else if(d.suite)run(tests.filter(t=>t.suite===d.suite));
  else if(d.stage){applyStage(lab.round,d.stage);lab.toast('Progress: '+d.stage);}
  else if(d.t)tool(d.t);
 });
 panel.addEventListener('change',e=>{const t=e.target.dataset.t;if(t==='god')lab.state.god=e.target.checked;if(t==='freeze')lab.state.freezeAI=e.target.checked;if(t==='scale')lab.state.timeScale=+e.target.value;});
 function tool(t){
  lab.resume();
  if(t==='third')lab.setThirdPerson(!lab.thirdPerson);
  if(t==='vhs')lab.setVhs(!lab.vhs);
  if(t==='torch')lab.setTorch(!lab.torchOn);
  if(t==='p2')spawnRigPlayer?.();if(t==='p2sw')switchRigControl?.();
  if(t==='go'){const p=PLACES.find(x=>x.id===body.querySelector('[data-t=place]').value),r=resolvePlace(p);applyStage(lab.round,r.stage);lab.teleport(r);}
  if(t==='t180')lab.time=BACTERIA.spawnDelay-2;
  if(t==='tvisit')lab.toast(seekMonochromeVisit(lab)===null?'No Monochrome visit found':'Monochrome is visiting now');
  if(t==='skip30')lab.simulate(30);
  if(t==='reset')lab.resetWorld();
  if(t==='scare'){lab.encounter.audio?.jumpscare?.();lab.m2layer.scare();}
  if(t==='bscare')lab.m2layer.scareBacteria();
  if(t==='hurt')lab.m2layer.hurt();
  if(t==='intro')window.open('/monochrome2','_blank');
 }
 return {tests,results,run,report,dispose(){document.removeEventListener('keydown',key);toggle.remove();panel.remove();}};
}
