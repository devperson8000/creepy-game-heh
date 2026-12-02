import test from 'node:test';
import assert from 'node:assert/strict';
import {allReady,wallOpen,createStageMotion,STAGE} from '../src/monochrome2-staging-logic.js';

const room=ready=>({members:ready.map((r,i)=>({id:'p'+i,ready:r}))});
test('multiplayer cannot open the wall until two or more players are all ready',()=>{
 assert.equal(allReady(room([true])),false);
 assert.equal(allReady(room([true,false])),false);
 assert.equal(allReady(room([true,true,true])),true);
 assert.equal(wallOpen({room:room([true,false])}),false);
 assert.equal(wallOpen({room:room([true,true])}),true);
 assert.equal(wallOpen({single:true}),true);
});
test('a closed wall blocks, an open wall can be crossed, and there is no way back',()=>{
 let open=false;const m=createStageMotion({open:()=>open});
 assert.equal(m.canMove(0,STAGE.minZ-.05),false,'solid while closed');
 open=true;
 assert.equal(m.canMove(0,STAGE.minZ-.05),true);assert.equal(m.canMove(3,STAGE.minZ-.05),false,'only the wall panel is passable');
 assert.equal(m.update(0,-6.4),false);assert.equal(m.update(0,-6.7),true);assert.equal(m.crossed,true);
 assert.equal(m.canMove(0,-6.3),false,'cannot return');assert.equal(m.canMove(0,0),false);assert.equal(m.canMove(0,-8),true);
 open=false;assert.equal(m.canMove(0,-8),true,'still beyond the wall');
});
test('someone caught in a wall that closes can step back out but not further in',()=>{
 let open=true;const m=createStageMotion({open:()=>open});m.update(0,-6.4);open=false;
 assert.equal(m.canMove(0,-6.5),false);assert.equal(m.canMove(0,-6.3),true);
});
test('props block movement in the room',()=>{
 const m=createStageMotion({colliders:[{x:0,z:0,halfX:.5,halfZ:.5}]});
 assert.equal(m.canMove(0,0),false);assert.equal(m.canMove(2,0),true);
});

import {hasCrossed,broadcastZ,everyoneCrossed} from '../src/monochrome2-staging-logic.js';
test('a crossing is visible in the broadcast z, and only crossers report the far side',()=>{
 assert.equal(hasCrossed(broadcastZ(-9,true)),true);
 assert.equal(hasCrossed(broadcastZ(-6.7,false)),false,'a player still in the wall does not count');
 assert.equal(hasCrossed(broadcastZ(2,false)),false);
 assert.ok(Math.abs(broadcastZ(-9,true))<=6.75,'inside the lobby relay bounds');
});
test('the game starts only when everyone present is ready and has crossed',()=>{
 const r=room([true,true,true]);
 assert.equal(everyoneCrossed(r,new Set(['p0'])),false);
 assert.equal(everyoneCrossed(r,new Set(['p0','p1'])),false);
 assert.equal(everyoneCrossed(r,new Set(['p0','p1','p2'])),true);
 assert.equal(everyoneCrossed(room([true,true,false]),new Set(['p0','p1','p2'])),false,'still needs all ready');
 assert.equal(everyoneCrossed(room([true,true]),new Set(['p0','p1','gone'])),true,'a player who left no longer counts');
});
