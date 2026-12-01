import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {armRehearsal,readRehearsal,disarmRehearsal,rehearsalReleaseTime,REHEARSAL_KEY,REHEARSAL_SEEN_KEY,REHEARSAL_TTL_MS} from '../src/monochrome2-rehearsal.js';
import {rehearsalFetch} from '../src/monochrome2-release.js';
import {createIntroSeen} from '../src/monochrome2-seen.js';
import {readReleaseClock,DEVICE_GRACE_MS} from '../src/monochrome2-clock.js';
import {readReleased} from '../src/monochrome2-flow.js';
import {describeRehearsal,clockText,startRehearsalBanner} from '../src/monochrome2-rehearsal-banner.js';
import {SCENARIOS,MANUAL_CHECKS,applyScenario,resetRehearsal,runBrowserChecks} from '../src/monochrome2-launch-scenarios.js';
import {runLaunchChecks,inspectMp4,formatReport,summarize,ROUTES,EDIT_MAX_BYTES} from '../src/monochrome2-launch-checks.js';
import {MONOCHROME2_EDIT} from '../src/monochrome2-edit.js';
import {MONOCHROME2_RELEASE_AT,MONOCHROME2_RELEASE_VERSION} from '../src/monochrome2-release-time.js';
import {HOME_ASSETS} from '../src/monochrome2-warm.js';

const storage=()=>{const map=new Map();return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>void map.set(k,String(v)),removeItem:k=>void map.delete(k),map};};
const publicFile=path=>fileURLToPath(new URL('../public'+path,import.meta.url));

/* ------------------------------------------------------------------ the edit file itself */
test('the edit in the build is a real, streamable MP4 under the uploader limit (guards every future replacement)',()=>{
 assert.ok(MONOCHROME2_EDIT.src,'an edit is wired in');
 const file=publicFile(MONOCHROME2_EDIT.src);assert.ok(existsSync(file),'the file exists in public/: '+file);
 const size=statSync(file).size;assert.ok(size>1e6,'not an empty placeholder');assert.ok(size<EDIT_MAX_BYTES,'under 90 MB, the zip uploader limit: '+size);
 const head=readFileSync(file).subarray(0,262144),mp4=inspectMp4(head);
 assert.equal(mp4.isMp4,true,'starts with an ftyp box');
 assert.equal(mp4.faststart,true,'the metadata (moov) is before the media (mdat): remux with ffmpeg -c copy -movflags +faststart');
});

