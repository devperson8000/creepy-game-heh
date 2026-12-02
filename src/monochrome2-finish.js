/**
 * Connects the Supply Run's finish event to the edit. Kept free of the page's other modules so it can be tested.
 *  auto    Supply Run: when the film announces it ended (stair bottom, 44.2 s) run the edit, then the home screen.
 *  !auto   pre-release preview: the title card's Enter button, as before.
 * `run` plays the edit and resolves with the started game; it is only ever called once.
 */
export async function wireFinish(runtime,{auto=false,run,onGame=()=>{},onError=()=>{},installHandoff}){
 if(auto){
  let fired=false;
  runtime.onFinish(()=>{if(fired)return;fired=true;Promise.resolve().then(run).then(onGame).catch(onError);});
  return;
 }
 const install=installHandoff??(async()=>(await import('./monochrome2-handoff.js')).installMonochrome2Handoff);
 (await install())(runtime,{start:run});
}
