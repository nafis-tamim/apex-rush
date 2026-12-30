import {clamp, mix, signed, track} from './track.js';

export const STEP=1/120;
export const rivals=['KAI','REY','ZEN','ARI','SOL','NOA','RIO'];
export const paints=[0x14dbc0,0xf53847,0x9966ff,0xf9ce37,0x1685ff,0xe8f2ff,0xdd287a];
const gears=[0,100,139,176,211,246,281,312,351];
const kg=806, wheelbase=3.54, frontArm=1.96, rearArm=wheelbase-frontArm;
const tanh=Math.tanh;

export class Race {
  constructor({laps=1, wet=true, assist='sport', difficulty=1}={}){
    Object.assign(this,{laps,wet,assist,difficulty});
    this.clock=0;this.lapTime=0;this.lap=1;this.times=[];this.finished=false;
    this.record=Infinity; this.sector=1;this.flash=0;this.bumps=0;
    this.p={s:laps?-63:-5,d:laps?2.45:0,u:0,v:0,yaw:0,r:0,gear:1,rpm:4200,shift:0,
      throttle:0,brake:0,steer:0,input:0,ax:0,ay:0,slip:0,energy:1,deploy:false,
      target:laps?2.45:0,impact:0,id:'YOU',draft:0};
    this.ai=laps?rivals.map((id,i)=>({
      id,s:-7-i*8,d:i%2?2.45:-2.45,u:0,yaw:0,brake:0,delay:.14+i*.048,
      lane:i%2?2.45:-2.45,pace:(.965-i*.013)*[.77,.916,1.01][difficulty],
      color:paints[i],finishTime:0
    })):[];
    this.order=[...this.ai,this.p];
    this.place=this.order.length;
  }
  recover(){
    const p=this.p;
    p.u=Math.min(p.u,13);p.r=p.yaw=p.v=p.steer=p.input=0;
    const lane=[0,-3,3,-5.8,5.8].find(d=>!this.ai.some(o=>Math.abs(track.gap(p.s,o.s))<7&&Math.abs(d-o.d)<2.4));
    p.target=p.d=lane??0;
  }
  hit(strength){
    if(this.p.impact<.12)this.bumps++;
    this.p.impact=Math.max(this.p.impact,clamp(strength,.18,1));
  }
  drive(dt,input){
    const p=this.p,u=p.u,q=u*u;
    const kerb=Math.abs(p.d)>track.half-.2,off=Math.abs(p.d)>track.half+.95;
    const mu=(this.wet?1.38:1.67)*(off?.56:kerb?.82:1);
    const down=3.08*q, drag=.89*q*(1-p.draft*.18);
    const shiftLoad=clamp(kg*p.ax*.29/wheelbase,-2250,1800);
    const fzF=kg*9.81*rearArm/wheelbase+.44*down-shiftLoad;
    const fzR=kg*9.81*frontArm/wheelbase+.56*down+shiftLoad;
    const gripF=mu*fzF,gripR=mu*fzR;
    const at=track.node(p.s), safe=track.limit(p.s+5,this.wet);
    p.input=mix(p.input,clamp(input.steer||0,-1,1),1-Math.exp(-dt*12));
    const maxSteer=.048+.37/(1+q/175);
    let command=p.input*maxSteer;
    // Preview controller in Sport and Guided. Driver controls lateral line,
    // leaving the front and rear contact patches to generate the actual yaw.
    if(this.assist!=='pro'){
      const guided=this.assist==='guided', look=clamp(7+.42*u,8,33);
      const future=track.frame(p.s+look);
      p.target=clamp(p.target+p.input*dt*Math.min(12,u*.33),-8.8,8.8);
      if(Math.abs(p.input)<.04)p.target*=Math.exp(-dt*(guided?.58:.14));
      const angle=signed(future.h-track.frame(p.s).h);
      const lateral=(p.target-p.d);
      const k=angle/look/(1-future.k*p.d)+1.65*lateral/(look*look)
        -1.85*(p.yaw+Math.atan2(p.v,Math.max(6,u)))/look;
      command=clamp(k*(wheelbase+.00038*q),-maxSteer,maxSteer);
      if(!guided) command+=.13*p.input*maxSteer;
    }
    p.steer=mix(p.steer,command,1-Math.exp(-dt*16));
    const auto=this.assist==='pro'?0:clamp((u-safe*(this.assist==='guided'?.91:.988)+1.3)/3.2);
    p.brake=mix(p.brake,Math.max(input.brake||0,auto),1-Math.exp(-dt*26));
    p.throttle=mix(p.throttle,(input.gas||0)*(1-p.brake),1-Math.exp(-dt*18));
    p.shift=Math.max(0,p.shift-dt);
    if(!p.shift){
      if(u*3.6>gears[p.gear]*.976&&p.gear<8){p.gear++;p.shift=.065}
      else if(p.gear>1&&u*3.6<gears[p.gear-1]*.885){p.gear--;p.shift=.042}
    }
    p.rpm=mix(p.rpm,clamp(u*3.6/gears[p.gear]*14500,3800+3650*p.throttle,14600),1-Math.exp(-dt*25));
    p.deploy=!!(input.boost&&p.throttle>.65&&p.energy>0&&u>12);
    p.energy=clamp(p.energy+dt*(p.deploy?-.123:p.brake*.104+.004));
    const power=(626000+(p.deploy?136000:0))*(.8+.2*clamp(p.rpm/10500));
    const engine=Math.min(15500,power/Math.max(12,u))*p.throttle*(p.shift?.2:1);
    // Combined slip: use longitudinal demand and lateral slip angles together.
    // ABS, traction control and the force ellipse leave grip for steering.
    const aF=p.steer-Math.atan2(p.v+frontArm*p.r,Math.max(u,5));
    const aR=-Math.atan2(p.v-rearArm*p.r,Math.max(u,5));
    const yF=gripF*tanh(aF*15),yR=gripR*tanh(aR*16);
    const longF=Math.sqrt(Math.max(0,gripF*gripF-.94*yF*yF));
    const longR=Math.sqrt(Math.max(0,gripR*gripR-.94*yR*yR));
    const brake=p.brake*(kg*9.81+down)*mu;
    const xF=-Math.min(brake*.56,longF);
    const xR=clamp(engine-brake*.44,-longR,longR);
    const fyF=yF*Math.cos(p.steer)+xF*Math.sin(p.steer);
    const ax=(xF+xR-drag-127-(off?1750:0)-yF*Math.sin(p.steer))/kg;
    const ay=(fyF+yR)/kg;
    p.ax=mix(p.ax,ax,.16);p.ay=mix(p.ay,ay,.16);
    p.u=clamp(u+dt*(ax+p.r*p.v),0,97.4);
    const w=clamp((u-3)/6);
    const yawTarget=u*p.steer/(wheelbase+.00038*q);
    const stability=(this.assist==='pro'?3.6:10)*(yawTarget-p.r)+clamp(p.v*.6,-5,5);
    const dynamicYaw=p.r+dt*((frontArm*fyF-rearArm*yR)/1330-p.r*.48+stability);
    p.r=mix(p.u*Math.tan(p.steer)/wheelbase,clamp(dynamicYaw,-1.95,1.95),w);
    p.v=mix(rearArm*p.r,clamp(p.v+dt*(ay-u*p.r),-13,13),w);
    p.slip=clamp((Math.max(Math.abs(aF),Math.abs(aR))-.045)*8)*w;
    const dx=(p.u*Math.cos(p.yaw)-p.v*Math.sin(p.yaw))/Math.max(.58,1-at.k*p.d);
    const lateral=p.u*Math.sin(p.yaw)+p.v*Math.cos(p.yaw);
    p.s+=Math.max(0,dx)*dt;p.d+=dt*lateral;
    p.yaw=clamp(p.yaw+dt*(p.r-at.k*dx),-1.25,1.25);
    p.impact*=Math.exp(-5*dt);
    const bound=track.wall-1.15;
    if(Math.abs(p.d)>bound){
      const side=Math.sign(p.d);
      p.d=side*(bound-.08);
      this.hit(Math.abs(lateral)/8);
      p.u*=clamp(.94-Math.abs(lateral)*.022,.29,.95);
      p.v=-side*Math.min(2.4,Math.abs(lateral)*.25);
      p.yaw=-side*.065;p.r=0;p.target=side*5;
    }
  }
  bots(dt){
    const p=this.p;
    p.draft=0;
    for(let i=0;i<this.ai.length;i++){
      const a=this.ai[i];
      if(this.clock<a.delay)continue;
      let goal=a.pace*track.limit(a.s+5,this.wet),lane=a.lane+1.05*Math.sin(.013*a.s+i);
      const delta=track.gap(a.s,p.s);
      if(delta>4&&delta<50&&Math.abs(a.d-p.d)<1.9)p.draft=Math.max(p.draft,1-delta/50);
      for(const b of this.order){
        if(a===b)continue;
        const gap=track.gap(b.s,a.s);
        if(gap>0&&gap<27&&Math.abs(a.d-b.d)<2.5){
          lane=b.d+(b.d>0?-3.5:3.5);
          if(gap<12)goal=Math.min(goal,b.u+Math.max(0,gap-6)*.45);
        }
      }
      const accel=clamp((goal-a.u)*2,-(16+.004*a.u*a.u),Math.min(11.5,510/Math.max(a.u,10))-.00063*a.u*a.u);
      a.u=Math.max(0,a.u+accel*dt);a.s+=a.u*dt;
      const change=clamp((lane-a.d)*1.85,-3.5,3.5)*clamp(a.u/18);
      a.d=clamp(a.d+dt*change,-6.3,6.3);
      a.yaw=Math.atan2(change,Math.max(5,a.u));a.brake=accel<-2?.92:0;
      if(!a.finishTime&&a.s>=track.length*this.laps)a.finishTime=this.clock;
    }
    for(let i=0;i<this.order.length;i++)for(let j=0;j<i;j++){
      const a=this.order[i],b=this.order[j];
      const longitudinal=track.gap(a.s,b.s),side=a.d-b.d;
      if(Math.abs(longitudinal)>5.08||Math.abs(side)>2.01)continue;
      const front=longitudinal>0?a:b,back=front===a?b:a;
      const impact=Math.max(0,back.u-front.u);
      if(a===p||b===p)this.hit(.22+impact/16);
      if(Math.abs(longitudinal)>3.3&&Math.abs(side)<1.72){
        back.u=Math.max(0,back.u-impact*.79);front.u+=impact*.21;
        back.s-=Math.min(.12,(5.09-Math.abs(longitudinal))*.6);
      }else{
        const du=(2.03-Math.abs(side))*.5*(Math.sign(side)||1);
        a.d+=du;b.d-=du;
        if(a===p||b===p){p.v+=clamp(du*(a===p?3:-3),-1,1);p.target=p.d}
      }
    }
  }
  tick(input,dt=STEP){
    if(this.finished)return;
    this.clock+=dt;this.lapTime+=dt;this.flash=Math.max(0,this.flash-dt);
    this.drive(dt,input);this.bots(dt);
    this.place=1+this.ai.filter(a=>a.s>this.p.s||a.finishTime).length;
    this.sector=clamp(1+Math.floor(3*(this.p.s/track.length+1-this.lap)),1,3);
    if(this.p.s>=this.lap*track.length){
      this.times.push(this.lapTime);this.record=Math.min(this.record,this.lapTime);this.flash=3;
      if(this.laps&&this.lap>=this.laps)this.finished=true;
      else {this.lap++;this.lapTime=0;this.sector=1}
    }
  }
}
