import {MONOCHROME2_RELEASE_AT,MONOCHROME2_RELEASE_VERSION,parseReleaseAt} from './monochrome2-release-time.js';
import {MONOCHROME2_EDIT} from './monochrome2-edit.js';
import {HOME_ASSETS} from './monochrome2-warm.js';
import {decideEntry} from './monochrome-entry.js';
import {createIntroSeen} from './monochrome2-seen.js';
import {completeIntro,readReleased,runEntry} from './monochrome2-flow.js';
import {readReleaseClock,DEVICE_GRACE_MS} from './monochrome2-clock.js';
import {createCountdown,createAutoOpenGuard,describeClock,OPEN_JITTER_MS} from './monochrome2-countdown.js';

/**
 * Everything that has to be true for launch day, as checks that can run against a deployed site from the
 * password-protected `/testlaunch` page or from the command line (`scripts/check-launch-live.mjs`).
 * Each check returns {id, group, name, status: 'pass'|'warn'|'fail', detail}. Nothing here changes any state.
 */
export const ROUTES=Object.freeze(['/','/monochrome1','/monochrome1/','/monochrome2','/monochrome2/play','/backrooms','/secretroom','/testmonochrome2','/testlaunch']);
export const EDIT_MAX_BYTES=90*1024*1024;
export const EDIT_WARN_BYTES=60*1024*1024;
const SYDNEY=ms=>new Date(ms).toLocaleString('en-AU',{timeZone:'Australia/Sydney',dateStyle:'full',timeStyle:'long'});
const MB=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(1)+' MB';
const result=(group,id,name,status,detail)=>({group,id,name,status,detail});
const pass=(g,i,n,d)=>result(g,i,n,'pass',d),warn=(g,i,n,d)=>result(g,i,n,'warn',d),fail=(g,i,n,d)=>result(g,i,n,'fail',d);

/** Reads the top-level boxes of an MP4: the file streams only if `moov` comes before `mdat`. */
export function inspectMp4(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),boxes=[];let pos=0;
 while(pos+8<=bytes.byteLength){
  let size=view.getUint32(pos);const type=String.fromCharCode(bytes[pos+4],bytes[pos+5],bytes[pos+6],bytes[pos+7]);boxes.push(type);
  if(type==='moov'||type==='mdat')break;
  if(size===1){if(pos+16>bytes.byteLength)break;size=view.getUint32(pos+8)*2**32+view.getUint32(pos+12);}
  if(size<8)break;pos+=size;
 }
 const moov=boxes.indexOf('moov'),mdat=boxes.indexOf('mdat');
 return {boxes,isMp4:boxes[0]==='ftyp',faststart:moov!==-1&&(mdat===-1||moov<mdat)?true:mdat!==-1?false:null};
}
const header=(response,name)=>response.headers?.get?.(name)??'';
const totalBytes=response=>{const range=header(response,'content-range').match(/\/(\d+)$/);return range?Number(range[1]):Number(header(response,'content-length'))||null;};

async function get(fetcher,base,path,options={}){return fetcher(base+path,{cache:'no-store',redirect:'follow',...options});}

