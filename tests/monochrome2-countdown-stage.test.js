import test from 'node:test';
import assert from 'node:assert/strict';
import {describeStage,STAGE_MS,NEAR_MS} from '../src/monochrome2-countdown.js';
import {createCountdownStage,getCountdownStage,resetSharedStageForTests,HIDE_DELAY_MS,FADE_MS} from '../src/monochrome2-countdown-stage.js';
import {createSupplyRunController} from '../src/monochrome2-supply-run.js';
import {unlockMonochrome2Audio,resetAudioUnlockForTests,userHasInteracted} from '../src/monochrome2-audio-unlock.js';
import {MONOCHROME2_RELEASE_AT} from '../src/monochrome2-release-time.js';

const clock=(ms,extra={})=>({scheduled:true,released:false,remainingMs:ms,...extra});

/* ------------------------------------------------------------------ the model */
test('stage model: nothing before the last minute, one big number during it, opening at zero',()=>{
 assert.equal(STAGE_MS,60000);assert.equal(STAGE_MS,NEAR_MS,'the stage starts exactly when the panel turns urgent');
 assert.equal(describeStage(clock(60001)),null);assert.equal(describeStage(clock(3600000)),null);assert.equal(describeStage(clock(null)),null);
 const first=describeStage(clock(60000));assert.deepEqual({number:first.number,phase:first.phase,unit:first.unit,urgent:first.urgent},{number:'60',phase:'minute',unit:'SECONDS',urgent:false});
 assert.match(first.kicker,/OPENS IN/);assert.equal(first.copy,'LEVEL 0 · THE BACKROOMS');
 const final=describeStage(clock(10000));assert.deepEqual({number:final.number,phase:final.phase,urgent:final.urgent},{number:'10',phase:'final',urgent:true});
 const last=describeStage(clock(1));assert.deepEqual({number:last.number,unit:last.unit},{number:'01',unit:'SECOND'});
 for(const opening of [clock(0),clock(-5),clock(0,{released:true}),{scheduled:true,released:true,remainingMs:0}]){const v=describeStage(opening);assert.equal(v.phase,'opening');assert.equal(v.number,'00');assert.match(v.copy,/SUPPLY RUN/);}
 assert.equal(describeStage({scheduled:false}),null);assert.equal(describeStage(null),null);assert.equal(describeStage(undefined),null);
});
test('stage model: counting down in 100 ms steps shows every number from 60 to 01 exactly once, never 00 early, never going up',()=>{
 const seen=[];for(let ms=60000;ms>0;ms-=100){const n=describeStage(clock(ms)).number;if(seen.at(-1)!==n)seen.push(n);}
 assert.deepEqual(seen,Array.from({length:60},(_,i)=>String(60-i).padStart(2,'0')));
 assert.equal(seen.includes('00'),false);
});
test('stage model: the sound prompt follows readiness, and screen readers hear milestones only',()=>{
 assert.equal(describeStage(clock(30000),{soundReady:false}).soundPrompt,true);assert.equal(describeStage(clock(30000),{soundReady:true}).soundPrompt,false);
 const spoken=[];for(let s=60;s>=1;s--){const a=describeStage(clock(s*1000)).announce;if(a)spoken.push(s);}
 assert.deepEqual(spoken,[60,30,10,5,4,3,2,1]);
 assert.match(describeStage(clock(1000)).announce,/1 second\./);assert.match(describeStage(clock(30000)).announce,/30 seconds\./);
 assert.ok(describeStage(clock(0)).announce);
});

