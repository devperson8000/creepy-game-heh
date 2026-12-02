/**
 * Where the Monochrome 2 staging room sits relative to the real Level 0 map. The room is outside the map's west
 * boundary wall (world x = -30), and that wall is the noclip wall. Room-local (x,z) maps to world (-z+X, x+Z).
 */
export const M2_STAGE_ORIGIN=Object.freeze({x:-36.61,z:14});
export const M2_STAGE_YAW=-Math.PI/2;
export const roomToWorld=(x,z)=>({x:-z+M2_STAGE_ORIGIN.x,z:x+M2_STAGE_ORIGIN.z});
export const worldToRoom=(x,z)=>({x:z-M2_STAGE_ORIGIN.z,z:M2_STAGE_ORIGIN.x-x});
/** The hall just behind the noclip wall, facing east: where every Monochrome 2 run begins. */
export const M2_START=Object.freeze({x:-27.2,z:14,yaw:-Math.PI/2});
/** Where a run begins for one team slot (slots fan out along the wall so nobody spawns inside anyone else). */
export const m2StartForSlot=slot=>({x:M2_START.x+Math.floor(slot/2)*.9,z:M2_START.z+((slot%2)-.5)*.9,yaw:M2_START.yaw});
