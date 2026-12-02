import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {reducedMotion} from './preferences.js';

/**
 * The Bacteria's jumpscare: the real bacteria.glb (not Monochrome's metal face) lunges into the camera while its
 * own "notice" clip plays, under dim red light, then the screen drops back to black. Same shape as
 * `createJumpscare` in jumpscare.js (start/update/resize/render/active/borderOpacity/impactOpacity) so the Monochrome 2
 * layer can use either. The model is loaded ahead of time (`load()`); if it never arrives the layer falls back to a flash.
 */
export const BACTERIA_SCARE_DURATION=1.7;
export const BACTERIA_MODEL_URL='/models/backrooms/bacteria.glb';
const ease=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
export function createBacteriaJumpscare({url=BACTERIA_MODEL_URL}={}){
 const scene=new T.Scene();scene.background=new T.Color(0x060203);
 const camera=new T.PerspectiveCamera(56,1,.03,40);
 scene.add(new T.HemisphereLight(0x8a6a6a,0x120608,.9));
 const key=new T.PointLight(0xff3a2a,9,9,1.6);key.position.set(-.9,2.2,1.8);scene.add(key);
 const rim=new T.PointLight(0xbfd0ff,5,8,1.8);rim.position.set(1.1,2.6,-.6);scene.add(rim);
 const mist=new T.Mesh(new T.PlaneGeometry(30,30),new T.MeshBasicMaterial({color:0x1a0305,transparent:true,opacity:.0,depthWrite:false}));mist.position.z=-3;scene.add(mist);
 let model=null,mixer=null,notice=null,loading=null,failed=false,active=false,elapsed=0,borderOpacity=0,impactOpacity=0,head=null;
 const aim=new T.Vector3();
 function load(){
  if(model||failed)return Promise.resolve(!!model);
  loading??=new GLTFLoader().loadAsync(url).then(asset=>{
   model=asset.scene;model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;if(o.material)o.material.side=T.FrontSide;}if(o.isBone&&/^head$/i.test(o.name))head=o;});
   scene.add(model);mixer=new T.AnimationMixer(model);
   const clip=asset.animations.find(c=>c.name==='notice')??asset.animations.find(c=>c.name==='idle');
   if(clip){notice=mixer.clipAction(clip);notice.setLoop(T.LoopOnce,1);notice.clampWhenFinished=true;}
   return true;
  }).catch(error=>{failed=true;console.warn('Bacteria jumpscare model',error);return false;});
  return loading;
 }
 function pose(){
  if(!model)return;
  const motion=reducedMotion()?0:1,rush=ease(elapsed,0,.22),withdraw=ease(elapsed,1.2,BACTERIA_SCARE_DURATION),dark=1-withdraw;
  const shock=motion*Math.exp(-Math.max(0,elapsed-.18)*6)*rush;
  // The body leans into the lens: it lunges forward and its head drops toward the camera.
  model.position.set(0,0,.1+rush*.55);model.rotation.set(rush*.18,0,Math.sin(elapsed*26)*shock*.03);
  model.updateMatrixWorld(true);
  const target=head?head.getWorldPosition(aim):aim.set(0,2.2,.4);
  const dist=1.9-1.25*rush;
  camera.position.set(target.x+Math.sin(elapsed*71)*shock*.02,target.y+.05+Math.sin(elapsed*57)*shock*.02,target.z+dist);
  camera.lookAt(target.x,target.y-.02,target.z);
  key.intensity=9*(.6+.4*rush)*dark;rim.intensity=5*dark;mist.material.opacity=withdraw*.95;
  borderOpacity=T.MathUtils.clamp((.8+.15*rush)*dark,0,1);
  impactOpacity=motion*T.MathUtils.clamp(Math.exp(-Math.pow((elapsed-.2)/.08,2))*.6,0,1);
 }
 return {
  scene,camera,load,
  get ready(){return !!model;},get active(){return active;},get elapsed(){return elapsed;},get borderOpacity(){return borderOpacity;},get impactOpacity(){return impactOpacity;},
  start(){if(active||!model)return false;active=true;elapsed=0;notice?.reset().play();pose();return true;},
  update(delta){if(!active)return;const dt=Math.max(0,Math.min(delta,.2));elapsed+=dt;mixer?.update(dt);pose();if(elapsed>=BACTERIA_SCARE_DURATION){active=false;borderOpacity=0;impactOpacity=0;}},
  resize(aspect){if(!Number.isFinite(aspect)||aspect<=0)return;camera.aspect=aspect;camera.updateProjectionMatrix();},
  render(renderer){const d=renderer.getSize(new T.Vector2());if(camera.aspect!==d.x/d.y)this.resize(d.x/d.y);renderer.render(scene,camera);},
  dispose(){active=false;mixer?.stopAllAction();const g=new Set(),m=new Set();scene.traverse(o=>{if(o.geometry)g.add(o.geometry);if(o.material)for(const x of [].concat(o.material))m.add(x);});g.forEach(x=>x.dispose());m.forEach(x=>x.dispose());scene.clear();}
 };
}
