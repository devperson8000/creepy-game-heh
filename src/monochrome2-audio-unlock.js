/**
 * Lets the cinematic's sound and speech start by themselves later. Browsers only allow that after the player has
 * interacted with the page, so this is called from the first real click or key press during the last minute.
 */
let done=false;
export const userHasInteracted=(nav=globalThis.navigator)=>nav?.userActivation?.hasBeenActive===true;
export function unlockMonochrome2Audio({synth=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,AudioCtx=globalThis.AudioContext||globalThis.webkitAudioContext}={}){
 if(done)return true;
 try{
  if(synth&&typeof Utterance==='function'){synth.resume?.();const primer=new Utterance(' ');primer.volume=0;primer.rate=10;synth.speak(primer);}
  if(AudioCtx){const context=new AudioCtx();void context.resume?.();setTimeout(()=>{try{void context.close();}catch{}},400);}
  done=true;return true;
 }catch{return false;}
}
export const resetAudioUnlockForTests=()=>{done=false;};