/* ------------------------------------------------------------------ a small fake DOM */
function fakeDocument(){
 const make=tag=>{
  const node={tag,className:'',textContent:'',hidden:false,dataset:{},children:[],attrs:{},listeners:{},isConnected:false,offsetWidth:0,removed:0,
   classes:new Set(),
   append(...kids){for(const k of kids){this.children.push(k);k.isConnected=this.isConnected;k.parent=this;}},
   remove(){this.isConnected=false;this.removed++;if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);},
   setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){(this.listeners[t]??=[]).push(f);},
   fire(t){(this.listeners[t]||[]).forEach(f=>f({type:t}));}};
  node.classList={add:c=>node.classes.add(c),remove:c=>node.classes.delete(c),contains:c=>node.classes.has(c)};
  return node;
 };
 const doc={createElement:make,body:make('body'),documentElement:make('html'),defaultView:{requestAnimationFrame:fn=>fn()}};
 doc.body.isConnected=true;
 const origAppend=doc.body.append.bind(doc.body);doc.body.append=(...k)=>{origAppend(...k);for(const c of k)c.isConnected=true;};
 return doc;
}
function manualTimers(){const queue=[];return {queue,setTimer:(fn,ms)=>{const t={fn,ms,done:false,cancelled:false};queue.push(t);return t;},clearTimer:t=>{if(t)t.cancelled=true;},
 runAll(){for(const t of [...queue])if(!t.done&&!t.cancelled){t.done=true;t.fn();}},
 runNext(){const t=queue.find(x=>!x.done&&!x.cancelled);if(!t)return false;t.done=true;t.fn();return true;},
 pending:()=>queue.filter(t=>!t.done&&!t.cancelled)};}
const viewOf=(ms,options)=>describeStage(clock(ms),options);
const find=(node,pred,out=[])=>{if(pred(node))out.push(node);node.children.forEach(c=>find(c,pred,out));return out;};

/* ------------------------------------------------------------------ the stage component */
test('the stage fills the screen in the last minute: attached once, faded in, number and labels updated',()=>{
 const doc=fakeDocument(),timers=manualTimers(),stage=createCountdownStage({doc,setTimer:timers.setTimer,clearTimer:timers.clearTimer});
 assert.equal(stage.visible,false);assert.equal(stage.node.hidden,true);
 stage.show(viewOf(59000));
 assert.equal(stage.visible,true);assert.equal(stage.node.hidden,false);assert.equal(stage.node.isConnected,true);assert.ok(doc.body.children.includes(stage.node));
 assert.ok(stage.node.classes.has('is-on'),'fades in');assert.ok(doc.documentElement.classes.has('m2-stage-open'),'page scroll locked');
 const number=find(stage.node,n=>n.className==='m2-stage-number')[0],unit=find(stage.node,n=>n.className==='m2-stage-unit')[0],kicker=find(stage.node,n=>n.className==='m2-stage-kicker')[0];
 assert.equal(number.textContent,'59');assert.equal(unit.textContent,'SECONDS');assert.match(kicker.textContent,/OPENS IN/);assert.equal(stage.node.dataset.phase,'minute');
 stage.show(viewOf(58000));assert.equal(number.textContent,'58');assert.equal(doc.body.children.filter(c=>c===stage.node).length,1,'never attached twice');
 stage.show(viewOf(9000));assert.equal(stage.node.dataset.phase,'final');
 stage.show(viewOf(1000));assert.equal(unit.textContent,'SECOND');
 stage.show(describeStage(clock(0)));assert.equal(stage.node.dataset.phase,'opening');assert.equal(number.textContent,'00');
 assert.equal(stage.node.attrs.role,'timer');
 stage.show(null);assert.equal(stage.visible,true,'a null view changes nothing');
});
test('the stage announces milestones to screen readers only',()=>{
 const doc=fakeDocument(),stage=createCountdownStage({doc});
 const live=find(stage.node,n=>n.className==='m2-stage-live')[0];assert.equal(live.attrs['aria-live'],'assertive');
 stage.show(viewOf(30000));assert.match(live.textContent,/30 seconds/);
 stage.show(viewOf(29000));assert.match(live.textContent,/30 seconds/,'no new announcement for an ordinary second');
 stage.show(viewOf(10000));assert.match(live.textContent,/10 seconds/);
});
test('the sound prompt shows until the first click, which also asks the page to unlock sound',()=>{
 const doc=fakeDocument();let unlocked=0;const stage=createCountdownStage({doc,onUnlock:()=>unlocked++});
 const prompt=find(stage.node,n=>n.className==='m2-stage-sound')[0];
 stage.show(viewOf(40000,{soundReady:false}));assert.equal(prompt.hidden,false);assert.equal(prompt.textContent,'CLICK ANYWHERE FOR SOUND');
 stage.node.fire('pointerdown');assert.equal(unlocked,1);assert.equal(prompt.hidden,true);
 stage.show(viewOf(39000,{soundReady:true}));assert.equal(prompt.hidden,true,'stays hidden once sound is ready');
 stage.node.fire('keydown');assert.equal(unlocked,2,'a key press counts too');
 stage.show(viewOf(38000,{soundReady:false}));assert.equal(prompt.hidden,false,'and comes back if the page still cannot play sound');
});
test('hiding waits a moment, so a menu re-render does not flash the stage; showing again inside that moment keeps it',()=>{
 const doc=fakeDocument(),timers=manualTimers(),stage=createCountdownStage({doc,setTimer:timers.setTimer,clearTimer:timers.clearTimer});
 stage.show(viewOf(45000));
 stage.hide();assert.equal(stage.visible,true,'still there during the grace');assert.equal(timers.pending().length,1);assert.equal(timers.pending()[0].ms,HIDE_DELAY_MS);
 stage.show(viewOf(44000));assert.equal(timers.pending().length,0,'showing again cancels the hide');timers.runAll();assert.equal(stage.visible,true);assert.equal(stage.node.removed,0);
 stage.hide();timers.runAll();
 assert.equal(stage.visible,false);assert.equal(stage.node.hidden,true);assert.equal(stage.node.isConnected,false);assert.equal(stage.node.classes.has('is-on'),false);assert.equal(doc.documentElement.classes.has('m2-stage-open'),false,'page scroll restored');
 stage.show(viewOf(30000));assert.equal(stage.visible,true,'it can come back');assert.ok(doc.body.children.includes(stage.node));
 stage.hide({immediate:true});assert.equal(stage.visible,false,'immediate hide has no grace');
 stage.hide();assert.doesNotThrow(()=>stage.hide(),'hiding when hidden is harmless');
});
test('dispose removes everything and stops a pending hide',()=>{
 const doc=fakeDocument(),timers=manualTimers(),stage=createCountdownStage({doc,setTimer:timers.setTimer,clearTimer:timers.clearTimer});
 stage.show(viewOf(20000));stage.hide();stage.dispose();assert.equal(timers.pending().length,0);assert.equal(stage.node.isConnected,false);assert.equal(doc.documentElement.classes.has('m2-stage-open'),false);
});
test('there is one shared stage per page',()=>{
 const previous=globalThis.document;globalThis.document=fakeDocument();
 try{resetSharedStageForTests();const a=getCountdownStage(),b=getCountdownStage();assert.equal(a,b);resetSharedStageForTests();assert.notEqual(getCountdownStage(),a);}
 finally{resetSharedStageForTests();globalThis.document=previous;}
});

