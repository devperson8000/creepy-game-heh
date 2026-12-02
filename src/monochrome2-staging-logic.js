/** Pure rules for the Monochrome 2 staging room (no DOM, no WebGL), so they can be unit-tested. */
export const STAGE=Object.freeze({halfX:5.2,minZ:-6.2,maxZ:6.2,wallZ:-6.5,doorHalf:2,pocketMinZ:-6.9,crossZ:-6.65,radius:.35});

/** Everyone in a lobby of two or more is ready (the host counts, as in the lobby's own Start rule). */
export const allReady=room=>{const m=room?.members??[];return m.length>=2&&m.every(p=>!!p.ready);};
/** Single Player is always open; a multiplayer room opens only once everyone is ready. */
export const wallOpen=({single=false,room=null}={})=>!!single||allReady(room);

export function createStageMotion({open=()=>false,colliders=[],beyond=(x,z)=>Math.abs(x)<STAGE.doorHalf-.3&&z>=-9.2}={}){
 let crossed=false,lastZ=Infinity;
 const hit=(x,z)=>colliders.some(c=>Math.abs(x-c.x)<c.halfX+STAGE.radius&&Math.abs(z-c.z)<c.halfZ+STAGE.radius);
 function canMove(x,z){
  if(crossed)return z<=STAGE.crossZ&&beyond(x,z); // one-way: no way back, and only where the far side is walkable
  if(z>=STAGE.minZ){return Math.abs(x)<=STAGE.halfX&&z<=STAGE.maxZ&&!hit(x,z);}
  if(Math.abs(x)>=STAGE.doorHalf-.3||z<STAGE.pocketMinZ)return false;
  return open()||z>=lastZ; // a closed wall only lets someone already in it step back out
 }
 return {canMove,get crossed(){return crossed;},
  /** Call with the position after each move; returns true on the frame the wall is crossed. */
  update(x,z){lastZ=z;if(!crossed&&z<=STAGE.crossZ&&Math.abs(x)<STAGE.doorHalf){crossed=true;return true;}return false;}};
}

/** A pose broadcast at or past the wall's far face means that player has crossed (the pose carries only x/z/yaw). */
export const hasCrossed=z=>Number.isFinite(z)&&z<=STAGE.crossZ;
/** The z to broadcast: a crosser always reports the far side, everyone else stays clear of it. */
export const broadcastZ=(z,crossed)=>crossed?STAGE.crossZ-.05:Math.max(z,STAGE.crossZ+.05);
/**
 * The host starts the game only when the team is still all ready and every active member (everyone currently in
 * the room) has crossed. `crossed` is a Set of member ids.
 */
export const everyoneCrossed=(room,crossed)=>allReady(room)&&room.members.every(m=>crossed.has(m.id));
