/**
 * The Bacteria jumpscare, "the lunge", as pure numbers: no three.js, no DOM, no audio.
 * `sampleBacteriaScare(t)` returns everything a renderer needs at time `t`, so the whole shot is
 * unit-testable and every curve is continuous (no popping, no teleporting).
 *
 * Space: the player's camera sits near the origin looking down -Z; the Bacteria stands at
 * z = -distance facing +Z (the rig's forward), so it runs straight at the lens.
 *
 * Beats (seconds):
 *   0.00-0.40  LUNGE   it closes from 4.2 m to 1.3 m at about its running speed, feet locked to the floor
 *   0.40-0.80  SLAM    it stops dead on the lens (velocity decays smoothly) and throws its arms wide
 *   0.42-0.95  BOW     neck, head and upper spine fold forward so the open top of its head faces the lens
 *   0.45-1.25  LOOM    trembling, it creeps closer as the camera tips up to look at all 2.45 m of it
 *   1.25-1.70  DEATH   the light dies and the shot fades to black (then the downed view takes over)
 */
export const BACTERIA_SCARE_DURATION=1.7;
export const BACTERIA_RUN_SPEED=7.6;

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=(v,a,b)=>{const t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);};
const finite=v=>Number.isFinite(v)?v:0;

const START_DISTANCE=4.2,LUNGE_END=.40,LUNGE_TRAVEL=2.9;
const LUNGE_SHAPE=u=>u*(.8+.2*u);                       // gentle acceleration: 5.8 m/s at first, 8.7 m/s at the end
const LUNGE_END_SPEED=LUNGE_TRAVEL*1.2/LUNGE_END;       // d/dt of LUNGE_SHAPE at u=1 is 1.2
const SLAM_TAU=.06;                                    // how quickly it stops dead; velocity stays continuous
const CREEP=.08;

/** Distance from the lens to the Bacteria's feet. */
export function scareDistance(t){
 t=clamp(finite(t),0,BACTERIA_SCARE_DURATION);
 if(t<=LUNGE_END)return START_DISTANCE-LUNGE_TRAVEL*LUNGE_SHAPE(t/LUNGE_END);
 const s=t-LUNGE_END,slam=LUNGE_END_SPEED*SLAM_TAU*(1-Math.exp(-s/SLAM_TAU));
 return START_DISTANCE-LUNGE_TRAVEL-slam-CREEP*smooth(t,.55,1.4);
}

/** Additive local Euler rotations (radians, XYZ) applied on top of the clip pose, per bone. */
/** Total forward fold (about 93 degrees) shared across the upper spine, neck and head (the shares sum to 1). */
export const BOW_PEAK=1.625;
const BOW_SPLIT=Object.freeze({spine2:.2,neck:.32,head:.48});

export function sampleBacteriaScare(time,{reduced=false}={}){
 const t=clamp(finite(time),0,BACTERIA_SCARE_DURATION),motion=reduced?0:1;
 const distance=scareDistance(t);
 // Feet stay planted: the run clip advances by distance travelled, exactly as fast as it moves.
 const travelled=START_DISTANCE-distance;
 const runTime=Math.max(0,travelled)/BACTERIA_RUN_SPEED;
 // The throw: from the run into the authored `notice` pose (arms flung wide, head thrust forward).
 const throwMix=smooth(t,.40,.60);
 const noticeTime=clamp(.22+(t-.40)*.9,.22,.86);
 // Shock: a spike on the slam that decays, and a lighter build during the run. Pure motion, so reduced-motion zeroes it.
 const slamSpike=t<LUNGE_END?0:Math.exp(-(t-LUNGE_END)*7);
 const build=smooth(t,0,LUNGE_END)*.35;
 const shock=motion*(build*(t<LUNGE_END?1:Math.exp(-(t-LUNGE_END)*7))+slamSpike);
 const tremor=motion*smooth(t,.45,.6)*(1-smooth(t,1.1,1.5))*.5;
 const wave=Math.sin(t*2*Math.PI*17);
 const bow=BOW_PEAK*smooth(t,.42,.95);
 const bones={};
 for(const [name,share] of Object.entries(BOW_SPLIT))bones[name]=[bow*share,0,0];
 bones.head[0]+=tremor*.05*wave;bones.head[1]+=tremor*.06*Math.sin(t*2*Math.PI*13+1);bones.neck[2]+=tremor*.035*Math.sin(t*2*Math.PI*11+2);
 // Camera: sits at standing eye height, rattles on the slam, then tips up early enough to keep its head in frame as it towers.
 const camera={
  x:Math.sin(t*79)*.016*shock,y:1.5+Math.sin(t*67)*.014*shock,
  pitch:.30*smooth(t,0,.45)+.06*smooth(t,.45,1.05),roll:Math.sin(t*41)*.03*shock,fov:55
 };
 // Light: a hard dip on impact, a slow unsteady buzz (under 3 flashes a second), then the light dies.
 // Reduced motion keeps only the slow fade at the end: no dip, no buzz.
 const dip=t<LUNGE_END?0:motion*.7*Math.exp(-Math.pow((t-LUNGE_END-.02)/.04,2));
 const buzz=motion*smooth(t,.55,.75)*Math.pow(Math.max(0,Math.sin(t*2*Math.PI*2)),3)*.22;
 const darkness=1-smooth(t,1.25,1.70);
 const light=clamp((1-dip-buzz)*darkness,0,1);
 return {
  time:t,distance,
  clip:{run:{time:runTime,weight:1-throwMix},notice:{time:noticeTime,weight:throwMix}},
  bones,camera,light,darkness,
  border:clamp((.83+.15*smooth(t,0,LUNGE_END))*darkness,0,1),
  impact:motion*clamp(Math.exp(-Math.pow((t-LUNGE_END)/.08,2))*.45,0,1),
  ended:t>=BACTERIA_SCARE_DURATION
 };
}