/* ------------------------------------------------------------------ the audio unlock */
test('unlocking audio primes silent speech and the audio engine once, and survives a missing or throwing browser API',()=>{
 resetAudioUnlockForTests();
 const spoken=[],contexts=[];
 function Utterance(text){this.text=text;}
 function Ctx(){contexts.push(this);this.resume=()=>Promise.resolve();this.close=()=>Promise.resolve();}
 const synth={resume(){},speak:u=>spoken.push(u)};
 assert.equal(unlockMonochrome2Audio({synth,Utterance,AudioCtx:Ctx}),true);
 assert.equal(spoken.length,1);assert.equal(spoken[0].volume,0,'the primer is silent');assert.equal(contexts.length,1);
 assert.equal(unlockMonochrome2Audio({synth,Utterance,AudioCtx:Ctx}),true);assert.equal(spoken.length,1,'only once');
 resetAudioUnlockForTests();assert.equal(unlockMonochrome2Audio({synth:null,Utterance:undefined,AudioCtx:undefined}),true,'no APIs is fine');
 resetAudioUnlockForTests();assert.equal(unlockMonochrome2Audio({synth:{resume(){throw new Error('x');},speak(){}},Utterance,AudioCtx:undefined}),false,'a throwing browser is survived');
 assert.equal(userHasInteracted({userActivation:{hasBeenActive:true}}),true);assert.equal(userHasInteracted({userActivation:{hasBeenActive:false}}),false);assert.equal(userHasInteracted({}),false);assert.equal(userHasInteracted(null),false);
 resetAudioUnlockForTests();
});

