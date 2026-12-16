/**
 * The midnight scene, as a full-screen overlay: a ten-second chanted countdown with the lights dying, a flash,
 * fireworks and a title. It is a pure function of the shared clock, so everyone online sees the same moment and
 * a player who joins mid-scene lands in the right second. Also hosts the one-time intro cards.
 */
import {sceneTime,seasonNow,SCENE_LEAD_S,SCENE_TAIL_S} from './monochrome2-seasonal.js';
import {createFestiveAudio} from './monochrome2-festive.js';
import './monochrome2-festive.css';

const PALETTE=['#ffd36b','#ff5a4a','#7dd3ff','#c58bff','#7dffa0','#ffffff'];
const hash=n=>{let x=Math.imul(n+1,2654435761)>>>0;x^=x>>>15;x=Math.imul(x,2246822519)>>>0;return (x>>>0)/4294967296;};

export function createNewYearEvent({root,reduced=()=>false}){
 const el=document.createElement('div');el.className='m2-ny';el.hidden=true;el.setAttribute('aria-hidden','true');
 const canvas=document.createElement('canvas'),flash=document.createElement('div'),digit=document.createElement('div'),title=document.createElement('div');
 flash.className='m2-ny-flash';digit.className='m2-ny-digit';title.className='m2-ny-title';
 const h2=document.createElement('h2'),sub=document.createElement('p');h2.textContent='HAPPY NEW YEAR';sub.textContent='2027';title.append(h2,sub);
 el.append(canvas,flash,digit,title);root.append(el);
 const card=document.createElement('div');card.className='m2-ny-card';card.hidden=true;card.setAttribute('role','status');
 const kickerEl=document.createElement('small'),titleEl=document.createElement('strong'),bodyEl=document.createElement('span');card.append(kickerEl,titleEl,bodyEl);root.append(card);
 const audio=createFestiveAudio(),g=canvas.getContext('2d');
 let lastDigit=null,spawned=new Set(),bursts=[],visible=false,cardTimer=null,boomed=false,disposed=false;

 function fit(){const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}}
 function burst(i,t){
  const w=canvas.width,h=canvas.height,n=reduced()?26:54,color=PALETTE[Math.floor(hash(i*3+2)*PALETTE.length)];
  bursts.push({x:(.12+.76*hash(i*3))*w,y:(.1+.42*hash(i*3+1))*h,t0:t,color,parts:Array.from({length:n},(_,k)=>({a:k/n*Math.PI*2+hash(i*9+k)*.3,s:(.45+.55*hash(i*13+k))*Math.min(w,h)*.3}))});
  if(!reduced())audio.pluck(160+hash(i)*80,audio.ctx?.currentTime??0,{len:.5,gain:.6,type:'sine'});
 }
 function draw(t){
  g.globalCompositeOperation='destination-out';g.fillStyle='rgba(0,0,0,.22)';g.fillRect(0,0,canvas.width,canvas.height);g.globalCompositeOperation='lighter';
  for(const b of bursts){const age=t-b.t0;if(age>2.4)continue;const fade=Math.max(0,1-age/2.4);g.fillStyle=b.color;g.globalAlpha=fade;
   for(const p of b.parts){const d=p.s*(1-Math.exp(-age*2.2)),x=b.x+Math.cos(p.a)*d,y=b.y+Math.sin(p.a)*d+age*age*34;g.beginPath();g.arc(x,y,2.2*fade+.6,0,7);g.fill();}}
  g.globalAlpha=1;g.globalCompositeOperation='source-over';bursts=bursts.filter(b=>t-b.t0<2.4);
 }
 function hide(){if(!visible)return;visible=false;el.hidden=true;g.clearRect(0,0,canvas.width,canvas.height);bursts=[];spawned=new Set();lastDigit=null;boomed=false;}

 return {
  /** Call every frame. */
  update(){
   if(disposed)return;
   const t=sceneTime(seasonNow());
   if(t<-SCENE_LEAD_S||t>=SCENE_TAIL_S){hide();return;}
   if(!visible){visible=true;el.hidden=false;}
   fit();
   if(t<0){
    // Lights dying: the dark grows each second, and a big number counts down.
    const n=Math.ceil(-t);el.style.setProperty('--ny-dark',String(Math.min(.9,(1-(-t/SCENE_LEAD_S))*.75+(t>-1?.15:0))));
    if(n!==lastDigit){lastDigit=n;digit.textContent=String(n);digit.classList.remove('pop');void digit.offsetWidth;digit.classList.add('pop');if(audio.ensure()&&audio.ctx.state==='running')audio.pluck(n<=3?880:660,audio.ctx.currentTime,{len:.3,gain:.8,type:'square',partial:2});}
    title.classList.remove('on');flash.style.opacity='0';return;
   }
   digit.textContent='';el.style.setProperty('--ny-dark','.55');
   if(!boomed){boomed=true;if(audio.ensure()&&audio.ctx.state==='running')[523.25,659.25,783.99,1046.5].forEach((f,i)=>audio.bell(f,i*.06));}
   flash.style.opacity=String(Math.max(0,(reduced()?.25:1)*(1-t/(reduced()?1.6:.9))));
   title.classList.toggle('on',t>.7&&t<14);
   for(let i=0;i<36;i++){const at=.15+i*.38+hash(i+77)*.12;if(at<=t&&at>t-1.6&&!spawned.has(i)&&!(reduced()&&i%2)){spawned.add(i);burst(i,t);}}
   draw(t);
  },
  /** A one-time card (intro or toast). `ms` is how long it stays. */
  card({kicker='',title:heading='',body='',ms=7000,sting=true}={}){
   clearTimeout(cardTimer);kickerEl.textContent=kicker;titleEl.textContent=heading;bodyEl.textContent=body;card.hidden=false;card.classList.remove('on');void card.offsetWidth;card.classList.add('on');
   if(sting&&audio.ensure()&&audio.ctx.state==='running')[659.25,783.99,987.77,1318.5].forEach((f,i)=>audio.pluck(f,audio.ctx.currentTime+i*.11,{len:1.4,gain:.8,type:'sine',partial:2.76}));
   cardTimer=setTimeout(()=>{card.classList.remove('on');setTimeout(()=>{card.hidden=true;},600);},ms);
  },
  get active(){return visible;},
  dispose(){disposed=true;clearTimeout(cardTimer);audio.close();el.remove();card.remove();}
 };
}
