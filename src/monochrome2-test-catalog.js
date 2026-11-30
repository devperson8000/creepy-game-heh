import {PITFALLS,pitFloor} from './backrooms-pitfalls.js';
import {EXIT,VENT_STAGE,yawToward} from './monochrome2-exit-layout.js';
import {STAIR_FOOT,FLASHLIGHT_DOOR} from './backrooms-lower-route.js';
import {createLevelZero} from './backrooms-layout.js';
import {createBackroomsRound} from './backrooms-round.js';
import {MONSTER_MODES} from './monochrome2-monster.js';
import {BACTERIA_MODES} from './monochrome2-bacteria.js';
import {MONOCHROME_SLOT,MONOCHROME_LOWER_SLOT,BACTERIA_SLOT} from './monochrome2-entities.js';
import {MONOCHROME_VISITS,BACTERIA,MONSTER,TEAM,NOISE} from './monochrome2-tuning.js';
import {randomSource} from './level.js';

/**
 * Everything the /testmonochrome2 lab checks, as plain data. The lab (monochrome2-test-lab.js) turns this into
 * buttons; tests/monochrome2-test-lab.test.js checks that the catalog still covers every Monochrome 2 asset,
 * entity, mode, place and interaction, so a new addition cannot silently escape the lab.
 */

const FLOOR=PITFALLS.floorY;
const map=createLevelZero();

/* ------------------------------------------------------------------ round stages */
/** Cumulative progress stages. Each stage includes the one before it. */
export const STAGES=Object.freeze(['fresh','parts','ladder','key','door','exit','vent']);
/** Put `round` (mutated) into a stage. Used by teleports, the manual tools and the full-run bot. */
export function applyStage(round,stage){
 const at=STAGES.indexOf(stage);if(at<0)throw new RangeError('Unknown stage '+stage);
 const fresh=createBackroomsRound();
 Object.assign(round,fresh);
 if(at>=1){for(const p of round.parts)p.taken=true;round.collected=4;}
 if(at>=2){round.installed=4;round.repaired=true;}
 if(at>=3)round.hasKey=true;
 if(at>=4)round.doorOpen=true;
 if(at>=5)round.upperExitOpen=true;
 if(at>=6)round.ventOpen=true;
 return round;
}

/* ------------------------------------------------------------------ places */
const place=(id,name,group,at,look,extra={})=>({id,name,group,x:at[0],z:at[1],look,stage:'fresh',...extra});
/**
 * Every area of Monochrome 2's Level 0 and the places the route passes through. `look` is the point the camera
 * faces, `stage` the progress the place needs to be reachable (the pit door must be open to stand in the pit room).
 * `layer:'lower'` places stand on the dark floor beneath the pit grid.
 */