/* ---------------------------------------------------------------- release clock */
async function clockChecks({base,fetcher,now,expectedReleaseAt}){
 const out=[],G='clock';
 let data=null;const sent=now();
 try{
  const response=await get(fetcher,base,'/api/monochrome2-release');const received=now();
  if(!response.ok)return [fail(G,'api','Release server answers',`HTTP ${response.status}. The home screen would fall back to the release time built into the app.`)];
  data=await response.json();
  const valid=data?.version===MONOCHROME2_RELEASE_VERSION&&Number.isFinite(data.serverNow);
  out.push(valid?pass(G,'api','Release server answers',`Valid signal (version ${data.version}).`):fail(G,'api','Release server answers',`Unexpected response: ${JSON.stringify(data).slice(0,120)}`));
  const cache=header(response,'cache-control');
  out.push(/no-store|no-cache/i.test(cache)?pass(G,'api-cache','Release answer is never cached',cache):warn(G,'api-cache','Release answer is never cached',`Cache-Control is "${cache||'missing'}"; a cached answer could show a stale countdown.`));
  if(valid){
   const skew=data.serverNow-(sent+received)/2;
   out.push(Math.abs(skew)<=60000?pass(G,'skew','This device clock matches the server',`${Math.round(skew/1000)} s apart.`):warn(G,'skew','This device clock matches the server',`${Math.round(skew/1000)} s apart. The countdown uses the server clock so this is harmless, but the outage fallback would be off by that much.`));
   const apiAt=parseReleaseAt(data.releaseAt),want=parseReleaseAt(expectedReleaseAt);
   if(apiAt===null)out.push(fail(G,'api-time','Release time is the intended one','The server reports no release time: the gate is sealed.'));
   else if(want!==null&&apiAt!==want)out.push(fail(G,'api-time','Release time is the intended one',`The server says ${SYDNEY(apiAt)} but the app expects ${SYDNEY(want)}. An old MONOCHROME2_RELEASE_AT environment variable in Vercel is probably overriding it.`));
   else out.push(pass(G,'api-time','Release time is the intended one',SYDNEY(apiAt)));
   const remaining=apiAt-data.serverNow;
   out.push(pass(G,'countdown','Time to release',remaining>0?`Opens in ${Math.floor(remaining/3600000)} h ${Math.floor(remaining%3600000/60000)} min (${SYDNEY(apiAt)}).`:`Already open (${Math.round(-remaining/60000)} min ago).`));
  }
 }catch(error){out.push(fail(G,'api','Release server answers',`Could not be reached: ${error.message}. The home screen would fall back to the release time built into the app.`));}
 return out;
}

/* ---------------------------------------------------------------- routes */
async function routeChecks({base,fetcher}){
 const G='routes';
 return Promise.all(ROUTES.map(async path=>{
  try{
   const response=await get(fetcher,base,path);const type=header(response,'content-type'),text=await response.text();
   if(!response.ok)return fail(G,'route '+path,`GET ${path}`,`HTTP ${response.status}`);
   if(!/html/i.test(type)||!/<script/i.test(text))return fail(G,'route '+path,`GET ${path}`,`Not the app page (content-type "${type}"). The rewrite in vercel.json may be missing.`);
   return pass(G,'route '+path,`GET ${path}`,'App page served.');
  }catch(error){return fail(G,'route '+path,`GET ${path}`,error.message);}
 }));
}
async function authCheck({base,fetcher}){
 const G='routes';
 try{
  const response=await get(fetcher,base,'/api/monochrome2-test-auth');
  if(response.status===503)return fail(G,'auth','Password service configured','Not configured: MONOCHROME2_TEST_PASSWORD or MONOCHROME2_TEST_SESSION_SECRET is missing in Vercel, so /testlaunch and /testmonochrome2 cannot be opened.');
  return response.status===401||response.status===200?pass(G,'auth','Password service configured','Answering (rejects visitors without a session).'):fail(G,'auth','Password service configured',`Unexpected HTTP ${response.status}`);
 }catch(error){return fail(G,'auth','Password service configured',error.message);}
}