/* ------------------------------------------------------------------ rehearsal state */
test('rehearsal: armed state is validated, expires, and never leaks into the real clock when absent',()=>{
 const s=storage(),now=1e12;
 assert.equal(readRehearsal({storage:s,now}),null);
 const state=armRehearsal({releaseInMs:30000,mode:'server',now,storage:s});
 assert.deepEqual(state,{releaseAt:now+30000,until:now+30000+REHEARSAL_TTL_MS,mode:'server'});
 assert.deepEqual(readRehearsal({storage:s,now:now+1}),state);
 assert.equal(rehearsalReleaseTime('real',{storage:s,now}),now+30000);
 assert.equal(readRehearsal({storage:s,now:state.until}),null,'expired');assert.equal(s.map.has(REHEARSAL_KEY),false,'and cleaned up');
 assert.equal(rehearsalReleaseTime('real',{storage:s,now}),'real');
 for(const junk of ['nonsense','{}','{"releaseAt":1,"until":9e15,"mode":"weird"}','{"releaseAt":"x","until":9e15,"mode":"server"}']){s.setItem(REHEARSAL_KEY,junk);assert.equal(readRehearsal({storage:s,now}),null,junk);}
 assert.throws(()=>armRehearsal({releaseInMs:-1,storage:s}),RangeError);assert.throws(()=>armRehearsal({releaseInMs:NaN,storage:s}),RangeError);assert.throws(()=>armRehearsal({releaseInMs:1,mode:'x',storage:s}),RangeError);
 armRehearsal({releaseInMs:0,storage:s,now});disarmRehearsal({storage:s});assert.equal(readRehearsal({storage:s,now}),null);
 assert.equal(readRehearsal({storage:null}),null);assert.doesNotThrow(()=>disarmRehearsal({storage:null}));
});
test('rehearsal: the fake release server answers like the real one, or is dead in outage mode',async()=>{
 const armed={releaseAt:5000,until:9e9,mode:'server'};
 const data=await rehearsalFetch({armed,dev:null})();assert.equal(data.version,MONOCHROME2_RELEASE_VERSION);assert.equal(data.releaseAt,5000);assert.ok(Number.isFinite(data.serverNow));
 await assert.rejects(rehearsalFetch({armed:{...armed,mode:'outage'},dev:null})(),/down/);
 assert.equal(rehearsalFetch({armed:null,dev:null}),undefined,'no rehearsal: the real server is used');
 assert.equal((await rehearsalFetch({armed:null,dev:7000})()).releaseAt,7000,'the development ?releaseIn= still works');
});
test('rehearsal outage mode falls back to the rehearsal time on the device clock, 15 s after zero',async()=>{
 const at=1e12,s=storage();armRehearsal({releaseInMs:0,mode:'outage',now:at,storage:s});
 const releaseAt=rehearsalReleaseTime(MONOCHROME2_RELEASE_AT,{storage:s,now:at});assert.equal(releaseAt,at);
 const down={start:async()=>{},sample:()=>({confirmed:false,released:false})};
 assert.equal(readReleaseClock({sample:down.sample,now:at+DEVICE_GRACE_MS-1,releaseAt}).released,false);
 assert.equal(await readReleased(down,{now:at+DEVICE_GRACE_MS,releaseAt}),true);
});
test('rehearsal keeps its own seen memory, so the real one is never touched',()=>{
 const s=storage(),session=storage(),real=createIntroSeen({storage:s,session}),practice=createIntroSeen({storage:s,session,key:REHEARSAL_SEEN_KEY});
 practice.mark();assert.equal(practice.hasSeen(),true);assert.equal(real.hasSeen(),false,'rehearsing never spoils launch day');
 real.mark();practice.clear();assert.equal(practice.hasSeen(),false);assert.equal(real.hasSeen(),true,'and clearing a rehearsal never erases the real one');
});

/* ------------------------------------------------------------------ scenarios */
test('every scenario arms a rehearsal, sets what the browser remembers, and opens a real player path',()=>{
 assert.ok(SCENARIOS.length>=7);assert.equal(new Set(SCENARIOS.map(s=>s.id)).size,SCENARIOS.length,'unique ids');
 for(const s of SCENARIOS){
  const store=storage(),session=storage(),now=1e12,{state,path}=applyScenario(s,{seconds:45,now,storage:store,session});
  const wantMs=(s.open==='input'?45:s.open)*1000;
  assert.equal(state.releaseAt,now+wantMs,s.id+' opens at the right time');assert.equal(state.mode,s.mode,s.id);assert.ok(path.startsWith('/'),s.id);
  assert.deepEqual(readRehearsal({storage:store,now}),state,s.id+' is armed');
  const seen=createIntroSeen({storage:store,session,key:REHEARSAL_SEEN_KEY});assert.equal(seen.hasSeen(),s.seen==='mark',s.id+' seen state');
  assert.ok(s.expect.length>=2,s.id+' says what you should see');
 }
 assert.deepEqual(SCENARIOS.map(s=>s.path).filter((p,i,a)=>a.indexOf(p)===i).sort(),['/','/monochrome1','/monochrome2','/monochrome2/play','/monochrome2/play?join=TEST'].sort(),'covers every entry address, including an invite');
 assert.ok(SCENARIOS.some(s=>s.mode==='outage')&&SCENARIOS.some(s=>s.seen==='mark'),'covers an outage and a returning player');
});
test('resetting a rehearsal disarms it and forgets only the rehearsal memory',()=>{
 const store=storage(),session=storage(),real=createIntroSeen({storage:store,session});real.mark();
 applyScenario(SCENARIOS[2],{storage:store,session});assert.ok(readRehearsal({storage:store}));
 resetRehearsal({storage:store,session});assert.equal(readRehearsal({storage:store}),null);
 assert.equal(createIntroSeen({storage:store,session,key:REHEARSAL_SEEN_KEY}).hasSeen(),false);assert.equal(real.hasSeen(),true);
});
test('the by-eye checklist is complete and has no duplicates',()=>{
 const items=MANUAL_CHECKS.flatMap(g=>g.items);assert.ok(items.length>=25);assert.equal(new Set(items).size,items.length);
 for(const need of [/countdown/i,/reopens by itself/i,/cannot be skipped/i,/hazmat/i,/Bacteria/i,/\/monochrome1/,/Slow 4G/i,/iPhone/i,/waiting room/i,/private window/i])assert.ok(items.some(i=>need.test(i)),String(need));
});

