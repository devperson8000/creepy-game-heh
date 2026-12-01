// Small self-contained WebGL2 renderer: static map, skinned characters with plane clipping,
// soft shadow map, MSAA HDR target, bloom, filmic tone-map. No three.js needed.
import {mat4} from './math.js';
const NL=6;
const compile=(gl,type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s)+'\n'+src.split('\n').map((l,i)=>(i+1)+': '+l).join('\n'));return s;};
const program=(gl,vs,fs)=>{const p=gl.createProgram();gl.attachShader(p,compile(gl,gl.VERTEX_SHADER,vs));gl.attachShader(p,compile(gl,gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
  const u={};const n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const info=gl.getActiveUniform(p,i);u[info.name.replace(/\[0\]$/,'')]=gl.getUniformLocation(p,info.name);}return {p,u};};

const LIGHTING=`
const float PI=3.14159265;
uniform int uNL;uniform vec4 uL[${NL}];uniform vec3 uLc[${NL}];uniform vec4 uCool;uniform vec3 uCoolSky,uCoolGround;uniform vec4 uCrack;uniform vec3 uCrackCol;
uniform vec3 uSky,uGround;
uniform mediump sampler2DShadow uShadowMap;uniform mat4 uShadowVP;uniform float uShadowStrength;
const vec2 POISSON[12]=vec2[12](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
uniform int uNoShadow;
float shadowVis(vec3 P,vec3 N){
  if(uNoShadow==1)return 1.;
  vec4 sp=uShadowVP*vec4(P+N*.018,1.);vec3 c=sp.xyz*.5+.5;
  if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.)return 1.;
  float v=0.,r=17./2048.;
  for(int i=0;i<8;i++)v+=texture(uShadowMap,vec3(c.xy+POISSON[i]*r,c.z-.0012));
  v*=.125;
  float edge=smoothstep(0.,.06,min(min(c.x,1.-c.x),min(c.y,1.-c.y)));
  return mix(1.,v,edge);
}
uniform vec4 uSlab; // x0 (centre), halfThickness, zNear, zFar
float segHitsSlab(vec3 A,vec3 B){ // 1 if the segment A->B is blocked by the no-clip wall slab (floor..ceiling)
  vec3 mn=vec3(uSlab.x-uSlab.y,-1.,uSlab.z),mx=vec3(uSlab.x+uSlab.y,3.,uSlab.w);
  vec3 d=B-A,inv=1./(d+vec3(1e-6)),t0=(mn-A)*inv,t1=(mx-A)*inv,tmin=min(t0,t1),tmax=max(t0,t1);
  float a=max(max(tmin.x,tmin.y),max(tmin.z,0.)),b=min(min(tmax.x,tmax.y),min(tmax.z,1.));
  return a<=b?1.:0.;
}
float slabVis(vec3 P,vec3 L){
  float dp=P.x-uSlab.x,dl=L.x-uSlab.x,m=uSlab.y+.6;
  if(dp*dl>0.&&abs(dp)>m&&abs(dl)>m)return 1.;   // same side of the wall: cannot be blocked
  float v=0.;
  v+=1.-segHitsSlab(P,L+vec3(.5,0.,0.));v+=1.-segHitsSlab(P,L-vec3(.5,0.,0.));
  v+=1.-segHitsSlab(P,L+vec3(0.,0.,.32));v+=1.-segHitsSlab(P,L-vec3(0.,0.,.32));
  return v*.25;
}
vec3 pointLight(vec3 P,vec3 N,vec4 L,vec3 col,float decay,float range){
  vec3 d=L.xyz-P;float dist=length(d);if(dist>range)return vec3(0.);d/=dist;
  float w=clamp(1.-pow(dist/range,4.),0.,1.);
  return col*L.w*w*w/pow(max(dist,.25),decay)*max(dot(N,d),0.)*slabVis(P+N*.04,L.xyz);
}
vec3 directLight(vec3 P,vec3 N){
  vec3 s=vec3(0);
  for(int i=0;i<${NL};i++){if(i>=uNL)break;s+=pointLight(P,N,uL[i],uLc[i],1.5,11.);}
  s+=pointLight(P,N,uCrack,uCrackCol,2.,6.);
  return s;
}`;
const FOG=`uniform vec3 uFogColor;uniform float uFogDensity;vec3 applyFog(vec3 c,float dist){float f=1.-exp(-uFogDensity*uFogDensity*dist*dist);return mix(c,uFogColor,f);}`;

const STATIC_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNrm;layout(location=2) in vec2 aUv;
uniform mat4 uVP;out vec3 vP;out vec3 vN;out vec2 vUv;
invariant gl_Position;void main(){vP=aPos;vN=aNrm;vUv=aUv;gl_Position=uVP*vec4(aPos,1.);}`;
const STATIC_FS=`#version 300 es
precision highp float;precision mediump sampler2DShadow;
in vec3 vP;in vec3 vN;in vec2 vUv;out vec4 o;
uniform sampler2D uTex;uniform vec3 uBase;uniform vec3 uEmis;uniform float uEmisK;uniform float uUseTex;uniform float uEmisTex;uniform vec2 uRepeat;uniform vec3 uCam;
${LIGHTING}${FOG}
void main(){
  if(uNoShadow==2){o=vec4(.3,.3,.2,1.);return;}
  vec3 N=normalize(vN);
  vec3 t=uUseTex>.5?texture(uTex,vUv*uRepeat).rgb:vec3(1.);
  vec3 albedo=uBase*t;
  bool cool=vP.x>uCool.x&&vP.x<uCool.y&&vP.z>uCool.z&&vP.z<uCool.w;
  vec3 hemi=cool?mix(uCoolGround,uCoolSky,N.y*.5+.5):mix(uGround,uSky,N.y*.5+.5);
  float vis=shadowVis(vP,N);
  vec3 direct=directLight(vP,N)*(1.-uShadowStrength*(1.-vis));
  vec3 col=albedo*(hemi+direct/PI);
  col+=uEmis*uEmisK*(uEmisTex>.5?t:vec3(1.));
  o=vec4(applyFog(col,length(vP-uCam)),1.);
}`;

const CHAR_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNrm;layout(location=2) in vec2 aUv;layout(location=3) in uvec4 aJ;layout(location=4) in vec4 aW;
uniform sampler2D uBones;uniform mat4 uPlace;uniform mat4 uVP;
out vec3 vP;out vec3 vN;out vec2 vUv;
mat4 bone(uint j){int b=int(j)*4;return mat4(texelFetch(uBones,ivec2(b,0),0),texelFetch(uBones,ivec2(b+1,0),0),texelFetch(uBones,ivec2(b+2,0),0),texelFetch(uBones,ivec2(b+3,0),0));}
invariant gl_Position;
void main(){
  mat4 S=aW.x*bone(aJ.x)+aW.y*bone(aJ.y)+aW.z*bone(aJ.z)+aW.w*bone(aJ.w);
  vec4 wp=uPlace*S*vec4(aPos,1.);vP=wp.xyz;vN=mat3(uPlace)*mat3(S)*aNrm;vUv=aUv;gl_Position=uVP*wp;
}`;
const CHAR_FS=`#version 300 es
precision highp float;precision mediump sampler2DShadow;
in vec3 vP;in vec3 vN;in vec2 vUv;out vec4 o;
uniform sampler2D uBase,uNormal,uMR;uniform float uHasMR,uRough,uMetal,uNormalK;uniform float uClipX,uClipSign;uniform vec3 uCam;uniform vec3 uFill,uTint;
${LIGHTING}${FOG}
void main(){
  if(uClipSign*(vP.x-uClipX)>0.)discard;
  vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;
  vec3 dp1=dFdx(vP),dp2=dFdy(vP);vec2 du1=dFdx(vUv),du2=dFdy(vUv);
  vec3 dp2p=cross(dp2,N),dp1p=cross(N,dp1);vec3 T=dp2p*du1.x+dp1p*du2.x,B=dp2p*du1.y+dp1p*du2.y;
  float inv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
  vec3 nm=texture(uNormal,vUv).xyz*2.-1.;nm.xy*=uNormalK;
  vec3 Nn=normalize(mat3(T*inv,B*inv,N)*nm);
  vec3 alb=texture(uBase,vUv).rgb*uTint;
  float rough=uRough,metal=uMetal;
  if(uHasMR>.5){vec3 mr=texture(uMR,vUv).rgb;rough=clamp(mr.g,.25,1.);metal=mr.b;}
  vec3 V=normalize(uCam-vP);
  vec3 diffuse=alb*(1.-metal);vec3 F0=mix(vec3(.04),alb,metal);
  bool cool=vP.x>uCool.x&&vP.x<uCool.y&&vP.z>uCool.z&&vP.z<uCool.w;
  vec3 hemi=(cool?mix(uCoolGround,uCoolSky,Nn.y*.5+.5):mix(uGround,uSky,Nn.y*.5+.5))+uFill*(Nn.y*.5+.5);
  vec3 col=diffuse*hemi;
  float a=rough*rough,a2=a*a;
  // area-light-ish: evaluate each light for diffuse + a GGX highlight
  for(int i=0;i<${NL+1};i++){
    vec4 L=i<${NL}?uL[i]:uCrack;vec3 lc=i<${NL}?uLc[i]:uCrackCol;float decay=i<${NL}?1.5:2.,range=i<${NL}?11.:6.;
    vec3 d=L.xyz-vP;float dist=length(d);d/=dist;
    float w=clamp(1.-pow(dist/range,4.),0.,1.);vec3 E=lc*L.w*w*w/pow(max(dist,.25),decay);
    float NdL=max(dot(Nn,d),0.);if(NdL<=0.)continue;E*=slabVis(vP+Nn*.04,L.xyz);
    vec3 H=normalize(d+V);float NdH=max(dot(Nn,H),0.),VdH=max(dot(V,H),0.);
    float Dd=a2/(PI*pow(NdH*NdH*(a2-1.)+1.,2.));vec3 F=F0+(1.-F0)*pow(1.-VdH,5.);
    vec3 spec=Dd*F*.25/max(VdH*VdH,.04);
    col+=(diffuse/PI+spec)*E*NdL;
  }
  // contact darkening near the floor so feet sit in the carpet
  col*=mix(.52,1.,smoothstep(0.,.5,vP.y));
  o=vec4(applyFog(col,length(vP-uCam)),1.);
}`;
const SHADOW_VS=`#version 300 es
layout(location=0) in vec3 aPos;layout(location=3) in uvec4 aJ;layout(location=4) in vec4 aW;
uniform sampler2D uBones;uniform mat4 uPlace;uniform mat4 uVP;out vec3 vP;
mat4 bone(uint j){int b=int(j)*4;return mat4(texelFetch(uBones,ivec2(b,0),0),texelFetch(uBones,ivec2(b+1,0),0),texelFetch(uBones,ivec2(b+2,0),0),texelFetch(uBones,ivec2(b+3,0),0));}
void main(){mat4 S=aW.x*bone(aJ.x)+aW.y*bone(aJ.y)+aW.z*bone(aJ.z)+aW.w*bone(aJ.w);vec4 wp=uPlace*S*vec4(aPos,1.);vP=wp.xyz;gl_Position=uVP*wp;}`;
const SHADOW_FS=`#version 300 es
precision highp float;in vec3 vP;uniform float uClipX,uClipSign;out vec4 o;
void main(){if(uClipSign*(vP.x-uClipX)>0.)discard;o=vec4(1.);}`;
const PRE_STATIC_FS=`#version 300 es
precision highp float;out vec4 o;void main(){o=vec4(0.);}`;
const PRE_CHAR_FS=`#version 300 es
precision highp float;in vec3 vP;in vec3 vN;in vec2 vUv;uniform float uClipX,uClipSign;out vec4 o;void main(){if(uClipSign*(vP.x-uClipX)>0.)discard;o=vec4(0.);}`;
const GLOW_VS=STATIC_VS;
const GLOW_FS=`#version 300 es
precision highp float;in vec3 vP;in vec3 vN;in vec2 vUv;out vec4 o;uniform vec3 uColor;uniform float uAlpha;uniform vec3 uCam;
void main(){float dx=abs(vUv.x-.5)*2.;float core=exp(-dx*dx*22.);float halo=exp(-dx*dx*3.5);
  float fade=smoothstep(0.,.08,vUv.y)*smoothstep(1.,.92,vUv.y);
  o=vec4(uColor*(core*.9+halo*.22)*fade*uAlpha,1.);}`;
const QUAD_VS=`#version 300 es
out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const BRIGHT_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uTexel;uniform float uThreshold;
void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2)c+=texture(uTex,vUv+vec2(x,y)*uTexel).rgb;c*=.25;
  float l=max(c.r,max(c.g,c.b));float k=max(l-uThreshold,0.)/max(l,1e-4);o=vec4(c*k,1.);}`;
const DOWN_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uTexel;
void main(){vec3 c=texture(uTex,vUv).rgb*4.;c+=texture(uTex,vUv+uTexel*vec2(-1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(-1,1)).rgb+texture(uTex,vUv+uTexel*vec2(1,1)).rgb;o=vec4(c/8.,1.);}`;
const UP_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uTex;uniform vec2 uTexel;uniform float uK;
void main(){vec3 c=vec3(0);c+=texture(uTex,vUv+uTexel*vec2(-1,0)).rgb+texture(uTex,vUv+uTexel*vec2(1,0)).rgb+texture(uTex,vUv+uTexel*vec2(0,-1)).rgb+texture(uTex,vUv+uTexel*vec2(0,1)).rgb;
  c*=2.;c+=texture(uTex,vUv+uTexel*vec2(-1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(1,-1)).rgb+texture(uTex,vUv+uTexel*vec2(-1,1)).rgb+texture(uTex,vUv+uTexel*vec2(1,1)).rgb;
  c+=texture(uTex,vUv).rgb*4.;o=vec4(c/16.*uK,1.);}`;
const COMP_FS=`#version 300 es
precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D uScene,uBloom;uniform float uExposure,uBloomK,uFade,uVig;
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
void main(){
  vec3 c=texture(uScene,vUv).rgb+texture(uBloom,vUv).rgb*uBloomK;
  c*=uExposure;
  vec2 q=vUv-.5;c*=1.-uVig*dot(q,q)*1.6;
  c=aces(c);c=pow(c,vec3(1./2.2));
  c+=(hash(gl_FragCoord.xy)-.5)/255.;  // fixed-pattern dither: kills banding, no temporal shimmer
  c*=uFade;o=vec4(c,1.);}`;

export class Renderer{
  constructor(canvas,W,H){
    this.W=W;this.H=H;const q=new URLSearchParams(location.search);this.samples=+(q.get('msaa')||4);this.skipPost=q.has('nopost');this.skipShadow=q.has('noshadow');this.noChar=q.has('nochar');this.noStatic=q.has('nostatic');
    const gl=this.gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
    if(!gl)throw new Error('WebGL2 unavailable');
    if(!gl.getExtension('EXT_color_buffer_float'))throw new Error('EXT_color_buffer_float unavailable');
    gl.getExtension('OES_texture_float_linear');
    this.aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    this.progs={static:program(gl,STATIC_VS,STATIC_FS),char:program(gl,CHAR_VS,CHAR_FS),preStatic:program(gl,STATIC_VS,PRE_STATIC_FS),preChar:program(gl,CHAR_VS,PRE_CHAR_FS),shadow:program(gl,SHADOW_VS,SHADOW_FS),glow:program(gl,GLOW_VS,GLOW_FS),
      bright:program(gl,QUAD_VS,BRIGHT_FS),down:program(gl,QUAD_VS,DOWN_FS),up:program(gl,QUAD_VS,UP_FS),comp:program(gl,QUAD_VS,COMP_FS)};
    this.emptyVao=gl.createVertexArray();
    this.makeTargets();this.makeShadow();
  }
  makeTargets(){
    const gl=this.gl,{W,H}=this;
    this.msaa=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.msaa);
    const rbC=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rbC);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,this.samples,gl.RGBA16F,W,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,rbC);
    const rbD=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rbD);gl.renderbufferStorageMultisample(gl.RENDERBUFFER,this.samples,gl.DEPTH_COMPONENT24,W,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rbD);
    this.sceneTex=this.rt(W,H,gl.RGBA16F);this.sceneFbo=this.fbo(this.sceneTex);
    this.bloom=[];let w=W,h=H;for(let i=0;i<5;i++){w=Math.max(2,w>>1);h=Math.max(2,h>>1);const t=this.rt(w,h,gl.RGBA16F);this.bloom.push({tex:t,fbo:this.fbo(t),w,h});}
    this.outTex=this.rt(W,H,gl.RGBA8);this.outFbo=this.fbo(this.outTex);
    this.pixels=new Uint8Array(W*H*4);
  }
  rt(w,h,fmt){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    const base=fmt===gl.RGBA8?[gl.RGBA,gl.UNSIGNED_BYTE]:[gl.RGBA,gl.HALF_FLOAT];
    gl.texImage2D(gl.TEXTURE_2D,0,fmt,w,h,0,base[0],base[1],null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);return t;}
  fbo(tex){const gl=this.gl,f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);return f;}
  makeShadow(){
    const gl=this.gl,S=this.shadowSize=2048;
    this.shadowTex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,S,S,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    for(const [k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]])gl.texParameteri(gl.TEXTURE_2D,k,v);
    this.shadowFbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.shadowTex,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  }
  // ---- resources
  texFromCanvas(canvas,{srgb=true}={}){const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
    gl.generateMipmap(gl.TEXTURE_2D);this.sampler(t,true);return t;}
  sampler(t,repeat){const gl=this.gl;gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    if(this.aniso)gl.texParameterf(gl.TEXTURE_2D,this.aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(+(new URLSearchParams(location.search).get('aniso')||8),gl.getParameter(this.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));}
  async texFromBytes(bytes,mime,{srgb}){const bmp=await createImageBitmap(new Blob([bytes],{type:mime}),{premultiplyAlpha:'none',colorSpaceConversion:'none'});
    const gl=this.gl,t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    gl.texImage2D(gl.TEXTURE_2D,0,srgb?gl.SRGB8_ALPHA8:gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,bmp);gl.generateMipmap(gl.TEXTURE_2D);this.sampler(t,true);bmp.close?.();return t;}
  staticMesh(group){const gl=this.gl,vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const mk=(arr,loc,size)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(arr),gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0);};
    mk(group.p,0,3);mk(group.n,1,3);mk(group.uv,2,2);gl.bindVertexArray(null);return {vao,count:group.p.length/3};}
  async skinnedModel(model){const gl=this.gl,m=model.mesh,vao=gl.createVertexArray();gl.bindVertexArray(vao);
    const mk=(arr,loc,size,type,int)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);if(int)gl.vertexAttribIPointer(loc,size,type,0,0);else gl.vertexAttribPointer(loc,size,type,false,0,0);};
    mk(m.positions,0,3,gl.FLOAT);mk(m.normals,1,3,gl.FLOAT);mk(m.uvs,2,2,gl.FLOAT);mk(m.joints instanceof Uint8Array?m.joints:Uint8Array.from(m.joints),3,4,gl.UNSIGNED_BYTE,true);mk(m.weights,4,4,gl.FLOAT);
    const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.indices instanceof Uint32Array?m.indices:Uint32Array.from(m.indices),gl.STATIC_DRAW);gl.bindVertexArray(null);
    const textures={};for(const [k,im]of Object.entries(model.images))textures[k]=await this.texFromBytes(im.bytes,im.mime,{srgb:k==='base'});
    const nj=model.skin.joints.length,bones=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,bones);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,nj*4,1,0,gl.RGBA,gl.FLOAT,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    return {vao,count:m.indices.length,textures,bones,nj};}
  uploadBones(sk,J){const gl=this.gl;gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,sk.bones);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,sk.nj*4,1,gl.RGBA,gl.FLOAT,J);}
  // ---- frame
  setLighting(P,s){const gl=this.gl,u=P.u;
    gl.uniform1i(u.uNoShadow,new URLSearchParams(location.search).has('triv')?2:(new URLSearchParams(location.search).has('nosmp')?1:0));gl.uniform1i(u.uNL,+(new URLSearchParams(location.search).get('nl')||NL));gl.uniform4fv(u.uSlab,s.slab);gl.uniform4fv(u.uL,s.lights);gl.uniform3fv(u.uLc,s.lightColors);gl.uniform4fv(u.uCool,s.cool);gl.uniform3fv(u.uCoolSky,s.coolSky);gl.uniform3fv(u.uCoolGround,s.coolGround);gl.uniform4fv(u.uCrack,s.crack);gl.uniform3fv(u.uCrackCol,s.crackColor);
    gl.uniform3fv(u.uSky,s.sky);gl.uniform3fv(u.uGround,s.ground);gl.uniform3fv(u.uFogColor,s.fogColor);gl.uniform1f(u.uFogDensity,s.fogDensity);gl.uniform3fv(u.uCam,s.cam);
    gl.uniformMatrix4fv(u.uShadowVP,false,s.shadowVP);gl.uniform1f(u.uShadowStrength,s.shadowStrength);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.shadowTex);gl.uniform1i(u.uShadowMap,6);}
  drawShadow(s,chars){
    const gl=this.gl,P=this.progs.shadow;gl.bindFramebuffer(gl.FRAMEBUFFER,this.shadowFbo);gl.viewport(0,0,this.shadowSize,this.shadowSize);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);gl.colorMask(false,false,false,false);
    gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,3);
    gl.useProgram(P.p);gl.uniformMatrix4fv(P.u.uVP,false,s.shadowVP);gl.uniform1i(P.u.uBones,5);
    for(const c of chars){if(!c.visible)continue;this.uploadBones(c.sk,c.joints);gl.bindVertexArray(c.sk.vao);gl.uniformMatrix4fv(P.u.uPlace,false,c.place);gl.uniform1f(P.u.uClipX,c.clipX);gl.uniform1f(P.u.uClipSign,c.clipSign);gl.drawElements(gl.TRIANGLES,c.sk.count,gl.UNSIGNED_INT,0);}
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true);
  }
  render(s,chars,statics,glow){
    const gl=this.gl,{W,H}=this;
    if(this.noChar)chars=[];if(this.noStatic)statics=[];
    if(!this.skipShadow)this.drawShadow(s,chars);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.msaa);gl.viewport(0,0,W,H);
    gl.clearColor(...s.fogColor,1);gl.clearDepth(1);gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);
    // depth pre-pass: shade every pixel exactly once
    gl.colorMask(false,false,false,false);
    let PP=this.progs.preStatic;gl.useProgram(PP.p);gl.uniformMatrix4fv(PP.u.uVP,false,s.VP);
    for(const g of statics){gl.bindVertexArray(g.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,g.mesh.count);}
    PP=this.progs.preChar;gl.useProgram(PP.p);gl.disable(gl.CULL_FACE);gl.uniformMatrix4fv(PP.u.uVP,false,s.VP);gl.uniform1i(PP.u.uBones,5);
    for(const c of chars){if(!c.visible)continue;this.uploadBones(c.sk,c.joints);gl.uniformMatrix4fv(PP.u.uPlace,false,c.place);gl.uniform1f(PP.u.uClipX,c.clipX);gl.uniform1f(PP.u.uClipSign,c.clipSign);gl.bindVertexArray(c.sk.vao);gl.drawElements(gl.TRIANGLES,c.sk.count,gl.UNSIGNED_INT,0);}
    gl.colorMask(true,true,true,true);gl.depthMask(false);gl.depthFunc(gl.EQUAL);gl.enable(gl.CULL_FACE);
    // static map
    let P=this.progs.static;gl.useProgram(P.p);gl.uniformMatrix4fv(P.u.uVP,false,s.VP);this.setLighting(P,s);gl.uniform1i(P.u.uTex,0);
    for(const g of statics){gl.activeTexture(gl.TEXTURE0);const hasTex=!!g.glTex;if(hasTex)gl.bindTexture(gl.TEXTURE_2D,g.glTex);
      gl.uniform3fv(P.u.uBase,g.base);gl.uniform3fv(P.u.uEmis,g.emis||[0,0,0]);gl.uniform1f(P.u.uEmisK,g.emisK||0);gl.uniform1f(P.u.uUseTex,hasTex?1:0);gl.uniform1f(P.u.uEmisTex,g.emisTex?1:0);gl.uniform2fv(P.u.uRepeat,g.repeat||[1,1]);
      gl.bindVertexArray(g.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,g.mesh.count);}
    // characters
    P=this.progs.char;gl.useProgram(P.p);gl.disable(gl.CULL_FACE);gl.uniformMatrix4fv(P.u.uVP,false,s.VP);this.setLighting(P,s);gl.uniform1i(P.u.uBones,5);
    gl.uniform1i(P.u.uBase,0);gl.uniform1i(P.u.uNormal,1);gl.uniform1i(P.u.uMR,2);
    for(const c of chars){if(!c.visible)continue;this.uploadBones(c.sk,c.joints);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,c.sk.textures.base);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,c.sk.textures.normal||c.sk.textures.base);
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,c.sk.textures.mr||c.sk.textures.base);
      gl.uniform1f(P.u.uHasMR,c.sk.textures.mr?1:0);gl.uniform1f(P.u.uRough,c.rough);gl.uniform1f(P.u.uMetal,c.metal);gl.uniform1f(P.u.uNormalK,c.normalK);
      gl.uniform3fv(P.u.uFill,c.fill);gl.uniform3fv(P.u.uTint,c.tint);
      gl.uniformMatrix4fv(P.u.uPlace,false,c.place);gl.uniform1f(P.u.uClipX,c.clipX);gl.uniform1f(P.u.uClipSign,c.clipSign);
      gl.bindVertexArray(c.sk.vao);gl.drawElements(gl.TRIANGLES,c.sk.count,gl.UNSIGNED_INT,0);}
    // crack glow (additive, depth-tested, no depth write)
    gl.depthFunc(gl.LEQUAL);
    if(glow){P=this.progs.glow;gl.useProgram(P.p);gl.uniformMatrix4fv(P.u.uVP,false,s.VP);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);gl.disable(gl.CULL_FACE);
      gl.uniform3fv(P.u.uColor,glow.color);gl.uniform1f(P.u.uAlpha,glow.alpha);gl.bindVertexArray(glow.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,glow.mesh.count);gl.disable(gl.BLEND);gl.depthMask(true);}
    // resolve
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.msaa);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.sceneFbo);
    gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);
    if(this.skipPost){gl.bindFramebuffer(gl.READ_FRAMEBUFFER,this.sceneFbo);gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.outFbo);gl.blitFramebuffer(0,0,W,H,0,0,W,H,gl.COLOR_BUFFER_BIT,gl.NEAREST);}else this.post(s.post);
  }
  fs(P,src,target,w,h,setup,blend=false){
    const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
    if(blend){gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);}else gl.disable(gl.BLEND);
    gl.useProgram(P.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,src);gl.uniform1i(P.u.uTex,0);setup&&setup(P.u);gl.bindVertexArray(this.emptyVao);gl.drawArrays(gl.TRIANGLES,0,3);gl.disable(gl.BLEND);}
  post(p){
    const gl=this.gl,B=this.bloom,{W,H}=this;
    this.fs(this.progs.bright,this.sceneTex,B[0].fbo,B[0].w,B[0].h,u=>{gl.uniform2f(u.uTexel,1/W,1/H);gl.uniform1f(u.uThreshold,p.threshold);});
    for(let i=1;i<B.length;i++)this.fs(this.progs.down,B[i-1].tex,B[i].fbo,B[i].w,B[i].h,u=>gl.uniform2f(u.uTexel,1/B[i-1].w,1/B[i-1].h));
    for(let i=B.length-1;i>0;i--)this.fs(this.progs.up,B[i].tex,B[i-1].fbo,B[i-1].w,B[i-1].h,u=>{gl.uniform2f(u.uTexel,1/B[i].w,1/B[i].h);gl.uniform1f(u.uK,p.upK);},true);
    this.fs(this.progs.comp,this.sceneTex,this.outFbo,W,H,u=>{gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,B[0].tex);gl.uniform1i(u.uBloom,1);gl.uniform1i(u.uScene,0);
      gl.uniform1f(u.uExposure,p.exposure);gl.uniform1f(u.uBloomK,p.bloom);gl.uniform1f(u.uFade,p.fade);gl.uniform1f(u.uVig,p.vignette);});
  }
  /** raw RGBA of the finished frame, bottom-up */
  readFrame(){const gl=this.gl;gl.bindFramebuffer(gl.FRAMEBUFFER,this.outFbo);gl.readPixels(0,0,this.W,this.H,gl.RGBA,gl.UNSIGNED_BYTE,this.pixels);return this.pixels;}
}
