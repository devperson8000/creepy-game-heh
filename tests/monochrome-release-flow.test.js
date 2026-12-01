import test from 'node:test';
import assert from 'node:assert/strict';
import {decideEntry,needsReleaseClock,isFrontRouterPath,MONOCHROME1_PATH} from '../src/monochrome-entry.js';
import {createIntroSeen,INTRO_SEEN_KEY,INTRO_VERSION} from '../src/monochrome2-seen.js';
import {readReleased,runEntry,completeIntro} from '../src/monochrome2-flow.js';
import {DEVICE_GRACE_MS,readReleaseClock} from '../src/monochrome2-clock.js';
import {describeClock,createCountdown,createAutoOpenGuard,partsText,spokenTime,formatLocalRelease,NEAR_MS,OPEN_JITTER_MS} from '../src/monochrome2-countdown.js';
import {shouldWarm,createWarmer,WARM_WINDOW_MS,HOME_ASSETS,INTRO_ASSETS,LEVEL0_ASSETS} from '../src/monochrome2-warm.js';
import {rehearsalReleaseAt} from '../src/monochrome2-release.js';
import {prepareMonochrome2Edit,MONOCHROME2_EDIT} from '../src/monochrome2-edit.js';
import {MONOCHROME2_RELEASE_AT,monochrome2ReleaseStatus} from '../src/monochrome2-release-time.js';

const storage=()=>{const map=new Map();return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>void map.set(k,String(v)),removeItem:k=>void map.delete(k),map};};
const view=(path,released,seen,extra={})=>decideEntry({pathname:path,released,seen,...extra});

test('before the release, / is still Monochrome 1 and the sealed/preview views follow the old behaviour',()=>{
 assert.deepEqual(view('/',false,false),{view:'monochrome1'});assert.deepEqual(view('/',false,true),{view:'monochrome1'});
 assert.deepEqual(view('/monochrome2',false,false),{view:'intro-preview'});
 assert.deepEqual(view('/monochrome2',false,false,{previewBeforeRelease:false}),{view:'sealed'});
 assert.deepEqual(view('/monochrome2/play',false,true),{view:'sealed'});
});
test('after the release, an unseen player must watch the cinematic and the edit, whichever Monochrome 2 address they use',()=>{
 for(const path of ['/','/monochrome2','/monochrome2/','/monochrome2/play','/monochrome2/play/'])assert.deepEqual(view(path,true,false),{view:'intro-required'},path);
});
test('after the release, a player who has seen it lands on Level 0 at /',()=>{
 assert.deepEqual(view('/',true,true),{view:'play'});
 assert.deepEqual(view('/monochrome2',true,true),{view:'play',address:'/'});
 assert.deepEqual(view('/monochrome2/play',true,true),{view:'play',address:'/'});
});
test('/monochrome1 is Monochrome 1 for everyone, always, and never needs the release clock',()=>{
 for(const released of [false,true])for(const seen of [false,true])assert.deepEqual(view('/monochrome1',released,seen),{view:'monochrome1'});
 assert.equal(MONOCHROME1_PATH,'/monochrome1');assert.equal(needsReleaseClock('/monochrome1'),false);assert.equal(needsReleaseClock('/monochrome1/'),false);
 for(const p of ['/','/monochrome2','/monochrome2/play'])assert.equal(needsReleaseClock(p),true);
 assert.ok(['/','/monochrome1','/monochrome2','/monochrome2/play'].every(isFrontRouterPath));assert.ok(!isFrontRouterPath('/backrooms'));
});
test('only a real "released" counts: truthy look-alikes and missing state fail closed to Monochrome 1',()=>{
 for(const released of ['yes',1,{},undefined,null])assert.deepEqual(view('/',released,true),{view:'monochrome1'});
 assert.deepEqual(view('/something-else',true,true),{view:'monochrome1'});
});

test('the release time is the one the Monochrome 1 menu advertises: Wednesday 2 December 2026, 9:00 AM Sydney',()=>{
 assert.equal(MONOCHROME2_RELEASE_AT,'2026-12-02T09:00:00+11:00');
 const at=Date.parse(MONOCHROME2_RELEASE_AT);
 assert.equal(monochrome2ReleaseStatus(at-1).released,false);assert.equal(monochrome2ReleaseStatus(at).released,true);
 assert.equal(new Date(at).toLocaleString('en-AU',{timeZone:'Australia/Sydney',weekday:'long',day:'2-digit',month:'long',hour:'numeric',hour12:true}).toLowerCase().includes('wednesday'),true);
});

