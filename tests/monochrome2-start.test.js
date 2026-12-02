import test from 'node:test';
import assert from 'node:assert/strict';
import {roomToWorld,worldToRoom,M2_START,m2StartForSlot,M2_STAGE_ORIGIN} from '../src/monochrome2-start.js';
import {createLevelZero,canWalkLevelZero} from '../src/backrooms-layout.js';
import {STAGE} from '../src/monochrome2-staging-logic.js';

const map=createLevelZero();
test('room and world coordinates convert both ways',()=>{
 for(const [x,z] of [[0,0],[3,-4],[-5,6.5]]){const w=roomToWorld(x,z),r=worldToRoom(w.x,w.z);assert.ok(Math.abs(r.x-x)<1e-9&&Math.abs(r.z-z)<1e-9);}
});
test('the room sits outside the map, and its north face is the map\'s west boundary wall',()=>{
 const north=roomToWorld(0,STAGE.wallZ);assert.ok(Math.abs(north.x-(-30.11))<.001,'north face meets the boundary wall slab');
 for(const [x,z] of [[-5.5,-6.5],[5.5,-6.5],[-5.5,6.5],[5.5,6.5]]){const w=roomToWorld(x,z);assert.ok(w.x<map.bounds.minX,'room is west of the map');}
 const facing=roomToWorld(0,-10);assert.ok(facing.x>roomToWorld(0,0).x,'walking toward the wall heads east, into the map');
});
test('the path from the wall into the map is walkable and the run starts in open floor',()=>{
 for(const wx of [-29.2,-28.8,-28.3,-27.6,M2_START.x])assert.ok(canWalkLevelZero(map,wx,M2_START.z),`walkable at x=${wx}`);
 for(let slot=0;slot<4;slot++){const p=m2StartForSlot(slot);assert.ok(canWalkLevelZero(map,p.x,p.z),`slot ${slot} spawn is open floor`);assert.equal(p.yaw,M2_START.yaw);}
 const door=[-1.2,0,1.2].map(x=>roomToWorld(x,-8).z);for(const z of door)assert.ok(canWalkLevelZero(map,-28.3,z),'the whole doorway width opens onto floor');
 assert.ok(M2_STAGE_ORIGIN.z>8&&M2_STAGE_ORIGIN.z<20);
});