/* ---------------------------------------------------------------- assets and the edit */
async function assetChecks({base,fetcher,assets}){
 const G='assets';
 const rows=await Promise.all(assets.map(async path=>{
  try{
   const response=await get(fetcher,base,path,{headers:{Range:'bytes=0-0'}});await response.arrayBuffer?.();
   if(!(response.status===200||response.status===206))return {path,error:`HTTP ${response.status}`};
   return {path,size:totalBytes(response),cache:header(response,'cache-control'),type:header(response,'content-type')};
  }catch(error){return {path,error:error.message};}
 }));
 const out=rows.map(row=>row.error?fail(G,'asset '+row.path,row.path,row.error)
  :!row.cache||/no-store|max-age=0(?!.*stale)/i.test(row.cache)&&!/stale-while-revalidate/i.test(row.cache)?warn(G,'asset '+row.path,row.path,`${MB(row.size??0)} · Cache-Control "${row.cache||'missing'}": every visit re-checks it. The /models /audio /images headers in vercel.json may not be live.`)
  :pass(G,'asset '+row.path,row.path,`${MB(row.size??0)} · cached (${row.cache})`));
 const total=rows.reduce((sum,row)=>sum+(row.size||0),0);
 out.push(pass(G,'asset-total','Total warmed before launch',`${MB(total)} across ${rows.length} files (fetched at low priority in the last 15 minutes, not on data-saver or 2G/3G).`));
 return out;
}
async function editChecks({base,fetcher,edit}){
 const G='edit';
 if(!edit?.src)return [warn(G,'edit','The edit is wired in','No edit is configured: players will go from the cinematic straight to Level 0.')];
 const out=[];
 try{
  const response=await get(fetcher,base,edit.src,{headers:{Range:'bytes=0-262143'}});
  if(!(response.status===200||response.status===206))return [fail(G,'edit','The edit file is served',`${edit.src} → HTTP ${response.status}`)];
  const bytes=new Uint8Array(await response.arrayBuffer()),size=totalBytes(response),type=header(response,'content-type');
  out.push(pass(G,'edit','The edit file is served',`${edit.src} · ${size?MB(size):'size unknown'}`));
  out.push(/video\/mp4/i.test(type)?pass(G,'edit-type','Served as video/mp4',type):warn(G,'edit-type','Served as video/mp4',`Content-Type is "${type||'missing'}".`));
  out.push(response.status===206?pass(G,'edit-range','Supports seeking (range requests)','HTTP 206'):warn(G,'edit-range','Supports seeking (range requests)','The server ignored the Range request: playback may wait for the whole file.'));
  const mp4=inspectMp4(bytes);
  out.push(!mp4.isMp4?fail(G,'edit-mp4','A real MP4 file',`First boxes: ${mp4.boxes.join(', ')||'none'}`):mp4.faststart===true?pass(G,'edit-faststart','Starts playing before it has downloaded','moov metadata is at the front of the file.'):fail(G,'edit-faststart','Starts playing before it has downloaded','The metadata is at the END of the file, so browsers must download nearly all of it before the first frame. Remux it with: ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4'));
  if(size)out.push(size>EDIT_MAX_BYTES?fail(G,'edit-size','Size fits the uploader',`${MB(size)} is over the 90 MB per-file limit of the zip uploader.`):size>EDIT_WARN_BYTES?warn(G,'edit-size','Size is kind to slow connections',`${MB(size)}: large for phones. Under about 40 MB is ideal.`):pass(G,'edit-size','Size is kind to slow connections',MB(size)));
  const cache=header(response,'cache-control');
  out.push(cache&&/max-age=[1-9]/.test(cache)?pass(G,'edit-cache','The edit is cached',cache):warn(G,'edit-cache','The edit is cached',`Cache-Control "${cache||'missing'}": the /video headers in vercel.json may not be live.`));
 }catch(error){out.push(fail(G,'edit','The edit file is served',error.message));}
 return out;
}