test('seen is remembered per browser, versioned, tolerant of bad or blocked storage, and "this visit only" does not persist',()=>{
 const s=storage(),seen=createIntroSeen({storage:s,session:storage()});
 assert.equal(seen.hasSeen(),false);seen.mark(1234);assert.equal(seen.hasSeen(),true);
 assert.equal(createIntroSeen({storage:s,session:storage()}).hasSeen(),true,'a new page in the same browser still counts');
 s.map.set(INTRO_SEEN_KEY,JSON.stringify({version:INTRO_VERSION+1,at:1}));assert.equal(createIntroSeen({storage:s,session:storage()}).hasSeen(),false,'a new version of the edit is watched again');
 s.map.set(INTRO_SEEN_KEY,'not json');assert.equal(createIntroSeen({storage:s,session:storage()}).hasSeen(),false);
 const blocked={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');},removeItem(){throw new Error('blocked');}};
 const sealedOff=createIntroSeen({storage:blocked,session:blocked});assert.equal(sealedOff.hasSeen(),false);assert.doesNotThrow(()=>sealedOff.mark());assert.equal(sealedOff.hasSeen(),true,'this page keeps working');
 const persistent=storage(),visit=storage(),brief=createIntroSeen({storage:persistent,session:visit});brief.markForThisVisit();
 assert.equal(brief.hasSeen(),true);assert.equal(persistent.map.size,0,'not remembered next time');assert.equal(createIntroSeen({storage:persistent,session:visit}).hasSeen(),true,'but fine within this visit');
 assert.equal(createIntroSeen({storage:persistent,session:storage()}).hasSeen(),false);
 brief.clear();assert.equal(brief.hasSeen(),false);
});

const releaseOf=(state,{hang=false}={})=>({calls:0,start(){this.calls++;return hang?new Promise(()=>{}):Promise.resolve();},sample:()=>state});
const FAR={now:0,releaseAt:'2099-01-01T00:00:00Z'};
test('the release is read from the server clock first, and checking never hangs the page',async()=>{
 assert.equal(await readReleased(releaseOf({confirmed:true,scheduled:true,released:true}),FAR),true);
 assert.equal(await readReleased(releaseOf({confirmed:true,scheduled:true,released:false,remainingMs:5000}),{now:Date.parse('2100-01-01'),releaseAt:'2099-01-01T00:00:00Z'}),false,'the server says not yet, whatever the device clock says');
 assert.equal(await readReleased(releaseOf({confirmed:true,scheduled:false,released:false}),FAR),false);
 const started=Date.now();assert.equal(await readReleased(releaseOf({confirmed:false,released:false},{hang:true}),{timeoutMs:30,...FAR}),false);assert.ok(Date.now()-started<500);
 assert.equal(await readReleased({start(){throw new Error('offline');},sample:()=>({confirmed:false,released:false})},FAR),false);
 assert.equal(await readReleased(releaseOf({confirmed:false,released:true}),FAR),true,'the dev-only ?unlock=1 yields this; production cannot');
});
test('if the release server is down on launch day, the release time in the build still opens it (after a short grace)',async()=>{
 const down=()=>releaseOf({confirmed:false,released:false}),at=Date.parse('2026-12-02T09:00:00+11:00'),releaseAt='2026-12-02T09:00:00+11:00';
 assert.equal(await readReleased(down(),{now:at-1,releaseAt}),false);
 assert.equal(await readReleased(down(),{now:at+DEVICE_GRACE_MS-1,releaseAt}),false);
 assert.equal(await readReleased(down(),{now:at+DEVICE_GRACE_MS,releaseAt}),true);
 assert.equal(await readReleased(down(),{now:at+9e9,releaseAt:null}),false,'with no release time at all it stays sealed');
});

function harness({released,seen=false,path='/',hang=false}){
 const store=createIntroSeen({storage:storage(),session:storage()});if(seen)store.mark();
 const log=[],state={confirmed:true,scheduled:true,released,remainingMs:released?0:9e6};
 const release=releaseOf(state,{hang}),views={
  monochrome1:()=>log.push('monochrome1'),introRequired:()=>log.push('intro-required'),introPreview:()=>log.push('intro-preview'),play:()=>log.push('play'),
  sealed:async()=>{log.push('sealed');state.released=true;}
 };
 return {store,log,release,state,views,run:(more={})=>runEntry({pathname:path,release,seen:store,views,setAddress:a=>log.push('address '+a),timeoutMs:30,clock:FAR,...more})};
}
test('runEntry: / before the release shows Monochrome 1; after it, the gate or Level 0',async()=>{
 let h=harness({released:false});await h.run();assert.deepEqual(h.log,['monochrome1']);
 h=harness({released:true});await h.run();assert.deepEqual(h.log,['intro-required']);
 h=harness({released:true,seen:true});await h.run();assert.deepEqual(h.log,['play']);
});
test('runEntry: if the release cannot be confirmed, / stays Monochrome 1 (fails closed)',async()=>{
 const h=harness({released:false,hang:true});await h.run();assert.deepEqual(h.log,['monochrome1']);
});
test('runEntry: /monochrome1 never touches the release clock',async()=>{
 const h=harness({released:true,seen:true,path:'/monochrome1'});await h.run();assert.deepEqual(h.log,['monochrome1']);assert.equal(h.release.calls,0);
});
test('runEntry: waiting on the sealed screen, then the release opens: an unseen player is sent through the cinematic, not into the game',async()=>{
 let h=harness({released:false,path:'/monochrome2/play'});await h.run();assert.deepEqual(h.log,['sealed','intro-required']);
 h=harness({released:false,path:'/monochrome2/play',seen:true});await h.run();assert.deepEqual(h.log,['sealed','address /','play']);
});
test('runEntry: an old Monochrome 2 link moves a returning player to / without reloading',async()=>{
 const h=harness({released:true,seen:true,path:'/monochrome2'});await h.run();assert.deepEqual(h.log,['address /','play']);
});

test('completeIntro: the edit plays, the player is marked as seen, the address becomes /, then Level 0 starts',async()=>{
 const log=[],store=createIntroSeen({storage:storage(),session:storage()});
 const runtime={dispose:()=>log.push('dispose')},edit={play:async({onPlaying})=>{log.push('edit');onPlaying();return 'played';}};
 const out=await completeIntro({runtime,edit,seen:store,startPlay:async()=>{log.push('play');return 'GAME';},setAddress:a=>log.push('address '+a)});
 assert.equal(out.game,'GAME');assert.equal(out.outcome,'played');assert.equal(store.hasSeen(),true);
 assert.deepEqual(log,['edit','dispose','dispose','address /','play']);
});
test('completeIntro: no edit configured yet still completes and marks seen; a failed edit lets them in for this visit only',async()=>{
 let persistent=storage(),store=createIntroSeen({storage:persistent,session:storage()});
 const none=prepareMonochrome2Edit({config:{src:null}});
 assert.equal((await completeIntro({runtime:null,edit:none,seen:store,startPlay:async()=>1})).outcome,'absent');assert.ok(persistent.map.has(INTRO_SEEN_KEY));
 persistent=storage();store=createIntroSeen({storage:persistent,session:storage()});
 const out=await completeIntro({runtime:null,edit:{play:async()=>'failed'},seen:store,startPlay:async()=>1});
 assert.equal(out.outcome,'failed');assert.equal(store.hasSeen(),true);assert.equal(persistent.map.size,0,'they will see the edit next time');
});

// A tiny DOM stand-in: just enough to drive the edit player.
function fakeDoc({playImpl}={}){
 const make=tag=>{const n={tag,style:{},children:[],listeners:{},attrs:{},paused:true,removed:false,
  append(...c){this.children.push(...c);},remove(){this.removed=true;},addEventListener(t,f){(this.listeners[t]??=[]).push(f);},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this[k];},
  emit(t){const e={prevented:false,preventDefault(){this.prevented=true;},stopPropagation(){}};(this.listeners[t]||[]).forEach(f=>f(e));return e;},
  pause(){this.paused=true;},load(){},play(){return (this.playImpl??(()=>Promise.resolve()))();}};return n;};
 const doc={createElement:tag=>{const n=make(tag);if(tag==='video'&&playImpl)n.playImpl=playImpl;doc.made.push(n);return n;},made:[],body:make('body')};return doc;
}
test('the edit: absent config plays nothing; a real one plays full-screen and cannot be skipped',async()=>{
 assert.equal(MONOCHROME2_EDIT.src,'/video/monochrome2-edit.mp4','the edit is wired in');
 assert.equal(prepareMonochrome2Edit({config:{src:null}}).configured,false);
 const doc=fakeDoc(),edit=prepareMonochrome2Edit({config:{src:'/video/edit.mp4',startTimeoutMs:5000},doc});
 const [overlay,video]=doc.made;assert.equal(edit.configured,true);assert.equal(video.controls,false);assert.equal(video.preload,'auto');
 let playing=0;const done=edit.play({onPlaying:()=>playing++});
 assert.ok(doc.body.children.includes(overlay));
 for(const type of ['click','dblclick','contextmenu','keydown'])assert.equal(overlay.emit(type).prevented,true,type+' is swallowed');
 video.emit('playing');assert.equal(playing,1);video.emit('ended');
 assert.equal(await done,'played');assert.equal(overlay.removed,true);
});
test('the edit: a load error does not trap the player',async()=>{
 const doc=fakeDoc(),edit=prepareMonochrome2Edit({config:{src:'/x.mp4',startTimeoutMs:5000},doc});const done=edit.play();doc.made[1].emit('error');assert.equal(await done,'failed');
});
test('the edit: if the browser blocks sound, a CONTINUE button starts it, then it plays to the end',async()=>{
 let attempts=0;const doc=fakeDoc({playImpl:()=>++attempts===1?Promise.reject(new Error('NotAllowedError')):Promise.resolve()});
 const edit=prepareMonochrome2Edit({config:{src:'/x.mp4',startTimeoutMs:5000},doc}),done=edit.play();
 await new Promise(r=>setTimeout(r,5));
 const [overlay,video]=doc.made,button=overlay.children.find(c=>c.tag==='button');assert.ok(button&&button.textContent==='CONTINUE');
 button.emit('click');await new Promise(r=>setTimeout(r,5));assert.equal(attempts,2);video.emit('playing');video.emit('ended');assert.equal(await done,'played');
});
test('the edit: one that never starts fails after its timeout instead of hanging forever',async()=>{
 const doc=fakeDoc(),edit=prepareMonochrome2Edit({config:{src:'/x.mp4',startTimeoutMs:25},doc});assert.equal(await edit.play(),'failed');
});

