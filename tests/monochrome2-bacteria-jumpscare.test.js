import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createBacteriaJumpscare,BACTERIA_SCARE_DURATION} from '../src/monochrome2-bacteria-jumpscare.js';

// A tiny stand-in for bacteria.glb: the three posed bones plus the two clips the scare plays.
function fakeAsset(){
 const scene=new THREE.Group(),spine2=new THREE.Bone(),neck=new THREE.Bone(),head=new THREE.Bone();
 spine2.name='spine2';neck.name='neck';head.name='head';spine2.add(neck);neck.add(head);scene.add(spine2);
 const track=name=>new THREE.QuaternionKeyframeTrack(`${name}.quaternion`,[0,.5],[0,0,0,1,0,0,0,1]);
 const clip=(name,duration)=>new THREE.AnimationClip(name,duration,[track('spine2'),track('neck'),track('head')]);
 return {scene,animations:[clip('run',.447),clip('notice',1.4)],bones:{spine2,neck,head}};
}

test('the Bacteria jumpscare plays once, runs for its full length, then hands the screen back',()=>{
 const asset=fakeAsset(),scare=createBacteriaJumpscare({asset,reduced:()=>false});
 assert.equal(scare.active,false);assert.equal(scare.start(),true);assert.equal(scare.start(),false,'cannot restart while playing');
 assert.equal(scare.active,true);
 for(let t=0;t<BACTERIA_SCARE_DURATION-.1;t+=1/60)scare.update(1/60);
 assert.equal(scare.active,true);assert.ok(scare.borderOpacity>=0&&scare.borderOpacity<=1);
 scare.update(.5);scare.update(.5);
 assert.equal(scare.active,false);assert.equal(scare.borderOpacity,0);assert.equal(scare.impactOpacity,0);
 scare.dispose();scare.dispose();
});
test('the Bacteria rushes at the lens and the head folds over it: it ends in front of the camera, bent forward',()=>{
 const asset=fakeAsset(),scare=createBacteriaJumpscare({asset,reduced:()=>false});scare.start();
 scare.update(.1);const early=asset.scene.position.z;
 for(let i=0;i<60;i++)scare.update(1/60);
 assert.ok(asset.scene.position.z>early,'it moved toward the camera (z toward 0)');
 assert.ok(asset.scene.position.z<-.5,'and stopped clear of the lens');
 const q=asset.bones.head.quaternion;assert.ok(Math.abs(q.x)>.2,'the head is bowed');
 assert.ok(Math.abs(scare.camera.position.z)<1e-9&&Math.abs(scare.camera.position.y-1.5)<.1,'camera stays at eye height');
 scare.dispose();
});
test('the bow never accumulates: the same moment always poses the head identically',()=>{
 const asset=fakeAsset(),scare=createBacteriaJumpscare({asset,reduced:()=>false});scare.start();
 for(let i=0;i<54;i++)scare.update(1/60);
 const a=asset.bones.head.quaternion.clone();scare.update(0);scare.update(0);
 assert.ok(a.angleTo(asset.bones.head.quaternion)<1e-9);scare.dispose();
});
test('a model without the right clips is refused, so the layer falls back to the red flash',()=>{
 const asset=fakeAsset();asset.animations=asset.animations.filter(c=>c.name!=='notice');
 assert.throws(()=>createBacteriaJumpscare({asset}),/notice/);assert.throws(()=>createBacteriaJumpscare({}),TypeError);
});