/* ------------------------------------------------------------------ the rehearsal banner */
test('the banner always says the clock is pretend, and says how to leave',()=>{
 assert.equal(clockText(65000),'00:01:05');assert.equal(clockText(-5),'00:00:00');assert.equal(clockText(3600000),'01:00:00');
 const state={releaseAt:100000,until:9e9,mode:'server'};
 assert.equal(describeRehearsal(state,{now:70000,seen:false}).text,'REHEARSAL · LIVE · opens in 00:00:30 · intro not seen');
 assert.equal(describeRehearsal(state,{now:100000,seen:true}).text,'REHEARSAL · LIVE · OPEN · intro seen');
 assert.match(describeRehearsal({...state,mode:'outage'},{now:0}).text,/API DOWN/);assert.equal(describeRehearsal(null).active,false);
});
test('the banner shows, collapses, and exits (disarming the rehearsal)',()=>{
 const make=tag=>({tag,style:{},children:[],listeners:{},textContent:'',hidden:false,attrs:{},append(...c){this.children.push(...c);},remove(){this.removed=true;},setAttribute(k,v){this.attrs[k]=v;},addEventListener(t,f){(this.listeners[t]??=[]).push(f);},click(){(this.listeners.click||[]).forEach(f=>f());}});
 const doc={createElement:make,body:make('body')},s=storage();armRehearsal({releaseInMs:60000,storage:s,now:Date.now()});
 let reloaded=0;const banner=startRehearsalBanner({doc,storage:s,seen:{hasSeen:()=>false},reload:()=>reloaded++});
 const [label,link,exit]=banner.box.children;assert.match(label.textContent,/REHEARSAL · LIVE/);assert.equal(link.href,'/testlaunch');
 label.click();assert.equal(label.textContent,'◂ R');assert.equal(exit.hidden,true);label.click();assert.match(label.textContent,/REHEARSAL/);
 exit.click();assert.equal(readRehearsal({storage:s}),null);assert.equal(reloaded,1);banner.stop();assert.equal(banner.box.removed,true);
});

/* ------------------------------------------------------------------ MP4 inspection */
const box=(type,size)=>{const b=new Uint8Array(size);new DataView(b.buffer).setUint32(0,size);for(let i=0;i<4;i++)b[4+i]=type.charCodeAt(i);return b;};
const cat=(...parts)=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let o=0;for(const p of parts){out.set(p,o);o+=p.length;}return out;};
test('inspectMp4 tells a streamable file from one whose metadata is at the end',()=>{
 assert.deepEqual(inspectMp4(cat(box('ftyp',24),box('moov',100),box('mdat',500))),{boxes:['ftyp','moov'],isMp4:true,faststart:true});
 assert.equal(inspectMp4(cat(box('ftyp',24),box('free',8),box('mdat',500))).faststart,false);
 assert.equal(inspectMp4(cat(box('ftyp',24),box('free',40))).faststart,null,'not enough to tell');
 assert.equal(inspectMp4(new Uint8Array([1,2,3,4,5,6,7,8,9,10,11,12])).isMp4,false);assert.equal(inspectMp4(new Uint8Array(0)).isMp4,false);
 const big=new Uint8Array(32);new DataView(big.buffer).setUint32(0,1);big.set([109,100,97,116],4);assert.equal(inspectMp4(cat(box('ftyp',24),big)).faststart,false,'64-bit box sizes are read');
});