// ---- the home-screen countdown

const at=Date.parse('2026-12-02T09:00:00+11:00');
const server=(over={})=>readReleaseClock({sample:()=>({confirmed:true,scheduled:true,released:false,remainingMs:3e6,...over}),now:0});
test('the clock: server first, then the device clock against the release time in the build, never negative',()=>{
 assert.deepEqual({s:server().source,r:server().released,ms:server().remainingMs},{s:'server',r:false,ms:3e6});
 assert.equal(readReleaseClock({sample:()=>({confirmed:true,scheduled:true,released:true})}).released,true);
 assert.equal(readReleaseClock({sample:()=>({confirmed:true,scheduled:false})}).scheduled,false,'a server with no date means "to be announced", not the build date');
 const device=readReleaseClock({sample:()=>({confirmed:false}),now:at-5000,releaseAt:at});assert.deepEqual({s:device.source,r:device.released,ms:device.remainingMs},{s:'device',r:false,ms:5000});
 assert.equal(readReleaseClock({sample:()=>({confirmed:false}),now:at+1,releaseAt:at}).remainingMs,0);
 assert.equal(readReleaseClock({sample:()=>{throw new Error('x');},now:at-1,releaseAt:at}).source,'device','a throwing sample cannot break the page');
 assert.equal(readReleaseClock({sample:null,now:0,releaseAt:null}).source,'none');
});
test('the panel text: waiting, near, opening (this page opens it) and open (a Play button instead)',()=>{
 const wait=describeClock(server({remainingMs:3*86400000+4*3600000+5*60000+6000}));
 assert.equal(wait.state,'waiting');assert.deepEqual(wait.parts,{days:3,hours:4,minutes:5,seconds:6});assert.match(wait.copy,/WEDNESDAY 02 DECEMBER 2026/);assert.equal(wait.showPlay,false);
 const near=describeClock(server({remainingMs:NEAR_MS}));assert.equal(near.state,'near');assert.equal(describeClock(server({remainingMs:NEAR_MS+1})).state,'waiting');
 const opening=describeClock(server({released:true,remainingMs:0}),{auto:true}),open=describeClock(server({released:true,remainingMs:0}),{auto:false});
 assert.equal(opening.state,'opening');assert.equal(opening.showPlay,false);assert.equal(open.state,'open');assert.equal(open.showPlay,true);assert.match(open.title,/is out/);
 assert.equal(describeClock({scheduled:false}).state,'unscheduled');assert.equal(describeClock({scheduled:false}).parts,null);
 assert.deepEqual(describeClock(server({remainingMs:1})).parts,{days:0,hours:0,minutes:0,seconds:1},'rounds up: reads 00:00:00:01 until the very last moment, 00 only at opening');
 assert.deepEqual(partsText({days:3,hours:4,minutes:15,seconds:7}),{days:'03',hours:'04',minutes:'15',seconds:'07'});assert.deepEqual(partsText({days:120,hours:0,minutes:0,seconds:0}).days,'120');
 assert.equal(spokenTime({days:1,hours:0,minutes:2,seconds:1}),'1 day, 2 minutes, 1 second');assert.equal(spokenTime({days:0,hours:0,minutes:0,seconds:0}),'0 seconds');
});
test('the visitor sees the release in their own time zone, and nothing extra when it matches Sydney',()=>{
 assert.equal(formatLocalRelease(at,{locale:'en-GB',timeZone:'Europe/London'}),'TUE 1 DEC, 22:00 GMT','London sees Tuesday night: the local line is what stops people missing it');
 assert.match(formatLocalRelease(at,{locale:'en-US',timeZone:'America/Los_Angeles'}),/TUE.*DEC 1.*2:00 PM/);
 assert.equal(formatLocalRelease(at,{locale:'en-AU',timeZone:'Australia/Sydney'}),null);
 assert.equal(formatLocalRelease(NaN),null);assert.equal(formatLocalRelease(at,{timeZone:'Not/AZone'}),null,'a bad zone cannot break the panel');
});

