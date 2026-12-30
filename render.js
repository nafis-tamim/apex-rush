import * as T from './three.js';
import {track,clamp,mix} from './track.js';
import {buildWorld} from './world.js';
import {buildCar} from './car.js';
import {paints} from './physics.js';
import {v3} from './geometry.js';
import {Spray} from './spray.js';

const vertex=`varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const bloom=`varying vec2 vUv;
uniform sampler2D frame;
uniform vec2 texel,sun;
uniform float sunlight;
float peak(vec3 c){return max(max(c.r,c.g),c.b);}
void main(){
  vec3 glow=vec3(0.);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
    vec3 col=texture2D(frame,vUv+vec2(float(i),float(j))*texel*1.25).rgb;
    glow+=col*smoothstep(.91,2.2,peak(col));
  }
  glow/=9.;
  // Occlusion-dependent screen-space integration of scattering toward the sun.
  if(sunlight>.001){
    vec2 path=sun-vUv;
    float fade=exp(-7.*dot(path,path));
    if(fade>.012){
      vec2 at=vUv;
      float amount=0.;
      for(int i=0;i<20;i++){
        at+=path*.048;
        vec3 sampleLight=texture2D(frame,clamp(at,vec2(.002),vec2(.998))).rgb;
        amount+=smoothstep(.71,1.28,sampleLight.r)*clamp(sampleLight.r-sampleLight.b,0.,1.)*(1.-float(i)*.039);
      }
      glow+=vec3(1.,.54,.22)*amount*.078*fade*sunlight;
    }
  }
  gl_FragColor=vec4(glow,1.);
}`;
const blur=`varying vec2 vUv; uniform sampler2D source; uniform vec2 direction;
void main(){
  vec3 b=texture2D(source,vUv).rgb*.227027;
  b+=(texture2D(source,vUv+direction*1.384615).rgb+texture2D(source,vUv-direction*1.384615).rgb)*.316216;
  b+=(texture2D(source,vUv+direction*3.230769).rgb+texture2D(source,vUv-direction*3.230769).rgb)*.070270;
  gl_FragColor=vec4(b,1.);
}`;
const composite=`varying vec2 vUv;
uniform sampler2D frame,glow;
uniform float motion,vignette,brightness,fx;
uniform vec2 texel;
vec3 sampleFrame(vec2 q){return texture2D(frame,q).rgb;}
void main(){
  vec2 uv=vUv;
  vec2 d=uv-vec2(.5,.43);
  vec3 c=sampleFrame(uv);
  // Only blur the periphery. Keep the dash and braking markers legible.
  float periphery=smoothstep(.22,.61,length(d))*smoothstep(.13,.35,uv.y);
  if(fx>.0){
    vec3 neighbours=(sampleFrame(uv+texel*vec2(.56,.56))+sampleFrame(uv-texel*vec2(.56,.56)))*.5;
    c=mix(c,neighbours,.15);
    c=mix(c,(c+sampleFrame(uv-d*.018*motion)+sampleFrame(uv-d*.039*motion))/3.,periphery*motion);
    c+=texture2D(glow,uv).rgb*.218;
  }
  c*=brightness*(1.02-.67*dot(d,d));
  c*=vec3(.98,1.01,1.067);
  vec3 mapped=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  float luma=dot(mapped,vec3(.2126,.7152,.0722));
  mapped=mix(vec3(luma),mapped,.962);
  mapped=mapped*.976+vec3(.002,.0038,.007);
  mapped+=vignette*dot(d,d)*vec3(1.,.025,0.);
  gl_FragColor=vec4(max(mapped,vec3(0.)),1.);
  #include <colorspace_fragment>
}`;
const uniform=value=>({value});
const screen=(frag,uniforms)=>new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:frag,depthWrite:false,depthTest:false});
const target=(w,h,type,depthBuffer=true)=>new T.WebGLRenderTarget(w,h,{type,depthBuffer,stencilBuffer:false});
export class Graphics {
  constructor(canvas,map){
    const ctx=canvas.getContext('webgl2',{antialias:false,powerPreference:'high-performance',alpha:false});
    if(!ctx)throw Error('This browser needs WebGL 2. Enable hardware acceleration and try again.');
    this.r=new T.WebGLRenderer({canvas,context:ctx,alpha:false,antialias:false});
    const r=this.r;
    const hdr=r.extensions.has('EXT_color_buffer_float');
    const type=hdr?T.HalfFloatType:T.UnsignedByteType;
    this.frame=target(2,2,type);this.glow=target(2,2,type,false);this.ping=target(2,2,type,false);
    this.reflect=target(2,2,type);this.mirror=target(384,72,T.UnsignedByteType);
    this.scene=new T.Scene();
    this.camera=new T.PerspectiveCamera(67,1,.042,1900);
    this.refCam=this.camera.clone();this.rearCam=new T.PerspectiveCamera(34,5.33,.5,1400);
    this.reflection={reflected:uniform(this.reflect.texture),mirrorVP:uniform(new T.Matrix4()),wetness:uniform(1)};
    this.world=buildWorld(this.scene,map,this.reflection);
    this.hero=buildCar(this.scene,0xff6416,true,this.mirror.texture);
    this.cars=paints.map(p=>buildCar(this.scene,p));
    this.spray=new Spray(this.scene);
    this.post=new T.Scene();
    this.ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2));
    this.post.add(this.quad);this.quad.frustumCulled=false;
    const uniforms={frame:uniform(this.frame.texture),texel:uniform(new T.Vector2()),sun:uniform(new T.Vector2()),sunlight:uniform(1)};
    this.glowMat=screen(bloom,uniforms);
    this.blurMat=screen(blur,{source:uniform(this.glow.texture),direction:uniform(new T.Vector2())});
    this.finishMat=screen(composite,{...uniforms,glow:uniform(this.glow.texture),motion:uniform(0),vignette:uniform(0),brightness:uniform(.855),fx:uniform(1)});
    this.frames=0;this.force=true;this.view='';this.samples=0;
    this.slow=0;this.fast=0;this.smoothDt=.017;
    this.mobile=matchMedia('(pointer: coarse)').matches||innerWidth<850;
    this.hdr=hdr;
  }
  configure(set){
    this.set=set;
    this.level=set.quality==='auto'?(this.mobile?1:2):['low','balanced','high','ultra'].indexOf(set.quality);
    this.force=true;this.slow=0;this.fast=0;this.scale=1;
    this.world.road.roughness=set.wet?.85:1;
    this.resize();
  }
  resize(){
    const lv=this.level,r=this.r,w=innerWidth,h=innerHeight;
    const budget=[625000,1060000,2220000,3990000][lv];
    const ratio=Math.min(Math.sqrt(budget/(w*h)),[1,1.25,1.65,2][lv],devicePixelRatio*(lv===3?1.22:1))*this.scale;
    const W=Math.max(2,Math.floor(w*ratio)),H=Math.max(2,Math.floor(h*ratio));
    r.setSize(W,H,false);
    this.frame.samples=lv===3&&this.hdr?Math.min(4,r.capabilities.maxSamples):0;
    this.frame.setSize(W,H);
    const div=lv>=2?4:5;
    this.glow.setSize(Math.ceil(W/div),Math.ceil(H/div));this.ping.setSize(this.glow.width,this.glow.height);
    this.reflect.setSize(Math.ceil(W*[.22,.32,.45,.64][lv]),Math.ceil(H*[.22,.32,.45,.64][lv]));
    this.glowMat.uniforms.texel.value.set(1/W,1/H);
    this.finishMat.uniforms.fx.value=lv?1:0;
    this.camera.aspect=w/h;
    this.camera.updateProjectionMatrix();this.force=true;
  }
  adapt(dt){
    if(this.set.quality!=='auto'||this.frames<30||dt>.25)return;
    this.smoothDt=mix(this.smoothDt,dt,.06);
    this.slow=this.smoothDt>.036?this.slow+dt:0;this.fast=this.smoothDt<.020?this.fast+dt:0;
    if(this.slow>1.4){
      this.slow=0;
      if(this.scale>.85)this.scale=.81;
      else if(this.level>0){this.level--;this.scale=.95}
      else if(this.scale>.62)this.scale-=.1;
      else return;
      this.resize();
    }else if(this.fast>7.5&&this.scale<1){this.scale=Math.min(1,this.scale+.08);this.fast=0;this.resize()}
  }
  draw(race,view,delta){
    const p=race.p,c=this.camera,r=this.r,sc=this.scene,lv=this.level;
    if(view!==this.view){this.force=true;this.view=view}
    this.frames++;
    const wet=race.wet,dt=Math.min(.085,delta);
    this.hero.move(p,race,view,dt);
    this.hero.halo.scale.y=view==='cockpit'?1.183:1;
    this.hero.halo.position.y=view==='cockpit'?-.131:0;
    this.hero.halo.visible=view!=='cockpit'||this.set.halo;
    for(let i=0;i<this.cars.length;i++){
      const a=race.ai[i],car=this.cars[i];
      car.root.visible=!!a&&Math.abs(track.gap(a.s,p.s))<(lv===0?125:245);
      if(car.root.visible){
        car.detail(Math.abs(track.gap(a.s,p.s))>[24,43,74,109][lv]);car.move(a,race,view,dt);
      }
    }
    this.spray.update(race,view,lv,this.frame.height);
    const f=track.frame(p.s,p.d),rot=f.h+p.yaw;
    const chase=view==='chase',nose=view==='nose';
    const tall=Math.max(0,1.38-c.aspect);
    const dist=chase?6.41+tall*2.45:nose?-1.12:.465;
    const vibration=(Math.abs(p.d)>track.half?.014:.0018)*Math.sin(p.s*3.6)*clamp(p.u/12);
    const xx=Math.sin(rot),zz=Math.cos(rot);
    const height=chase?2.86:nose?.865:1.085;
    const shake=Math.sin(p.s*3.15)*p.impact*.042;
    const look=clamp(track.node(p.s+14).k*p.u*.076,-.106,.106);
    c.position.set(f.x-xx*dist+shake,height+vibration+shake,f.z+zz*dist);
    c.rotation.set((chase?-.211:nose?-.096:-.104)+p.ax*.0011,-rot-look,(chase?0:p.ay*.00089)+shake*.23,'YXZ');
    c.fov=clamp((chase?55:68)+tall*29+p.u*.068,52,102);
    c.updateProjectionMatrix();c.updateMatrixWorld();
    const rear=this.rearCam;
    if(view==='cockpit'&&(this.force||this.frames%[9,5,4,2][lv]===0)){
      rear.position.set(f.x,1.18,f.z);rear.rotation.set(-.082,-rot+Math.PI,0,'YXZ');
      this.hero.root.visible=false;
      this.reflection.wetness.value=0;
      r.setRenderTarget(this.mirror);r.render(sc,rear);
      this.hero.root.visible=true;
    }
    // Project the scene from the camera mirrored about the flat track (y=0).
    // Ground is a separate layer so there is no texture feedback.
    const refl=wet&&lv>0;
    if(refl&&(this.force||lv>1||this.frames%2===0)){
      const v=this.refCam;
      v.position.copy(c.position);v.position.y*=-1;
      const dir=c.getWorldDirection(v3());dir.y*=-1;
      v.up.set(0,1,0).applyQuaternion(c.quaternion);v.up.y*=-1;
      v.lookAt(dir.add(v.position));v.projectionMatrix.copy(c.projectionMatrix);
      v.updateMatrixWorld();this.reflection.mirrorVP.value.multiplyMatrices(v.projectionMatrix,v.matrixWorldInverse);
      this.world.ground.visible=false;
      this.spray.cloud.visible=false;
      this.hero.root.visible=chase;
      r.setRenderTarget(this.reflect);r.render(sc,v);
      this.hero.root.visible=true;this.world.ground.visible=true;this.spray.cloud.visible=this.spray.active;
    }
    this.reflection.wetness.value=refl?1:0;
    this.force=false;
    r.setRenderTarget(this.frame);r.render(sc,c);
    const pass=(mat,out)=>{this.quad.material=mat;r.setRenderTarget(out);r.render(this.post,this.ortho)};
    const settings=this.finishMat.uniforms;
    if(lv>0){
      const sun=v3(.12,.102,-1).normalize();
      const facing=sun.dot(c.getWorldDirection(v3()));
      const projected=sun.multiplyScalar(1000).add(c.position).project(c);
      settings.sun.value.set(projected.x*.5+.5,projected.y*.5+.5);
      settings.sunlight.value=clamp((facing-.65)*4);
      pass(this.glowMat,this.glow);
      const blur=this.blurMat.uniforms;
      blur.source.value=this.glow.texture;blur.direction.value.set(1.32/this.glow.width,0);
      pass(this.blurMat,this.ping);
      blur.source.value=this.ping.texture;blur.direction.value.set(0,1.32/this.glow.height);
      pass(this.blurMat,this.glow);
    }
    settings.motion.value=clamp(p.u/78)*(this.set.motion?1:0);settings.vignette.value=p.impact;
    pass(this.finishMat,null);
  }
}
