import * as T from './three.js';
import {track,clamp,randomStream} from './track.js';

// Distance-culled spray behind each rear tire. Deterministic particle ages
// make the effect independent of frame rate and safe to pause.
export class Spray{
  constructor(scene){
    const max=8*2*29,geom=new T.BufferGeometry(),r=randomStream(2853);
    this.samples=Array.from({length:max},()=>[r(),r()-.5,r(),r()]);
    this.pos=new T.BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage);
    this.params=new T.BufferAttribute(new Float32Array(max*2),2).setUsage(T.DynamicDrawUsage);
    geom.setAttribute('position',this.pos);geom.setAttribute('mist',this.params);
    const mat=new T.ShaderMaterial({
      transparent:true,depthTest:true,depthWrite:false,uniforms:{resolution:{value:720}},
      vertexShader:`attribute vec2 mist;uniform float resolution; varying float alpha;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(mist.x*resolution/max(1.,-mv.z),1.,145.);
        alpha=mist.y*smoothstep(.44,2.,-mv.z);
      }`,
      fragmentShader:`varying float alpha;void main(){
        vec2 q=gl_PointCoord*2.-1.;
        float fog=max(0.,1.-dot(q,q));gl_FragColor=vec4(.63,.69,.78,fog*fog*alpha);
      }`
    });
    this.cloud=new T.Points(geom,mat);this.cloud.frustumCulled=false;
    this.cloud.renderOrder=5;scene.add(this.cloud);
  }
  update(race,view,level,height){
    this.active=this.cloud.visible=race.wet&&level>0;
    if(!this.active)return;
    let i=0;
    const n=[0,13,21,29][level];
    for(const car of race.order){
      const speed=clamp((car.u-14)/50);
      if(speed<=0||Math.abs(track.gap(car.s,race.p.s))>85)continue;
      if(car===race.p&&view!=='chase')continue;
      for(let side of [-1,1])for(let j=0;j<n;j++){
        const [phase,lateral,lift,size]=this.samples[i];
        const f=(phase+race.clock*2.43)%1;
        const a=track.frame(car.s-1.92-f*(4+car.u*.119),car.d+side*(.86+f*.54)+lateral*(.32+1.86*f));
        this.pos.setXYZ(i,a.x,.08+(lift*1.32+.23)*speed*f*(1.65-f),a.z);
        this.params.setXY(i,(.18+.33*size+1.3*f),(.078+size*.115)*(1-f)*speed*(car===race.p?.47:1));
        i++;
      }
    }
    this.cloud.material.uniforms.resolution.value=height;
    this.cloud.geometry.setDrawRange(0,i);
    this.pos.needsUpdate=this.params.needsUpdate=true;
  }
}
