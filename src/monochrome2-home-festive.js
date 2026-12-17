import {seasonPhase} from './monochrome2-seasonal.js';
import './monochrome2-home-festive.css';

/** Christmas dressing for the Monochrome 2 home screen. Visual only: nothing here takes clicks or focus. */
const COLOURS=['#ff3b30','#ffd23f','#35d07f','#4aa8ff','#ff7ad9'];
const HAT='<svg class="m2x-hat" viewBox="0 0 100 80" aria-hidden="true">'+
 '<path d="M14 62C20 30 42 6 66 10C84 14 90 34 90 52C78 36 72 34 68 36C74 46 76 56 76 62Z" fill="#c4161c"/>'+
 '<path d="M30 52C36 30 50 18 66 14C50 26 46 40 46 58Z" fill="#e8343a" opacity=".7"/>'+
 '<rect x="6" y="56" width="78" height="18" rx="9" fill="#fbf8ee"/><circle cx="90" cy="54" r="10" fill="#fbf8ee"/></svg>';

function wreath(){
 let leaves='';
 for(let i=0;i<44;i++){const a=i/44*Math.PI*2,r=34+(i%3-1)*4;
  leaves+=`<ellipse cx="${(50+Math.cos(a)*r).toFixed(1)}" cy="${(50+Math.sin(a)*r).toFixed(1)}" rx="11" ry="5" transform="rotate(${(a*180/Math.PI+60+i%2*55).toFixed(0)} ${(50+Math.cos(a)*r).toFixed(1)} ${(50+Math.sin(a)*r).toFixed(1)})" fill="${['#1f6b3a','#2c8a4a','#175230'][i%3]}"/>`;}
 const berries=[[22,30],[80,36],[70,80],[24,72],[50,15]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.6" fill="#e0242b"/>`).join('');
 return `<svg class="m2x-wreath" viewBox="0 0 100 108">${leaves}${berries}<path d="M50 84L28 76V96ZM50 84L72 76V96ZM47 86L38 106L46 102L50 108ZM53 86L62 106L54 102L50 108Z" fill="#c4161c"/><circle cx="50" cy="84" r="5" fill="#e8343a"/></svg>`;
}
function tree(){
 const tiers=[[100,18,62],[100,52,108],[100,96,158]].map(([x,y,b],i)=>`<path d="M${x} ${y}L${x+44+i*18} ${b+18}Q${x} ${b+38} ${x-44-i*18} ${b+18}Z" fill="${['#2a7a45','#216a3b','#195631'][i]}"/>`).reverse().join('');
 const balls=[[92,52],[112,66],[80,92],[118,100],[98,116],[64,142],[96,154],[134,146],[152,166],[46,166],[108,82]].map(([x,y],i)=>`<circle class="m2x-bulb" style="--d:${i%5*.4}s;color:${COLOURS[i%5]}" cx="${x}" cy="${y}" r="5" fill="currentColor"/>`).join('');
 const gift=(x,y,w,h,c,r)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${c}"/><path d="M${x+w/2-3} ${y}h6v${h}h-6zM${x} ${y+h/2-3}h${w}v6h-${w}z" fill="${r}"/><path d="M${x+w/2} ${y}q-14 -14 -12 0zM${x+w/2} ${y}q14 -14 12 0z" fill="${r}"/>`;
 return `<svg class="m2x-tree" viewBox="0 0 200 224"><rect x="90" y="176" width="20" height="34" fill="#5a3a1c"/>${tiers}<path d="M100 2l5 12 13 1-10 8 3 13-11-7-11 7 3-13-10-8 13-1z" fill="#ffd23f"/>${balls}${gift(30,190,46,32,'#c4161c','#f4d36a')}${gift(124,196,40,26,'#2e6fd1','#eef3ff')}${gift(80,204,30,18,'#e8e2cf','#c4161c')}</svg>`;
}
const lights=()=>'<div class="m2x-lights">'+Array.from({length:36},(_,i)=>`<i style="--c:${COLOURS[i%5]};--d:${(i%4)*.45}s;--y:${Math.round(Math.abs(Math.sin(i*Math.PI/6))*22)}px"></i>`).join('')+'</div>';
const snow=()=>'<div class="m2x-snow">'+Array.from({length:70},(_,i)=>`<i style="left:${(i*37.7)%100}%;--s:${2+i%4}px;--t:${8+i%7*1.7}s;--d:-${(i*1.37)%14}s;--w:${(i%2?1:-1)*(12+i%5*9)}px"></i>`).join('')+'</div>';

export function decorateMonochrome2Home(root){
 if(seasonPhase()!=='christmas')return false;
 root.classList.add('m2-home-xmas');
 const layer=document.createElement('div');
 layer.className='m2x';layer.setAttribute('aria-hidden','true');
 layer.innerHTML=snow()+lights()+wreath()+tree()+'<p class="m2x-greeting">Merry Christmas<small>FROM LEVEL 0</small></p>';
 root.append(layer);
 root.querySelector('[data-single]').insertAdjacentHTML('beforeend',HAT);
 root.querySelector('.m2-home-menu').insertAdjacentHTML('afterbegin','<div class="m2x-garland" aria-hidden="true"></div>');
 return true;
}