export const PLACES=Object.freeze([
 place('arrival','Arrival rooms (spawn)','maze',[-7,13],[-1,8]),
 place('column-hall','Column hall','maze',[18,6],[18,-2]),
 place('long-passage','Long passage','maze',[37,-16],[41,-16]),
 place('dark-offices','Dark offices','maze',[-23,-13],[-23,-20]),
 place('far-rooms','Far rooms','maze',[25,-37],[25,-30]),
 place('empty-gallery','Empty gallery (square pillars)','maze',[24,25],[24,18]),
 place('ladder-site','Ladder site and hatch','maze',[-23,-16.2],[-23,-19.5]),
 place('pit-door-west','Pit door (from the passage)','maze',[39.2,-16],[42,-16]),
 place('pit-door-threshold','Pit door threshold','pit',[42.7,-16],[48,-16],{stage:'door'}),
 place('pit-west-landing','Pit room west landing','pit',[44.4,-16],[56,-16],{stage:'door'}),
 place('pit-beams-start','Beam grid, first beam','pit',[46,-16],[56,-16],{stage:'door'}),
 place('pit-beams-middle','Beam grid, middle crossing','pit',[55.6,-16],[68,-16],{stage:'door'}),
 place('pit-beams-far','Beam grid, far side','pit',[65.2,-16],[72,-16],{stage:'door'}),
 place('pit-east-landing','East landing (rope pickup)','pit',[70.5,-14.5],[70.5,-8],{stage:'door'}),
 place('pit-exit-door','Lit exit door','exit',[72.4,-16],[74,-16],{stage:'door'}),
 place('exit-passage','White exit passage','exit',[76.8,-16],[80,-16],{stage:'exit'}),
 place('vent-button','Vent release button','exit',[78.4,-15.7],[78.4,-16.9],{stage:'exit'}),
 place('vent-mouth','Vent mouth (open grate)','exit',[VENT_STAGE.x,VENT_STAGE.z],[82,-16],{stage:'vent'}),
 place('lower-landing','Dark layer: landing site','lower',[64,-24],[64,-14],{stage:'door',layer:'lower'}),
 place('lower-grid','Dark layer: under the beams','lower',[52,-14],[56,-14],{stage:'door',layer:'lower'}),
 place('supply-door','Supply room doorway','lower',[FLASHLIGHT_DOOR.x,FLASHLIGHT_DOOR.z],[60.75,-18.6],{stage:'door',layer:'lower'}),
 place('flashlight-table','Flashlight table','lower',[62.4,-18.6],[60.75,-18.6],{stage:'door',layer:'lower'}),
 place('stair-foot','Stairwell foot','lower',[STAIR_FOOT.x,STAIR_FOOT.z],[STAIR_FOOT.x,-18],{stage:'door',layer:'lower'}),
 place('stair-mid','Stairwell, halfway up','lower',[STAIR_FOOT.x,-22],[STAIR_FOOT.x,-17],{stage:'door',layer:'lower'}),
 place('stair-top','Stairwell, east landing','lower',[STAIR_FOOT.x,-17.3],[STAIR_FOOT.x,-14],{stage:'door',layer:'lower'}),
 place('alt-door','Lower passage door','lower',[40.6,-25],[42.4,-25],{stage:'door',layer:'lower'}),
 place('alt-corridor','Corridor to the house','lower',[37.5,-25],[34,-25],{stage:'door',layer:'lower'}),
 place('house-kitchen','Recovery house: blue kitchen','house',[24.4,-24.4],[20.6,-24.4],{stage:'door',layer:'lower'}),
 place('house-dining','Recovery house: dining table','house',[28,-25],[24.6,-23],{stage:'door',layer:'lower'}),
 place('house-dark-room','Recovery house: dark room','house',[34,-25.4],[34,-23.8],{stage:'door',layer:'lower'}),
 place('house-hall','Recovery house: hall stairs','house',[33.6,-30],[28.5,-30],{stage:'door',layer:'lower'}),
 place('house-vent','Recovery house: upper hall and vent','house',[24,-30],[21.2,-30],{stage:'door',layer:'lower',y:FLOOR+2})
]);
/** Resolved standing pose for a place: {x,y,z,yaw,pitch,layer,stage}. */
export function resolvePlace(p){
 const y=p.y??(p.layer==='lower'?pitFloor(p.x,p.z,FLOOR):0);
 return {id:p.id,x:p.x,z:p.z,y,yaw:yawToward(p,{x:p.look[0],z:p.look[1]}),pitch:p.pitch??0,layer:p.layer??'upper',stage:p.stage};
}

/* ------------------------------------------------------------------ interactions */
/** One entry per interactable in Level 0. `stage` is the progress needed; `expect` is what the prompt must read. */
export const INTERACTIONS=Object.freeze([
 {id:'part-1',stage:'fresh',expect:/Take ladder fragment/,done:r=>r.parts[0].taken},
 {id:'part-2',stage:'fresh',expect:/Take ladder fragment/,done:r=>r.parts[1].taken},
 {id:'part-3',stage:'fresh',expect:/Take ladder fragment/,done:r=>r.parts[2].taken},
 {id:'part-4',stage:'fresh',expect:/Take ladder fragment/,done:r=>r.parts[3].taken},
 {id:'ladder',stage:'parts',expect:/Fit ladder section 1 \/ 4/,done:r=>r.installed>=1,note:'fit a section'},
 {id:'ladder-climb',target:'ladder',stage:'ladder',expect:/Climb ladder/,done:r=>r.climbing,note:'climb the repaired ladder'},
 {id:'key',stage:'ladder',expect:/Take escape key/,done:r=>r.hasKey,climbing:true},
 {id:'door',stage:'key',expect:/Unlock pitfall door/,done:r=>r.doorOpen},
 {id:'flashlight',stage:'door',expect:/Take flashlight/,done:r=>r.hasTorch,layer:'lower'},
 {id:'alt-door',stage:'door',expect:/lower passage door/,done:r=>r.altDoorOpen,layer:'lower'},
 {id:'rope',stage:'door',expect:/Take rescue rope/,done:r=>r.hasRope},
 {id:'pit-exit-door',stage:'door',expect:/Open the lit exit door/,done:r=>r.upperExitOpen},
 {id:'vent-button',stage:'exit',expect:/vent release button/,done:r=>r.ventOpen,cutscene:'button'},
 {id:'vent',stage:'vent',expect:/Crawl into the vent/,cutscene:'crawl'}
]);
/** The interaction target a round exposes under this id (ladder-climb is the ladder in its second life). */
export const targetIdOf=i=>i.target??i.id;
/** A standing spot a given distance from `target`, facing it, on ground `canStand` accepts. */
export function approachSpot(target,canStand,{distances=[1.2,1,1.4,.8,1.7]}={}){
 for(const d of distances)for(let i=0;i<16;i++){
  const a=i/16*Math.PI*2,x=target.x+Math.cos(a)*d,z=target.z+Math.sin(a)*d;
  if(canStand(x,z))return {x,z,yaw:yawToward({x,z},target),distance:d};
 }
 return null;
}

