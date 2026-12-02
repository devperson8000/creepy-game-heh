import * as T from 'three';

/**
 * Whole-body poses for the hazmat suit (public/models/backrooms/hazmat.glb), done on the skeleton instead of by
 * tipping the finished model over like a plank:
 *
 *  - `lying`  downed on the floor: on the back (Monochrome) or curled on the side (Bacteria);
 *  - `crawl`  hands and knees, for the vent.
 *
 * Both run AFTER the AnimationMixer each frame. They first return every bone to its authored rest pose, then place the
 * pelvis and chest, and finally solve each arm and leg with two-bone IK so hands and feet land on the floor and joints
 * bend the right way. `weight` (0..1) blends from whatever the clip wrote to the finished pose, so falling and getting
 * up are continuous. Nothing here touches the GLB.
 *
 * Coordinates are the ACTOR frame (the actor group's own space): +X is the left-hand side, +Y up, +Z the way the suit
 * faces. The floor is y = 0. All numbers are metres for a 1.8 m suit.
 */
const norm=name=>name.replace(/^mixamorig/i,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);

/** Skin thickness used to keep each bone's surface off the floor, by bone. */
export const BODY_RADIUS=Object.freeze({head:.11,neck:.07,spine:.15,spine1:.16,spine2:.17,hips:.15,upleg:.1,leg:.08,foot:.06,toebase:.045,arm:.06,forearm:.055,hand:.05,shoulder:.07});

