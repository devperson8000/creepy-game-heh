import * as T from 'three';
import {createBackroomsWorld} from './backrooms-world.js';
import {createBackroomsPost} from './backrooms-post.js';
import {BACKROOMS_SPEED,createBackroomsRound,roundTarget,interactRound,roundObjective,canMoveRound,advanceRoundPhysics,backroomsMoveSpeed} from './backrooms-round.js';
import {createBackroomsObjectives} from './backrooms-objectives.js';
import {createBackroomsPlayer} from './backrooms-player.js';
import {BACKROOMS_PLAYER_MODEL} from './backrooms-player-config.js';
import {createBackroomsEncounter} from './backrooms-encounter.js';
import {createBackroomsInteractionAudio} from './backrooms-interaction-audio.js';
import {createBackroomsLobby} from './backrooms-lobby.js';
import {createBackroomsCoop} from './backrooms-coop.js';
import {createBackroomsTeam} from './backrooms-team.js';
import {createBackroomsChat} from './backrooms-chat.js';
import {moveInWorld} from './level.js';
import {stepPitBalance,resetPitBalance} from './backrooms-balance.js';
import {createExitCinematic} from './exit-cinematic.js';
import {drainBattery,beamStrength,BATTERY} from './backrooms-battery.js';
import {VENT_STAGE} from './monochrome2-exit-layout.js';
import {ropeHands} from './monochrome2-rope.js';
import {createMonochrome2Encounter} from './monochrome2-encounter.js';
import {createMonochrome2Actor} from './monochrome2-actor.js';
import {createBacteriaActor} from './monochrome2-bacteria-actor.js';
import {createMonochrome2Audio} from './monochrome2-audio.js';
import {createBacteriaAudio} from './monochrome2-bacteria-audio.js';
import {createMonochrome2Layer,MONOCHROME2_COPY} from './monochrome2-layer.js';
import {createMonochrome2Seasonal} from './monochrome2-seasonal-map.js';
import {MONOCHROME2_VARIANT} from './monochrome2-team.js';
import {M2_START} from './monochrome2-start.js';
import {CLEAN_LAUNCH} from './launch-mode.js';
import './backrooms.css';

