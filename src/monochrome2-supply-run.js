/**
 * Owns the one prepared supply run on a page. During the last minute the film is loaded and held (invisible, not
 * running); at zero it begins instantly, in this same page, so the click that unlocked sound still counts. If the
 * player leaves the countdown instead, the held film is released so it cannot affect the page.
 *
 *   idle -> preparing -> holding -> opening -> playing        release(): preparing/holding -> idle
 */
/** Disposes a film only once its loading has settled, so tearing it down never races its own models arriving. */
const disposeWhenSettled=runtime=>{
 if(!runtime)return Promise.resolve();
 return Promise.resolve(runtime.ready).catch(()=>{}).then(()=>{try{runtime.dispose?.();}catch{}});
};

export function createSupplyRunController({load}){
 let state='idle',pending=null,runtime=null,generation=0;
 const controller={
  get state(){return state;},
  /** Starts loading and holding the film (idempotent). Resolves to the held runtime. */
  prepare(){
   if(pending)return pending;
   if(state!=='idle')return Promise.resolve(runtime);
   state='preparing';const mine=++generation;
   pending=Promise.resolve().then(load).then(async loaded=>{
    if(mine!==generation){await disposeWhenSettled(loaded);return null;}      // released while it was loading
    runtime=loaded;try{await loaded.ready;}catch(error){if(mine===generation){state='idle';pending=null;runtime=null;}await disposeWhenSettled(loaded);throw error;}
    if(mine!==generation){await disposeWhenSettled(loaded);return null;}
    if(state==='preparing')state='holding';
    return loaded;
   }).catch(error=>{if(mine===generation){state='idle';pending=null;runtime=null;}throw error;});
   return pending;
  },
  /** Gives the held film up (the player left the countdown). Does nothing once it is opening or playing. */
  release(){
   if(state!=='preparing'&&state!=='holding')return false;
   generation++;const held=runtime;state='idle';pending=null;runtime=null;
   void disposeWhenSettled(held);
   return true;
  },
  /**
   * Zero. Waits for the film if it is still loading, lets the caller close the home screen, then begins it.
   * `closeHome` and `afterBegin(runtime)` are the caller's; any failure is thrown so the caller can fall back.
   */
  async open({closeHome=()=>{},afterBegin=()=>{}}={}){
   if(state==='opening'||state==='playing')return runtime;
   const held=await controller.prepare();
   if(!held)throw new Error('The supply run was released before it could open.');
   state='opening';
   try{closeHome();}catch(error){console.warn('Closing the home screen failed:',error);}
   if(held.begin()===false)throw new Error('The supply run could not begin.');
   state='playing';
   afterBegin(held);
   return held;
  }
 };
 return controller;
}

let shared=null;
/** The page's supply run. The film loads lazily: nothing is fetched until the last minute. */
export function getSupplyRun(){
 return shared??=createSupplyRunController({load:()=>import('./monochrome2-intro.js').then(({startMonochrome2Intro})=>startMonochrome2Intro({supplyRun:true,hold:true}))});
}
