import {HALLOWEEN_ENDING_DURATION} from './halloween-ending-timeline.js';
export const FINALE_DURATION=30;
// Playback seconds and original choreography seconds. Retiming these beats in
// one place keeps poses, cameras, audio and authoritative victory in step.
const SHOTS=[['black',0,1,0,2],['chase',1,6,2,12],['stairs',6,9.5,12,19],['dive',9.5,11.5,19,23],['trapped',11.5,12.7,23,30],['ascent',12.7,14.7,30,35],['sever',14.7,16.9,35,39],['death',16.9,20,39,44],['escape',20,27,44,52]]
 .map(([name,start,end,from,to])=>[name,start*FINALE_DURATION/27,end*FINALE_DURATION/27,from,to]);
const clamp=value=>Math.max(0,Math.min(FINALE_DURATION,Number.isFinite(value)?value:0));
export function finaleShot(seconds){const t=clamp(seconds),[name,start,end]=SHOTS.find(([,a,b])=>t>=a&&t<b)??SHOTS.at(-1);return {name,start,end};}
export function finaleChoreographyTime(seconds){
 const t=clamp(seconds),[,start,end,from,to]=SHOTS.find(([,a,b])=>t>=a&&t<b)??SHOTS.at(-1);
 return from+(to-from)*(t-start)/(end-start);
}
export function finalePlaybackTime(seconds){
 const t=Math.max(0,Math.min(52,Number.isFinite(seconds)?seconds:0)),[,start,end,from,to]=SHOTS.find(([, , ,a,b])=>t>=a&&t<b)??SHOTS.at(-1);
 return start+(end-start)*(t-from)/(to-from);
}
/** Playback timestamp when the survivor reaches the surface and starts stepping out of the elevator. */
export const FINALE_SURFACE_EXIT_CHOREOGRAPHY_TIME=46;
export const FINALE_SURFACE_EXIT_PLAYBACK_TIME=finalePlaybackTime(FINALE_SURFACE_EXIT_CHOREOGRAPHY_TIME);
export function beginFinale(state,nowSeconds,{requested=false}={}){
 const run=state.run;
 if(run.phase!=='playing'||run.finale||(run.halloween?!requested:(run.initialPlayerCount??state.players.size)<2)||run.banked.size!==4||!run.codeAccepted||!Number.isFinite(nowSeconds))return false;
 const cast=[...state.players.values()].filter(p=>p.status==='alive'||p.status==='downed').sort((a,b)=>a.slot-b.slot);
 const living=cast.filter(p=>p.status==='alive');if(!living.length)return false;
 const distance=p=>Math.hypot(p.x+2.6,p.z+34,p.height-3.6);
 const runner=[...living].sort((a,b)=>distance(b)-distance(a)||a.slot-b.slot)[0],button=cast.find(p=>p.id!==runner.id)??runner;
 run.finale={id:`${state.seed}:${nowSeconds}`,startedAt:nowSeconds,duration:run.halloween?HALLOWEEN_ENDING_DURATION:FINALE_DURATION,variant:run.halloween?'house':'elevator',elapsed:0,cast:cast.map(({id,name,slot})=>({id,name,slot})),runnerId:runner.id,buttonId:button.id};
 run.phase='finale';return true;
}
export function advanceFinale(state,nowSeconds){
 const run=state.run;if(run.phase!=='finale'||!run.finale)return false;
 const f=run.finale;f.elapsed=Math.max(f.elapsed,Math.max(0,Math.min(f.duration??FINALE_DURATION,nowSeconds-f.startedAt)));
 if(f.elapsed<(f.duration??FINALE_DURATION))return false;
 for(const {id} of f.cast){const p=state.players.get(id);if(p&&(p.status==='alive'||p.status==='downed')){p.status='escaped';p.hidden=false;p.closetId=null;p.downedUntil=null;}}
 state.closets.clear();run.phase='won';return true;
}
export function createFinaleClock({now=()=>performance.now()/1000}={}){
 let id=null,at=now(),value=0,drift=0,latest=-1,duration=FINALE_DURATION;
 const bounded=value=>Math.max(0,Math.min(duration,Number.isFinite(value)?value:0));
 function sample(){const t=now(),delta=Math.max(0,t-at);at=t;if(id!==null){const correction=Math.min(drift,delta*.25);value=bounded(value+delta+correction);drift-=correction;}return value;}
 return {sample,sync(record){
  if(!record||typeof record.id!=='string'||!Number.isFinite(record.elapsed))return;
  if(record.id!==id){id=record.id;duration=record.variant==='house'?HALLOWEEN_ENDING_DURATION:FINALE_DURATION;value=bounded(record.elapsed);latest=record.elapsed;at=now();drift=0;return;}
  const current=sample();if(record.elapsed<=latest)return;latest=record.elapsed;
  const difference=bounded(record.elapsed)-current;if(difference>.75){value=bounded(record.elapsed);drift=0;}else if(difference>0)drift=difference;
 },reset(){id=null;value=0;latest=-1;drift=0;at=now();}};
}
