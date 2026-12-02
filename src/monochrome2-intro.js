import {userHasInteracted} from './monochrome2-audio-unlock.js';
import * as THREE from 'three';
import { createSeamlessLoopBuffer } from './seamless-audio-loop.js';
import {loadPlayerAvatarAsset,createPlayerAvatar} from './player-avatar.js';
import {createBackroomsWorld} from './backrooms-world.js';
import {createCreature,applyRunning} from './creature.js';
import {MONOCHROME2_SHELVES} from './monochrome2-collision.js';
import {MONOCHROME2_DIALOGUE,MONOCHROME2_DURATION,MONOCHROME2_SUPPLY_RUN_CUT,sampleMonochrome2,sampleMonochrome2Actors,monochrome2CrackVisibility,monochrome2FootPlantOffset,monochrome2NoclipCueGain,monochrome2ShopDoorOpen,monochrome2BackroomsBackgroundFlash,MONOCHROME2_STAIR_OPENING,monochrome2DialogueDuration} from './monochrome2-intro-timeline.js';
import './monochrome2-intro.css';

/**
 * Options (all off by default, so the preview film and the secret-room TV film are unchanged):
 *  supplyRun  the launch version: no replay button, and the film announces when it ends (onFinish)
 *  hold       load everything and wait: nothing is visible or running until begin() (used during the last minute)
 *  autoplay   start by itself once loaded, when the browser lets sound play; otherwise show the Play card
 */
function createMonochrome2Runtime({embedded=false,renderer:providedRenderer=null,supplyRun=false,hold=false,autoplay=false}={}){
const root=document.querySelector('#scene');
if(!root)throw new Error('MONOCHROME 2 intro requires #scene');
if(!embedded){document.title='MONOCHROME 2 — In the Backrooms';document.body.classList.add('monochrome2-intro');root.setAttribute('aria-label','MONOCHROME 2: Into the Backrooms cinematic');}
const ui=document.createElement('div');
ui.className='m2-ui';
ui.innerHTML=
 '<div class="m2-topline"><strong>MONOCHROME ARCHIVE</strong><span>FIELD RECORDING / 002</span></div>'+
 '<div class="m2-subtitle" aria-live="polite"><b></b><span></span></div>'+
 '<div class="m2-progress"><i></i></div>'+
 '<div class="m2-start"><div class="m2-start-card"><div class="m2-kicker">AFTER THE ESCAPE</div><h1>JUST ONE<br>QUICK SUPPLY RUN.</h1><p>Three survivors. A little food. A wall that should not be there.</p><button class="m2-play" type="button" disabled>LOADING SURVIVORS…</button></div></div>'+
 '<button class="m2-sound" type="button" aria-pressed="false">SOUND ON</button>'+
 '<div class="m2-fade" aria-hidden="true"></div>'+
 '<div class="m2-title hidden"><div class="m2-title-inner"><h2>MONOCHROME 2<span>IN THE BACKROOMS</span></h2><div class="m2-rule"></div><button class="m2-replay" type="button">REPLAY INTRO</button></div></div>';
if(!embedded)document.body.append(ui);else ui.style.display='none';
const startButton=ui.querySelector('.m2-play');
const replayButton=ui.querySelector('.m2-replay');
if(supplyRun&&!embedded){replayButton.hidden=true;replayButton.style.display='none';}
if(hold&&!embedded)ui.style.visibility='hidden';
const finishListeners=new Set();let finishFired=false,modelsReady=false,removeSoundWatch=null;
const soundButton=ui.querySelector('.m2-sound');
const startPanel=ui.querySelector('.m2-start');
const titlePanel=ui.querySelector('.m2-title');
const fadeLayer=ui.querySelector('.m2-fade');
const subtitle=ui.querySelector('.m2-subtitle');
const subtitleSpeaker=subtitle.querySelector('b');
const subtitleText=subtitle.querySelector('span');
const progressBar=ui.querySelector('.m2-progress i');
const prefersReducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;

const renderer=providedRenderer??new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
if(!embedded){
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.8));renderer.setSize(window.innerWidth,window.innerHeight);
 renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
}
const embeddedTarget=embedded?new THREE.WebGLRenderTarget(1024,732,{depthBuffer:true,stencilBuffer:false}):null;
if(embeddedTarget)embeddedTarget.texture.colorSpace=THREE.SRGBColorSpace;
if(!embedded)root.append(renderer.domElement);