/* ------------------------------------------------------------------ the checks, against a simulated deployed site */
const editBytes=readFileSync(publicFile(MONOCHROME2_EDIT.src));
const ASSET_SIZE=2*1048576;
function fakeSite(over={}){
 const calls=[],at=Date.parse(MONOCHROME2_RELEASE_AT);
 const response=(status,{body='',headers={},bytes}={})=>({ok:status>=200&&status<300,status,headers:{get:name=>headers[name.toLowerCase()]??null},json:async()=>JSON.parse(body),text:async()=>body,arrayBuffer:async()=>(bytes??new TextEncoder().encode(body)).buffer.slice(0)});
 const fetcher=async(url,options={})=>{
  const path=new URL(url,'https://site.test').pathname;calls.push(path);
  if(over[path])return over[path](options);
  if(path==='/api/monochrome2-release')return response(200,{body:JSON.stringify({version:MONOCHROME2_RELEASE_VERSION,releaseAt:new Date(at).toISOString(),serverNow:at-3600000}),headers:{'cache-control':'no-store, max-age=0','content-type':'application/json'}});
  if(path==='/api/monochrome2-test-auth')return response(401,{body:'{"authorized":false}'});
  if(ROUTES.includes(path))return response(200,{body:'<!doctype html><script type="module" src="/assets/index.js"></script>',headers:{'content-type':'text/html; charset=utf-8'}});
  if(path===MONOCHROME2_EDIT.src){
   const start=Number(/bytes=(\d+)-/.exec(options.headers?.Range||'')?.[1]??0),end=Math.min(editBytes.length-1,Number(/-(\d+)$/.exec(options.headers?.Range||'')?.[1]??editBytes.length-1));
   return response(206,{bytes:editBytes.subarray(start,end+1),headers:{'content-type':'video/mp4','content-range':`bytes ${start}-${end}/${editBytes.length}`,'cache-control':'public, max-age=3600, stale-while-revalidate=604800'}});
  }
  if(HOME_ASSETS.includes(path))return response(206,{bytes:new Uint8Array(1),headers:{'content-range':`bytes 0-0/${ASSET_SIZE}`,'content-type':'application/octet-stream','cache-control':'public, max-age=3600, stale-while-revalidate=604800'}});
  return response(404,{body:'not found'});
 };
 return {fetcher,calls};
}
const run=(over,extra={})=>runLaunchChecks({base:'https://site.test',fetcher:fakeSite(over).fetcher,now:()=>Date.parse(MONOCHROME2_RELEASE_AT)-3600000,...extra});
const byId=(results,id)=>results.find(r=>r.id===id);