function manualTimers(){const queue=[];return {queue,setTimer:(fn,ms)=>{const t={fn,ms,cancelled:false};queue.push(t);return t;},clearTimer:t=>{if(t)t.cancelled=true;},pending:()=>queue.filter(t=>!t.cancelled&&!t.done),runNext(){const t=queue.find(x=>!x.cancelled&&!x.done);if(!t)return false;t.done=true;t.fn();return true;}};}
test('the countdown ticks on the second, opens once, only after a small random delay, and stops cleanly',()=>{
 const timers=manualTimers(),log=[];let remaining=3500;
 const read=()=>({scheduled:true,released:remaining<=0,remainingMs:Math.max(0,remaining)});
 const countdown=createCountdown({read,setTimer:timers.setTimer,clearTimer:timers.clearTimer,random:()=>.5,onTick:c=>log.push('tick '+c.remainingMs),onOpening:()=>log.push('opening'),onOpen:()=>log.push('open')});
 countdown.start();countdown.start();assert.equal(timers.pending().length,1,'starting twice does not double the timer');
 assert.equal(timers.pending()[0].ms,508,'aims for just after the next second boundary');
 remaining=3000;timers.runNext();assert.equal(timers.pending()[0].ms,1000);
 remaining=0;timers.runNext();assert.deepEqual(log.slice(-2),['tick 0','opening']);
 assert.equal(timers.pending()[0].ms,OPEN_JITTER_MS/2,'opens after a jittered delay, not all at the same instant');
 timers.runNext();assert.equal(log.at(-1),'open');assert.equal(timers.pending().length,0);
 countdown.poke();assert.equal(log.filter(x=>x==='open').length,1,'never opens twice');
 const again=manualTimers(),log2=[];const c2=createCountdown({read:()=>({scheduled:true,released:false,remainingMs:5000}),setTimer:again.setTimer,clearTimer:again.clearTimer,onTick:()=>log2.push('t')});c2.start();c2.stop();again.runNext();assert.equal(log2.length,1,'stopping cancels the next tick');
});
test('the countdown can be nudged when the server answers or the tab returns, and waits quietly with no date',()=>{
 const timers=manualTimers();let clock={scheduled:true,released:false,remainingMs:90000};const seen=[];
 const countdown=createCountdown({read:()=>clock,setTimer:timers.setTimer,clearTimer:timers.clearTimer,onTick:c=>seen.push(c.remainingMs)});
 countdown.start();clock={scheduled:true,released:false,remainingMs:60000};countdown.poke();assert.deepEqual(seen,[90000,60000]);assert.equal(timers.pending().length,1);
 const idle=manualTimers(),idleClock=createCountdown({read:()=>({scheduled:false,released:false,remainingMs:null}),setTimer:idle.setTimer,clearTimer:idle.clearTimer});idleClock.start();assert.equal(idle.pending()[0].ms,1000);
 const late=manualTimers(),lateClock=createCountdown({read:()=>({scheduled:true,released:false,remainingMs:0}),setTimer:late.setTimer,clearTimer:late.clearTimer});lateClock.start();assert.equal(late.pending()[0].ms,250,'at zero but not confirmed open yet it polls quickly');
});
test('automatic opens are limited to three a minute, so a bad clock cannot loop a reload',()=>{
 const store=storage();let now=1000;const guard=createAutoOpenGuard({storage:store,now:()=>now});
 assert.equal(guard.allow(),true);guard.record();guard.record();assert.equal(guard.allow(),true);guard.record();assert.equal(guard.allow(),false);
 now+=60001;assert.equal(guard.allow(),true,'the window slides');
 store.setItem('monochrome2.auto-open','garbage');assert.equal(createAutoOpenGuard({storage:store,now:()=>now}).allow(),true);
 assert.equal(createAutoOpenGuard({storage:null}).allow(),true);
});

