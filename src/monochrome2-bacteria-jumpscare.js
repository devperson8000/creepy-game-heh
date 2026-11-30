import * as THREE from 'three';
import {reducedMotion} from './preferences.js';
import {BACTERIA_SCARE_DURATION,sampleBacteriaScare} from './monochrome2-bacteria-scare-timeline.js';

export {BACTERIA_SCARE_DURATION};
const POSED_BONES=['spine2','neck','head'];

/**
 * The Bacteria's jumpscare: "the lunge" (see monochrome2-bacteria-scare-timeline.js for the choreography).
 * It is its own little scene, like Monochrome's, so nothing in the maze can poke through the shot. It plays the
 * rig's own `run` then `notice` clips, scrubbed to exact times so the feet never slide, and adds a small
 * additive bow to the spine, neck and head on top. Same surface as `createJumpscare`:
 * start / update / resize / render / dispose, plus active / borderOpacity / impactOpacity. There is no audio here.
 *
 * `asset` is a loaded glTF ({scene, animations}); the caller owns loading (see `loadBacteriaJumpscare`).
 */
export function createBacteriaJumpscare({asset,reduced=reducedMotion}={}){
 if(!asset?.scene)throw new TypeError('The Bacteria jumpscare needs the loaded bacteria model.');
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x000000);
 const camera=new THREE.PerspectiveCamera(55,1,.025,60);
 // The flickering ceiling the Bacteria is silhouetted against: a warm wall with a hot fluorescent panel high up.
 const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(60,40),new THREE.ShaderMaterial({
  depthWrite:false,depthTest:false,uniforms:{uLight:{value:1},uTime:{value:0}},
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform float uLight;uniform float uTime;
   void main(){
    vec2 p=vUv-.5;float up=smoothstep(.25,.85,vUv.y);
    vec3 col=mix(vec3(.10,.085,.03),vec3(.60,.52,.20),up);
    float panel=smoothstep(.085,.06,abs(p.x-.0))*smoothstep(.04,.02,abs(p.y-.17));
    col+=vec3(.55,.5,.28)*panel;
    float grain=fract(sin(dot(floor(vUv*vec2(320.,240.)+uTime*3.),vec2(12.9898,78.233)))*43758.5453)-.5;
    col+=grain*.012;
    gl_FragColor=vec4(max(col*uLight,vec3(0.)),1.);
   }`
 }));
 backdrop.position.set(0,6,-9);backdrop.renderOrder=-10;scene.add(backdrop);
 // Light stays on the bacteria only as a warm rim from behind and a faint cold fill, so its silhouette keeps its folds.
 const hemi=new THREE.HemisphereLight(0xcdbb7a,0x161208,.55),rim=new THREE.PointLight(0xffd98a,26,12,2),fill=new THREE.DirectionalLight(0x8a93a8,.35);
 fill.position.set(0,1.5,3);scene.add(hemi,rim,fill);

 const model=asset.scene;scene.add(model);
 model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.castShadow=false;o.receiveShadow=false;}});
 const bones=Object.fromEntries(POSED_BONES.map(name=>[name,model.getObjectByName(name)]));
 const bind=Object.fromEntries(Object.entries(bones).filter(([,b])=>b).map(([n,b])=>[n,b.quaternion.clone()]));
 const mixer=new THREE.AnimationMixer(model),actions={};
 for(const name of ['run','notice']){
  const clip=asset.animations.find(c=>c.name===name);
  if(!clip)throw new Error(`The Bacteria model has no "${name}" clip.`);
  const a=mixer.clipAction(clip);a.setLoop(name==='run'?THREE.LoopRepeat:THREE.LoopOnce,Infinity);a.clampWhenFinished=true;a.play();a.setEffectiveWeight(0);actions[name]=a;
 }
 const add=new THREE.Quaternion(),euler=new THREE.Euler(0,0,0,'XYZ'),aim=new THREE.Vector3();
 let active=false,elapsed=0,borderOpacity=0,impactOpacity=0,disposed=false;

 function pose(){
  const s=sampleBacteriaScare(elapsed,{reduced:!!reduced()});
  // Reset the posed bones, scrub both clips to exact times, then add the bow on top (no accumulation).
  for(const [name,q] of Object.entries(bind))bones[name].quaternion.copy(q);
  for(const name of ['run','notice']){
   const a=actions[name],duration=a.getClip().duration,time=name==='run'?s.clip.run.time%duration:Math.min(s.clip.notice.time,duration);
   a.time=time;a.setEffectiveWeight(s.clip[name].weight);
  }
  mixer.update(0);
  for(const [name,angles] of Object.entries(s.bones)){const bone=bones[name];if(!bone)continue;add.setFromEuler(euler.set(angles[0],angles[1],angles[2],'XYZ'));bone.quaternion.multiply(add);}
  model.position.set(0,0,-s.distance);model.updateMatrixWorld(true);
  const c=s.camera;
  camera.fov=c.fov;camera.position.set(c.x,c.y,0);
  camera.up.set(0,1,0);aim.set(c.x,c.y+Math.tan(c.pitch)*10,-10);camera.lookAt(aim);camera.rotateZ(c.roll);camera.updateProjectionMatrix();
  backdrop.material.uniforms.uLight.value=s.light;backdrop.material.uniforms.uTime.value=elapsed;
  rim.position.set(0,3.4,-s.distance-1.7);rim.intensity=26*s.light;hemi.intensity=.55*s.light;fill.intensity=.35*s.light;fill.target.position.set(0,1.6,-s.distance);fill.target.updateMatrixWorld();
  borderOpacity=s.border;impactOpacity=s.impact;
  return s;
 }
 function start(){if(active||disposed)return false;active=true;elapsed=0;pose();return true;}
 function update(delta){
  if(!active)return;
  elapsed+=Math.max(0,Math.min(Number.isFinite(delta)?delta:0,.2));
  const s=pose();
  if(s.ended||elapsed>=BACTERIA_SCARE_DURATION){active=false;borderOpacity=0;impactOpacity=0;}
 }
 function resize(aspect){if(!Number.isFinite(aspect)||aspect<=0)return;camera.aspect=aspect;camera.updateProjectionMatrix();}
 function render(renderer){
  const size=renderer.getSize(new THREE.Vector2());
  if(camera.aspect!==size.x/size.y)resize(size.x/size.y);
  renderer.render(scene,camera);
 }
 function dispose(){
  if(disposed)return;disposed=true;active=false;mixer.stopAllAction();mixer.uncacheRoot(model);
  const geometry=new Set(),material=new Set();
  scene.traverse(o=>{if(o.isSkinnedMesh)o.skeleton?.dispose();if(o.geometry)geometry.add(o.geometry);const m=o.material;for(const x of Array.isArray(m)?m:m?[m]:[])material.add(x);});
  geometry.forEach(g=>g.dispose());material.forEach(m=>m.dispose());scene.clear();
 }
 return {
  scene,camera,start,update,resize,render,dispose,
  get active(){return active;},get elapsed(){return elapsed;},
  get borderOpacity(){return borderOpacity;},get impactOpacity(){return impactOpacity;},get duration(){return BACTERIA_SCARE_DURATION;}
 };
}

/** Loads bacteria.glb for the jumpscare (the browser cache shares the download with the in-maze actor). */
export async function loadBacteriaJumpscare(url,options={}){
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 return createBacteriaJumpscare({asset:await new GLTFLoader().loadAsync(url),...options});
}