const scene=new THREE.Scene();
const introBackground=new THREE.Color(0x202a2a),introFogColor=new THREE.Color(0x65716d);
scene.background=introBackground.clone();
scene.fog=new THREE.FogExp2(introFogColor,.0125);
const camera=new THREE.PerspectiveCamera(48,embedded?16/9:window.innerWidth/window.innerHeight,.08,160);
scene.add(camera);
const overlayResources=[];
let subtitlePlane=null,subtitleCanvas=null,subtitleContext=null,titlePlane=null,titleCanvas=null,titleContext=null,fadePlane=null,fadeMaterial=null;
if(embedded){
 const viewHeight=2*Math.tan(THREE.MathUtils.degToRad(48/2))*5.2,viewWidth=viewHeight*16/9;
 const overlayGeometry=new THREE.PlaneGeometry(viewWidth,viewHeight);
 const fadeGeometry=overlayGeometry.clone();
 fadeMaterial=new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0,depthTest:false,depthWrite:false,toneMapped:false});
 fadePlane=new THREE.Mesh(fadeGeometry,fadeMaterial);fadePlane.position.set(0,0,-5.18);fadePlane.renderOrder=90;camera.add(fadePlane);
 overlayResources.push(overlayGeometry,fadeGeometry,fadeMaterial);
 titleCanvas=document.createElement('canvas');titleCanvas.width=1024;titleCanvas.height=576;titleContext=titleCanvas.getContext('2d');
 const titleTexture=new THREE.CanvasTexture(titleCanvas);titleTexture.colorSpace=THREE.SRGBColorSpace;
 const titleMaterial=new THREE.MeshBasicMaterial({map:titleTexture,transparent:true,opacity:0,depthTest:false,depthWrite:false,toneMapped:false});
 titlePlane=new THREE.Mesh(new THREE.PlaneGeometry(viewWidth,viewHeight),titleMaterial);titlePlane.position.set(0,0,-5.14);titlePlane.renderOrder=91;titlePlane.visible=false;camera.add(titlePlane);
 overlayResources.push(titleTexture,titleMaterial,titlePlane.geometry);
 subtitleCanvas=document.createElement('canvas');subtitleCanvas.width=1024;subtitleCanvas.height=144;subtitleContext=subtitleCanvas.getContext('2d');
 const subtitleTexture=new THREE.CanvasTexture(subtitleCanvas);subtitleTexture.colorSpace=THREE.SRGBColorSpace;
 const subtitleMaterial=new THREE.MeshBasicMaterial({map:subtitleTexture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
 subtitlePlane=new THREE.Mesh(new THREE.PlaneGeometry(viewWidth*.82,.72),subtitleMaterial);subtitlePlane.position.set(0,-1.58,-4.82);subtitlePlane.renderOrder=89;subtitlePlane.visible=false;camera.add(subtitlePlane);
 overlayResources.push(subtitleTexture,subtitleMaterial,subtitlePlane.geometry);
}
const geometries=new Set(),materials=new Set(),textures=new Set(),actors=[];
let disposed=false,started=false,startAt=0,lastFrame=0,lastCaption='',muted=false,audio=null;
let previousPoseTime=null,previousActorPositions=[null,null,null],walkAnimationTimes=[0,0,0],leadTravelDistance=0,nextFootstepDistance=.72;
const leadHeadPoint=new THREE.Vector3();
let voiceChoices=new Map(),activeSpeechCue=null,narrationEpoch=0;
const dialogueSchedule=new Map();let dialogueScheduleCursor=0;
const shotSounds=new Set();

function mat(options){const value=new THREE.MeshStandardMaterial({roughness:.88,...options});materials.add(value);return value;}
function basicMat(options){const value=new THREE.MeshBasicMaterial(options);materials.add(value);return value;}
function box(w,h,d,x,y,z,material,rotation=null){
 const geometry=new THREE.BoxGeometry(w,h,d);geometries.add(geometry);
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);
 if(rotation)mesh.rotation.set(rotation[0]||0,rotation[1]||0,rotation[2]||0);
 mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh);return mesh;
}
function ground(w,d,x,y,z,material){
 const geometry=new THREE.PlaneGeometry(w,d);geometry.rotateX(-Math.PI/2);geometries.add(geometry);
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.receiveShadow=true;scene.add(mesh);return mesh;
}
function canvasTex(width,height,draw){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const context=canvas.getContext('2d');draw(context,width,height);
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;textures.add(texture);return texture;
}
function textPanel(text,x,y,z,w,h,options={}){
 const texture=canvasTex(1024,256,(c,W,H)=>{
  c.fillStyle=options.background??'#121b1b';c.fillRect(0,0,W,H);
  c.strokeStyle=options.border??'#829086';c.lineWidth=7;c.strokeRect(12,12,W-24,H-24);
  c.fillStyle=options.color??'#e2e9db';c.textAlign='center';c.textBaseline='middle';
  c.font='700 92px Arial, sans-serif';c.fillText(text,W/2,H/2,940);
 });
 const material=basicMat({map:texture,toneMapped:false});
 const geometry=new THREE.PlaneGeometry(w,h);geometries.add(geometry);
 const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.renderOrder=2;scene.add(mesh);return mesh;
}
function addStreetBuilding(x,z,w,h,d,color,windowColor){
 const wall=mat({color,roughness:1}),glassMat=mat({color:windowColor,emissive:windowColor,emissiveIntensity:.22,metalness:.18,roughness:.32});
 box(w,h,d,x,h/2-.03,z,wall);
 for(let floorIndex=0;floorIndex<2;floorIndex++)for(let col=0;col<Math.max(2,Math.floor(w/2.3));col++){
  const xx=x-w/2+1.0+col*2.15,yy=1.2+floorIndex*2.35;
  if(xx<x+w/2-.35)box(.82,1.25,.07,xx,yy,z+d/2+.08,glassMat);
 }
 box(w+.2,.12,d+.2,x,h+.01,z,mat({color:0x303b37}));
}
function addTree(x,z,size=1){
 const trunk=mat({color:0x40372e}),leaf=mat({color:0x465d4a,roughness:1});
 box(.22*size,1.7*size,.22*size,x,.82*size,z,trunk);
 for(const [yy,scale] of [[1.8,1.0],[2.45,.8],[3.0,.55]]){
  const geometry=new THREE.IcosahedronGeometry(size*scale,1);geometries.add(geometry);
  const crown=new THREE.Mesh(geometry,leaf);crown.position.set(x,yy*size,z);crown.castShadow=true;scene.add(crown);
 }
}
function addLamp(x,z){
 const pole=mat({color:0x38413d,metalness:.6,roughness:.5}),lamp=mat({color:0xcdd6c2,emissive:0xc3d1b7,emissiveIntensity:1.4});
 box(.08,4.3,.08,x,2.1,z,pole);box(.7,.09,.18,x+.26,4.2,z,pole);box(.48,.08,.15,x+.45,4.14,z,lamp);
 const light=new THREE.PointLight(0xc2d6c1,8,11,2);light.position.set(x+.45,4.0,z);scene.add(light);
}
function makeCrate(x,y,z,color){const material=mat({color,roughness:.96});box(.42,.58,.42,x,y,z,material);box(.43,.07,.44,x,y+.3,z,mat({color:0xddd0a4}));}
function addProduct(x,surfaceY,z,index){
 const colors=[0xc86e4e,0x7599a8,0xc1aa64,0x81946d,0x9a7c9e,0xd5d0b9],color=colors[index%colors.length];
 if(index%3===0){const bottle=mat({color,roughness:.38,metalness:.05});const body=box(.16,.42,.16,x,surfaceY+.21,z,bottle);body.rotation.z=(index%2?.08:-.08);box(.075,.1,.075,x,surfaceY+.47,z,mat({color:0x363d39}));}
 else box(.28,.35,.22,x,surfaceY+.175,z,mat({color,roughness:.86}));
}
// The survivors are already outside, walking together toward the supply store.
const asphalt=mat({color:0x292f30,roughness:1}),curb=mat({color:0x777b72,roughness:1}),grass=mat({color:0x42533f,roughness:1}),roadLine=mat({color:0xb2b5a6,roughness:1});
// Adjacent road bands meet edge-to-edge; no coplanar overlapping surfaces.
ground(10.8,52,0,-.01,-4,asphalt);
ground(.72,52,-5.76,-.01,-4,curb);ground(.72,52,5.76,-.01,-4,curb);
ground(4.5,52,-8.37,-.01,-4,grass);ground(4.5,52,8.37,-.01,-4,grass);
for(let z=19;z>-28;z-=6)box(.11,.012,2.2,0,-.004,z,roadLine);
for(const z of [12,3,-6,-15,-24]){addLamp(-5.9,z);addTree(-8.7,z-1,1.05);addTree(8.6,z-3,.9);}
addStreetBuilding(-12,-1,5.5,7,7.8,0x4e5a55,0x80958b);
addStreetBuilding(12,-9,6,8,8.5,0x59635c,0x8a9889);
addStreetBuilding(-12,-20,5.8,6.5,7.5,0x4c5752,0x83948b);
for(let z=14;z>-25;z-=4)makeCrate(-6.5,.28,z,0x72664d);

// The shop front opens into a small, believable convenience store.
const shopWall=mat({color:0x77786a,roughness:.95}),shopFloor=mat({color:0x77796e,roughness:.95});
const shelfMat=mat({color:0x51483b,roughness:.95}),shelfEdge=mat({color:0xaaa28c,roughness:.7});
const glass=mat({color:0x8da7a4,metalness:.18,roughness:.22,transparent:true,opacity:.35});
const darkGlass=mat({color:0x172321,roughness:.3,metalness:.22});
// The shop floor is built around a real stairwell void. A single continuous
// floor sheet used to cover the steps and hide the survivor below the surface.
const stairOpening=MONOCHROME2_STAIR_OPENING;
const openingWidth=stairOpening.right-stairOpening.left;
const openingFrontDepth=-20-stairOpening.front;
const openingCenterX=(stairOpening.left+stairOpening.right)/2;
ground(stairOpening.left+4.5,16,-4.5+(stairOpening.left+4.5)/2,-.005,-28,shopFloor);
ground(4.5-stairOpening.right,16,stairOpening.right+(4.5-stairOpening.right)/2,-.005,-28,shopFloor);
ground(openingWidth,openingFrontDepth,openingCenterX,-.005,(-20+stairOpening.front)/2,shopFloor);
box(.22,4.9,16,-4.45,2.4,-28,shopWall);box(.22,4.9,16,4.45,2.4,-28,shopWall);
// Continue the stairwell through the rear shop wall instead of letting the
// character or steps pass through a solid wall at the bottom of the floor.
box(stairOpening.left+4.5,4.9,.25,-4.5+(stairOpening.left+4.5)/2,2.4,-36,shopWall);
box(4.5-stairOpening.right,4.9,.25,stairOpening.right+(4.5-stairOpening.right)/2,2.4,-36,shopWall);
box(openingWidth,1.05,.25,openingCenterX,4.375,-36,shopWall);
box(9,.25,16,0,4.9,-28,mat({color:0x474b42}));

