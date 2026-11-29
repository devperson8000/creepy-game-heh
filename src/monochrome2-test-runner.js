/**
 * Test runner for the Monochrome 2 test lab. No rendering or DOM in here, so it is covered by node tests.
 *
 * A test is {id, suite, name, desc, manual?, auto?, timeout?, run(ctx)}. `run` throws to fail (ctx.expect and friends
 * throw TestFailure), calls ctx.skip(reason) to skip, and may await ctx.sim(seconds) to wait in *game* time: the lab
 * counts frames of the running game, so a slow machine takes longer rather than failing.
 */
export class TestFailure extends Error{constructor(message){super(message);this.name='TestFailure';}}
export class TestSkip extends Error{constructor(message){super(message);this.name='TestSkip';}}
export class TestStopped extends Error{constructor(){super('Stopped');this.name='TestStopped';}}

const finite=v=>typeof v==='number'&&Number.isFinite(v);
export const fmt=(v,d=2)=>finite(v)?String(+v.toFixed(d)):String(v);

/** The helpers every test gets. `env` supplies the clock: {onFrame(fn)->off, paused(), realNow()}. */
export function createContext(env,{signal,cleanups,notes,shots}){
 const fail=m=>{throw new TestFailure(m);};
 const ctx={
  signal,
  expect(cond,message='Expectation failed'){if(!cond)fail(message);return cond;},
  equal(actual,expected,message){if(actual!==expected)fail((message?message+': ':'')+'expected '+JSON.stringify(expected)+', got '+JSON.stringify(actual));},
  oneOf(actual,list,message){if(!list.includes(actual))fail((message?message+': ':'')+'expected one of '+JSON.stringify(list)+', got '+JSON.stringify(actual));},
  near(actual,expected,tolerance,message){if(!finite(actual)||Math.abs(actual-expected)>tolerance)fail((message?message+': ':'')+'expected '+fmt(expected)+' ±'+tolerance+', got '+fmt(actual));},
  /** Every number in `values` (object, array or number) must be finite. */
  finite(values,message='non-finite value'){
   const bad=[];const walk=(v,path)=>{if(typeof v==='number'){if(!Number.isFinite(v))bad.push(path);}else if(v&&typeof v==='object')for(const [k,x]of Object.entries(v))walk(x,path?path+'.'+k:k);};
   walk(values,'');if(bad.length)fail(message+' ('+bad.slice(0,4).join(', ')+')');
  },
  note(text){notes.push(String(text));},
  skip(reason){throw new TestSkip(reason);},
  /** Run `fn` when the test ends, pass or fail (removing puppets, restoring settings). */
  cleanup(fn){cleanups.push(fn);return fn;},
  /** Wait `seconds` of game time. */
  sim(seconds,{cap}={}){
   const limit=cap??Math.max(25,seconds*40+25)*1000;
   return new Promise((resolve,reject)=>{
    let acc=0;const t0=env.realNow();
    const off=env.onFrame(dt=>{
     if(signal.aborted){off();reject(new TestStopped());return;}
     if(!env.paused())acc+=dt;
     if(acc>=seconds){off();resolve(acc);return;}
     if(env.realNow()-t0>limit){off();reject(new TestFailure('The game stalled while waiting ('+fmt(acc,1)+' of '+fmt(seconds,1)+' s of game time elapsed)'));}
    });
   });
  },
  frames(count=1){return new Promise((resolve,reject)=>{let n=0;const off=env.onFrame(()=>{if(signal.aborted){off();reject(new TestStopped());return;}if(++n>=count){off();resolve(n);}});});},
  /** Wait until `check()` is truthy; fail with `message` after `sim` seconds of game time. */
  until(check,{sim=10,message='Condition never became true',every=1}={}){
   return new Promise((resolve,reject)=>{
    let acc=0,n=0;const t0=env.realNow(),limit=Math.max(30,sim*40+30)*1000;
    const finish=(off,fn)=>{off();fn();};
    const off=env.onFrame(dt=>{
     if(signal.aborted)return finish(off,()=>reject(new TestStopped()));
     if(!env.paused())acc+=dt;
     if(++n%every)return;
     let ok=false;try{ok=check();}catch(e){return finish(off,()=>reject(e));}
     if(ok)return finish(off,()=>resolve(acc));
     if(acc>=sim)return finish(off,()=>reject(new TestFailure(message+' (waited '+fmt(acc,1)+' s of game time)')));
     if(env.realNow()-t0>limit)finish(off,()=>reject(new TestFailure('The game stalled: '+message)));
    });
   });
  },
  /** Take a thumbnail of the next drawn frame and attach it to the result. */
  async shot(label){const url=await env.shot();if(url)shots.push({label,url});return url;}
 };
 return ctx;
}