/* ---------------------------------------------------------------- the logic, run live against the deployed code */
const storageOf=()=>{const map=new Map();return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>void map.set(k,String(v)),removeItem:k=>void map.delete(k)};};
async function logicChecks(){
 const G='logic',out=[];
 const expect=(id,name,ok,detail)=>out.push(ok?pass(G,id,name,detail):fail(G,id,name,detail));
 const view=(pathname,released,seen)=>decideEntry({pathname,released,seen}).view;
 expect('table-before','Before the release, / is Monochrome 1',view('/',false,false)==='monochrome1'&&view('/',false,true)==='monochrome1','/ → Monochrome 1 for everyone');
 expect('table-after','After the release, every Monochrome 2 address runs the cinematic first',['/','/monochrome2','/monochrome2/play'].every(p=>view(p,true,false)==='intro-required'),'unseen visitors → cinematic and edit');
 expect('table-seen','Returning players land on Level 0',['/','/monochrome2','/monochrome2/play'].every(p=>view(p,true,true)==='play'),'seen → Level 0');
 expect('table-m1','/monochrome1 is always Monochrome 1',[false,true].every(r=>[false,true].every(s=>view('/monochrome1',r,s)==='monochrome1')),'never gated');
 // The whole gate, with fake pages and a fake release.
 const seen=createIntroSeen({storage:storageOf(),session:storageOf()}),log=[];
 const release={start:async()=>{},sample:()=>({confirmed:true,scheduled:true,released:true,remainingMs:0})};
 const views={monochrome1:()=>log.push('m1'),introRequired:()=>log.push('intro'),introPreview:()=>log.push('preview'),play:()=>log.push('play'),sealed:async()=>{}};
 await runEntry({pathname:'/',release,seen,views,clock:{now:0,releaseAt:null}});
 await completeIntro({runtime:null,edit:{play:async()=>'played'},seen,startPlay:async()=>log.push('level0'),setAddress:a=>log.push('address '+a)});
 await runEntry({pathname:'/',release,seen,views,clock:{now:0,releaseAt:null}});
 expect('gate','Launch sequence logic: first visit, edit, then Level 0 at /',log.join(' > ')==='intro > address / > level0 > play',log.join(' > '));
 const at=Date.parse(MONOCHROME2_RELEASE_AT),down={start:async()=>{},sample:()=>({confirmed:false,released:false})};
 const early=await readReleased(down,{now:at+DEVICE_GRACE_MS-1,releaseAt:MONOCHROME2_RELEASE_AT}),late=await readReleased(down,{now:at+DEVICE_GRACE_MS,releaseAt:MONOCHROME2_RELEASE_AT});
 expect('outage','API outage on launch day still opens it after the grace',!early&&late,`stays closed until ${DEVICE_GRACE_MS/1000} s past the release time, then opens`);
 const near=describeClock(readReleaseClock({sample:()=>({confirmed:true,scheduled:true,released:false,remainingMs:1}),now:0}));
 expect('rounding','Countdown never shows zero before it opens',near.parts.seconds===1&&near.state==='near','the last tick shows 00:00:00:01');
 // 2000 simulated home screens reaching zero at once: how spread out are their reloads?
 const buckets=new Array(10).fill(0);let worst=0;
 for(let i=0;i<2000;i++){let delay=null;const timers=[];createCountdown({read:()=>({scheduled:true,released:true,remainingMs:0}),random:()=>i/2000,setTimer:(fn,ms)=>{timers.push([fn,ms]);return timers.length;},clearTimer(){},onOpen(){}}).start();delay=timers.at(-1)[1];worst=Math.max(worst,delay);buckets[Math.min(9,Math.floor(delay/(OPEN_JITTER_MS/10)))]++;}
 expect('jitter','2000 home screens do not reload in the same instant',Math.max(...buckets)<=240&&worst<OPEN_JITTER_MS,`spread evenly over 0–${OPEN_JITTER_MS} ms (busiest 200 ms slice: ${Math.max(...buckets)} of 2000)`);
 const store=storageOf();let now=0;const guard=createAutoOpenGuard({storage:store,now:()=>now});guard.record();guard.record();guard.record();
 expect('loop-guard','A reload loop is impossible',guard.allow()===false,'a 4th automatic open within a minute is refused');
 return out;
}

/** Runs every check that works in any environment. `onResult` is called as each one finishes. */
export async function runLaunchChecks({base='',fetcher=globalThis.fetch?.bind(globalThis),now=Date.now,edit=MONOCHROME2_EDIT,assets=HOME_ASSETS,expectedReleaseAt=MONOCHROME2_RELEASE_AT,onResult=()=>{}}={}){
 if(typeof fetcher!=='function')throw new TypeError('A fetch function is required.');
 const results=[];
 const take=async promise=>{for(const r of await promise){results.push(r);onResult(r);}};
 const ctx={base:base.replace(/\/$/,''),fetcher,now,assets,edit,expectedReleaseAt};
 for(const run of [()=>clockChecks(ctx),()=>routeChecks(ctx),()=>authCheck(ctx).then(r=>[r]),()=>assetChecks(ctx),()=>editChecks(ctx),()=>logicChecks()]){
  try{await take(run());}catch(error){const r=fail('system','crash','A check crashed',error.message);results.push(r);onResult(r);}
 }
 return {results,summary:summarize(results)};
}
export function summarize(results){
 const summary={pass:0,warn:0,fail:0};for(const r of results)summary[r.status]++;
 summary.ready=summary.fail===0;return summary;
}
export function formatReport(results,{title='MONOCHROME 2 LAUNCH CHECK',when=new Date()}={}){
 const mark={pass:'PASS',warn:'WARN',fail:'FAIL'},lines=[`${title} · ${when.toISOString()}`,''];let group='';
 for(const r of results){if(r.group!==group){group=r.group;lines.push(`[${group.toUpperCase()}]`);}lines.push(`  ${mark[r.status]}  ${r.name}${r.detail?' — '+r.detail:''}`);}
 const s=summarize(results);lines.push('',`${s.pass} passed · ${s.warn} warnings · ${s.fail} failed · ${s.ready?'READY':'NOT READY'}`);
 return lines.join('\n');
}