test('launch checks: a healthy deployment passes everything, and covers every aspect of the launch',async()=>{
 const {results,summary}=await run();
 assert.deepEqual({fail:summary.fail,warn:summary.warn,ready:summary.ready},{fail:0,warn:0,ready:true},formatReport(results));
 const groups=new Set(results.map(r=>r.group));for(const g of ['clock','routes','assets','edit','logic'])assert.ok(groups.has(g),g);
 for(const route of ROUTES)assert.ok(byId(results,'route '+route),route);
 for(const asset of HOME_ASSETS)assert.ok(byId(results,'asset '+asset),asset);
 for(const id of ['api','api-time','api-cache','skew','countdown','auth','edit','edit-type','edit-range','edit-faststart','edit-size','edit-cache','table-before','table-after','table-seen','table-m1','gate','outage','rounding','jitter','loop-guard'])assert.ok(byId(results,id),id);
 assert.match(byId(results,'countdown').detail,/Opens in 1 h 0 min/);assert.match(byId(results,'api-time').detail,/Wednesday, 2 December 2026/);
 const report=formatReport(results);assert.match(report,/READY/);assert.match(report,/\[CLOCK\]/);
});
test('launch checks: a release server that is down or wrong is caught',async()=>{
 let r=(await run({'/api/monochrome2-release':()=>({ok:false,status:500,headers:{get:()=>null},json:async()=>({})})})).results;assert.equal(byId(r,'api').status,'fail');
 r=(await run({'/api/monochrome2-release':()=>{throw new Error('ECONNRESET');}})).results;assert.equal(byId(r,'api').status,'fail');assert.match(byId(r,'api').detail,/ECONNRESET/);
 const wrong=at=>()=>({ok:true,status:200,headers:{get:n=>n==='cache-control'?'no-store':null},json:async()=>({version:MONOCHROME2_RELEASE_VERSION,releaseAt:at,serverNow:Date.parse(MONOCHROME2_RELEASE_AT)-1})});
 r=(await run({'/api/monochrome2-release':wrong('2026-12-25T00:00:00Z')})).results;assert.equal(byId(r,'api-time').status,'fail');assert.match(byId(r,'api-time').detail,/environment variable/);
 r=(await run({'/api/monochrome2-release':wrong(null)})).results;assert.equal(byId(r,'api-time').status,'fail');
 r=(await run({'/api/monochrome2-release':()=>({ok:true,status:200,headers:{get:()=>'public, max-age=300'},json:async()=>({version:MONOCHROME2_RELEASE_VERSION,releaseAt:MONOCHROME2_RELEASE_AT,serverNow:Date.parse(MONOCHROME2_RELEASE_AT)-1})})})).results;assert.equal(byId(r,'api-cache').status,'warn');
 r=(await run({'/api/monochrome2-release':()=>({ok:true,status:200,headers:{get:()=>'no-store'},json:async()=>({version:'old',serverNow:1})})})).results;assert.equal(byId(r,'api').status,'fail');
 r=(await run({},{now:()=>Date.parse(MONOCHROME2_RELEASE_AT)-3600000+3*60000+1})).results;assert.equal(byId(r,'skew').status,'warn','a device clock minutes off is flagged');
});
test('launch checks: a missing route, a missing rewrite, or a missing password setup is caught',async()=>{
 let r=(await run({'/monochrome1':()=>({ok:false,status:404,headers:{get:()=>null},text:async()=>'nope'})})).results;assert.equal(byId(r,'route /monochrome1').status,'fail');
 r=(await run({'/testlaunch':()=>({ok:true,status:200,headers:{get:()=>'text/plain'},text:async()=>'hello'})})).results;assert.equal(byId(r,'route /testlaunch').status,'fail');assert.match(byId(r,'route /testlaunch').detail,/rewrite/);
 r=(await run({'/api/monochrome2-test-auth':()=>({ok:false,status:503,headers:{get:()=>null},json:async()=>({})})})).results;assert.equal(byId(r,'auth').status,'fail');assert.match(byId(r,'auth').detail,/MONOCHROME2_TEST_PASSWORD/);
});
test('launch checks: asset and edit problems are caught, with the fix in the message',async()=>{
 const gone=()=>({ok:false,status:404,headers:{get:()=>null},arrayBuffer:async()=>new ArrayBuffer(0)});
 let r=(await run({[HOME_ASSETS[0]]:gone})).results;assert.equal(byId(r,'asset '+HOME_ASSETS[0]).status,'fail');
 const uncached=()=>({ok:true,status:206,headers:{get:n=>n==='content-range'?'bytes 0-0/10':n==='cache-control'?'public, max-age=0, must-revalidate':null},arrayBuffer:async()=>new ArrayBuffer(1)});
 r=(await run({[HOME_ASSETS[1]]:uncached})).results;assert.equal(byId(r,'asset '+HOME_ASSETS[1]).status,'warn');assert.match(byId(r,'asset '+HOME_ASSETS[1]).detail,/vercel\.json/);
 const edit=MONOCHROME2_EDIT.src,serve=(bytes,headers={},status=206)=>()=>({ok:true,status,headers:{get:n=>({'content-type':'video/mp4','content-range':`bytes 0-${bytes.length-1}/${bytes.length}`,'cache-control':'public, max-age=3600',...headers})[n.toLowerCase()]??null},arrayBuffer:async()=>bytes.buffer.slice(0)});
 r=(await run({[edit]:serve(cat(box('ftyp',24),box('free',8),box('mdat',500)))})).results;assert.equal(byId(r,'edit-faststart').status,'fail');assert.match(byId(r,'edit-faststart').detail,/movflags \+faststart/);
 r=(await run({[edit]:serve(new Uint8Array([9,9,9,9,9,9,9,9,9,9]))})).results;assert.equal(byId(r,'edit-mp4').status,'fail');
 r=(await run({[edit]:()=>gone()})).results;assert.equal(byId(r,'edit').status,'fail');
 r=(await run({[edit]:serve(cat(box('ftyp',24),box('moov',100)),{'content-range':`bytes 0-123/${100*1048576}`})})).results;assert.equal(byId(r,'edit-size').status,'fail');assert.match(byId(r,'edit-size').detail,/90 MB/);
 r=(await run({[edit]:serve(cat(box('ftyp',24),box('moov',100)),{'content-range':`bytes 0-123/${70*1048576}`})})).results;assert.equal(byId(r,'edit-size').status,'warn');
 r=(await run({[edit]:serve(cat(box('ftyp',24),box('moov',100)),{'content-type':'application/octet-stream','cache-control':''},200)})).results;
 assert.equal(byId(r,'edit-type').status,'warn');assert.equal(byId(r,'edit-range').status,'warn');assert.equal(byId(r,'edit-cache').status,'warn');
 r=(await run({},{edit:{src:null}})).results;assert.equal(byId(r,'edit').status,'warn');assert.match(byId(r,'edit').detail,/straight to Level 0/);
 assert.equal(summarize(r).ready,true,'no edit is a warning, not a failure');
});
test('launch checks: one crashing check cannot hide the rest, and results stream as they finish',async()=>{
 const seen=[];const {results}=await runLaunchChecks({base:'',fetcher:fakeSite().fetcher,onResult:r=>seen.push(r.id)});
 assert.equal(seen.length,results.length);assert.equal(seen[0],'api');
 await assert.rejects(runLaunchChecks({fetcher:null}),TypeError);
 const {results:boom}=await runLaunchChecks({base:'https://site.test',fetcher:async()=>{throw new Error('offline');}});
 assert.ok(boom.length>10&&boom.filter(r=>r.status==='fail').length>10,'everything reports, nothing throws');
 assert.equal(summarize(boom).ready,false);assert.match(formatReport(boom),/NOT READY/);
});