export function startBackrooms(container,{client=null,session=null,variant=null,rigTest=false,spawn=null,autostart=false}={}){
 const m2=variant===MONOCHROME2_VARIANT,rigTestEnabled=!CLEAN_LAUNCH&&m2&&rigTest&&!client&&!session;let voiceSeq=0;
 document.title=m2?'MONOCHROME 2 — Level 0':'The Backrooms — Level 0';container.setAttribute('aria-label',m2?'Monochrome 2: hunted in Level 0':'Explore Backrooms Level 0');
 const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;renderer.outputColorSpace=T.SRGBColorSpace;
 renderer.domElement.tabIndex=0;container.append(renderer.domElement);
 const classic=true;
 const startPose=spawn??((m2&&(client||session))?M2_START:{});
 const world=createBackroomsWorld(),round=createBackroomsRound(),objectives=createBackroomsObjectives(world,round),camera=new T.PerspectiveCamera(68,1,.06,120),post=createBackroomsPost(renderer),primaryPlayer={...world.map.spawn,...startPose,y:0};
 const home={...world.map.spawn,...startPose};
 let player=primaryPlayer;
 round.hasTorch=!classic;
 let yaw=player.yaw,pitch=0,paused=true,started=false,vhs=true,muted=false,disposed=false,drag=null,time=0,distance=0,context=null,master=null,captured=false,captureElapsed=0,thirdPerson=false,torchOn=!classic,hold=0,holdId=null,latched=false,caughtBy=m2?'Monochrome':'Bacteria',scareLeft=0,lobby=null,wonShown=false,interactionAudio=null,lastInstalled=0;const heardPickups=new Set();
 let mainYaw=yaw,mainPitch=pitch,mainThirdPerson=thirdPerson,testYaw=yaw,testPitch=pitch,rigTestActive=false,testPlayer=null,testSurvivor=null;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),keys=new Set(),listeners=[],audioNodes=[];
 const root=document.createElement('div');root.className='br-ui';root.innerHTML=`<div class="br-top"><div><div class="br-rec"><i class="br-dot"></i>REC <span>●</span> TAPE 001</div><small>UNIDENTIFIED LOCATION / LEVEL 0</small></div><div class="br-tools"><button data-action="view">View · V</button><button data-action="torch" aria-pressed="true">Torch · LMB</button><button data-action="vhs" aria-pressed="true">VHS on</button><button data-action="sound" aria-pressed="true">Sound on</button><button data-action="pause">Pause</button></div></div>${rigTestEnabled?'<div class="br-rig-test-controls"><button type="button" data-action="spawn-rig-player">Spawn second player</button><button type="button" data-action="switch-rig-control" hidden>Control Player 2</button><small>WASD · MOUSE LOOK · SHIFT RUN · CTRL CROUCH</small></div>':''}<div class="br-aim"></div><div class="br-bottom"><div class="br-timestamp">JUL. 04 1991<br><span data-clock>00:00:00</span> <span style="opacity:.5">SP</span></div><div class="br-help">WASD MOVE · SHIFT RUN · F INTERACT<br>Q / E BALANCE · CTRL CROUCH · LMB TORCH</div></div><div class="br-center"><section class="br-panel" role="dialog" aria-modal="false" aria-labelledby="br-title"><div class="br-eyebrow">FOUND FOOTAGE / 001</div><h1 id="br-title">The Backrooms<span>LEVEL 0 — EXPLORATION BUILD</span></h1><p>The lights are still on.<br>Find four wooden ladder sections across the rooms.<br>Fit them, climb to the key, and cross the pitfalls.<br>Follow the recovery arrows if you fall.</p><button class="br-start" data-action="start">Enter the Backrooms <span>↗</span></button><button data-action="multiplayer">Multiplayer</button><button data-action="leave-game" hidden>Leave game</button><footer><span>HEADPHONES RECOMMENDED</span><a href="/">Original game</a></footer></section></div><div class="br-touch" aria-label="Movement"><button data-key="KeyW" aria-label="Forward">↑</button><button data-key="KeyA" aria-label="Left">←</button><button data-key="KeyS" aria-label="Backward">↓</button><button data-key="KeyD" aria-label="Right">→</button><button data-key="ShiftLeft">Hold to run</button><button data-action="distract">Throw scrap · Q</button><button data-key="KeyQ">Lean left · Q</button><button data-key="KeyE">Lean right · E</button><button data-key="ControlLeft">Crouch · Ctrl</button><button data-key="KeyF">Hold to interact · F</button></div><div class="br-objective"><span>LEVEL 0 / ESCAPE ROUTE</span><strong data-objective>0 / 4 LADDER PARTS</strong><small>Search the rooms for four wooden ladder sections.</small></div><div class="br-interaction" hidden><span data-target></span><div><i></i></div></div><div class="br-balance" hidden role="meter" aria-label="Walkway balance" aria-valuemin="-100" aria-valuemax="100"><span>Q · LEAN LEFT</span><div><i></i><b></b></div><span>LEAN RIGHT · E</span><small>Counter the tilt to keep your footing</small></div><div class="br-toast" role="status"></div>`;document.body.append(root);
 const el=s=>root.querySelector(s),on=(target,event,fn,options)=>{target.addEventListener(event,fn,options);listeners.push(()=>target.removeEventListener(event,fn,options));};
 const m2layer=m2?createMonochrome2Layer({root,reduced:()=>reduced.matches}):null;m2layer?.copy();
 const seasonal=m2?createMonochrome2Seasonal({world,root,reduced:()=>reduced.matches}):null;
 const survivor=createBackroomsPlayer(world.scene,{url:BACKROOMS_PLAYER_MODEL,onError:()=>{el('.br-toast').textContent='The hazmat suit could not load. Reload to try again.';}});
 const beam=new T.SpotLight(0xffedbd,28,24,.42,.65,1.5),beamTarget=new T.Object3D();world.scene.add(beam,beamTarget);
 // Vent cutscenes (button, crawl, next-level peek) and the flashlight battery meter.
 const cine=createExitCinematic({camera,scene:world.scene,root,hasTorch:()=>round.hasTorch,survivor});
 const batteryEl=document.createElement('div');batteryEl.className='br-battery';batteryEl.hidden=true;batteryEl.setAttribute('role','meter');batteryEl.setAttribute('aria-label','Flashlight battery');batteryEl.innerHTML='<i></i><span>BATTERY</span>';root.append(batteryEl);
 function spawnRigTestPlayer(){
  if(!rigTestEnabled||testPlayer)return;
  const sideX=Math.cos(mainYaw),sideZ=-Math.sin(mainYaw);
  testPlayer={...primaryPlayer,x:primaryPlayer.x+sideX*1.45,z:primaryPlayer.z+sideZ*1.45,y:primaryPlayer.y??0,speed:0,sprint:false,crouch:false,downed:false,downedBy:null,balance:null};
  testYaw=mainYaw;testPitch=mainPitch;
  testSurvivor=createBackroomsPlayer(world.scene,{url:BACKROOMS_PLAYER_MODEL,onError:()=>{el('.br-toast').textContent='The second hazmat rig could not load.';}});
  const spawnButton=el('[data-action="spawn-rig-player"]'),switchButton=el('[data-action="switch-rig-control"]');
  spawnButton.disabled=true;spawnButton.textContent='Player 2 spawned';switchButton.hidden=false;
  el('.br-toast').textContent='Player 2 spawned. Switch control to test its movement and rig.';
  void testSurvivor.ready.then(()=>{if(!disposed&&testSurvivor?.model)el('.br-toast').textContent='Player 2 ready. Click Control Player 2 to test its rig.';});
 }
 function switchRigControl(){
  if(!rigTestEnabled||!testPlayer)return;
  keys.clear();drag=null;document.exitPointerLock?.();
  if(!rigTestActive){
   mainYaw=yaw;mainPitch=pitch;mainThirdPerson=thirdPerson;
   player=testPlayer;yaw=testYaw;pitch=testPitch;thirdPerson=true;rigTestActive=true;
   el('[data-action="view"]').disabled=true;
   el('[data-action="switch-rig-control"]').textContent='Control Player 1';
   el('.br-toast').textContent='Controlling Player 2. WASD to move, mouse to look, Shift to run, Ctrl to crouch.';
  }else{
   testYaw=yaw;testPitch=pitch;
   player=primaryPlayer;yaw=mainYaw;pitch=mainPitch;thirdPerson=mainThirdPerson;rigTestActive=false;
   el('[data-action="view"]').disabled=false;
   el('[data-action="switch-rig-control"]').textContent='Control Player 2';
   el('.br-toast').textContent='Controlling Player 1.';
  }
  renderer.domElement.focus();
 }
 if(rigTestEnabled){
  on(el('[data-action="spawn-rig-player"]'),'click',spawnRigTestPlayer);
  on(el('[data-action="switch-rig-control"]'),'click',switchRigControl);
 }
 // Test lab host (passworded /testmonochrome2 only): closure access for the lab's teleports, forced states and frame hooks.
 const lab=rigTestEnabled?createLabHost():null;
 function createLabHost(){
  const state={god:true,timeScale:1,freezeAI:false,keepRunning:false,onCinematicFinished:null,shot:null},frames=new Set(),before=new Set(),after=new Set();
  const snap=(w=224)=>{const c=renderer.domElement,t=document.createElement('canvas');t.width=w;t.height=Math.max(1,Math.round(w*c.height/Math.max(1,c.width)));t.getContext('2d').drawImage(c,0,0,t.width,t.height);return t.toDataURL('image/jpeg',.72);};
  const host={
   state,world,camera,renderer,root,el,round,primaryPlayer,cine,
   get player(){return player;},get encounter(){return encounter;},get m2layer(){return m2layer;},get survivor(){return survivor;},get objectives(){return objectives;},get testPlayer(){return testPlayer;},
   get paused(){return paused;},get started(){return started;},get captured(){return captured;},get caughtBy(){return caughtBy;},get keys(){return keys;},get hold(){return hold;},
   get yaw(){return yaw;},get pitch(){return pitch;},
   look(y,p=0){yaw=y;pitch=T.MathUtils.clamp(p,-1.25,1.25);mainYaw=yaw;mainPitch=pitch;},
   get time(){return time;},set time(v){time=Number.isFinite(v)?v:time;},
   get context(){return context;},get master(){return master;},get interactionAudio(){return interactionAudio;},
   get torchOn(){return torchOn;},setTorch(on){if(on)round.hasTorch=true;torchOn=!!on&&round.hasTorch;el('[data-action="torch"]').setAttribute('aria-pressed',String(torchOn));},
   get thirdPerson(){return thirdPerson;},setThirdPerson(on){thirdPerson=!!on&&!!survivor.model;mainThirdPerson=thirdPerson;el('[data-action="view"]').textContent=thirdPerson?'First person · V':'Third person · V';},
   get vhs(){return vhs;},setVhs(on){if(vhs!==!!on)el('[data-action="vhs"]').click();},
   get muted(){return muted;},
   toast(text){el('.br-toast').textContent=text;},
   /** Resume without grabbing the mouse, so the lab's buttons stay clickable. */
   resume(){if(started&&!paused)return;if(captured||round.phase==='won')host.recover();setPause(false);},
   halt(){setPause(true);},
   recover(){captured=false;captureElapsed=0;scareLeft=0;wonShown=false;if(round.phase!=='playing')round.phase='playing';root.classList.remove('br-captured','br-ambush');root.style.setProperty('--capture','0');cine.reset();player.downed=false;player.downedBy=null;keys.clear();el('[data-action="start"]').disabled=false;},
   /** Back to a fresh Level 0 round at the spawn: round, entities, cutscenes, battery, noise, camera. */
   resetWorld(){host.recover();cine.reset();encounter.reset();lastInstalled=0;heardPickups.clear();Object.assign(round,createBackroomsRound());round.hasTorch=false;time=0;torchOn=false;el('[data-action="torch"]').setAttribute('aria-pressed','false');for(const p of [primaryPlayer,testPlayer])if(p){Object.assign(p,{...home,y:0,speed:0,sprint:false,crouch:false,battery:1,downed:false,downedBy:null,lost:false,reviveGraceUntil:0});resetPitBalance(p);}player.x=home.x;player.z=home.z;player.y=0;host.look(home.yaw,0);},
   teleport({x,z,y=0,yaw:turn=yaw,pitch:tilt=0}){player.x=x;player.z=z;player.y=y;player.speed=0;player.sprint=false;player.crouch=false;round.climbing=false;round.ladderHeight=0;round.velocity=0;resetPitBalance(player);host.look(turn,tilt);},
   /** Press F, as a player would, for the real hold-to-interact path. */
   press(code){keys.add(code);},release(code){keys.delete(code);},
   /** The accepted-interaction block of the game loop, for tests that skip the hold. */
   interact(id){
    const ventCrawl=id==='vent',accepted=ventCrawl?(round.ventOpen&&round.upperExitOpen&&round.doorOpen):interactRound(round,id);if(!accepted)return false;
    const pose={x:player.x,z:player.z,yaw,pitch,crouch:!!player.crouch};
    if(id==='vent-button'){cine.startButton(pose);player.x=VENT_STAGE.x;player.z=VENT_STAGE.z;}
    if(id==='vent')cine.startCrawl(pose);
    encounter.interaction?.(player,id);
    if(id==='flashlight')host.setTorch(true);
    if(id==='ladder'&&round.climbing){player.x=round.ladder.x;player.z=round.ladder.z+.45;}
    return true;
   },
   /** Fast-forward the monsters without drawing: for the Bacteria's three-minute timer and Monochrome's visits. */
   simulate(seconds,step=1/30){
    let left=Math.max(0,seconds),caught=false;
    while(left>1e-6&&!caught){
     const dt=Math.min(step,left);left-=dt;time+=dt;
     const result=encounter.update(dt,time,player,yaw,{paused:false,pitch});
     if(result.caught&&!state.god){captured=true;caughtBy=result.caughtBy;round.phase='dead';caught=true;}
     if(result.downedIds?.length&&!state.god){player.downed=true;player.downedBy=result.downs?.[0]?.by??null;}
    }
    return {caught,time};
   },
   onFrame(fn){frames.add(fn);return()=>frames.delete(fn);},onBeforeRender(fn){before.add(fn);return()=>before.delete(fn);},onAfterRender(fn){after.add(fn);return()=>after.delete(fn);},
   /** One thumbnail of the next frame that is drawn. */
   shot(width=224){return new Promise(resolve=>{state.shot={width,resolve};});},
   frame(dt){
    if(state.god)player.reviveGraceUntil=Infinity;else if(player.reviveGraceUntil===Infinity)player.reviveGraceUntil=0;
    if(state.keepRunning&&paused&&started&&!captured&&round.phase==='playing')setPause(false);
    for(const f of frames)f(dt);
   },
   beforeRender(dt){for(const f of before)f(dt);},
   afterRender(){for(const f of after)f();if(state.shot){const s=state.shot;state.shot=null;try{s.resolve(snap(s.width));}catch{s.resolve(null);}}},
   dispose(){frames.clear();before.clear();after.clear();state.shot?.resolve?.(null);state.shot=null;}
  };
  return host;
 }
  beam.target=beamTarget;
 el('[data-action="view"]').hidden=survivor.pending;el('[data-action="torch"]').setAttribute('aria-pressed',String(torchOn));
 if(classic){el('[data-action="distract"]').hidden=true;el('.br-help').innerHTML='WASD MOVE · SHIFT RUN · F INTERACT<br>Q / E BALANCE · CTRL CROUCH · LMB TORCH';}
 const encounter=m2?createMonochrome2Encounter(world,{round:()=>round,actorFactory:createMonochrome2Actor,bacteriaActorFactory:createBacteriaActor,bacteriaAudioFactory:()=>createBacteriaAudio({onError:error=>console.warn('Bacteria audio',error)}),audioFactory:()=>createMonochrome2Audio({onError:error=>console.warn('Monochrome 2 audio',error)}),onNotice:text=>{el('.br-toast').textContent=text;}}):createBackroomsEncounter(world);
 function resetCoopView(){cine.reset();encounter.reset();lastInstalled=0;heardPickups.clear();Object.assign(round,net.view());captured=false;captureElapsed=0;scareLeft=0;wonShown=false;hold=0;latched=false;root.classList.remove('br-captured','br-ambush');root.style.setProperty('--capture','0');el('[data-action="start"]').disabled=false;setPause(false);}
 const net=client&&session?createBackroomsCoop({client,session:{...session,classic:true,...(m2?{variant:MONOCHROME2_VARIANT}:{})},world,onNotice:text=>{el('.br-toast').textContent=text;},onMove:(d,s,p)=>encounter.movement(d,s,p),onReset:resetCoopView,onInteract:(p,id)=>encounter.interaction?.(p,id),onDistract:(p,t)=>encounter.distract(p,p.yaw,t)}):null;
 const team=net?createBackroomsTeam(world.scene,client.id):null;
 const chat=net?createBackroomsChat(client,()=>Object.values(net.state.players)):null;
 if(net){root.append(chat.root);document.body.classList.add('br-network','br-coop-game');el('[data-action="multiplayer"]').hidden=true;el('[data-action="leave-game"]').hidden=false;const roster=document.createElement('div');roster.className='br-team-roster';root.append(roster);}
 function multiplayer(){if(net||lobby)return;setPause(true);el('.br-center').hidden=true;document.exitPointerLock?.();renderer.render(world.scene,camera);const preview=renderer.domElement.toDataURL('image/jpeg',.6);lobby=createBackroomsLobby({preview,variant,onClose:()=>{lobby=null;el('.br-center').hidden=false;},onStart:data=>{lobby=null;dispose();window.backrooms=startBackrooms(container,{...data,variant});}});}
 on(el('[data-action="multiplayer"]'),'click',multiplayer);
 on(el('[data-action="leave-game"]'),'click',()=>{dispose();window.backrooms=startBackrooms(container,{variant});});
 function initAudio(){
  if(!context){try{context=new AudioContext();master=context.createGain();master.gain.value=muted?0:.23;master.connect(context.destination);
   for(const [frequency,gain]of [[60,.11],[120,.045],[180,.016]]){const osc=context.createOscillator(),volume=context.createGain();osc.type='sine';osc.frequency.value=frequency;volume.gain.value=gain;osc.connect(volume);volume.connect(master);osc.start();audioNodes.push(osc,volume);}
   const buffer=context.createBuffer(1,context.sampleRate*3,context.sampleRate),data=buffer.getChannelData(0);let previous=0;for(let i=0;i<data.length;i++){previous=(previous+(Math.random()*2-1)*.035)/1.035;data[i]=previous;}
   const noise=context.createBufferSource(),filter=context.createBiquadFilter();noise.buffer=buffer;noise.loop=true;filter.type='lowpass';filter.frequency.value=650;noise.connect(filter);filter.connect(master);noise.start();audioNodes.push(noise,filter);
  }catch{el('.br-toast').textContent='Audio unavailable. You can still explore.';return;}}
  interactionAudio??=createBackroomsInteractionAudio(context,master);encounter.attachAudio?.(context,master);
  if(!paused)void context?.resume().catch(()=>{});
 }
 function setPause(value){if((captured||round.phase==='won')&&!value){if(net){if(net.host)net.restart();return;}location.reload();return;}paused=value;keys.clear();drag=null;el('.br-center').hidden=!value;el('[data-action="pause"]').textContent=value?'Resume':'Pause';if(value){document.exitPointerLock?.();void context?.suspend();if(started){el('#br-title').innerHTML='Still here.<span>LEVEL 0 — PAUSED</span>';el('.br-panel p').textContent='Take a moment. The rooms can wait.';el('[data-action="start"]').innerHTML='Continue exploring <span>↗</span>';el('[data-action="start"]').focus();}if(captured){el('#br-title').innerHTML=`Signal lost.<span>LEVEL 0 — ${caughtBy.toUpperCase()}</span>`;el('.br-panel p').textContent=m2?MONOCHROME2_COPY.caught:'Break line of sight and turn consecutive corners. The pit has a lower escape route if you fall.';el('[data-action="start"]').innerHTML=net?(net.host?'Restart team <span>↗</span>':'Waiting for host…'):'Try again <span>↗</span>';}if(round.phase==='won'){el('#br-title').innerHTML='You escaped.<span>EXIT VENT REACHED</span>';el('.br-panel p').textContent=m2?MONOCHROME2_COPY.won:'Ladder repaired. Key recovered. Pitfalls cleared. You reached the Level 1 entrance.';el('[data-action="start"]').innerHTML=net?(net.host?'Play again with team <span>↗</span>':'Waiting for host…'):'Play again <span>↗</span>';}el('[data-action="start"]').disabled=!!net&&!net.host&&(captured||round.phase==='won');}else{started=true;renderer.domElement.focus();initAudio();encounter.audioGesture?.();}}
 function capture(){if(matchMedia('(pointer:fine)').matches){try{renderer.domElement.requestPointerLock?.()?.catch?.(()=>{});}catch{}}}
 on(el('[data-action="start"]'),'click',()=>{setPause(false);capture();});
 on(el('[data-action="pause"]'),'click',()=>setPause(!paused));
 const toggleView=()=>{if(!survivor.model)return;thirdPerson=!thirdPerson;el('[data-action="view"]').textContent=thirdPerson?'First person · V':'Third person · V';};on(el('[data-action="view"]'),'click',toggleView);
 const toggleTorch=()=>{if(!round.hasTorch){el('.br-toast').textContent='A flashlight is somewhere in the dark below the pits.';return;}if((player.battery??1)<=0){el('.br-toast').textContent='The flashlight battery is dead.';return;}torchOn=!torchOn;el('[data-action="torch"]').setAttribute('aria-pressed',String(torchOn));};on(el('[data-action="torch"]'),'click',toggleTorch);
 const distract=()=>{if(!classic&&!paused&&!captured)(net?net.distract():encounter.distract(player,yaw,time));};on(el('[data-action="distract"]'),'click',distract);
 on(el('[data-action="vhs"]'),'click',()=>{vhs=!vhs;el('[data-action="vhs"]').textContent=vhs?'VHS on':'VHS off';el('[data-action="vhs"]').setAttribute('aria-pressed',String(vhs));});
 function toggleSound(){muted=!muted;if(master)master.gain.setTargetAtTime(muted?0:.23,context.currentTime,.08);el('[data-action="sound"]').textContent=muted?'Sound off':'Sound on';el('[data-action="sound"]').setAttribute('aria-pressed',String(!muted));if(!muted)initAudio();}
 on(el('[data-action="sound"]'),'click',toggleSound);
 on(document,'keydown',e=>{if(e.target.closest?.('input,select,textarea'))return;if(e.code==='KeyV'&&!e.repeat){toggleView();return;}if(e.code==='KeyQ'&&!classic&&!e.repeat){e.preventDefault();distract();return;}if(e.code==='Escape'&&!e.repeat){e.preventDefault();if(started)setPause(!paused);return;}if(e.code==='KeyM'&&!e.repeat){toggleSound();return;}if(e.target.closest?.('button,a,input'))return;if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyF','KeyE','KeyQ','ControlLeft','ControlRight'].includes(e.code)){e.preventDefault();if(!paused)keys.add(e.code);}});
 on(document,'keyup',e=>keys.delete(e.code));on(window,'blur',()=>{if(!lab&&started&&!paused&&!captured)setPause(true);});on(document,'visibilitychange',()=>{if(!lab&&document.hidden&&started)setPause(true);});
 const look=(dx,dy)=>{if(paused)return;yaw-=dx*.0021;pitch=T.MathUtils.clamp(pitch-dy*.0021,-1.25,1.25);};
 let hadPointerLock=false;on(document,'pointerlockchange',()=>{const locked=document.pointerLockElement===renderer.domElement;if(hadPointerLock&&!locked&&!paused&&!captured)setPause(true);hadPointerLock=locked;});
 on(document,'mousemove',e=>{if(document.pointerLockElement===renderer.domElement)look(e.movementX,e.movementY);});
 on(renderer.domElement,'pointerdown',e=>{if(paused)return;if(e.pointerType==='mouse'){if(e.button===0&&round.hasTorch)toggleTorch();capture();}drag={id:e.pointerId,x:e.clientX,y:e.clientY};renderer.domElement.setPointerCapture(e.pointerId);});
 on(renderer.domElement,'pointermove',e=>{if(drag?.id===e.pointerId&&document.pointerLockElement!==renderer.domElement){look(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;}});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])on(renderer.domElement,event,()=>drag=null);
 for(const button of root.querySelectorAll('[data-key]')){on(button,'pointerdown',e=>{e.preventDefault();if(paused)return;keys.add(button.dataset.key);button.setPointerCapture(e.pointerId);});for(const event of ['pointerup','pointercancel','lostpointercapture'])on(button,event,()=>keys.delete(button.dataset.key));}
 function resize(){const w=container.clientWidth,h=container.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();post.resize(w,h);}on(window,'resize',resize);resize();
 camera.rotation.order='YXZ';let previous=performance.now();
 renderer.setAnimationLoop(()=>{const now=performance.now(),dt=Math.min(.1,(now-previous)/1000)*(lab?lab.state.timeScale:1);previous=now;if(lobby)return;let focusTarget=null;lab?.frame(dt);
  if(rigTestEnabled){if(rigTestActive){testYaw=yaw;testPitch=pitch;}else{mainYaw=yaw;mainPitch=pitch;}}
  player.speed=0;player.sprint=false;
  {const own=net?.player;cine.holdHands(own?.ropeClimb&&own.ropeRef?ropeHands(own.ropeRef,own.rescueTime??0,own.y??0):null);}
  const cineStep=cine.update(paused?0:dt);if(cineStep.event==='finished'&&!net&&round.phase==='playing'){if(lab?.state.onCinematicFinished)lab.state.onCinematicFinished();else{round.phase='won';wonShown=true;keys.clear();setPause(true);}}
  if(net){const previousTorch=round.hasTorch,prevX=player.x,prevZ=player.z,typing=!!document.activeElement?.closest('.br-team-chat');
   net.step(dt,{forward:Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),right:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft')),yaw,pitch,lean:Number(keys.has('KeyE'))-Number(keys.has('KeyQ')),crouch:keys.has('ControlLeft')||keys.has('ControlRight'),sprint:keys.has('ShiftLeft')||keys.has('ShiftRight'),torch:torchOn,paused:paused||typing||!net.connected||cine.active,...(m2?{voiceLevel:client.voice?.noiseLevel??0,voiceSequence:++voiceSeq}:{})});
   Object.assign(round,net.view());Object.assign(player,net.player);time=net.state.elapsed;distance+=Math.hypot(player.x-prevX,player.z-prevZ);
   if(!previousTorch&&round.hasTorch){torchOn=true;el('[data-action="torch"]').setAttribute('aria-pressed','true');}
   team.update(net.state.players,dt);client.voice?.updateSpatial({listener:{...player,height:player.y,yaw,pitch},players:Object.values(net.state.players).map(p=>({...p,height:p.y,status:'alive'}))});
   el('.br-team-roster').replaceChildren(...Object.values(net.state.players).map(p=>{const row=document.createElement('span');row.textContent=p.name+(m2?m2layer.rosterLabel(p):p.exitReady?' · AT EXIT':'');return row;}));
   if(round.phase==='won'&&!wonShown&&!cine.active){wonShown=true;setPause(true);}
   if(round.phase==='dead'&&!captured){caughtBy=net.state.caughtBy==='Bacteria'?'Bacteria':net.state.caughtBy==='Monochrome'?'Monochrome':'Signal lost';captured=true;keys.clear();document.exitPointerLock?.();if(paused)setPause(true);}
  }
  if(!paused&&!captured&&round.phase==='playing'){if(!net){time+=dt;if(!cine.active){player.crouch=keys.has('ControlLeft')||keys.has('ControlRight');let frameMoved=0;const input={forward:Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),right:Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'))},speed=round.climbing?0:backroomsMoveSpeed(round,player,keys.has('ShiftLeft')||keys.has('ShiftRight'));
   for(let remaining=dt;remaining>0;remaining-=.02){const next=moveInWorld(player,input,yaw,Math.min(.02,remaining),(x,z)=>canMoveRound(round,x,z,world.canMove,player),speed);const moved=Math.hypot(next.x-player.x,next.z-player.z);distance+=moved;frameMoved+=moved;Object.assign(player,next);encounter.movement(moved,speed>BACKROOMS_SPEED.walk,player);}
   player.speed=dt?frameMoved/dt:0;player.sprint=(keys.has('ShiftLeft')||keys.has('ShiftRight'))&&frameMoved>0;
   player.yaw=yaw;player.climbing=round.climbing;stepPitBalance(player,{lean:Number(keys.has('KeyE'))-Number(keys.has('KeyQ')),yaw,crouch:player.crouch},dt,{canMove:(x,z)=>canMoveRound(round,x,z,world.canMove,player),climbing:round.climbing});advanceRoundPhysics(round,player,dt);}}
   const target=net?net.target():roundTarget(round,player,yaw,encounter.simulation.clear);if(m2&&target)target.duration=m2layer.holdSeconds(target);focusTarget=target?.id??null;el('.br-interaction').hidden=!target;el('[data-target]').textContent=target?(target.disabled?target.label:`Hold F · ${target.label}`):'';
   if(!keys.has('KeyF')){hold=0;holdId=null;latched=false;}else if(target&&!target.disabled&&!latched){if(holdId!==target.id){hold=0;holdId=target.id;}hold+=dt/target.duration;if(hold>=1){latched=!(target.id==='ladder'&&!round.repaired&&round.installed<3);const ventCrawl=target.id==='vent'&&!net,accepted=ventCrawl?(round.ventOpen&&round.upperExitOpen&&round.doorOpen):(net?net.interact(target.id):interactRound(round,target.id));if(accepted){const pose={x:player.x,z:player.z,yaw,pitch,crouch:!!player.crouch};if(target.id==='vent-button'){cine.startButton(pose);if(!net){player.x=VENT_STAGE.x;player.z=VENT_STAGE.z;}}if(target.id==='vent')cine.startCrawl(pose);if(target.id.startsWith('deploy-rope:'))cine.playThrow();if(!net)encounter.interaction?.(player,target.id);if(target.id==='flashlight'){torchOn=true;el('[data-action="torch"]').setAttribute('aria-pressed','true');el('.br-toast').textContent='Flashlight recovered. Left click toggles the beam. The battery will not last.';}if(!net&&target.id==='ladder'&&round.climbing){player.x=round.ladder.x;player.z=round.ladder.z+.45;}if(round.phase==='won'){keys.clear();setPause(true);}}hold=0;}}else if(!target){hold=0;holdId=null;}el('.br-interaction i').style.width=`${Math.min(1,hold)*100}%`;
  }else{el('.br-interaction').hidden=true;hold=0;holdId=null;latched=false;}
  const bob=reduced.matches?0:Math.sin(distance*7)*.018;camera.position.set(player.x,player.y+(player.crouch?1.05:1.68)+bob,player.z);
  const balance=player.balance,lean=Number(keys.has('KeyE'))-Number(keys.has('KeyQ'));
  camera.rotation.set(pitch,yaw,reduced.matches?0:-(balance?.angle??0)*.3-lean*.035+Math.sin(distance*3.5)*.0018);
  if(cineStep.camera){const c=cineStep.camera;camera.position.set(c.x,c.y,c.z);camera.rotation.set(c.pitch,c.yaw,c.roll);yaw=c.yaw;pitch=c.pitch;}
  else if(m2)m2layer.adjustCamera(camera,player,net?Object.values(net.state.players):[player]);
  const meter=el('.br-balance');meter.hidden=paused||!balance?.active;meter.setAttribute('aria-valuenow',String(Math.round((balance?.angle??0)*100)));meter.classList.toggle('br-balance-danger',Math.abs(balance?.angle??0)>.6);meter.style.setProperty('--balance',String(Math.max(-1,Math.min(1,balance?.angle??0))));
  if(rigTestEnabled&&testPlayer){
   survivor.update(primaryPlayer,paused?0:dt,{yaw:mainYaw,pitch:mainPitch,thirdPerson:rigTestActive||thirdPerson});
   testSurvivor?.update(testPlayer,paused?0:dt,{yaw:testYaw,pitch:testPitch,thirdPerson:true});
  }else survivor.update(player,paused?0:dt,{yaw,pitch,thirdPerson});
  cine.applyBody();
  const cameraThirdPerson=!cine.active&&((rigTestEnabled&&rigTestActive)||thirdPerson),cameraActor=(rigTestEnabled&&rigTestActive)?testSurvivor:survivor;
  if(cameraThirdPerson&&cameraActor?.model){let d=.3;for(let k=.3;k<=3;k+=.1){if(!canMoveRound(round,player.x+Math.sin(yaw)*k,player.z+Math.cos(yaw)*k,world.canMove,player))break;d=k;}camera.position.set(player.x+Math.sin(yaw)*d,player.y+1.95-pitch*.6,player.z+Math.cos(yaw)*d);camera.lookAt(player.x,player.y+1.4,player.z);}
  if(!net&&!paused&&!captured&&!cine.active)drainBattery(player,torchOn&&round.hasTorch,dt);
  const charge=player.battery??1;if(charge<=0&&torchOn){torchOn=false;el('[data-action="torch"]').setAttribute('aria-pressed','false');el('.br-toast').textContent='The flashlight battery is dead.';}
  batteryEl.hidden=!round.hasTorch||paused||cine.active;batteryEl.style.setProperty('--charge',String(Math.max(0,Math.min(1,charge))));batteryEl.classList.toggle('br-battery-low',charge<BATTERY.lowAt);root.classList.toggle('br-cinematic',cine.active);
  beam.visible=torchOn&&charge>0&&!captured;beam.intensity=28*beamStrength(charge,time);beam.position.copy(camera.position);const aim=camera.getWorldDirection(new T.Vector3());beamTarget.position.copy(camera.position).addScaledVector(aim,8);
  if(!captured&&round.phase==='playing'){const result=lab?.state.freezeAI?{caught:false,scare:false,ready:true,downedIds:[]}:net&&!net.host?encounter.replicate(net.monsters,time,player,yaw,paused,dt):encounter.update(dt,time,player,yaw,{paused:net?!net.connected:paused,targets:net?Object.values(net.state.players):null,voices:m2&&net?net.voiceLevels():null,pitch});if(m2&&result.downedIds?.length&&(!net||net.host)){if(net)net.hit(result.downedIds,result.downs);else{player.downed=true;player.downedBy=result.downs?.[0]?.by??null;}}if(result.scare){scareLeft=.65;root.classList.add('br-ambush');}if(result.caught&&(!net||net.host)){if(net)net.finish(result.caughtBy);caughtBy=result.caughtBy;captured=true;round.phase='dead';keys.clear();document.exitPointerLock?.();}}
  if(!paused&&scareLeft>0){scareLeft=Math.max(0,scareLeft-dt);if(!scareLeft)root.classList.remove('br-ambush');}
  if(captured&&!paused){captureElapsed+=dt;root.style.setProperty('--capture',String(Math.min(1,captureElapsed/1.1)));root.classList.add('br-captured');if(captureElapsed>=(m2?m2layer.scareSeconds+.35:1.3))setPause(true);}
  if(net)net.publish(encounter);
  interactionAudio?.listener(player,yaw,pitch);
  for(const p of round.parts)if(p.taken&&!heardPickups.has(p.id)){heardPickups.add(p.id);interactionAudio?.play('pickup',{...p,y:.1});}
  if(round.installed>lastInstalled)interactionAudio?.play('build',{...round.ladder,y:round.installed*.64-.3});lastInstalled=round.installed;
  objectives.update(time,dt,{targetId:focusTarget,progress:hold,exit:cineStep.exit,climbing:net?Object.values(net.state.players).filter(p=>p.ropeClimb).map(p=>p.id):null});const [title,hint]=roundObjective(round,player);el('[data-objective]').textContent=title;el('.br-objective small').textContent=net?.player.ropeClimb?'Climbing rescue rope…':net?.player.exitReady?'Waiting for the rest of the team at the exit…':hint;
  lab?.beforeRender(dt);world.update(time,player,reduced.matches);seasonal?.update(time,player);const scareShown=m2&&m2layer.frame({dt,player,voice:net?.voiceLevels?.()[client.id]??0,distance:encounter.telegraphDistance,mode:encounter.mode,paused});if(scareShown)m2layer.renderScare(renderer);else post.render(cine.scene??world.scene,camera,time,{vhs,reduced:reduced.matches});lab?.afterRender();const seconds=Math.floor(time);el('[data-clock]').textContent=`${String(Math.floor(seconds/3600)).padStart(2,'0')}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
 });
 function dispose(){if(disposed)return;disposed=true;seasonal?.dispose();lab?.dispose();labUi?.dispose?.();cine.dispose();lobby?.dispose();net?.dispose();team?.dispose();chat?.dispose();if(net){client.voice?.dispose();void client.close();document.body.classList.remove('br-network','br-coop-game');}renderer.setAnimationLoop(null);for(const remove of listeners)remove();for(const n of audioNodes){n.stop?.();n.disconnect();}encounter.dispose();m2layer?.dispose();interactionAudio?.dispose();objectives.dispose();survivor.dispose();testSurvivor?.dispose();beam.removeFromParent();beamTarget.removeFromParent();void context?.close();post.dispose();world.dispose();renderer.dispose();renderer.domElement.remove();root.remove();}
 on(window,'pagehide',()=>{if(net)client.abandon?.();dispose();},{once:true});el('[data-action="start"]').focus();
 if(autostart&&!net){setPause(false);on(renderer.domElement,'click',()=>{if(!paused)capture();});el('.br-toast').textContent='Click to look around.';}
 if(net)setPause(false);else if(new URLSearchParams(location.search).has('join'))setTimeout(()=>{if(!disposed)multiplayer();},0);
 let labUi=null;
 if(lab)void import('./monochrome2-test-lab.js').then(({installMonochrome2TestLab})=>{if(!disposed)labUi=installMonochrome2TestLab(lab,{spawnRigPlayer:spawnRigTestPlayer,switchRigControl});}).catch(error=>{console.error(error);el('.br-toast').textContent='The Monochrome 2 test lab could not load.';});
 return {net,team,m2layer,variant,get lobby(){return lobby;},world,camera,renderer,get player(){return player;},primaryPlayer,get testPlayer(){return testPlayer;},round,objectives,survivor,get testSurvivor(){return testSurvivor;},encounter,get rigTestActive(){return rigTestActive;},spawnRigTestPlayer,switchRigControl,get paused(){return paused;},get vhs(){return vhs;},lab,dispose};
}