/**
 * Run tests one after another. Each runs from a clean world (`env.reset()`), with its own timeout, and always cleans up.
 * Returns the results; `onResult(test,result)` and `onStart(test)` drive the UI.
 */
export async function runTests(tests,env,{onStart=()=>{},onResult=()=>{},signal=new AbortController().signal,defaultTimeout=120}={}){
 const results=[];
 for(const test of tests){
  if(signal.aborted){const r={id:test.id,status:'skip',ms:0,notes:['Stopped before this test.'],shots:[]};results.push(r);onResult(test,r);continue;}
  onStart(test);
  const notes=[],shots=[],cleanups=[],started=env.realNow();let status='pass',message='';
  const local=new AbortController(),abort=()=>local.abort();signal.addEventListener('abort',abort,{once:true});
  const ctx=createContext(env,{signal:local.signal,cleanups,notes,shots});
  let timer=null;
  try{
   if(test.manual&&env.skipManual)throw new TestSkip('Manual test: run it with its own button.');
   await env.reset(test);
   const timeout=(test.timeout??defaultTimeout)*1000;
   await Promise.race([
    Promise.resolve(test.run(ctx)),
    new Promise((_,reject)=>{timer=setTimeout(()=>{local.abort();reject(new TestFailure('Timed out after '+(timeout/1000)+' s'));},timeout);})
   ]);
  }catch(error){
   if(error instanceof TestSkip){status='skip';message=error.message;}
   else if(error instanceof TestStopped){status='skip';message='Stopped.';}
   else if(error instanceof TestFailure){status='fail';message=error.message;}
   else{status='error';message=(error&&error.message)||String(error);console.error('[test lab]',test.id,error);}
  }finally{
   clearTimeout(timer);signal.removeEventListener('abort',abort);
   for(const fn of cleanups.reverse()){try{await fn();}catch(error){console.error('[test lab] cleanup',test.id,error);}}
  }
  const result={id:test.id,status,ms:env.realNow()-started,message,notes,shots};
  results.push(result);onResult(test,result);
 }
 return results;
}

export const summarize=results=>{
 const count={pass:0,fail:0,error:0,skip:0};for(const r of results)count[r.status]=(count[r.status]??0)+1;
 return {...count,total:results.length,bad:count.fail+count.error,ok:count.fail+count.error===0};
};

const ICON={pass:'PASS',fail:'FAIL',error:'ERROR',skip:'SKIP'};
/** A plain-text report to paste into a message or a file. */
export function formatReport(tests,results,{title='Monochrome 2 test lab',when=new Date(),build=''}={}){
 const byId=new Map(tests.map(t=>[t.id,t])),s=summarize(results),lines=[];
 lines.push('# '+title,'',when.toISOString()+(build?' · '+build:''),'');
 lines.push(`Result: ${s.ok?'ALL PASSED':'PROBLEMS FOUND'} — ${s.pass} passed, ${s.fail} failed, ${s.error} errors, ${s.skip} skipped (of ${s.total})`,'');
 let suite=null;
 for(const r of results){
  const t=byId.get(r.id);if(!t)continue;
  if(t.suite!==suite){suite=t.suite;lines.push('## '+suite);}
  lines.push(`- [${ICON[r.status]}] ${t.name} (${Math.round(r.ms)} ms)${r.message?' — '+r.message:''}`);
  for(const n of r.notes)lines.push('    · '+n);
 }
 return lines.join('\n');
}
