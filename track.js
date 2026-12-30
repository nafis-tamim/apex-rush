import { CatmullRomCurve3, Vector3 } from './three.js';

export const TAU = 2 * Math.PI;
export const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
export const mix = (a,b,t) => a+(b-a)*t;
export const wrap = (s,n) => (s%n+n)%n;
export const signed = a => wrap(a+Math.PI,TAU)-Math.PI;
export function randomStream(seed=27){
  return ()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
}
export function timeString(s) {
  if(!Number.isFinite(s)) return '–:––.–––';
  let v=Math.round(s*1000);
  return Math.floor(v/60000)+':'+String(Math.floor(v/1000)%60).padStart(2,'0')+'.'+String(v%1000).padStart(3,'0');
}
// Right-handed XZ world. Model forward is -Z, positive heading turns to the right.
const waypoints = [[0,0],[0,-190],[4,-303],[38,-373],[132,-406],[290,-405],
 [355,-430],[399,-513],[469,-565],[631,-562],[713,-505],[700,-413],
 [596,-352],[503,-291],[510,-222],[607,-171],[716,-119],[745,-26],
 [714,61],[634,123],[499,126],[394,56],[333,65],[286,150],[196,201],
 [75,199],[12,149],[0,75]];
export class Circuit {
  constructor(){
    const spline=new CatmullRomCurve3(waypoints.map(([x,z])=>new Vector3(x,0,z)),true);
    spline.arcLengthDivisions=8192;
    this.length=spline.getLength();
    this.n=Math.ceil(this.length/2);
    this.step=this.length/this.n;
    this.half=7.7;
    this.wall=11.2;
    const sample=i=>spline.getPointAt(wrap(i,this.n)/this.n);
    this.nodes=Array.from({length:this.n},(_,i)=>{
      const a=sample(i),v=sample(i+1).sub(sample(i-1)).normalize();
      return {x:a.x,z:a.z,h:Math.atan2(v.x,-v.z)};
    });
    const head=i=>this.nodes[wrap(i,this.n)].h;
    for(let i=0;i<this.n;i++){
      const k=signed(head(i+5)-head(i-5))/(10*this.step);
      this.nodes[i].k=k;
    }
    this.nodes.push(this.nodes[0]);
    this.profiles=[this.speedProfile(false),this.speedProfile(true)];
  }
  frame(s,d=0){
    const u=wrap(s,this.length)/this.step,i=Math.min(this.n-1,u|0),t=u-i;
    const a=this.nodes[i],b=this.nodes[i+1];
    const h=a.h+signed(b.h-a.h)*t,c=Math.cos(h),f=Math.sin(h);
    return {x:mix(a.x,b.x,t)+d*c,z:mix(a.z,b.z,t)+d*f,h,c,f,k:mix(a.k,b.k,t)};
  }
  node(s){return this.nodes[Math.floor(wrap(s,this.length)/this.step)]}
  gap(a,b){return wrap(a-b+this.length*.5,this.length)-this.length*.5}
  // Backward braking envelope. The forward cap accounts for load from the wings.
  speedProfile(wet){
    const mu=wet?1.27:1.55;
    const v=this.nodes.slice(0,this.n).map(({k})=>
      Math.min(92,Math.sqrt(9.81*mu/Math.max(.0001,Math.abs(k)-mu*.00365))));
    for(let i=2*this.n-1;i>=0;i--){
      const j=i%this.n,next=v[(j+1)%this.n];
      v[j]=Math.min(v[j],Math.sqrt(next*next+2*(mu*9.0+.004*next*next)*this.step));
    }
    return v;
  }
  limit(s,wet){
    return this.profiles[+wet][Math.floor(wrap(s,this.length)/this.step)];
  }
  // Signed corner peaks for braking boards and pace notes.
  turns(){
    const turns=[];
    for(let i=0;i<this.n;i++){
      const k=this.nodes[i].k;
      if(Math.abs(k)<.006)continue;
      let peak=true;
      for(let j=-35;j<=35;j++)if(Math.abs(this.nodes[wrap(i+j,this.n)].k)>Math.abs(k))peak=false;
      if(peak)turns.push({s:i*this.step,k});
    }
    return turns;
  }
}
export const track=new Circuit();