/* ------------------------------------------------------------------ the panel drives the stage */
async function panelHarness({remainingMs,released=false,isHome=true,canOpen=true,interacted=false,allow=true}={}){
 const listeners={};
 const make=tag=>({tag,className:'',textContent:'',hidden:false,dataset:{},children:[],attrs:{},listeners:{},type:'',id:'',append(...c){this.children.push(...c);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){(this.listeners[t]??=[]).push(f);}});
 const previous=globalThis.document;
 globalThis.document={createElement:make,visibilityState:'visible',addEventListener:(t,f)=>{(listeners[t]??=[]).push(f);},removeEventListener:(t,f)=>{listeners[t]=(listeners[t]||[]).filter(x=>x!==f);}};
 const {createReleasePanel}=await import('../src/monochrome2-release-panel.js');
 const timers=manualTimers(),opened=[],calls=[];
 let state={confirmed:true,scheduled:true,released,remainingMs:released?0:remainingMs};
 const subs=new Set(),release={sample:()=>state,subscribe:f=>{subs.add(f);return()=>subs.delete(f);},start:async()=>{}};
 const stage={show:view=>calls.push(['show',view]),hide:()=>calls.push(['hide'])};
 const prepare=()=>calls.push(['prepare']);
 const panel=createReleasePanel({release,isHome:()=>isHome,canOpen:()=>canOpen,open:()=>opened.push('open'),guard:{allow:()=>allow,record(){}},now:()=>0,interacted:()=>interacted,stage,prepare,timers:{setTimer:timers.setTimer,clearTimer:timers.clearTimer,random:()=>0},warmer:{started:true,warm(){}}});
 return {panel,timers,opened,calls,stage,setState:s=>{state=s;},fire:()=>subs.forEach(f=>f()),restore:()=>{globalThis.document=previous;},tick:()=>timers.runNext()};
}
const lastShow=calls=>[...calls].reverse().find(c=>c[0]==='show')?.[1];
test('panel: in the last minute at home, the full-screen stage takes over, with the sound prompt until the page has had a click',async()=>{
 const h=await panelHarness({remainingMs:42000});
 assert.equal(lastShow(h.calls).number,'42');assert.equal(lastShow(h.calls).phase,'minute');assert.equal(lastShow(h.calls).soundPrompt,true);
 h.panel.dispose();h.restore();
 const g=await panelHarness({remainingMs:42000,interacted:true});assert.equal(lastShow(g.calls).soundPrompt,false);g.panel.dispose();g.restore();
});
test('panel: before the last minute there is no stage, and one minute and a second does not trigger it',async()=>{
 for(const ms of [600000,61000,60001]){const h=await panelHarness({remainingMs:ms});assert.equal(h.calls.some(c=>c[0]==='show'),false,String(ms));assert.ok(h.calls.some(c=>c[0]==='hide'),'and it makes sure the stage is not showing');h.panel.dispose();h.restore();}
 const edge=await panelHarness({remainingMs:60000});assert.equal(lastShow(edge.calls).number,'60','exactly one minute does');edge.panel.dispose();edge.restore();
});
test('panel: the stage counts down with the server clock each tick, and ends in the opening state',async()=>{
 const h=await panelHarness({remainingMs:3000});
 assert.equal(lastShow(h.calls).number,'03');
 h.setState({confirmed:true,scheduled:true,released:false,remainingMs:2000});h.tick();assert.equal(lastShow(h.calls).number,'02');
 h.setState({confirmed:true,scheduled:true,released:false,remainingMs:1000});h.tick();assert.equal(lastShow(h.calls).number,'01');
 h.setState({confirmed:true,scheduled:true,released:true,remainingMs:0});h.tick();
 assert.equal(lastShow(h.calls).phase,'opening');assert.equal(lastShow(h.calls).number,'00');
 h.tick();assert.deepEqual(h.opened,['open'],'then it opens Monochrome 2, once');
 h.panel.dispose();h.restore();
});
test('panel: no stage on /monochrome1, in a co-op waiting room, or when automatic opens are used up (the home screen stays)',async()=>{
 for(const options of [{isHome:false},{canOpen:false},{allow:false}]){
  const h=await panelHarness({remainingMs:30000,...options});
  assert.equal(h.calls.some(c=>c[0]==='show'),false,JSON.stringify(options));h.panel.dispose();h.restore();
 }
});
test('panel: disposing the panel releases the stage (it only actually leaves after its short grace)',async()=>{
 const h=await panelHarness({remainingMs:30000});h.calls.length=0;h.panel.dispose();assert.deepEqual(h.calls,[['hide']]);h.restore();
});
test('the release time lives in one place: no new code hard-codes a date or time of day',async()=>{
 const {readFileSync}=await import('node:fs');
 assert.ok(Number.isFinite(Date.parse(MONOCHROME2_RELEASE_AT)),'a valid release time is configured');
 for(const file of ['src/monochrome2-countdown-stage.js','src/monochrome2-countdown-stage.css','src/monochrome2-audio-unlock.js','src/monochrome2-release-panel.js','src/monochrome2-speech.js']){
  const text=readFileSync(file,'utf8');
  assert.doesNotMatch(text,/2026-12-0\d|\b\d{1,2}:\d{2}\s?(AM|PM)\b|\b(9|17|5):00\b/i,file+' must read the release time from monochrome2-release-time.js');
 }
});