/* ------------------------------------------------------------------ entities */
export const BACTERIA_CLIPS=Object.freeze(['idle','walk','run','search','notice','knock']);
/** What the Bacteria's rig must play for a behaviour at a given speed (the mapping in monochrome2-bacteria-actor.js). */
export function expectedBacteriaClip(mode,speed){
 const moving=speed>.05;
 if(mode==='knock')return 'knock';
 if(mode==='notice'||mode==='attack')return 'notice';
 if(mode==='chase')return moving?'run':'idle';
 if(mode==='search')return moving?'walk':'search';
 return moving?'walk':'idle';
}
/** The speed each Bacteria mode is shown at when puppeted (nominal gaits from monochrome2-tuning). */
export const BACTERIA_SHOW_SPEED=Object.freeze({absent:0,knock:0,roam:BACTERIA.speed.roam.base,investigate:BACTERIA.speed.investigate.base,notice:0,chase:BACTERIA.speed.chase.base,search:0,attack:0});
export const MONSTER_SHOW_SPEED=Object.freeze({dormant:0,patrol:4.5,investigate:6.6,chase:9.8,search:0,attack:0});
export const ENTITIES=Object.freeze([
 {id:'monochrome',name:'Monochrome (maze visitor)',slot:MONOCHROME_SLOT,modes:MONSTER_MODES,speeds:MONSTER_SHOW_SPEED,layer:'upper'},
 {id:'monochrome-lower',name:'Monochrome (dark layer)',slot:MONOCHROME_LOWER_SLOT,modes:MONSTER_MODES,speeds:MONSTER_SHOW_SPEED,layer:'lower'},
 {id:'bacteria',name:'Bacteria',slot:BACTERIA_SLOT,modes:BACTERIA_MODES,speeds:BACTERIA_SHOW_SPEED,layer:'upper',clips:BACTERIA_CLIPS}
]);
/** Where Monochrome's first scheduled visit starts and ends, replayed from his own seed (see monochrome2-encounter.js). */
export function firstMonochromeVisit(seed=0x4D32){
 const rng=randomSource(seed^0x6D31),pick=([a,b])=>a+(b-a)*rng(),start=pick(MONOCHROME_VISITS.first),end=start+pick(MONOCHROME_VISITS.length);
 return {start,end};
}

/* ------------------------------------------------------------------ player rig */
/** Hazmat suit clips and the fake movement that must select each one (monochrome2 player rig: backrooms-player.js). */
export const HAZMAT_CLIPS=Object.freeze([
 {clip:'idle',speed:0,sprint:false,crouch:false},
 {clip:'walk',speed:5.4,sprint:false,crouch:false},
 {clip:'run',speed:9.2,sprint:true,crouch:false},
 {clip:'crouch',speed:0,sprint:false,crouch:true},
 {clip:'crouchwalk',speed:1.6,sprint:false,crouch:true}
]);
/** Intro-cinematic suit (/monochrome2): clips used by its timeline. */
export const INTRO_SUIT_CLIPS=Object.freeze(['Death','Idle','Jump','Run','Walk']);
/** Downed poses: what knocked the player down. */
export const DOWNED_BY=Object.freeze(['Monochrome','Bacteria']);