// Complete shopfront: solid piers, display glazing, and a proper double-door
// entrance. The hinged doors swing into the store as the three survivors arrive.
const shopFrontFrame=mat({color:0x3d4943,metalness:.48,roughness:.62});
box(1.25,4.8,.24,-3.875,2.4,-20.05,shopWall);
box(1.25,4.8,.24,3.875,2.4,-20.05,shopWall);
box(9,.34,.24,0,.17,-20.05,shopWall);
box(9,.78,.24,0,4.39,-20.05,shopWall);
for(const x of [-2.475,2.475]){
 box(1.55,3.1,.09,x,1.94,-20.06,glass);
 for(const edge of [-.775,.775])box(.055,3.16,.11,x+edge,1.94,-20.035,shopFrontFrame);
 box(1.58,.055,.11,x,.38,-20.035,shopFrontFrame);
 box(1.58,.055,.11,x,3.5,-20.035,shopFrontFrame);
}
const shopDoors=[];
for(const door of [{hingeX:-1.7,side:1},{hingeX:1.7,side:-1}]){
 const pivot=new THREE.Group();
 pivot.position.set(door.hingeX,.34,-20.065);
 scene.add(pivot);
 const leafWidth=1.7,leafHeight=2.76,leafDepth=.075;
 const leaf=new THREE.Mesh(new THREE.BoxGeometry(leafWidth,leafHeight,leafDepth),glass);
 geometries.add(leaf.geometry);leaf.position.set(door.side*leafWidth/2,leafHeight/2,0);
 leaf.castShadow=false;leaf.receiveShadow=true;pivot.add(leaf);
 const bar=(w,h,d,x,y,z)=>{
  const geometry=new THREE.BoxGeometry(w,h,d);geometries.add(geometry);
  const mesh=new THREE.Mesh(geometry,shopFrontFrame);mesh.position.set(x,y,z);
  mesh.castShadow=false;mesh.receiveShadow=true;pivot.add(mesh);
 };
 bar(.055,leafHeight,.085,0,leafHeight/2,.045);
 bar(.055,leafHeight,.085,door.side*leafWidth,leafHeight/2,.045);
 bar(leafWidth,.055,.085,door.side*leafWidth/2,.03,.045);
 bar(leafWidth,.055,.085,door.side*leafWidth/2,leafHeight-.03,.045);
 bar(.045,.55,.09,door.side*(leafWidth-.13),1.42,.075);
 shopDoors.push({pivot,direction:door.side});
}
box(.07,3.12,.14,-1.7,1.9,-20.05,shopFrontFrame);
box(.07,3.12,.14,1.7,1.9,-20.05,shopFrontFrame);
textPanel('NORTHWAY  /  SUPPLY',0,4.12,-19.78,5.9,.72,{background:'#1f2a27',color:'#d7dfce',border:'#788c7c'});
const shopLights=[];
for(const x of [-2.8,0,2.8]){
 box(1.9,.06,.32,x,4.67,-26.3,mat({color:0xbfc7b5,emissive:0xaabda7,emissiveIntensity:1.4}));
 const light=new THREE.PointLight(0xd8e0c9,18,8,2);light.position.set(x,4.2,-27);scene.add(light);shopLights.push(light);
}
function makeShelf(x,z){
 box(1.45,2.35,.24,x,1.18,z,shelfMat);
 for(const y of [.38,1.12,1.86])box(1.55,.08,.72,x,y,z+.22,shelfEdge);
 for(let row=0;row<3;row++)for(let i=0;i<5;i++)addProduct(x-.57+i*.285,.42+row*.74,z+.22,(i+row*5+(x>0?2:0))%12);
}
for(const shelf of MONOCHROME2_SHELVES)makeShelf(shelf.x,shelf.z);
for(const z of [-25.1,-30.1]){box(.12,3.2,.9,-4.15,1.6,z,darkGlass);for(let y=.45;y<3;y+=.75)box(.13,.035,.85,-4.05,y,z,glass);}
box(2.1,1.02,.85,-1.3,.52,-33.5,shelfMat);box(2.1,.07,.88,-1.3,1.05,-33.5,shelfEdge);
for(let i=0;i<7;i++)addProduct(-2.1+i*.26,1.085,-33.5,i);
textPanel('STAFF  /  STORAGE',2.45,3.7,-35.78,2.1,.42,{background:'#252b25',color:'#c4cabb'});
// Twelve proper stair treads replace the hard-to-read shallow ramp. The survivor's
// feet follow the same eased step heights in the cinematic timeline.
const stairFloor=mat({color:0x4e514c,roughness:1}),stairRiser=mat({color:0x333a36,roughness:1});
const stairNosing=mat({color:0x737a6e,emissive:0x171e19,emissiveIntensity:.28,roughness:.9});
const stairCount=12,stairStart=-29,stairEnd=-39.92,stairRun=(stairStart-stairEnd)/stairCount,stairRise=2.62/stairCount;
for(let i=0;i<stairCount;i++){
 const topY=-i*stairRise,edgeZ=stairStart-(i+1)*stairRun,centerZ=stairStart-(i+.5)*stairRun;
 box(2.35,.14,stairRun+.018,2.42,topY-.07,centerZ,stairFloor);
 box(2.35,stairRise,.075,2.42,topY-stairRise/2,edgeZ-.038,stairRiser);
 box(2.35,.022,.055,2.42,topY+.006,edgeZ-.065,stairNosing);
}
const rampAngle=-Math.PI/2-Math.atan(2.62/10.92),rampSide=mat({color:0x343c39,roughness:1});
box(.16,3.65,11.1,1.15,-1.3,-34.46,rampSide,[rampAngle,0,0]);
box(.16,3.65,11.1,3.69,-1.3,-34.46,rampSide,[rampAngle,0,0]);
const rampEnd=mat({color:0x535b55,roughness:1,transparent:true,opacity:1,depthWrite:false});
const rampEndWall=box(2.55,3.9,.3,2.42,-.66,-40.18,rampEnd);
rampEndWall.castShadow=false;rampEndWall.receiveShadow=false;
const crackMaterial=basicMat({color:0xffd99a,transparent:true,opacity:1,toneMapped:false,depthWrite:false});
const crack=box(.0022,3.9,.006,2.39,-.66,-39.99,crackMaterial);
crack.castShadow=false;crack.receiveShadow=false;
const crackGlow=new THREE.PointLight(0xffd7a1,0,.9,2);crackGlow.position.set(2.4,-.66,-39.65);scene.add(crackGlow);
const wallLight=new THREE.PointLight(0x9aa89b,1.1,5,2);wallLight.position.set(2.4,-.1,-37);scene.add(wallLight);
const rampFill=new THREE.PointLight(0xdde6df,0,9,2);scene.add(rampFill);