test('panel: the supply run is prepared once, the first time the stage shows, and never before',async()=>{
 const early=await panelHarness({remainingMs:300000});assert.equal(early.calls.some(c=>c[0]==='prepare'),false);early.panel.dispose();early.restore();
 const h=await panelHarness({remainingMs:5000});
 h.setState({confirmed:true,scheduled:true,released:false,remainingMs:4000});h.tick();h.setState({confirmed:true,scheduled:true,released:false,remainingMs:3000});h.tick();
 assert.equal(h.calls.filter(c=>c[0]==='prepare').length,1);assert.ok(h.calls.findIndex(c=>c[0]==='prepare')<h.calls.findIndex(c=>c[0]==='show'),'prepared as the stage appears');
 h.panel.dispose();h.restore();
});

/* ------------------------------------------------------------------ stage fade and release */
test('the stage fades out into what is underneath, tells its owner when it has really gone, and a re-show cancels a fade',()=>{
 const doc=fakeDocument(),timers=manualTimers();let hidden=0;
 const stage=createCountdownStage({doc,setTimer:timers.setTimer,clearTimer:timers.clearTimer,onHidden:()=>hidden++});
 stage.show(viewOf(20000));stage.hide({fade:true});
 assert.equal(stage.node.classes.has('is-on'),false,'starts dissolving at once');assert.equal(stage.visible,true);assert.equal(timers.pending()[0].ms,FADE_MS);assert.equal(hidden,0);
 stage.show(viewOf(19000));assert.ok(stage.node.classes.has('is-on'),'showing again brings it back');timers.runAll();assert.equal(stage.visible,true);assert.equal(hidden,0);
 stage.hide({fade:true});timers.runAll();assert.equal(stage.visible,false);assert.equal(stage.node.isConnected,false);assert.equal(hidden,1);
 stage.show(viewOf(10000));stage.hide();timers.runAll();assert.equal(hidden,2,'an ordinary hide reports too');
 stage.hide({immediate:true});assert.equal(hidden,2,'hiding when already hidden reports nothing');
});