// ---- launch-day warming

test('warming starts in the last quarter hour, never on data-saver or slow connections',()=>{
 assert.equal(shouldWarm({remainingMs:WARM_WINDOW_MS,connection:{}}),true);assert.equal(shouldWarm({remainingMs:WARM_WINDOW_MS+1,connection:{}}),false);
 assert.equal(shouldWarm({remainingMs:0,connection:{}}),true);assert.equal(shouldWarm({remainingMs:null,connection:{}}),false);
 assert.equal(shouldWarm({remainingMs:1000,connection:{saveData:true}}),false);
 for(const effectiveType of ['slow-2g','2g','3g'])assert.equal(shouldWarm({remainingMs:1000,connection:{effectiveType}}),false);
 assert.equal(shouldWarm({remainingMs:1000,connection:{effectiveType:'4g'}}),true);
});
test('the warmer loads code first, then each asset once at low priority, ignores failures, and only ever runs once',async()=>{
 const calls=[],loaded=[];
 const fetcher=async(url,options)=>{calls.push([url,options.priority]);if(url.endsWith('.glb')&&url.includes('bacteria'))throw new Error('offline');return {ok:true,arrayBuffer:async()=>new ArrayBuffer(1)};};
 const warmer=createWarmer({fetcher,assets:['/a.glb','/models/backrooms/bacteria.glb','/b.mp3'],importers:[async()=>loaded.push('intro'),async()=>{throw new Error('chunk');},async()=>loaded.push('play')]});
 assert.equal(warmer.started,false);const first=warmer.warm();assert.equal(warmer.warm(),first);await first;
 assert.deepEqual(loaded,['intro','play']);assert.deepEqual(calls.map(c=>c[0]),['/a.glb','/models/backrooms/bacteria.glb','/b.mp3']);assert.ok(calls.every(c=>c[1]==='low'));assert.equal(warmer.started,true);
 await createWarmer({fetcher:null}).warm();
 assert.deepEqual(HOME_ASSETS,[...INTRO_ASSETS,...LEVEL0_ASSETS]);
});