/* ------------------------------------------------------------------ browser-only checks */
function fakeWindow({storageBlocked=false,codec='probably',webgl=true,policy='allowed',metadata='ok'}={}){
 const blocked={setItem(){const e=new Error('x');e.name='SecurityError';throw e;},getItem(){throw new Error('x');},removeItem(){}};
 const video={canPlayType:()=>codec,listeners:{},addEventListener(t,f){this.listeners[t]=f;},removeAttribute(){},load(){},set src(v){queueMicrotask(()=>{if(metadata==='ok'){this.duration=41;this.videoWidth=1920;this.videoHeight=1080;this.listeners.loadedmetadata?.();}else if(metadata==='error')this.listeners.error?.();});}};
 const doc={createElement:tag=>tag==='canvas'?{getContext:t=>webgl&&t==='webgl2'?{}:null}:video};
 const win={isSecureContext:true,localStorage:storageBlocked?blocked:storage(),sessionStorage:storageBlocked?blocked:storage(),AudioContext:function(){},navigator:{getAutoplayPolicy:()=>policy,connection:{effectiveType:'4g',saveData:false}},innerWidth:1280,innerHeight:720,devicePixelRatio:2,matchMedia:q=>({matches:/coarse/.test(q)?false:false})};
 return {doc,win};
}
test('browser checks: a good browser passes, and each real problem is named',async()=>{
 let {doc,win}=fakeWindow();let r=await runBrowserChecks({doc,win,edit:{src:'/x.mp4'}});
 assert.ok(r.every(x=>x.status==='pass'),JSON.stringify(r.filter(x=>x.status!=='pass')));assert.match(r.find(x=>x.id==='edit-load').detail,/41\.0 s · 1920×1080/);
 for(const id of ['storage-localStorage','storage-sessionStorage','secure','webgl','audio','codec','autoplay','edit-load','network','timezone','display'])assert.ok(r.find(x=>x.id===id),id);
 ({doc,win}=fakeWindow({storageBlocked:true}));r=await runBrowserChecks({doc,win,edit:null});assert.equal(r.find(x=>x.id==='storage-localStorage').status,'warn');
 ({doc,win}=fakeWindow({webgl:false}));r=await runBrowserChecks({doc,win,edit:null});assert.equal(r.find(x=>x.id==='webgl').status,'fail');
 ({doc,win}=fakeWindow({codec:''}));r=await runBrowserChecks({doc,win,edit:null});assert.equal(r.find(x=>x.id==='codec').status,'fail');
 ({doc,win}=fakeWindow({policy:'allowed-muted'}));r=await runBrowserChecks({doc,win,edit:null});assert.equal(r.find(x=>x.id==='autoplay').status,'warn');assert.match(r.find(x=>x.id==='autoplay').detail,/CONTINUE/);
 ({doc,win}=fakeWindow({metadata:'error'}));r=await runBrowserChecks({doc,win,edit:{src:'/x.mp4'}});assert.equal(r.find(x=>x.id==='edit-load').status,'fail');
});
