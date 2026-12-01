// GENERATED from src/backrooms-world.js (lines 9-23): the game's own Level Zero texture painters,
// run unchanged so the wallpaper / carpet / ceiling / light-diffuser look identical to the real map.
export function makeLevelZeroTextures(){
 const T={CanvasTexture:class{constructor(image){this.image=image;}},SRGBColorSpace:'srgb',RepeatWrapping:1000};
 const resources={add(){}};
 let seed=190991;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 function texture(draw,size=512){const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;resources.add(t);return t;}
 const wallpaper=texture((c,s)=>{
  c.fillStyle='#c4b780';c.fillRect(0,0,s,s);
  for(let i=0;i<45000;i++){c.fillStyle=rand()>.5?'#fff6b609':'#48391b0d';c.fillRect(rand()*s,rand()*s,1,1+rand()*3);}
  // Narrow vertical chevrons, matching the photographed game's wallpaper rather than rounded leaf motifs.
  c.lineWidth=.8;c.strokeStyle='#8f835049';
  for(let x=0;x<s;x+=32){for(const dx of [10,22]){c.beginPath();c.moveTo(x+dx,0);c.lineTo(x+dx,s);c.stroke();}
   for(let y=-48;y<s;y+=48){c.beginPath();c.moveTo(x+10,y+30);c.lineTo(x+16,y+16);c.lineTo(x+22,y+30);c.moveTo(x+12,y+32);c.lineTo(x+16,y+23);c.lineTo(x+20,y+32);c.stroke();}}
  const g=c.createLinearGradient(0,0,0,s);g.addColorStop(0,'#47381a20');g.addColorStop(.5,'#fff9cf05');g.addColorStop(1,'#35281355');c.fillStyle=g;c.fillRect(0,0,s,s);
  c.fillStyle='#65542b35';c.fillRect(0,0,2,s);
 });
 const carpet=texture((c,s)=>{c.fillStyle='#aa9c74';c.fillRect(0,0,s,s);for(let i=0;i<110000;i++){const v=rand();c.fillStyle=v>.65?'#d0bd8155':v>.3?'#51472744':'#a0956044';c.fillRect(rand()*s,rand()*s,.5+rand()*1.3,1+rand()*2);}for(let i=0;i<13;i++){const x=rand()*s,y=rand()*s,r=15+rand()*90,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#392f2018');g.addColorStop(1,'#392f2000');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}});
 const ceiling=texture((c,s)=>{c.fillStyle='#d2ccad';c.fillRect(0,0,s,s);for(let i=0;i<18000;i++){c.fillStyle=rand()>.4?'#4e482a35':'#fff9df77';c.fillRect(rand()*s,rand()*s,.7+rand()*1.8,.7+rand()*1.5);}c.fillStyle='#615b4244';c.fillRect(0,0,s,3);c.fillRect(0,0,3,s);c.fillStyle='#fff2ca66';c.fillRect(3,3,s,2);});
 const lightmap=texture((c,s)=>{c.fillStyle='#e9ecd3';c.fillRect(0,0,s,s);for(let y=0;y<s;y+=4){c.fillStyle=y%8?'#afbda755':'#fffbe977';c.fillRect(0,y,s,1);}const g=c.createLinearGradient(0,0,0,s);g.addColorStop(0,'#54634955');g.addColorStop(.18,'#ffffff00');g.addColorStop(.8,'#ffffff00');g.addColorStop(1,'#54634955');c.fillStyle=g;c.fillRect(0,0,s,s);});
 return {rand,wallpaper,carpet,ceiling,lightmap};
}