// ---- rehearsal (development only)

test('rehearsal: ?releaseIn=N sets a target that survives the reload, ?releaseIn=off clears it, and production ignores it all',()=>{
 const store=storage(),at0=1e12;
 assert.equal(rehearsalReleaseAt({search:'',storage:store,now:at0,dev:true}),null);
 assert.equal(rehearsalReleaseAt({search:'?releaseIn=20',storage:store,now:at0,dev:true}),at0+20000);
 assert.equal(rehearsalReleaseAt({search:'',storage:store,now:at0+5000,dev:true}),at0+20000,'still counting after the page reloads without the parameter');
 assert.equal(rehearsalReleaseAt({search:'?releaseIn=off',storage:store,now:at0,dev:true}),null);assert.equal(rehearsalReleaseAt({search:'',storage:store,now:at0,dev:true}),null);
 for(const bad of ['?releaseIn=','?releaseIn=abc','?releaseIn=-5'])assert.equal(rehearsalReleaseAt({search:bad,storage:storage(),now:at0,dev:true}),null,bad);
 assert.equal(rehearsalReleaseAt({search:'?releaseIn=20',storage:store,now:at0,dev:false}),null,'never in a production build');
});

// ---- the panel itself, against a minimal fake DOM

async function panelHarness({remainingMs,released=false,isHome=true,canOpen=true,visible='visible',guard}={}){
 const listeners={};
 const make=tag=>({tag,className:'',textContent:'',hidden:false,dataset:{},children:[],attrs:{},listeners:{},type:'',id:'',
  append(...c){this.children.push(...c);},setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){(this.listeners[t]??=[]).push(f);},click(){(this.listeners.click||[]).forEach(f=>f());}});
 const fakeDocument={createElement:make,visibilityState:visible,addEventListener:(t,f)=>{(listeners[t]??=[]).push(f);},removeEventListener:(t,f)=>{listeners[t]=(listeners[t]||[]).filter(x=>x!==f);}};
 const previous=globalThis.document;globalThis.document=fakeDocument;
 const {createReleasePanel}=await import('../src/monochrome2-release-panel.js');
 const timers=manualTimers(),opened=[],warmed=[];let state={confirmed:true,scheduled:true,released,remainingMs:released?0:remainingMs};
 const subs=new Set(),release={sample:()=>state,subscribe:f=>{subs.add(f);return()=>subs.delete(f);},start:async()=>{}};
 const panel=createReleasePanel({release,isHome:()=>isHome,canOpen:()=>canOpen,open:()=>opened.push('open'),guard:guard??{allow:()=>true,record(){opened.push('recorded');}},now:()=>0,timers:{setTimer:timers.setTimer,clearTimer:timers.clearTimer,random:()=>0},warmer:{started:false,warm(){warmed.push('warm');this.started=true;}}});
 const find=(node,pred,out=[])=>{if(pred(node))out.push(node);node.children.forEach(c=>find(c,pred,out));return out;};
 return {panel,timers,opened,warmed,fakeDocument,listeners,find:pred=>find(panel.node,pred),setState:s=>{state=s;},fire:()=>subs.forEach(f=>f()),restore:()=>{globalThis.document=previous;}};
}
test('the panel shows a live countdown with a spoken label, and the date in the local time zone line',async()=>{
 const h=await panelHarness({remainingMs:2*86400000+3*3600000+4*60000+5000});
 const digits=h.find(n=>n.tag==='b').map(n=>n.textContent);assert.deepEqual(digits,['02','03','04','05']);
 const timer=h.find(n=>n.attrs.role==='timer')[0];assert.equal(timer.attrs['aria-label'],'Monochrome 2 opens in 2 days, 3 hours, 4 minutes, 5 seconds');
 assert.equal(h.panel.node.dataset.state,'waiting');assert.equal(h.find(n=>n.tag==='h2')[0].textContent,'Monochrome 2 is coming.');
 assert.equal(h.find(n=>n.id==='lobby-play-monochrome2')[0].hidden,true);assert.deepEqual(h.warmed,[],'no warming with days to go');
 h.panel.dispose();h.restore();
});
test('the panel turns urgent in the last minute and starts warming inside the last quarter hour',async()=>{
 const h=await panelHarness({remainingMs:50000});assert.equal(h.panel.node.dataset.state,'near');assert.deepEqual(h.warmed,['warm']);h.panel.dispose();h.restore();
});
test('at zero on the home screen the panel opens Monochrome 2 by itself, once, and records it for the reload guard',async()=>{
 const h=await panelHarness({remainingMs:1000});h.setState({confirmed:true,scheduled:true,released:true,remainingMs:0});
 h.timers.runNext();assert.equal(h.panel.node.dataset.state,'opening');assert.deepEqual(h.opened,[]);
 h.timers.runNext();assert.deepEqual(h.opened,['recorded','open']);h.timers.runNext();assert.deepEqual(h.opened,['recorded','open'],'only once');
 h.panel.dispose();h.restore();
});
test('away from the home screen, in a waiting room, or after too many reloads, it shows a Play button and never opens by itself',async()=>{
 for(const options of [{isHome:false},{canOpen:false},{guard:{allow:()=>false,record(){}}}]){
  const h=await panelHarness({released:true,...options});h.timers.runNext();h.timers.runNext();
  assert.deepEqual(h.opened,[],JSON.stringify(Object.keys(options)));assert.equal(h.panel.node.dataset.state,'open');
  const play=h.find(n=>n.id==='lobby-play-monochrome2')[0];assert.equal(play.hidden,false);play.click();assert.deepEqual(h.opened,['open'],'the button opens it');
  h.panel.dispose();h.restore();
 }
});
test('a hidden tab waits and opens when its player comes back; a server answer or a returning tab refreshes the display',async()=>{
 const h=await panelHarness({released:true,visible:'hidden'});h.timers.runNext();h.timers.runNext();assert.deepEqual(h.opened,[],'nothing while hidden');
 h.fakeDocument.visibilityState='visible';h.listeners.visibilitychange.forEach(f=>f());assert.deepEqual(h.opened,['recorded','open']);
 h.panel.dispose();assert.equal(h.listeners.visibilitychange.length,0,'dispose removes its listener');h.restore();
 const g=await panelHarness({remainingMs:90000});g.setState({confirmed:true,scheduled:true,released:false,remainingMs:30000});g.fire();assert.equal(g.panel.node.dataset.state,'near');g.panel.dispose();g.restore();
});
test('no release date announced: the panel says so and hides the digits',async()=>{
 const h=await panelHarness({remainingMs:1});h.setState({confirmed:true,scheduled:false,released:false});h.fire();
 assert.equal(h.panel.node.dataset.state,'unscheduled');assert.equal(h.find(n=>n.attrs.role==='timer')[0].hidden,true);assert.equal(h.find(n=>n.className==='lobby-coming-soon-copy')[0].textContent,'RELEASE TIME TO BE ANNOUNCED');
 h.panel.dispose();h.restore();
});