/* ------------------------------------------------------------------ the supply run controller */
function fakeRuntime({beginResult=true,readyError=null}={}){
 const log=[];let resolveReady;const ready=new Promise((res,rej)=>{resolveReady=()=>readyError?rej(readyError):res();});
 return {log,ready,resolveReady,begin(){log.push('begin');return beginResult;},dispose(){log.push('dispose');}};
}
const tick=()=>new Promise(r=>setImmediate(r));
test('controller: prepares once, holds the film, and opens it in order: close home, begin, then the caller\'s follow-up',async()=>{
 const runtime=fakeRuntime(),order=[];let loads=0;
 const c=createSupplyRunController({load:()=>{loads++;return runtime;}});
 assert.equal(c.state,'idle');const a=c.prepare(),b=c.prepare();assert.equal(a,b);assert.equal(c.state,'preparing');
 runtime.resolveReady();assert.equal(await a,runtime);assert.equal(loads,1,'loaded exactly once');assert.equal(c.state,'holding');
 const opened=await c.open({closeHome:()=>{order.push('close');runtime.log.push('closed');},afterBegin:r=>{order.push('after');assert.equal(r,runtime);}});
 assert.equal(opened,runtime);assert.equal(c.state,'playing');assert.deepEqual(order,['close','after']);assert.deepEqual(runtime.log,['closed','begin'],'home is closed before the film begins');
 assert.equal(await c.open(),runtime,'opening twice just returns it');assert.equal(runtime.log.filter(x=>x==='begin').length,1);
 assert.equal(c.release(),false,'once playing it cannot be released');assert.equal(runtime.log.includes('dispose'),false);
});
test('controller: opening while it is still loading waits for it, so the film starts as soon as it can',async()=>{
 const runtime=fakeRuntime(),c=createSupplyRunController({load:()=>runtime});
 const opening=c.open({closeHome:()=>runtime.log.push('closed')});await tick();assert.equal(runtime.log.includes('begin'),false,'not yet');
 runtime.resolveReady();await opening;assert.deepEqual(runtime.log,['closed','begin']);assert.equal(c.state,'playing');
});
test('controller: leaving the countdown releases a held film; one still loading is disposed the moment it arrives',async()=>{
 let runtime=fakeRuntime(),c=createSupplyRunController({load:()=>runtime});
 const held=c.prepare();runtime.resolveReady();await held;assert.equal(c.state,'holding');
 assert.equal(c.release(),true);assert.equal(c.state,'idle');assert.equal(c.release(),false);await tick();assert.deepEqual(runtime.log,['dispose']);
 runtime=fakeRuntime();c=createSupplyRunController({load:()=>runtime});const slow=c.prepare();assert.equal(c.release(),true);await tick();assert.deepEqual(runtime.log,[],'never disposed while its models are still loading');runtime.resolveReady();
 assert.equal(await slow,null,'resolves to nothing');assert.deepEqual(runtime.log,['dispose']);assert.equal(c.state,'idle');
 // Released while an open is waiting for it: that open fails loudly, so the caller can fall back, instead of hanging.
 runtime=fakeRuntime();c=createSupplyRunController({load:()=>runtime});
 const waiting=c.open({});await tick();c.release();runtime.resolveReady();await assert.rejects(waiting,/released/);
});
test('controller: after a release it can prepare and open again from scratch',async()=>{
 const made=[];const c=createSupplyRunController({load:()=>{const r=fakeRuntime();made.push(r);r.resolveReady();return r;}});
 await c.prepare();c.release();await c.prepare();assert.equal(made.length,2);assert.equal(c.state,'holding');
 await c.open();assert.deepEqual(made[0].log,['dispose']);assert.deepEqual(made[1].log,['begin']);
});
test('controller: failures never leave it stuck, and never lose the chance to try again',async()=>{
 let n=0;const c=createSupplyRunController({load:()=>{n++;if(n===1)throw new Error('chunk failed');const r=fakeRuntime();r.resolveReady();return r;}});
 await assert.rejects(c.prepare(),/chunk failed/);assert.equal(c.state,'idle');await c.prepare();assert.equal(c.state,'holding');
 const broken=fakeRuntime({readyError:new Error('models failed')}),d=createSupplyRunController({load:()=>broken});
 const p=d.prepare();broken.resolveReady();await assert.rejects(p,/models failed/);assert.equal(d.state,'idle');assert.deepEqual(broken.log,['dispose'],'a half-loaded film is cleaned up');
 const refuses=fakeRuntime({beginResult:false});refuses.resolveReady();const e=createSupplyRunController({load:()=>refuses});
 await assert.rejects(e.open({}),/could not begin/);
 const quiet=fakeRuntime();quiet.resolveReady();const f=createSupplyRunController({load:()=>quiet});
 await f.open({closeHome:()=>{throw new Error('menu exploded');}});assert.ok(quiet.log.includes('begin'),'a failing home screen does not stop the film');
});