/* ------------------------------------------------------------------ assets */
export const ASSETS=Object.freeze([
 {id:'hazmat-suit',kind:'model',url:'/models/backrooms/hazmat.glb',clips:HAZMAT_CLIPS.map(c=>c.clip),bones:['head'],used:'Every player (you, Player 2, teammates)'},
 {id:'bacteria-model',kind:'model',url:'/models/backrooms/bacteria.glb',clips:BACTERIA_CLIPS,used:'The Bacteria, Level 0\'s main monster'},
 {id:'intro-suit',kind:'model',url:'/models/hazmat-survivor.glb',clips:INTRO_SUIT_CLIPS,used:'/monochrome2 introduction cinematic'},
 {id:'jumpscare-mouth',kind:'image',url:'/images/jumpscare-mouth.png',used:'Jumpscare mouth texture (loaded with the jumpscare)'},
 {id:'monster-call',kind:'audio',url:'/audio/monster.mp3',used:'Monochrome\'s metallic call while hunting'},
 {id:'jumpscare-sound',kind:'audio',url:'/audio/jumpscare.mp3',used:'Monochrome\'s catch jumpscare'},
 {id:'noclip-cue',kind:'audio',url:'/audio/monochrome2/noclip-build-12s.mp3',used:'/monochrome2 introduction: the noclip build-up'},
 {id:'metal-head',kind:'procedural',used:'Monochrome\'s body (rebuilt metal head, no imported model yet)'},
 {id:'jumpscare-scene',kind:'procedural',used:'Metallic jumpscare scene and saw-maw'},
 {id:'jumpscare-bacteria',kind:'procedural',used:'The Bacteria\'s lunge jumpscare (animation only, no sound yet)'},
 {id:'next-level-peek',kind:'procedural',used:'The room after the vent (placeholder)'},
 {id:'level-textures',kind:'procedural',used:'Wallpaper, carpet, ceiling and light textures'},
 {id:'telegraph-synth',kind:'procedural',used:'Servo whine and jaw clicks'},
 {id:'foley-synth',kind:'procedural',used:'Pickup and ladder-build taps'},
 {id:'ambience-synth',kind:'procedural',used:'Level 0 fluorescent hum'}
]);
/** Source files that name asset URLs; the catalog test greps them so a new URL cannot be missed. */
export const ASSET_SOURCE_FILES=Object.freeze(['backrooms.js','backrooms-models.js','backrooms-player-config.js','monochrome2-audio.js','monochrome2-entities.js','monochrome2-intro.js','monochrome2-layer.js','monster-audio.js','jumpscare.js','player-avatar.js','exit-cinematic.js','next-level-peek.js']);

/* ------------------------------------------------------------------ cinematics */
/** Shots of the /monochrome2 introduction in timeline order (monochrome2-intro-timeline.js). */
export const INTRO_SHOTS=Object.freeze(['street','storefront','store','rear-stairs','ear-listen','face-closeup','hand-reach','lean-wall','fall-through','floor-pan','get-up','cautious-scan','monochrome-run','fade-black','title-main','title-subtitle']);
export const EXIT_STAGES=Object.freeze(['button','crawl','black','peek','end']);

/* ------------------------------------------------------------------ spots */
/** Level 0 free space for puppets: how much clear floor a point has (metres to the nearest wall or column). */
export function clearance(x,z,limit=12){
 let best=limit;
 for(const w of map.walls){
  const dx=Math.max(0,Math.abs(x-w.x)-w.w/2),dz=Math.max(0,Math.abs(z-w.z)-w.d/2);best=Math.min(best,Math.hypot(dx,dz));
 }
 const b=map.bounds;return Math.min(best,x-b.minX,b.maxX-x,z-b.minZ,b.maxZ-z);
}
/** The widest open floor in the maze: the stage where puppets walk in front of the camera. */
export function findStage(){
 let best=null;
 for(let x=-28;x<40;x+=1)for(let z=-40;z<28;z+=1){const c=clearance(x,z);if(!best||c>best.clear)best={x,z,clear:c};}
 return best;
}
/**
 * Where the lab puts the camera and a puppeted entity: the player stands at `player` looking +x, the entity walks
 * a short line about `actor`. Both are the widest lit open floor on their layer (see the catalog test).
 */
export const STAGE=Object.freeze({
 upper:Object.freeze({player:Object.freeze({x:18.8,z:-17,y:0,yaw:-Math.PI/2}),actor:Object.freeze({x:24.5,z:-17,y:0}),radius:6.5}),
 lower:Object.freeze({player:Object.freeze({x:55.5,z:-6,y:FLOOR,yaw:-Math.PI/2}),actor:Object.freeze({x:60.5,z:-6,y:FLOOR}),radius:2.8})
});

export const COVERAGE=Object.freeze({
 places:PLACES.length,interactions:INTERACTIONS.length,entities:ENTITIES.length,assets:ASSETS.length,
 monochromeModes:MONSTER_MODES.length,bacteriaModes:BACTERIA_MODES.length
});
export {EXIT,MONSTER,TEAM,NOISE};
