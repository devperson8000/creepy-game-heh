/** Friends-only join approval: an old CRT security monitor in the waiting room, host-operated. */
import * as THREE from 'three';
import {parseBackroomsRoom} from './backrooms-room.js';
import {gamePreferences} from './preferences.js';

export const REQUEST_MS=5*60*1000;
export const clockText=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
/** Against the east wall, just ahead and to the right of the spawn line. Room-local; the screen faces -x. */
const SPOT=Object.freeze({x:4.92,z:3.5,y:1.3});
const ZOOM=.6,REACH=2.4;

export function createApprovalStation({world,camera,root,client,getRoom,answer=()=>{},onOpen=()=>{},idleNote=()=>null}){
 const group=new THREE.Group();group.position.set(SPOT.x,0,SPOT.z);group.visible=false;world.group.add(group);
 const own=[];
 const mat=o=>{const m=new THREE.MeshStandardMaterial({roughness:.85,...o});own.push(m);return m;};
 const add=(geo,m,x,y,z)=>{own.push(geo);const o=new THREE.Mesh(geo,m);o.position.set(x,y,z);group.add(o);return o;};
 const box=(w,h,d,m,x,y,z)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z);
 const wood=mat({color:0x4a361a}),beige=mat({color:0xb3a67c}),shade=mat({color:0x7d7354}),black=mat({color:0x0c0d0a,roughness:.4});
 // Desk, then a deep-backed beige monitor with a dark bezel, vents, knobs, keyboard and cable.
 box(.8,.06,1.25,wood,.14,.86,0);for(const z of [-.55,.55])for(const x of [-.2,.48])box(.07,.83,.07,wood,x,.415,z);
 box(.14,.09,.34,shade,.15,.935,0);
 box(.36,.66,.82,beige,.14,1.31,0);box(.24,.5,.62,shade,.42,1.31,0);
 box(.02,.56,.7,black,-.045,1.33,0);
 for(let i=0;i<5;i++)box(.012,.012,.4,black,.543,1.19+i*.055,0);
 for(const z of [.24,.31])box(.03,.035,.035,black,-.05,1.02,z);
 box(.24,.035,.6,shade,-.14,.91,0);for(let r=0;r<3;r++)for(let k=0;k<9;k++)box(.04,.016,.045,beige,-.2+r*.06,.935,-.24+k*.06);
 box(.018,.6,.018,black,.5,.56,.3);
 const lampMat=new THREE.MeshBasicMaterial({color:0x2b1208,toneMapped:false});own.push(lampMat);
 box(.09,.035,.09,black,.16,1.655,.26);
 add(new THREE.SphereGeometry(.045,16,12),lampMat,.16,1.708,.26);
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=384;
 const g=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;own.push(texture);
 const screenMat=new THREE.MeshBasicMaterial({map:texture,toneMapped:false});own.push(screenMat);
 const screen=add(new THREE.PlaneGeometry(.62,.465),screenMat,-.057,1.33,0);screen.rotation.y=-Math.PI/2;
 const glow=new THREE.PointLight(0x6dff9a,.25,1.8,2);glow.position.set(-.45,1.35,0);group.add(glow);

 const seen=new Map(),sent=new Map();
 let installed=false,state='closed',t=0,requests=[],host=false,members=0,drawn='',listKey='',selected=0,audio=null,disposed=false;
 const from={p:new THREE.Vector3(),q:new THREE.Quaternion(),fov:68},to={p:new THREE.Vector3(),q:new THREE.Quaternion()};

 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
 const overlay=el('div','m2-crt');overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Join requests');
 const panel=el('div','m2-crt-screen');panel.tabIndex=-1;
 const head=el('header'),count=el('span','m2-crt-count'),back=button('m2-crt-back','◄ BACK [ESC]',()=>close());
 head.append(el('h2',null,'SECURITY TERMINAL 02'),count,back);
 const status=el('p','m2-crt-status'),list=el('ul'),foot=el('footer',null,'↑ ↓ SELECT    A ACCEPT    D DECLINE    ESC BACK');
 status.setAttribute('aria-live','polite');panel.append(head,status,list,foot);overlay.append(panel);root.append(overlay);
 const alert=button('m2-crt-alert','',()=>{});alert.hidden=true;alert.tabIndex=-1;root.append(alert);
 const openButton=button('m2-crt-open','OPEN MONITOR [E]',()=>open());openButton.hidden=true;root.append(openButton);

 function beep(){
  if(!window.AudioContext)return;
  try{audio??=new AudioContext();void audio.resume?.();const volume=.12*(gamePreferences().volume??1),now=audio.currentTime;
   for(const [i,f] of [880,1175].entries()){const o=audio.createOscillator(),v=audio.createGain(),at=now+i*.16;o.type='square';o.frequency.value=f;v.gain.setValueAtTime(Math.max(.0001,volume),at);v.gain.exponentialRampToValueAtTime(.0001,at+.13);o.connect(v);v.connect(audio.destination);o.start(at);o.stop(at+.14);}
  }catch{}
 }
 const full=()=>members>=4;
 function decide(id,accept){
  if(sent.has(id)||(accept&&full())||!requests.some(r=>r.id===id))return;
  sent.set(id,{at:Date.now(),accept});answer(id,accept);listKey='';renderList();
 }
 const rows=new Map();
 function renderList(){
  const key=JSON.stringify([requests.map(r=>[r.id,r.name,sent.get(r.id)?.accept]),full()]);
  count.textContent='PLAYERS '+members+' / 4';
  if(key!==listKey){
   listKey=key;rows.clear();selected=Math.max(0,Math.min(selected,requests.length-1));
   list.replaceChildren(...requests.map((r,i)=>{
    const li=el('li'),who=el('div','m2-crt-who'),time=el('span','m2-crt-time'),acts=el('div','m2-crt-acts'),answered=sent.get(r.id);
    who.append(el('strong',null,r.name),time);
    if(answered)acts.append(el('em',null,answered.accept?'ADMITTING…':'DECLINING…'));
    else{const yes=button('m2-crt-yes',full()?'SERVER FULL':'ACCEPT',()=>decide(r.id,true));yes.disabled=full();acts.append(yes,button('m2-crt-no','DECLINE',()=>decide(r.id,false)));}
    li.append(who,acts);li.addEventListener('pointerenter',()=>{selected=i;mark();});rows.set(r.id,{li,time});return li;
   }));
   status.textContent=requests.length?requests.length+(requests.length===1?' VISITOR':' VISITORS')+' AT THE DOOR':'NO VISITORS. KEEP WATCHING.';
  }
  for(const r of requests){const row=rows.get(r.id);if(row)row.time.textContent='EXPIRES IN '+clockText(REQUEST_MS-(Date.now()-seen.get(r.id)));}
  mark();
 }
 function mark(){requests.forEach((r,i)=>rows.get(r.id)?.li.classList.toggle('on',i===selected));}

 function draw(clock){
  const n=requests.length,blink=Math.floor(clock*2)%2===0,note=idleNote(),key=[host,n,n&&blink,members,note].join();
  if(key===drawn)return;drawn=key;
  g.fillStyle='#04140a';g.fillRect(0,0,512,384);
  g.textAlign='center';g.fillStyle='#7dffa0';g.shadowColor='#7dffa0';g.shadowBlur=12;
  const line=(text,y,size)=>{g.font='bold '+size+'px "Courier New",monospace';g.fillText(text,256,y);};
  line('SECURITY CAM 02',52,30);
  if(!host){line('HOST ACCESS',190,48);line('ONLY',250,48);}
  else if(n){if(blink){line('ACCESS',150,62);line('REQUEST',220,62);}line(n+' WAITING',290,40);line('CLICK TO REVIEW',350,30);}
  else{line('NO VISITORS',210,52);line('PLAYERS '+members+' / 4',290,30);if(note)line(note,345,24);}
  g.shadowBlur=0;g.fillStyle='rgba(0,0,0,.35)';for(let y=0;y<384;y+=4)g.fillRect(0,y,512,2);
  texture.needsUpdate=true;
 }

 /** True when the host is close enough and looking roughly at the screen. */
 function aimed(player){
  if(!installed||!host||state!=='closed')return false;
  const dx=SPOT.x-player.x,dz=SPOT.z-player.z,d=Math.hypot(dx,dz);
  return d<REACH&&(-Math.sin(player.yaw)*dx-Math.cos(player.yaw)*dz)/(d||1)>.75;
 }
 function open(){
  if(state!=='closed'||!installed||!host)return;
  from.p.copy(camera.position);from.q.copy(camera.quaternion);
  // Square on to the glass, at the distance where the screen fills the view.
  to.p.set(SPOT.x-.5,SPOT.y+.03,SPOT.z);to.q.setFromEuler(new THREE.Euler(0,-Math.PI/2,0,'YXZ'));
  state='opening';t=0;openButton.hidden=alert.hidden=true;if(document.pointerLockElement)document.exitPointerLock?.();onOpen();
 }
 function close(){
  if(state==='closed'||state==='closing')return;
  if(state==='open')t=1;
  state='closing';overlay.hidden=true;document.activeElement?.blur?.();
 }
 function key(e){
  if(state==='closed')return false;
  if(e.code==='Escape'||e.code==='Backspace'){e.preventDefault();close();}
  else if(state==='open'){
   if(e.code==='ArrowDown'||e.code==='ArrowUp'){e.preventDefault();if(requests.length){selected=(selected+(e.code==='ArrowDown'?1:requests.length-1))%requests.length;mark();rows.get(requests[selected].id)?.li.scrollIntoView?.({block:'nearest'});}}
   else if((e.code==='KeyA'||e.code==='KeyD')&&!e.repeat&&requests[selected]){e.preventDefault();decide(requests[selected].id,e.code==='KeyA');}
  }
  return true;
 }

 function update(dt,clock,player){
  if(disposed)return;
  const room=getRoom();
  if(!installed){
   if(!room||!parseBackroomsRoom(room.name)?.friendsOnly)return;
   installed=true;group.visible=true;world.colliders.push({x:SPOT.x+.14,z:SPOT.z,halfX:.42,halfZ:.66});
  }
  host=!!room&&room.ownerId===client.id;members=room?.members.length??0;
  requests=host?room.requests??[]:[];
  const now=Date.now(),ids=new Set(requests.map(r=>r.id));let arrived=false;
  for(const id of ids)if(!seen.has(id)){seen.set(id,now);arrived=true;}
  for(const id of seen.keys())if(!ids.has(id)){seen.delete(id);sent.delete(id);}
  // Still pending after 6 s means the answer never landed, so give the buttons back.
  for(const [id,s] of sent)if(now-s.at>6000)sent.delete(id);
  if(arrived)beep();
  draw(clock);
  const flash=requests.length&&Math.floor(clock*3)%2===0;
  lampMat.color.setHex(flash?0xff5a2a:0x2b1208);glow.intensity=requests.length?(flash?.9:.4):.25;
  alert.hidden=!requests.length||state!=='closed';
  if(!alert.hidden){const text=(requests.length===1?requests[0].name+' wants to join':requests.length+' players want to join')+' · check the monitor on the right-hand wall';if(alert.textContent!==text)alert.textContent=text;}
  openButton.hidden=!aimed(player);
  if(state==='closed')return;
  if(state==='opening'){t=Math.min(1,t+dt/ZOOM);if(t===1){state='open';overlay.hidden=false;listKey='';renderList();panel.focus({preventScroll:true});}}
  else if(state==='closing'){t=Math.max(0,t-dt/ZOOM);if(t===0){state='closed';camera.fov=from.fov;camera.updateProjectionMatrix();return;}}
  else renderList();
  const k=t*t*(3-2*t);
  camera.position.lerpVectors(from.p,to.p,k);camera.quaternion.slerpQuaternions(from.q,to.q,k);
  camera.fov=from.fov+(50-from.fov)*k;camera.updateProjectionMatrix();
 }
 return {update,open,close,key,aimed,group,get busy(){return state!=='closed';},
  dispose(){if(disposed)return;disposed=true;overlay.remove();alert.remove();openButton.remove();for(const o of own)o.dispose?.();try{void audio?.close();}catch{}}};
}
