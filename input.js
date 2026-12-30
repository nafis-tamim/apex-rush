import {clamp,signed} from './track.js';

const $=id=>document.getElementById(id);
export class Controls{
  constructor(options,notify,save){
    this.options=options;this.notify=notify;this.save=save;
    this.keys=new Set();this.contacts=new Map();this.wheelValue=0;
    this.orientation=null;this.tilt=0;this.zero=null;this.armed=false;
    this.coarse=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
    this.touched=false;
    const wheel=$('wheelControl');
    for(let b of document.querySelectorAll('[data-action]')){
      b.addEventListener('pointerdown',e=>{
        e.preventDefault();b.setPointerCapture(e.pointerId);this.contacts.set(e.pointerId,b.dataset.action);b.classList.add('held');
      });
      const up=e=>{
        this.contacts.delete(e.pointerId);
        if(![...this.contacts.values()].includes(b.dataset.action))b.classList.remove('held');
      };
      for(let type of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(type,up);
    }
    const angle=e=>{
      const b=wheel.getBoundingClientRect();
      return Math.atan2(e.clientY-b.top-b.height/2,e.clientX-b.left-b.width/2);
    };
    wheel.onpointerdown=e=>{
      if(this.pointer!=null)return;
      this.pointer=e.pointerId;wheel.setPointerCapture(e.pointerId);this.prev=angle(e);
    };
    wheel.onpointermove=e=>{
      if(this.pointer!==e.pointerId)return;
      const now=angle(e);
      this.wheelValue=clamp(this.wheelValue+signed(now-this.prev)/1.84,-1,1);
      this.prev=now;this.rotate();
    };
    wheel.onlostpointercapture=wheel.onpointerup=wheel.onpointercancel=e=>{
      if(this.pointer===e.pointerId){this.pointer=null;this.wheelValue=0;this.rotate()}
    };
    window.addEventListener('keydown',e=>{if(!e.metaKey&&!e.ctrlKey&&!e.altKey)this.keys.add(e.code)});
    window.addEventListener('keyup',e=>this.keys.delete(e.code));
    window.addEventListener('blur',()=>this.clear());
    $('race').addEventListener('pointerdown',e=>{
      if(e.pointerType==='touch'&&!this.touched){this.touched=true;this.show()}
    });
    this.onOrientation=e=>{
      if(this.options.control!=='tilt'||e.beta==null||e.gamma==null)return;
      const degrees=screen.orientation?.angle??window.orientation??0;
      if(this.orientation!==degrees){this.orientation=degrees;this.zero=null}
      const raw=degrees===90?e.beta:(degrees===270||degrees===-90)?-e.beta:degrees===180?-e.gamma:e.gamma;
      if(!Number.isFinite(raw))return;
      if(this.zero===null)this.zero=raw;
      const offset=raw-this.zero;
      const steer=Math.sign(offset)*clamp((Math.abs(offset)-1.15)/23);
      this.tilt+=.32*(steer-this.tilt);this.received=true;
    };
    $('tiltControl').onclick=()=>{this.zero=null;this.tilt=0;notify('Steering centered')};
    this.show();
  }
  rotate(){$('wheelControl').style.transform='rotate('+(this.wheelValue*105)+'deg)'}
  clear(){
    this.keys.clear();this.contacts.clear();this.pointer=null;this.wheelValue=0;this.rotate();
    document.querySelectorAll('.held').forEach(b=>b.classList.remove('held'));
  }
  async select(mode){
    clearTimeout(this.sensorTimer);this.clear();
    this.options.control=mode;
    const request=++this.version||1;
    this.version=request;
    if(mode==='tilt'){
      try{
        const Sensor=window.DeviceOrientationEvent;
        if(!Sensor||!window.isSecureContext)throw Error();
        if(typeof Sensor.requestPermission==='function'&&await Sensor.requestPermission()!=='granted')throw Error();
        if(this.options.control!=='tilt'||this.version!==request)return;
        this.tilt=0;this.zero=null;this.received=false;
        window.addEventListener('deviceorientation',this.onOrientation);
        this.armed=true;
        this.notify('Hold your phone steady to center steering');
        this.sensorTimer=setTimeout(()=>{
          if(!this.received&&this.options.control==='tilt'){
            this.select('arrows');this.notify('No motion data. Arrows enabled.');
          }
        },2700);
      }catch{
        if(this.version!==request)return;
        this.options.control='arrows';this.notify('Tilt needs a phone with motion access. Arrows enabled.');
      }
    }else{
      window.removeEventListener('deviceorientation',this.onOrientation);this.armed=false;
    }
    this.save();this.show();
  }
  show(){
    const mode=this.options.control;
    this.touch=this.coarse||this.touched||mode!=='arrows'||innerWidth<=740;
    for(let b of document.querySelectorAll('[data-control]'))b.setAttribute('aria-pressed',String(b.dataset.control===mode));
    $('driving').hidden=!this.touch;
    $('race').classList.toggle('touch',this.touch);
    for(let m of ['arrows','tilt','wheel'])$(m+'Control').hidden=mode!==m;
    $('keys').hidden=this.touch;
  }
  read(){
    const touch=[...this.contacts.values()],key=k=>this.keys.has(k);
    const press=(action,...keys)=>touch.includes(action)||keys.some(key);
    const steer=+press('right','ArrowRight','KeyD')-press('left','ArrowLeft','KeyA');
    return {steer:steer||(this.options.control==='tilt'?this.tilt:this.wheelValue),
      gas:+press('gas','ArrowUp','KeyW'),brake:+press('brake','ArrowDown','KeyS','Space'),
      boost:press('boost','ShiftLeft','ShiftRight','KeyE')};
  }
}

// Interactive engine and road sound. Harmonics follow crankshaft speed.
export class Motor {
  open(){
    try{
      if(this.ctx){this.ctx.resume().catch(()=>{});return}
      const ctx=this.ctx=new AudioContext(),out=this.out=ctx.createGain();
      out.gain.value=0;
      const comp=ctx.createDynamicsCompressor();comp.threshold.value=-16;
      out.connect(comp).connect(ctx.destination);
      const osc=(ratio,gain,type)=>{
        const src=ctx.createOscillator(),volume=ctx.createGain();
        src.type=type;volume.gain.value=gain;src.connect(volume).connect(out);src.start();return {src,ratio,volume,gain};
      };
      this.parts=[osc(.5,.12,'triangle'),osc(1,.095,'sawtooth'),osc(2.98,.12,'triangle'),osc(3.012,.08,'sawtooth'),osc(6,.04,'sine')];
      const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),bytes=buffer.getChannelData(0);
      for(let i=0;i<bytes.length;i++)bytes[i]=Math.random()*2-1;
      const noise=(freq,Q)=>{
        const src=ctx.createBufferSource(),g=ctx.createGain(),filter=ctx.createBiquadFilter();
        g.gain.value=0;src.buffer=buffer;src.loop=true;filter.type='bandpass';filter.frequency.value=freq;filter.Q.value=Q;
        src.connect(filter).connect(g).connect(out);src.start();return g.gain;
      };
      this.wind=noise(736,.51);this.tyre=noise(1700,6);this.hit=noise(146,1.25);
    }catch{this.ctx=null}
  }
  update(p,audible){
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    const change=(node,value,seconds=.038)=>node.setTargetAtTime(value,t,seconds);
    change(this.out.gain,audible?.53:0);
    if(!audible)return;
    for(let o of this.parts){
      change(o.src.frequency,p.rpm/60*o.ratio,.017);
      change(o.volume.gain,o.gain*(.45+.58*p.throttle)*(p.shift?.29:1));
    }
    change(this.wind,clamp(p.u/80)*.21);
    change(this.tyre,p.slip*.23);
    change(this.hit,p.impact*2+(Math.abs(p.d)>7.4?p.u*.004:0),.012);
  }
}