// Bring the real Level Zero world into the cinematic. Its authored walls,
// ceiling grid, wallpaper, lighting and layout are the same ones used in-game.
const levelZero=createBackroomsWorld();
const backroomsGroup=new THREE.Group();backroomsGroup.name='real-level-zero-map';
backroomsGroup.position.set(9.55,-2.62,-58.3);backroomsGroup.visible=false;
for(const child of [...levelZero.scene.children])backroomsGroup.add(child);
scene.add(backroomsGroup);

// Use the game's own Monochrome model as a distant, silent silhouette.
// No creature sound is attached to this cameo.
const monochrome=createCreature(),monochromeMaterial=basicMat({color:0x010101});
monochrome.root.name='distant-monochrome-silhouette';
monochrome.root.scale.setScalar(.52);monochrome.root.rotation.y=Math.PI/2;monochrome.root.visible=false;
monochrome.root.traverse(object=>{
 if(!object.isMesh)return;
 geometries.add(object.geometry);
 const prior=Array.isArray(object.material)?object.material:[object.material];
 prior.forEach(surface=>{if(surface)materials.add(surface);});
 object.material=monochromeMaterial;object.castShadow=false;object.receiveShadow=false;
});
materials.add(monochromeMaterial);
backroomsGroup.add(monochrome.root);

// World lighting, atmospheric dust, and the two very different colour temperatures.
scene.add(new THREE.HemisphereLight(0xb9c7bd,0x1c2722,.92));
const moon=new THREE.DirectionalLight(0xb8c6c2,1.15);moon.position.set(-8,14,11);moon.castShadow=true;
moon.shadow.mapSize.set(1024,1024);moon.shadow.camera.left=-25;moon.shadow.camera.right=25;moon.shadow.camera.top=25;moon.shadow.camera.bottom=-25;scene.add(moon);
const streetGlow=new THREE.PointLight(0x8fae9d,2.8,24,2);streetGlow.position.set(-1,5,2);scene.add(streetGlow);

// Render a clean first-person still from the actual Level Zero geometry once.
// It is used as a short full-frame background cut, not as a lighting dimmer.
const backroomsBackgroundScene=new THREE.Scene();
backroomsBackgroundScene.background=levelZero.scene.background.clone();
backroomsBackgroundScene.fog=new THREE.FogExp2(levelZero.scene.fog.color,.008);
const backroomsSpawn=levelZero.map.spawn;
levelZero.update(0,{x:backroomsSpawn.x,y:0,z:backroomsSpawn.z},prefersReducedMotion,1,true);
const backroomsBackgroundMap=backroomsGroup.clone(true);
backroomsBackgroundMap.visible=true;
backroomsBackgroundMap.position.set(0,0,0);
backroomsBackgroundScene.add(backroomsBackgroundMap);
const backroomsBackgroundAmbient=new THREE.HemisphereLight(0xb9c7bd,0x1c2722,.92);
backroomsBackgroundScene.add(backroomsBackgroundAmbient);
const backroomsBackgroundMoon=new THREE.DirectionalLight(0xb8c6c2,.85);
backroomsBackgroundMoon.position.set(-8,14,11);
backroomsBackgroundScene.add(backroomsBackgroundMoon);
const backroomsBackgroundCamera=new THREE.PerspectiveCamera(58,16/9,.08,160);
const backroomsViewYaw=backroomsSpawn.yaw??0;
backroomsBackgroundCamera.position.set(backroomsSpawn.x,1.62,backroomsSpawn.z);
backroomsBackgroundCamera.lookAt(
 backroomsSpawn.x-Math.sin(backroomsViewYaw)*11,
 1.55,
 backroomsSpawn.z-Math.cos(backroomsViewYaw)*11
);
const backroomsBackgroundTarget=new THREE.WebGLRenderTarget(1280,720,{depthBuffer:true,stencilBuffer:false});
backroomsBackgroundTarget.texture.colorSpace=THREE.SRGBColorSpace;
const backroomsFlashMaterial=new THREE.MeshBasicMaterial({
 map:backroomsBackgroundTarget.texture,toneMapped:false,depthTest:false,depthWrite:false
});
const backroomsFlashPlane=new THREE.Mesh(new THREE.PlaneGeometry(1,1),backroomsFlashMaterial);
backroomsFlashPlane.position.set(0,0,-5.02);
backroomsFlashPlane.renderOrder=88;
backroomsFlashPlane.frustumCulled=false;
backroomsFlashPlane.visible=false;
camera.add(backroomsFlashPlane);
overlayResources.push(backroomsFlashPlane.geometry,backroomsFlashMaterial);
function captureBackroomsBackground(){
 const previousTarget=renderer.getRenderTarget();
 const previousViewport=renderer.getViewport(new THREE.Vector4());
 const previousScissor=renderer.getScissor(new THREE.Vector4());
 const previousScissorTest=renderer.getScissorTest();
 const previousAutoClear=renderer.autoClear;
 try{
  renderer.setRenderTarget(backroomsBackgroundTarget);
  renderer.setViewport(0,0,1280,720);
  renderer.setScissorTest(false);
  renderer.autoClear=true;
  renderer.clear(true,true,true);
  renderer.render(backroomsBackgroundScene,backroomsBackgroundCamera);
 }finally{
  renderer.setRenderTarget(previousTarget);
  renderer.setViewport(previousViewport);
  renderer.setScissor(previousScissor);
  renderer.setScissorTest(previousScissorTest);
  renderer.autoClear=previousAutoClear;
 }
}
captureBackroomsBackground();
function createSoundscape(){
 const C=window.AudioContext||window.webkitAudioContext;
 if(!C)return {start(){},setMuted(){},footstep(){},fx(){},startLoop(){},setLoopGain(){},stopLoop(){},state(){return 'unavailable';},dispose(){}};
 const context=new C(),master=context.createGain();master.gain.value=.22;master.connect(context.destination);
 const loopBus=context.createGain();loopBus.gain.value=0;loopBus.connect(master);
 const active=new Set();let loopBuffer=null,loopSource=null,loopRequested=false,loopTargetGain=0,disposed=false;
 function oscillator(freq,type='sine',gain=.01,duration=1,endFreq=null,delay=0){
  const osc=context.createOscillator(),level=context.createGain(),startAt=context.currentTime+delay;osc.type=type;
  osc.frequency.setValueAtTime(freq,startAt);
  if(endFreq)osc.frequency.exponentialRampToValueAtTime(Math.max(1,endFreq),startAt+duration);
  level.gain.setValueAtTime(.0001,startAt);level.gain.linearRampToValueAtTime(gain,startAt+.025);
  level.gain.exponentialRampToValueAtTime(.0001,startAt+duration);osc.connect(level);level.connect(master);
  active.add(osc);osc.onended=()=>{active.delete(osc);osc.disconnect();level.disconnect();};
  osc.start(startAt);osc.stop(startAt+duration+.03);
 }
 function beginLoop(){
  if(disposed||!loopRequested||!loopBuffer||loopSource||context.state==='closed')return;
  const source=context.createBufferSource();source.buffer=loopBuffer;source.loop=true;source.loopStart=0;source.loopEnd=loopBuffer.duration;
  source.connect(loopBus);source.start(context.currentTime+.025);loopSource=source;
  loopBus.gain.cancelScheduledValues(context.currentTime);loopBus.gain.setTargetAtTime(loopTargetGain,context.currentTime,.12);
  source.onended=()=>{if(loopSource===source)loopSource=null;};
 }
 async function loadLoop(){
  try{
   const response=await fetch('/audio/monochrome2/noclip-build-12s.mp3');
   if(!response.ok)throw new Error('Could not load the Monochrome 2 sound loop.');
   const decoded=await context.decodeAudioData(await response.arrayBuffer());
   if(disposed)return;loopBuffer=createSeamlessLoopBuffer(context,decoded);beginLoop();
  }catch(error){console.warn('Monochrome 2 seamless loop unavailable:',error);}
 }
 void loadLoop();
 function start(){if(context.state==='suspended')void context.resume().then(beginLoop);beginLoop();}
 function startLoop(){loopRequested=true;start();}
 function setLoopGain(value){
  loopTargetGain=THREE.MathUtils.clamp(Number(value)||0,0,.8);
  if(loopRequested)beginLoop();
  if(loopSource&&context.state!=='closed')loopBus.gain.setTargetAtTime(loopTargetGain,context.currentTime,.055);
 }
 function stopLoop(){
  loopRequested=false;if(context.state==='closed')return;
  loopBus.gain.cancelScheduledValues(context.currentTime);loopBus.gain.setTargetAtTime(0,context.currentTime,.075);
  const source=loopSource;loopSource=null;if(source){try{source.stop(context.currentTime+.24);}catch{}}
 }
 function footstep(){if(context.state!=='running')return;oscillator(76,'triangle',.045,.12,28);oscillator(118,'sine',.018,.08,50);}
 function fx(kind){
  if(context.state!=='running')return;
  if(kind==='store'){oscillator(740,'sine',.028,.34,520);oscillator(990,'sine',.02,.32,720,.11);}
  if(kind==='liminal'){oscillator(52,'sine',.075,2.1,24);oscillator(410,'triangle',.025,.7,92);}
  if(kind==='transition'){oscillator(130,'sine',.055,1.5,34);oscillator(680,'sine',.018,.8,180);}
 }
 function setMuted(value){master.gain.setTargetAtTime(value?0:.22,context.currentTime,.045);}
 function dispose(){
  if(disposed)return;disposed=true;loopRequested=false;
  if(loopSource){try{loopSource.stop();}catch{}loopSource=null;}
  for(const node of active){try{node.stop();}catch{}}
  void context.close().catch(()=>{});
 }
 return {start,setMuted,footstep,fx,startLoop,setLoopGain,stopLoop,state:()=>context.state,suspend:()=>{try{void context.suspend();}catch{}},dispose};
}