export function createHazmatBodyRig(root,model){
 const bones=new Map();model.traverse(o=>{if(o.isBone)bones.set(norm(o.name),o);});
 const need=['hips','spine','spine1','spine2','neck','head','leftarm','leftforearm','lefthand','rightarm','rightforearm','righthand','leftupleg','leftleg','leftfoot','lefttoebase','rightupleg','rightleg','rightfoot','righttoebase'];
 if(need.some(n=>!bones.has(n)))return null;
 const B=n=>bones.get(n);
 const all=[...bones.values()];
 // Rest pose captured once (the rig is created while the clone is still in its authored T-pose).
 const rest=new Map(all.map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]));
 model.updateWorldMatrix(true,true);
 // Each bone's authored orientation in the actor frame: a target frame is applied on top of it, so bone rolls survive.
 const rootInv=root.getWorldQuaternion(new T.Quaternion()).invert();
 const restWorld=new Map(all.map(b=>[b,b.getWorldQuaternion(new T.Quaternion()).premultiply(rootInv)]));
 const restDown=(a,b)=>B(b).getWorldPosition(V()).sub(B(a).getWorldPosition(V())).length();
 const len={thigh:restDown('leftupleg','leftleg'),shin:restDown('leftleg','leftfoot'),upperArm:restDown('leftarm','leftforearm'),foreArm:restDown('leftforearm','lefthand'),
  hipsToChest:restDown('hips','spine2'),chestToHead:restDown('spine2','head'),footLen:restDown('leftfoot','lefttoebase')};
 const A=V(),Bv=V(),C=V(),Q1=new T.Quaternion(),Q2=new T.Quaternion(),Q3=new T.Quaternion();
 const worldPos=(bone,out=V())=>bone.getWorldPosition(out);

 /** Rotate `bone` (no twist) so the line bone->child points at the actor-frame point `goal`. */
 function aim(bone,child,goal){
  bone.updateWorldMatrix(true,false);child.updateWorldMatrix(true,false);
  bone.getWorldPosition(A);child.getWorldPosition(Bv);Bv.sub(A).normalize();
  C.copy(goal);root.localToWorld(C).sub(A);if(C.lengthSq()<1e-12)return;C.normalize();
  Q1.setFromUnitVectors(Bv,C);bone.getWorldQuaternion(Q2);Q2.premultiply(Q1);
  bone.parent.getWorldQuaternion(Q3).invert();bone.quaternion.copy(Q3).multiply(Q2);bone.updateWorldMatrix(false,true);
 }
 /**
  * Two-bone IK in the actor frame: place the end of upper->mid->end on `target`, bending the joint toward `pole`
  * (a direction, not a point). Out-of-reach targets are reached as far as the limb allows.
  */
 function limb(upperName,midName,endName,target,pole,{a,b}){
  const upper=B(upperName),mid=B(midName),end=B(endName);
  const root0=root.worldToLocal(worldPos(upper,V()));
  const to=target.clone().sub(root0),dist=clamp(to.length(),Math.abs(a-b)+1e-3,a+b-1e-3),dir=to.clone().normalize();
  // Distance from the shoulder to the foot of the elbow's perpendicular, and its height off the line.
  const along=(a*a-b*b+dist*dist)/(2*dist),h=Math.sqrt(Math.max(0,a*a-along*along));
  const p=pole.clone().addScaledVector(dir,-pole.dot(dir));if(p.lengthSq()<1e-8)p.set(0,1,0).addScaledVector(dir,-dir.y);p.normalize();
  const joint=root0.clone().addScaledVector(dir,along).addScaledVector(p,h);
  aim(upper,mid,joint);
  aim(mid,end,root0.clone().addScaledVector(dir,dist));
 }
 /** Set a bone's orientation from an actor-frame orientation (a quaternion in the actor's space). */
 function orient(bone,q){
  root.getWorldQuaternion(Q3);Q2.copy(Q3).multiply(q).multiply(restWorld.get(bone));
  bone.parent.getWorldQuaternion(Q3).invert();bone.quaternion.copy(Q3).multiply(Q2);bone.updateWorldMatrix(false,true);
 }
 /** Actor-frame basis from the direction the head points (`up`) and the direction the chest/face points (`front`). */
 function frame(up,front){
  const y=up.clone().normalize(),z=front.clone().addScaledVector(y,-front.dot(y)).normalize(),x=new T.Vector3().crossVectors(y,z).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
 }
 function resetToRest(){for(const [b,r] of rest){b.quaternion.copy(r.q);b.position.copy(r.p);}model.updateWorldMatrix(true,true);}

 /** Pelvis + spine chain: `hips` is the pelvis centre (actor frame), `torsoUp` the direction the spine points. */
 function spineChain(hips,torsoUp,torsoFront,{curl=0,headUp=null,headFront=null,twist=0}={}){
  // Pelvis: aligned with the torso, shifted so the hips bone lands on `hips`.
  const q=frame(torsoUp,torsoFront);
  const hb=B('hips');
  orient(hb,q);
  // Bone positions are relative to the model's own space, which may be scaled and offset; set the hips by world delta.
  const cur=root.worldToLocal(worldPos(hb,V()));
  const delta=hips.clone().sub(cur);hb.parent.updateWorldMatrix(true,false);
  const world=worldPos(hb,V());root.localToWorld(cur.copy(hips));
  hb.position.copy(hb.parent.worldToLocal(cur));hb.updateWorldMatrix(false,true);
  void world;void delta;
  // Spine bones bend a little forward (curl>0) along the torso's own sideways axis so it is not a ruler.
  const side=V(1,0,0).applyQuaternion(q);
  for(const [name,share] of [['spine',.3],['spine1',.35],['spine2',.35]]){
   const bone=B(name);bone.updateWorldMatrix(true,false);
   const rot=new T.Quaternion().setFromAxisAngle(side,curl*share);
   const wq=bone.getWorldQuaternion(new T.Quaternion());root.getWorldQuaternion(Q3);
   const local=Q3.clone().invert().multiply(wq).multiply(restWorld.get(bone).clone().invert());local.premultiply(rot);
   orient(bone,local);
  }
  if(twist){const bone=B('spine1');const wq=bone.getWorldQuaternion(new T.Quaternion());root.getWorldQuaternion(Q3);const local=Q3.clone().invert().multiply(wq).multiply(restWorld.get(bone).clone().invert());local.premultiply(new T.Quaternion().setFromAxisAngle(torsoUp.clone().normalize(),twist));orient(bone,local);}
  if(headUp){orient(B('neck'),frame(headUp.clone().lerp(torsoUp,.45),headFront??torsoFront));orient(B('head'),frame(headUp,headFront??torsoFront));}
 }
 const armDims={a:len.upperArm,b:len.foreArm},legDims={a:len.thigh,b:len.shin};
 const skinned=[];model.traverse(o=>{if(o.isSkinnedMesh)skinned.push(o);});
 const lowestSkin=(step=9)=>{
  model.updateWorldMatrix(true,true);let low=Infinity;const v=V();
  for(const mesh of skinned){mesh.skeleton.update();const n=mesh.geometry.attributes.position.count;for(let i=0;i<n;i+=step){mesh.getVertexPosition(i,v);v.applyMatrix4(mesh.matrixWorld);root.worldToLocal(v);if(v.y<low)low=v.y;}}
  return low;
 };
 const lowestPoint=()=>{
  model.updateWorldMatrix(true,true);let low=Infinity;const p=V();
  for(const [name,bone] of bones){const r=BODY_RADIUS[name.replace(/^(left|right)/,'')];if(r===undefined)continue;root.worldToLocal(bone.getWorldPosition(p));low=Math.min(low,p.y-r);}
  return low;
 };

 /** Blend the current bones toward `from` (a snapshot of what the clip wrote) by (1 - weight). */
 const snapshot=()=>new Map(all.map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]));
 function blend(from,weight){
  if(weight>=1)return;
  for(const [b,s] of from){b.quaternion.copy(s.q).slerp(b.quaternion.clone(),weight);b.position.copy(s.p).lerp(b.position.clone(),weight);}
  model.updateWorldMatrix(true,true);
 }

 /**
  * Lying pose. `kind`: 'back' (flat on the back, head toward -Z behind the player, arms thrown wide) or
  * 'side' (curled on the left side, facing +Z-ish, knees drawn up, hands tucked). Returns the lift that keeps the body on the floor.
  */
 function lying(kind,weight){
  const from=snapshot();resetToRest();
  const L=len;let lift=0;
  if(kind==='side'){
   // On the LEFT side (left = +X, so the front of the suit turns toward +X), head toward -Z, curled forward around the knees.
   const h=.17,hipZ=-.05;
   spineChain(V(0,h,hipZ),V(0,.14,-1),V(1,.12,.1),{curl:.55,headUp:V(.15,.1,-1),headFront:V(1,-.35,.15),twist:0});
   const chest=root.worldToLocal(worldPos(B('spine2'),V()));
   // Underneath (left) arm reaches forward along the floor beside the head, top (right) arm rests on the body ahead of the knees.
   limb('leftarm','leftforearm','lefthand',V(chest.x+.3,.1,chest.z-.2),V(.7,.9,.1),armDims);
   limb('rightarm','rightforearm','righthand',V(chest.x+.36,.3,chest.z+.2),V(0,1,-.2),armDims);
   // Thighs drawn up toward the chest, shins folded back under them.
   limb('leftupleg','leftleg','leftfoot',V(.22,.09,hipZ+.12),V(1,0,-.9),legDims);
   limb('rightupleg','rightleg','rightfoot',V(.3,.24,hipZ+.02),V(1,.5,-.9),legDims);
  }else{
   // Flat on the back: pelvis on the floor, torso and head toward -Z, face to the ceiling, legs slightly apart toward +Z.
   const h=.15,hipZ=-.42;
   spineChain(V(0,h,hipZ),V(0,.04,-1),V(0,1,.0),{curl:.06,headUp:V(.12,.18,-1),headFront:V(0,1,.2),twist:0});
   const chest=root.worldToLocal(worldPos(B('spine2'),V()));
   // Arms thrown wide and slightly up, palms up, elbows bent a little.
   limb('leftarm','leftforearm','lefthand',V(chest.x+.78,.1,chest.z-.14),V(0,1,.1),armDims);
   limb('rightarm','rightforearm','righthand',V(chest.x-.5,.1,chest.z-.5),V(0,1,0),armDims);
   // One leg straight, the other knee drawn up and falling out.
   limb('leftupleg','leftleg','leftfoot',V(.26,.07,hipZ+.82),V(0,1,0),legDims);
   limb('rightupleg','rightleg','rightfoot',V(-.16,.1,hipZ+.62),V(-.7,1,0),legDims);
  }
  blend(from,weight);
  lift=Math.max(0,.004-lowestSkin());
  return lift;
 }

 /**
  * Hands-and-knees crawl pose for a camera at the head (all actor-frame metres). `head` is the head centre, `forward`
  * the heading, `floor` the floor height under the body, `hands` {left,right} the floor points the palms plant on
  * (raised while a hand swings forward), `kneeLift` {left,right} how far each knee is off the floor (0..1, the knee
  * that is stepping). Built from the head backwards so a first-person camera sits exactly where the head is.
  */
 function crawl({head,forward,floor=0,hands,kneeLift={left:0,right:0},weight=1}){
  const from=snapshot();resetToRest();
  const f=forward.clone().setY(0).normalize(),back=f.clone().multiplyScalar(-1),side=new T.Vector3().crossVectors(V(0,1,0),f).normalize();// side = the suit's left
  // Head up and looking ahead; shoulders drop behind and below it; hips a torso-length back, about level with the chest.
  const chest=head.clone().addScaledVector(back,.14);chest.y=Math.max(floor+.34,head.y-.3);
  const hips=chest.clone().addScaledVector(back,L_TORSO);hips.y=Math.max(floor+.36,chest.y+.03);
  const spineUp=chest.clone().sub(hips).normalize();
  spineChain(hips.clone(),spineUp,V(0,-1,0).addScaledVector(f,.25),{curl:-.18,headUp:f.clone().multiplyScalar(.55).add(V(0,.85,0)),headFront:f.clone().add(V(0,-.2,0))});
  limb('leftarm','leftforearm','lefthand',hands.left,side.clone().multiplyScalar(.9).addScaledVector(back,.6).add(V(0,.5,0)),armDims);
  limb('rightarm','rightforearm','righthand',hands.right,side.clone().multiplyScalar(-.9).addScaledVector(back,.6).add(V(0,.5,0)),armDims);
  // Knees just behind the hands' line under the hips; shins run back along the floor, toes dragging.
  for(const [name,sign,lift] of [['left',1,kneeLift.left],['right',-1,kneeLift.right]]){
   const foot=hips.clone().addScaledVector(side,.1*sign).addScaledVector(back,.5);foot.y=floor+.075+lift*.1;
   foot.addScaledVector(f,lift*.12);
   limb(name+'upleg',name+'leg',name+'foot',foot,V(0,-.8,0).addScaledVector(f,.7),legDims);
  }
  blend(from,weight);
 }
 const L_TORSO=len.hipsToChest*.92+.1;
 return {bones,len,lying,crawl,lowestPoint,resetToRest,snapshot,blend};
}
export {smooth};