// ---- the whole launch, start to finish

test('launch day, end to end: countdown -> opens at zero -> cinematic and edit -> / is Monochrome 2 -> /monochrome1 is still Monochrome 1',async()=>{
 const persistent=storage(),session=storage(),log=[];
 const newVisit=()=>createIntroSeen({storage:persistent,session});
 // 1. Home screen, a few seconds before 9:00: the clock counts down and opens Monochrome 2 at zero.
 let remaining=2500;const clockNow=()=>({scheduled:true,released:remaining<=0,remainingMs:Math.max(0,remaining)});
 const timers=manualTimers();
 createCountdown({read:clockNow,setTimer:timers.setTimer,clearTimer:timers.clearTimer,random:()=>0,onOpen:()=>log.push('home screen reloads /')}).start();
 remaining=0;timers.runNext();timers.runNext();assert.deepEqual(log,['home screen reloads /']);
 // 2. The reload lands on /, the server says released, and this browser has not seen the intro: the gate runs.
 const views=name=>({monochrome1:()=>log.push(name+':m1'),introRequired:()=>log.push(name+':intro'),introPreview:()=>log.push(name+':preview'),play:()=>log.push(name+':play'),sealed:async()=>{}});
 const released={start:async()=>{},sample:()=>({confirmed:true,scheduled:true,released:true,remainingMs:0})};
 await runEntry({pathname:'/',release:released,seen:newVisit(),views:views('visit1'),clock:FAR});
 // 3. The cinematic ends, the edit plays, they are marked as seen and Level 0 starts at /.
 const seen=newVisit();
 await completeIntro({runtime:{dispose(){}},edit:{play:async()=>'played'},seen,startPlay:async()=>log.push('level 0'),setAddress:a=>log.push('address '+a)});
 // 4. Every later visit: / is Level 0, the old Monochrome 2 addresses move to /, and /monochrome1 is Monochrome 1.
 for(const [path,name] of [['/','visit2'],['/monochrome2','visit3'],['/monochrome2/play','visit4'],['/monochrome1','visit5']])await runEntry({pathname:path,release:released,seen:newVisit(),views:views(name),setAddress:a=>log.push('address '+a),clock:FAR});
 assert.deepEqual(log,['home screen reloads /','visit1:intro','address /','level 0','visit2:play','address /','visit3:play','address /','visit4:play','visit5:m1']);
 // 5. A different browser has not seen it: they get the gate too, but /monochrome1 never does.
 const other=createIntroSeen({storage:storage(),session:storage()});log.length=0;
 await runEntry({pathname:'/monochrome2/play',release:released,seen:other,views:views('friend'),clock:FAR});
 await runEntry({pathname:'/monochrome1',release:released,seen:other,views:views('friend'),clock:FAR});
 assert.deepEqual(log,['friend:intro','friend:m1']);
});