function lerp(a,b,t){return a+(b-a)*THREE.MathUtils.clamp(t,0,1);}
function ease(t){const v=THREE.MathUtils.clamp(t,0,1);return v*v*(3-2*v);}
function cameraFor(time,lead,headPoint){
 const look=new THREE.Vector3(),position=new THREE.Vector3();
 let fov=48;
 if(time<34){
  position.set(lead.x+1.4,lead.y+2.45,lead.z+5.6);
  look.set(lead.x,lead.y+1.05,lead.z-2.3);
  if(time<18){position.x=lead.x+2.4;position.y=2.8;}
 }else if(time<43.4){
  // Rear tracking down the stairs, with both stair edges inside the frame.
  // A higher, downward-looking follow shot keeps the stair treads in view
  // and makes the descent readable instead of framing only the landing wall.
  position.set(lead.x-.72,lead.y+3.4,lead.z+4.9);
  look.set(lead.x,lead.y-.35,lead.z-2.8);fov=49;
 }else if(time<49.05){
  // The camera stays just beyond the wall's right edge, framing the head and hand.
  position.copy(headPoint).add(new THREE.Vector3(3.35,.16,.55));
  look.copy(headPoint).add(new THREE.Vector3(0,-.03,-.12));fov=37;
 }else if(time<50.35){
  // Follow the same head point through the opening as the character falls.
  position.copy(headPoint).add(new THREE.Vector3(2.75,.16,.82));
  look.copy(headPoint).add(new THREE.Vector3(0,-.1,-.2));fov=40;
 }else if(time<53){
  const p=ease((time-50.35)/2.65);
  position.copy(headPoint).add(new THREE.Vector3(lerp(2.75,4.45,p),.14,lerp(.82,4.4,p)));
  look.copy(headPoint).add(new THREE.Vector3(0,-.18,-.3));fov=lerp(40,58,p);
 }else{
  // Ease from the low recovery view into a medium close-up, leaving enough
  // depth behind him to read the distant silent silhouette.
  const p=ease((time-59)/1.2);
  position.lerpVectors(
   headPoint.clone().add(new THREE.Vector3(4.45,.14,4.4)),
   headPoint.clone().add(new THREE.Vector3(2.2,.12,2.75)),p
  );
  look.copy(headPoint).add(new THREE.Vector3(0,-.06,-.12));fov=lerp(58,51,p);
 }
 if(time>=50.35)position.y=Math.min(position.y,backroomsGroup.position.y+2.68);
 camera.fov=fov;camera.updateProjectionMatrix();
 camera.position.copy(position);camera.lookAt(look);
}
function showSubtitle(cue){
 if(activeSpeechCue?.id===cue.id&&subtitle.classList.contains('visible'))return;
 activeSpeechCue=cue;subtitleSpeaker.textContent=cue.speaker;subtitleText.textContent=cue.text;subtitle.classList.add('visible');
 if(embedded&&subtitleContext&&subtitlePlane){
  const c=subtitleContext,w=subtitleCanvas.width,h=subtitleCanvas.height;c.clearRect(0,0,w,h);
  c.fillStyle='rgba(0,0,0,.88)';c.fillRect(0,8,w,h-16);
  c.strokeStyle='rgba(155,191,165,.46)';c.lineWidth=1;c.strokeRect(9,17,w-18,h-34);
  c.textAlign='center';c.textBaseline='alphabetic';c.fillStyle='#a9c8b1';c.font='bold 19px monospace';c.fillText(cue.speaker,w/2,43);
  c.fillStyle='#f2f4ee';c.font='25px Arial, sans-serif';
  const words=cue.text.split(/\s+/),lines=[];let line='';
  for(const word of words){
   const candidate=line?line+' '+word:word;
   if(line&&c.measureText(candidate).width>920){lines.push(line);line=word;}else line=candidate;
  }
  if(line)lines.push(line);
  const visibleLines=lines.slice(0,2),startY=83-(visibleLines.length-1)*15;
  visibleLines.forEach((value,index)=>c.fillText(value,w/2,startY+index*31,920));
  subtitlePlane.material.map.needsUpdate=true;subtitlePlane.visible=true;
 }
}
function clearSubtitle(cue){
 if(activeSpeechCue?.id!==cue.id)return;
 activeSpeechCue=null;subtitle.classList.remove('visible');
 if(embedded&&subtitlePlane)subtitlePlane.visible=false;
}
function refreshVoices(){
 const all=window.speechSynthesis?.getVoices?.()??[];
 const english=all.filter(voice=>/^en[-_]/i.test(voice.lang));
 if(!english.length)return;
 const profiles=[
  ['lead',[/daniel|oliver|arthur|fred|aaron|tom|george|david|james|google.*male|microsoft.*mark/i]],
  ['friend1',[/karen|moira|samantha|tessa|fiona|victoria|serena|ava|zoe|susan|google.*female|microsoft.*zira/i]],
  ['friend2',[/eddy|lee|rishi|matthew|liam|ryan|google.*male|microsoft.*guy/i]]
 ];
 const used=new Set(),next=new Map();
 const score=(voice,patterns)=>{
  const name=voice.name.toLowerCase(),lang=voice.lang.toLowerCase();
  let value=/en[-_]au/.test(lang)?34:/en[-_]gb/.test(lang)?27:/en[-_]us/.test(lang)?22:10;
  if(/natural|neural|premium|enhanced|studio|online/i.test(name))value+=42;
  if(voice.localService)value+=5; // local voices start at once and report their events; network voices start late or silently fail
  if(/compact|robot|novelty|whisper/i.test(name))value-=24;
  if(patterns.some(pattern=>pattern.test(name)))value+=31;
  if(used.has(voice.name))value-=50;
  return value;
 };
 for(const [speaker,patterns] of profiles){
  const voice=english.slice().sort((a,b)=>score(b,patterns)-score(a,patterns))[0];
  if(voice){used.add(voice.name);next.set(speaker,voice);}
 }
 voiceChoices=next;
}
window.speechSynthesis?.getVoices?.();
if('speechSynthesis'in window){window.speechSynthesis.addEventListener?.('voiceschanged',refreshVoices);refreshVoices();}
const liveUtterances=new Set(),blockedLines=[]; // Chrome drops the events (and sometimes the speech) of an utterance nothing references
let speechPrimed=false;
function retryBlockedSpeech(){
 // A line the browser refused before the first click is spoken, late but whole, if its moment has not passed.
 const last=blockedLines.pop();blockedLines.length=0;
 if(!last||muted)return;
 const {cue,windowState}=last,filmTime=(performance.now()-startAt)/1000;
 if(windowState.ended||windowState.started||filmTime>windowState.end+1.5)return;
 windowState.failed=false;windowState.retried=true;say(cue,windowState);
}
function unlockSpeech(){
 const synth=window.speechSynthesis;
 if(!synth||!('SpeechSynthesisUtterance'in window))return false;
 try{
  synth.resume?.();
  if(!speechPrimed){
   // Prime speech from an actual key/pointer gesture in the TV room. Zero
   // volume keeps the unlock utterance silent while enabling later dialogue.
   const primer=new SpeechSynthesisUtterance(' ');
   primer.lang='en-AU';primer.volume=0;primer.rate=10;
   synth.speak(primer);
   speechPrimed=true;
  }
  retryBlockedSpeech();
  return true;
 }catch(error){
  console.warn('MONOCHROME 2 voice playback could not be unlocked:',error);
  return false;
 }
}
function say(cue,windowState){
 const synth=window.speechSynthesis;
 if(muted||!synth||!('SpeechSynthesisUtterance'in window)){
  windowState.failed=true;
  return;
 }
 // Epoch changes only when the whole film is reset or muted. It must not
 // invalidate or cancel an earlier line when the next character is queued.
 const epoch=narrationEpoch;
 const utterance=new SpeechSynthesisUtterance(cue.text),voice=voiceChoices.get(cue.voice);
 if(voice)utterance.voice=voice;
 utterance.lang=voice?.lang??'en-AU';
 utterance.rate=THREE.MathUtils.clamp(cue.rate??.97,.92,1.06);
 utterance.pitch=THREE.MathUtils.clamp(cue.pitch??1,.96,1.04);
 utterance.volume=1;
 liveUtterances.add(utterance);
 utterance.onstart=()=>{
  if(epoch!==narrationEpoch)return;
  windowState.started=true;
  // The browser starts queued utterances in order. Show each caption on the
  // real utterance start, even when a delayed queue outlives its estimate.
  showSubtitle(cue);
 };
 utterance.onend=()=>{
  liveUtterances.delete(utterance);
  if(epoch!==narrationEpoch)return;
  windowState.ended=true;
  clearSubtitle(cue);
 };
 utterance.onerror=event=>{
  liveUtterances.delete(utterance);
  if(epoch!==narrationEpoch)return;
  if(event?.error==='not-allowed')blockedLines.push({cue,windowState});
  windowState.failed=true;
  windowState.started=false;
  console.warn('MONOCHROME 2 dialogue speech failed; retaining its full caption:',event?.error??'speech error');
 };
 try{
  // Queue the next sentence; do not cancel the sentence already being spoken.
  synth.resume?.();
  synth.speak(utterance);
  // If the browser silently dropped the line (nothing queued, nothing speaking, never started), say it once more.
  setTimeout(()=>{
   if(epoch!==narrationEpoch||muted||windowState.started||windowState.ended||windowState.retried)return;
   if(synth.speaking||synth.pending)return;
   windowState.retried=true;liveUtterances.delete(utterance);windowState.failed=false;say(cue,windowState);
  },2500);
 }catch(error){
  windowState.failed=true;
  console.warn('MONOCHROME 2 dialogue could not be queued:',error);
 }
}
function updateNarration(time){
 for(const cue of MONOCHROME2_DIALOGUE){
  const key='voice:'+cue.id;
  if(time>=cue.at&&!shotSounds.has(key)){
   shotSounds.add(key);
   const start=Math.max(cue.at,dialogueScheduleCursor);
   const end=start+monochrome2DialogueDuration(cue);
   const windowState={cue,start,end,started:false,ended:false,failed:false};
   dialogueSchedule.set(cue.id,windowState);
   dialogueScheduleCursor=end;
   say(cue,windowState);
  }
 }
 // Speech events take priority; this time-based fallback supports embedded
 // browsers that suppress SpeechSynthesis start/end notifications.
 const current=activeSpeechCue?dialogueSchedule.get(activeSpeechCue.id):null;
 if(current?.started&&!current.ended&&!current.failed)return;
 const fallback=[...dialogueSchedule.values()].find(state=>
  time>=state.start&&time<state.end&&!state.started&&!state.ended
 );
 if(fallback){
  showSubtitle(fallback.cue);
 }else if(activeSpeechCue&&current&&!current.ended&&time>=current.end){
  clearSubtitle(activeSpeechCue);
 }
}
function showTitle(){titlePanel.classList.remove('hidden');titlePanel.classList.add('visible');}
function reset(){
 finishFired=false;narrationEpoch++;if(window.speechSynthesis)window.speechSynthesis.cancel();liveUtterances.clear();blockedLines.length=0;
 dialogueSchedule.clear();dialogueScheduleCursor=0;activeSpeechCue=null;
 shotSounds.clear();lastCaption='';subtitle.classList.remove('visible');if(embedded&&subtitlePlane)subtitlePlane.visible=false;
 titlePanel.classList.remove('visible');titlePanel.classList.add('hidden');startPanel.classList.add('hidden');
 previousPoseTime=null;previousActorPositions=[null,null,null];walkAnimationTimes=[0,0,0];leadTravelDistance=0;nextFootstepDistance=.72;
 backroomsGroup.visible=false;monochrome.root.visible=false;backroomsFlashPlane.visible=false;rampEndWall.visible=true;rampEnd.opacity=1;fadeLayer.style.opacity='0';
 audio?.stopLoop();noclipCueStarted=false;noclipCueStopped=false;
 scene.background.copy(introBackground);scene.fog.color.copy(introFogColor);scene.fog.density=.0125;
 started=true;startAt=performance.now();audio?.start();audio?.setMuted(muted);
}
function update(t){
 const state=sampleMonochrome2(t),poses=sampleMonochrome2Actors(t);
 if(t>=46.55&&!noclipCueStarted){
  noclipCueStarted=true;audio?.startLoop();
 }
 const cueDuck=activeSpeechCue&&(activeSpeechCue.id?.startsWith('descending')||['sound','light','wall'].includes(activeSpeechCue.id))?.48:1;
 audio?.setLoopGain(monochrome2NoclipCueGain(t,cueDuck));
 if(state.fade>=.999&&!noclipCueStopped){audio?.stopLoop();noclipCueStopped=true;}
 const frameDelta=previousPoseTime===null?0:Math.max(0,t-previousPoseTime);
 actors.forEach((actor,index)=>{
  const p=poses[index],position=new THREE.Vector3(p.x,p.y,p.z),previous=previousActorPositions[index];
  const travel=previous?position.distanceTo(previous):0;
  if(p.clip==='Walk'&&frameDelta>0&&travel>0){
   // Drive the baked foot cycle and footsteps from actual ground distance.
   walkAnimationTimes[index]+=travel/(index===0&&t>=34&&t<43.4?1.35:2.5);
   if(index===0&&t<53.5){
    leadTravelDistance+=travel;
    while(leadTravelDistance>=nextFootstepDistance){audio?.footstep();nextFootstepDistance+=.72;}
   }
  }
  const options={
   clip:p.clip,time:p.clip==='Walk'?walkAnimationTimes[index]:t*.42,
   position:[p.x,p.y,p.z],yaw:p.yaw,action:p.action??'none',progress:p.progress??0,
   headTurn:p.headTurn??0,headTilt:p.headTilt??0,torsoLean:p.torsoLean??0,crouch:p.crouch??0
  };
  if(p.handTarget){options.handTarget=p.handTarget;options.progress=p.handProgress??0;}
  actor.sampleCinematic(options);
  if(index===0&&t>=34&&t<43.4){
   actor.root.position.y+=monochrome2FootPlantOffset(actor.getFootWorldPositions());
   actor.root.updateMatrixWorld(true);
  }
  previousActorPositions[index]=position;
 });
 previousPoseTime=t;
 actors[0].getHeadWorldPosition(leadHeadPoint);
 cameraFor(t,{...poses[0],y:actors[0].root.position.y},leadHeadPoint);
 backroomsFlashPlane.visible=!prefersReducedMotion&&monochrome2BackroomsBackgroundFlash(t);
 if(backroomsFlashPlane.visible){
  const flashDistance=5.02;
  const flashHeight=2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*flashDistance;
  backroomsFlashPlane.scale.set(camera.aspect*flashHeight*1.02,flashHeight*1.02,1);
 }
 shopLights.forEach(light=>{light.intensity=t>22?17:4;});
 const doorOpen=monochrome2ShopDoorOpen(t);
 shopDoors.forEach(({pivot,direction})=>{pivot.rotation.y=direction*doorOpen*(Math.PI/2);});
 const crackDistance=Math.hypot(poses[0].x-2.39,poses[0].z+39.99);
 const crackVisibility=monochrome2CrackVisibility(state.crack,crackDistance);
 crackMaterial.opacity=crackVisibility;crackGlow.intensity=crackVisibility*.14;crack.visible=crackVisibility>.015;
 wallLight.intensity=t>44.2?1.55:.95;
 rampFill.position.set(poses[0].x+2.8,poses[0].y+2.1,poses[0].z+2.0);
 rampFill.intensity=t>=34&&t<54?3.8:0;
 rampEnd.opacity=1-state.fallThrough;rampEndWall.visible=state.fallThrough<.995;
 backroomsGroup.visible=state.backrooms>.001;
 monochrome.root.visible=Boolean(state.monochromeActive)&&state.backrooms>.8;
 if(monochrome.root.visible){
  const run=state.monochromeRun;
  monochrome.root.position.set(lerp(-7.2,6.2,run),0,-2);
  monochrome.root.rotation.y=Math.PI/2;
  applyRunning(monochrome,(t-63.6)*1.7,1);
 }
 if(state.backrooms>0){
  const localPlayer={x:poses[0].x-backroomsGroup.position.x,y:0,z:poses[0].z-backroomsGroup.position.z};
  levelZero.update(t,localPlayer,prefersReducedMotion,1,true);
  scene.background.lerpColors(introBackground,levelZero.scene.background,state.backrooms);
  scene.fog.color.lerpColors(introFogColor,levelZero.scene.fog.color,state.backrooms);
  scene.fog.density=lerp(.0125,levelZero.scene.fog.density,state.backrooms);
  streetGlow.intensity=lerp(2.8,.12,state.backrooms);
 }
 if(t>=29&&!shotSounds.has('store')){shotSounds.add('store');audio?.fx('store');}
 if(t>=44&&!shotSounds.has('liminal')){shotSounds.add('liminal');audio?.fx('liminal');}
 if(t>=48.4&&!shotSounds.has('transition')){shotSounds.add('transition');audio?.fx('transition');}
 updateNarration(t);
 progressBar.style.width=(100*t/MONOCHROME2_DURATION)+'%';
 fadeLayer.style.opacity=state.fade.toFixed(3);
 if(embedded){
  fadeMaterial.opacity=state.fade;
  const alpha=state.titleMain;
  if(alpha>0){
   titleContext.fillStyle='#020605';titleContext.fillRect(0,0,1024,576);
   titleContext.textAlign='center';titleContext.fillStyle='#e2e8df';titleContext.font='bold 76px Arial';titleContext.fillText('MONOCHROME 2',512,275);
   titleContext.fillStyle='#9cb39f';titleContext.font='28px monospace';titleContext.fillText('IN THE BACKROOMS',512,340);
   titleContext.fillStyle='rgba(141,173,149,.7)';titleContext.fillRect(320,380,384,2);
   titlePlane.material.map.needsUpdate=true;titlePlane.material.opacity=alpha;titlePlane.visible=true;
  }else titlePlane.visible=false;
 }
 if(t>=68.5)showTitle();
 if(!embedded&&t>=(supplyRun?MONOCHROME2_SUPPLY_RUN_CUT:MONOCHROME2_DURATION)&&!finishFired){finishFired=true;for(const listener of [...finishListeners]){try{listener();}catch(error){console.error(error);}}}
 renderer.render(scene,camera);
}
function animate(now){
 if(disposed)return;
 if(started){const time=Math.min(MONOCHROME2_DURATION,(now-startAt)/1000);update(time);}
 else renderer.render(scene,camera);
 lastFrame=now;
}
function resize(){
 if(embedded){camera.aspect=16/9;camera.updateProjectionMatrix();return;}
 camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.8));renderer.setSize(window.innerWidth,window.innerHeight);
}
function cleanup(){
 if(disposed)return;disposed=true;
 if(!embedded){renderer.setAnimationLoop(null);window.removeEventListener('resize',resize);}
 window.removeEventListener('pagehide',cleanup);
 removeSoundWatch?.();removeSupplyRunSpeechUnlock?.();
 document.removeEventListener('visibilitychange',onVisibility);
 window.speechSynthesis?.removeEventListener?.('voiceschanged',refreshVoices);window.speechSynthesis?.cancel?.();
 audio?.dispose();actors.forEach(actor=>actor.dispose());backroomsBackgroundTarget.dispose();backroomsBackgroundScene.clear();levelZero.dispose();
 geometries.forEach(geometry=>geometry.dispose());materials.forEach(material=>material.dispose());
 textures.forEach(texture=>texture.dispose());overlayResources.forEach(resource=>resource.dispose());
 if(embeddedTarget)embeddedTarget.dispose();
 if(!embedded){renderer.dispose();renderer.domElement.remove();ui.remove();document.body.classList.remove('monochrome2-intro');}
}
if(!embedded)window.addEventListener('resize',resize);window.addEventListener('pagehide',cleanup,{once:true});
audio=createSoundscape();
/* The 12-second cue is decoded and crossfaded inside createSoundscape. */
// Seamless loop playback is managed by the shared Web Audio soundscape.
let noclipCueStarted=false,noclipCueStopped=false;
let removeSupplyRunSpeechUnlock=null;
if(supplyRun&&!embedded){
 const unlockOnGesture=()=>{if(!unlockSpeech())return;window.removeEventListener('pointerdown',unlockOnGesture,true);window.removeEventListener('keydown',unlockOnGesture,true);removeSupplyRunSpeechUnlock=null;};
 window.addEventListener('pointerdown',unlockOnGesture,true);window.addEventListener('keydown',unlockOnGesture,true);
 removeSupplyRunSpeechUnlock=()=>{window.removeEventListener('pointerdown',unlockOnGesture,true);window.removeEventListener('keydown',unlockOnGesture,true);removeSupplyRunSpeechUnlock=null;};
}
startButton.addEventListener('click',()=>{if(!started){reset();unlockSpeech();startButton.blur();}});
replayButton.addEventListener('click',()=>reset());
soundButton.addEventListener('click',()=>{
 muted=!muted;soundButton.textContent=muted?'SOUND OFF':'SOUND ON';soundButton.setAttribute('aria-pressed',String(muted));
 audio?.setMuted(muted);if(muted&&window.speechSynthesis){narrationEpoch++;window.speechSynthesis.cancel();activeSpeechCue=null;subtitle.classList.remove('visible');if(subtitlePlane)subtitlePlane.visible=false;}
});
const ready=loadPlayerAvatarAsset().then(asset=>{
 if(disposed)return;
 actors.push(
  createPlayerAvatar(asset,{id:'monochrome2-lead',name:'LEAD',slot:0}),
  createPlayerAvatar(asset,{id:'monochrome2-riley',name:'RILEY',slot:1}),
  createPlayerAvatar(asset,{id:'monochrome2-jamie',name:'JAMIE',slot:2})
 );
 actors.forEach(actor=>scene.add(actor.root));
 modelsReady=true;
 startButton.disabled=false;startButton.textContent='PLAY CINEMATIC';
 if(hold&&!embedded){
  // Compile shaders and draw one frame now, so beginning later costs nothing; then stop drawing until begin().
  startPanel.classList.add('hidden');
  try{renderer.compile?.(scene,camera);renderer.render(scene,camera);}catch(error){console.warn('MONOCHROME 2 warm-up render failed:',error);}
 }else if(autoplay&&!embedded&&!started&&soundAllowed())begin();
}).catch(error=>{
 if(embedded)throw error;
 console.error('MONOCHROME 2 survivor models could not load:',error);
 startButton.disabled=true;startButton.textContent='MODEL LOAD FAILED';
 subtitleSpeaker.textContent='SYSTEM';subtitleText.textContent='The survivor model could not be loaded. Please reload the page.';subtitle.classList.add('visible');
});
void ready;
if(!embedded&&!hold)renderer.setAnimationLoop(animate);
function renderEmbedded(time){
 if(!embedded||disposed||!embeddedTarget||!started)return;
 const previousTarget=renderer.getRenderTarget();
 const previousViewport=renderer.getViewport(new THREE.Vector4());
 const previousScissor=renderer.getScissor(new THREE.Vector4());
 const previousScissorTest=renderer.getScissorTest();
 const previousAutoClear=renderer.autoClear;
 try{
  renderer.setRenderTarget(embeddedTarget);renderer.setViewport(0,0,embeddedTarget.width,embeddedTarget.height);
  renderer.setScissorTest(false);renderer.autoClear=true;renderer.clear(true,true,true);
  renderer.setViewport(0,78,1024,576);
  renderer.setScissor(0,78,1024,576);renderer.setScissorTest(true);
  update(Math.max(0,Math.min(MONOCHROME2_DURATION,time)));
 }finally{
  renderer.setRenderTarget(previousTarget);renderer.setViewport(previousViewport);renderer.setScissor(previousScissor);
  renderer.setScissorTest(previousScissorTest);renderer.autoClear=previousAutoClear;
 }
}
/** True when the browser will let the cinematic's sound and speech start without another click. */
function soundAllowed(){return userHasInteracted()||audio?.state?.()==='running';}
/** Starts the film now. Safe to call more than once. Returns true if it started. */
function begin(){
 if(disposed||started||embedded||!modelsReady)return false;
 ui.style.visibility='';startPanel.classList.add('hidden');
 const canPlaySound=soundAllowed();
 reset();unlockSpeech();
 if(hold)renderer.setAnimationLoop(animate);
 if(!canPlaySound&&audio?.state?.()!=='running'){
  // The page has had no click yet, so sound cannot start. The film still plays; the first click or key brings sound in.
  soundButton.textContent='CLICK FOR SOUND';
  const resume=()=>{audio?.start();unlockSpeech();soundButton.textContent=muted?'SOUND OFF':'SOUND ON';removeSoundWatch?.();};
  removeSoundWatch=()=>{window.removeEventListener('pointerdown',resume,true);window.removeEventListener('keydown',resume,true);removeSoundWatch=null;};
  window.addEventListener('pointerdown',resume,true);window.addEventListener('keydown',resume,true);
 }
 return true;
}
/** Calls `listener` once each time the film plays through to its end. Returns an unsubscribe function. */
function onFinish(listener){finishListeners.add(listener);return()=>finishListeners.delete(listener);}
/** A hidden tab freezes the film (clock, sound, voice) and a returning one carries on from the same moment. */
let hiddenAt=null;
function onVisibility(){
 if(embedded||disposed||!started)return;
 if(document.hidden){hiddenAt=performance.now();audio?.suspend?.();window.speechSynthesis?.pause?.();}
 else if(hiddenAt!==null){startAt+=performance.now()-hiddenAt;hiddenAt=null;audio?.start();audio?.setMuted(muted);window.speechSynthesis?.resume?.();}
}
if(!embedded)document.addEventListener('visibilitychange',onVisibility);
function play(){if(disposed)return;reset();}
function pause(){audio?.setMuted(true);window.speechSynthesis?.pause?.();}
function resume(){audio?.start();audio?.setMuted(muted);window.speechSynthesis?.resume?.();}
function setFilmMuted(value){
 muted=!!value;audio?.setMuted(muted);
 if(muted&&window.speechSynthesis){narrationEpoch++;window.speechSynthesis.cancel();activeSpeechCue=null;subtitle.classList.remove('visible');if(subtitlePlane)subtitlePlane.visible=false;}
}
return {ready,dispose:cleanup,begin,onFinish,get soundAllowed(){return soundAllowed();},get started(){return started;},render:renderEmbedded,play,pause,resume,unlockVoice:unlockSpeech,setMuted:setFilmMuted,texture:embeddedTarget?.texture??null,duration:MONOCHROME2_DURATION};
}

export function startMonochrome2Intro(options={}){return createMonochrome2Runtime(options);}
export function createMonochrome2TvFilm(renderer){return createMonochrome2Runtime({embedded:true,renderer});}
