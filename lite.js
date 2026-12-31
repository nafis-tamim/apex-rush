// Portable renderer for browsers with no WebGL 2 context. The same race,
// track coordinates and controls are used by both paths. Only the drawing
// changes. The atlas was baked from the game's own car meshes and materials.
import {track,wrap,signed,clamp,TAU,randomStream,timeString} from './track.js';

function tile(w,h,draw){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  return c;
}
function skyline(g,w,h){
  const rand=randomStream(597);
  for(let j=0;j<2;j++){
    for(let x=0;x<w;){
      const width=13+Math.floor(rand()*38),height=Math.floor(21+rand()**3*170);
      g.fillStyle=j?'#22293c':'#394052';
      g.fillRect(x,h-height,width,height);
      g.fillStyle=rand()>.57?'#cd8145':'#576780';
      g.fillRect(x,h-height,width,2);
      for(let i=0;i<height-6;i+=6){
        for(let k=0;k<width-4;k+=5){
          g.fillStyle=rand()<.19?(rand()>.51?'#ffbf7d':'#a0acc0'):'#48556d77';
          g.fillRect(x+k+2,h-height+i+5,3,2);
        }
      }
      if(rand()>.7){
        g.fillStyle='#3c3d4e';g.fillRect(x+width/2,h-height-17,2,18);
        g.fillStyle='#fa433c';g.fillRect(x+width/2,h-height-18,2,2);
      }
      x+=width+2+rand()*18;
      if(x>w*.39&&x<w*.46)x=w*.46;
    }
  }
}
function grit(g,w,h){
  const rand=randomStream(27);
  for(let i=0;i<16500;i++){
    g.fillStyle=rand()>.5?'#150e1b28':'#e4ecff19';
    g.fillRect(rand()*w,rand()*h,7*rand(),1);
  }
}
function haze(g,w,h){
  const a=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
  a.addColorStop(0,'#fffffc');a.addColorStop(.1,'#ffedc7af');
  a.addColorStop(.36,'#ffae6235');a.addColorStop(1,'#ff813300');
  g.fillStyle=a;g.fillRect(0,0,w,h);
}
function fade(g,from,to,stops){
  const grad=g.createLinearGradient(0,from,0,to);
  stops.forEach(([s,c])=>grad.addColorStop(s,c));return grad;
}
export class Portable {
  static async load(canvas,sky){
    const image=new Image();
    await new Promise((resolve,reject)=>{
      image.onload=resolve;
      image.onerror=()=>reject(new Error('Car textures could not load. Please reload.'));
      image.src='garage.webp';
    });
    return new Portable(canvas,sky,image);
  }
  constructor(canvas,sky,atlas){
    this.canvas=canvas;
    this.g=canvas.getContext('2d',{alpha:false});
    this.sky=sky;this.atlas=atlas;
    this.city=tile(4096,236,skyline);
    this.noise=tile(256,256,grit);
    this.glow=tile(128,128,haze);
    this.frames=0;this.portable=true;
  }
  configure(set){
    this.set=set;
    this.resize();
  }
  resize(){
    const w=innerWidth,h=innerHeight;
    const cap=({auto:1080000,low:500000,balanced:890000,high:1490000,ultra:2100000})[this.set.quality];
    const d=Math.min(1.6,devicePixelRatio,Math.sqrt(cap/(w*h)));
    this.canvas.width=Math.max(2,Math.round(w*d));this.canvas.height=Math.max(2,Math.round(h*d));
    this.pattern=this.g.createPattern(this.noise,'repeat');
  }
  adapt(){}
  draw(race,view){
    const g=this.g,p=race.p,H=this.canvas.height,W=this.canvas.width,M=W/2;
    this.frames++;
    const chase=view==='chase',nose=view==='nose',wet=race.wet;
    const focus=Math.min(H*(chase?.96:.76),W*1.08)/(1+.00087*p.u);
    const up=chase?2.86:nose?.865:1.085,behind=chase?6.41:nose?-1.12:.465;
    const origin=track.frame(p.s,p.d),heading=origin.h+p.yaw;
    const yaw=heading+clamp(track.node(p.s+15).k*p.u*.09,-.135,.135);
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const cx=origin.x-behind*Math.sin(heading),cz=origin.z+behind*Math.cos(heading);
    const jolts=(p.impact*12+(Math.abs(p.d)>track.half?3:.35))*Math.sin(p.s*3.6);
    const line=H*(chase?.295:.425)+focus*.00095*p.ax+jolts;
    const right=TAU*focus,off=wrap(.415+yaw/TAU,1);
    g.fillStyle='#333e58';g.fillRect(0,0,W,H);
    for(let x=M-off*right;x>-right;x-=right){
      if(x+right>0){
        g.drawImage(this.sky,x,line-right*.265,right+.3,right*.5);
        g.drawImage(this.city,x,line-right*.056,right+.3,right*.056);
      }
    }
    for(let x=M-off*right+right;x<W;x+=right){
      g.drawImage(this.sky,x,line-right*.265,right+.3,right*.5);
      g.drawImage(this.city,x,line-right*.056,right+.3,right*.056);
    }
    g.fillStyle=fade(g,line,H,wet?[[0,'#b99885'],[.12,'#625d68'],[.47,'#3b3e4d'],[1,'#191e2c']]:[[0,'#837779'],[.11,'#5c5a60'],[1,'#31313a']]);
    g.fillRect(0,line,W,H-line);
    const sun=M-focus*signed(yaw);
    if(wet&&Math.abs(sun-M)<W){
      g.save();g.globalAlpha=.64;
      g.drawImage(this.glow,sun-.32*H,line-H*.8,.65*H,H*1.6);
      g.drawImage(this.glow,sun-.09*H,line-H*.56,.18*H,H*1.12);g.restore();
    }
    g.save();const scroll=(p.s*22)%256;g.translate(0,scroll);
    g.fillStyle=this.pattern;g.fillRect(0,line-scroll,W,H-line);g.restore();

    // Project circuit cross-sections from world space. Both edges share
    // a depth floor to keep kerbs and barrier segments connected at the eye.
    function section(s){
      const a=track.frame(s),dx=a.x-cx,dz=a.z-cz;
      const center=dx*cos+dz*sin,depth=dx*sin-dz*cos;
      const nx=a.c*cos+a.f*sin,nz=a.c*sin-a.f*cos;
      return (d,h=0)=>{
        const f=focus/Math.max(.24,depth+d*nz);
        return [M+(center+d*nx)*f,line+(up-h)*f,f,depth+d*nz];
      };
    }
    const poly=(fill,a,b,c,d)=>{
      if(Math.max(a[0],b[0],c[0],d[0])<0||Math.min(a[0],b[0],c[0],d[0])>W||
          Math.min(a[1],b[1],c[1],d[1])>H||Math.max(a[1],b[1],c[1],d[1])<0)return;
      g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.lineTo(c[0],c[1]);g.lineTo(d[0],d[1]);g.closePath();
      g.fillStyle=fill;g.fill();
    };
    const segment=(a,b,color,width)=>{
      g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);
      g.lineWidth=Math.max(.45,width);g.strokeStyle=color;g.stroke();
    };
    const lamp=(a,diameter)=>{
      const [x,y,f,z]=a,w=f*diameter;
      if(z<1||x< -w||x>W+w)return;
      g.drawImage(this.glow,x-w,y-w,2*w,2*w);
      g.fillStyle='#ffffed';g.fillRect(x-.22*w,y-w*.038,w*.44,w*.082);
    };
    const barrier=(a,b,d,lo,hi,color)=>poly(color,a(d,lo),b(d,lo),b(d,hi),a(d,hi));
    const road=(a,b,d,e,color)=>poly(color,a(d),a(e),b(e),b(d));
    const step=track.length/Math.round(track.length/4),base=Math.floor((p.s-behind)/step);
    const cars=race.ai.map((a,i)=>({a,i,gap:track.gap(a.s,p.s)})).filter(v=>v.gap+behind>1.25&&v.gap<220).sort((a,b)=>a.gap-b.gap);
    const vehicle=({a,i,gap})=>{
      const at=section(p.s+gap),[x,y,f,z]=at(a.d);
      if(z<1.8||x< -f*3||x>W+f*3)return;
      const bearing=signed(track.frame(a.s).h+a.yaw-yaw-Math.atan((x-M)/focus));
      const angle=Math.abs(bearing),frame=angle<.102?0:angle<.34?1:angle<.7?2:3;
      const k=focus/Math.max(1.42,z-1.55),w=6.55*k,h=w*118/340;
      const yy=y+(chase?.12:.07)*k;
      g.save();g.translate(x,yy);if(bearing<0)g.scale(-1,1);
      const car=()=>g.drawImage(this.atlas,340*frame,1136+124*i,340,118,-w/2,-h*.798,w,h);
      g.fillStyle='#0b0b19ad';g.beginPath();g.ellipse(0,-.068*k,(1.12+angle*1.62)*k,k*.197,0,0,TAU);g.fill();
      if(wet){g.save();g.globalAlpha=.32;g.scale(1,-.86);car();g.restore()}
      car();
      if(a.brake||wet){
        const dx=-Math.sin(angle)*2.1*k,lamp=a.brake?.16:.075;
        g.fillStyle='#ff230e';g.fillRect(dx-lamp*k/2,-.48*k,k*lamp,.16*k);
        if(wet){g.fillStyle='#ff361451';g.fillRect(dx-.065*k,.18*k,.13*k,1.05*k)}
      }
      g.restore();
    };
    let far=section((base+56)*step);
    for(let n=55;n>=0;n--){
      const s=(base+n)*step,j=wrap(base+n,Math.round(track.length/step));
      const local=track.gap(s,0),a=section(s),b=far;far=a;
      if(b(0)[3]<.5)continue;
      const start=Math.abs(local)<144;
      for(let side of [-1,1]){
        const d=11.2*side,A=a(d),B=b(d);
        if(Math.max(A[0],B[0])< -W*.35||Math.min(A[0],B[0])>W*1.35)continue;
        if(start){
          const roof=side>0?10.7:9;
          barrier(a,b,d,1.1,roof,side>0?'#1e283b':'#323a50');
          barrier(a,b,d,roof-.28,roof,'#eff5fe');
          barrier(a,b,d,roof-1,roof-.78,'#ff6618');
          for(let row=0;row<4;row++){
            const y=2+row*1.17;
            barrier(a,b,d,y,y+.78,side>0?(j%3?'#4d5f77':'#8d7461'):['#bd5936','#546786','#908478'][(j+row)%3]);
            if(side<0)segment(a(d,y+.28),b(d,y+.28),'#222a40',B[2]*.14);
          }
          segment(B,b(d,roof),'#101728',B[2]*.118);
          if(j%2===0)lamp(b(d,roof-.39),2.7);
        }
        road(a,b,side*8.43,d,'#364152');
        road(a,b,side*7.53,side*8.44,j%2?'#f74522':'#ebecf3');
        road(a,b,side*7.32,side*7.53,'#f4f1ee');
        if(wet)barrier(a,b,d,-1.24,0,j%7>4?'#db5e294f':'#18203980');
        barrier(a,b,d,0,1.28,j%7>4?'#f06820':'#111929');
        barrier(a,b,d,.02,.1,'#f04420');
        barrier(a,b,d,1.25,1.34,'#d2e3e6');
        barrier(a,b,d,1.34,3.7,'#0c1d313b');
        segment(B,b(d,3.84),'#5e6877',B[2]*.074);
        segment(a(d,3.68),b(d,3.68),'#263044',B[2]*.056);
        if(n<23){
          segment(a(d,1.33),b(d,3.7),'#bdcad36e',B[2]*.028);
          segment(b(d,1.33),a(d,3.7),'#bdcad36e',B[2]*.028);
        }
        if(j%6===0){
          segment(b(d,3.5),b(d,8.45),'#182136',B[2]*.137);
          segment(b(d,8.39),b(side*8.54,8.82),'#33425c',B[2]*.17);
          lamp(b(side*8.56,8.82),3.24);
          if(wet)lamp(b(side*8.56,-8.5),2.8);
        }
      }
      if(local>=-74&&local< -4&&j%2){
        const dx=j%4===1?-2.45:2.45;
        const edge=section(s+.18);
        road(a,edge,dx-1.3,dx+1.3,'#ffffffb8');
        for(let d of [dx-1.3,dx+1.2])road(a,section(s+1.23),d,d+.1,'#ffffffb8');
      }
      if(j===0){
        const stripe=section(s+.92);
        for(let i=-11;i<11;i++)road(a,stripe,i*.68,i*.68+.68,i%2?'#fcfcff':'#121529');
      }
      if([0,134,271,388,573,681].includes(j)&&a(0)[3]>2.1){
        const [x,y,f]=a(0,6.53);
        poly('#101524',a(-11.3,5.5),a(11.3,5.5),a(11.3,7.58),a(-11.3,7.58));
        segment(a(-11.3,5.54),a(11.3,5.54),'#ff6827',f*.083);
        g.font='italic bold '+Math.max(1,f*1.41)+'px Barlow, sans-serif';
        g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fafbff';g.fillText('A P E X    /    R U S H',x,y,18*f);
      }
      while(cars.length&&cars[cars.length-1].gap>=s-p.s)vehicle(cars.pop());
    }
    if(!nose)this.driver(race,chase,jolts);
    if(p.impact>.05){
      g.fillStyle='rgba(255,45,0,'+p.impact*.21+')';g.fillRect(0,0,W,H);
    }
  }
  driver(race,chase,jolts){
    const g=this.g,p=race.p,W=this.canvas.width,H=this.canvas.height;
    const scale=Math.min(H/768,W/(chase?605:1012));
    g.save();g.translate(W/2,H+4*scale);g.scale(scale,scale);
    if(chase){
      g.save();g.translate(0,-39);
      g.fillStyle='#0b0b19bd';g.beginPath();g.ellipse(0,-81,180,59,0,0,TAU);g.fill();
      if(race.wet){g.save();g.globalAlpha=.33;g.scale(1,-1);g.drawImage(this.atlas,866,753,452,383,-226,-383,452,383);g.restore()}
      g.rotate(p.ay*.0007);
      g.drawImage(this.atlas,866,753,452,383,-226,-383+jolts*.36,452,383);
      if(p.brake>.1){
        g.fillStyle='#ff4123';g.fillRect(-9,-84,18,35);g.globalAlpha=.38;
        g.drawImage(this.glow,-65,-129,130,130);
      }
      g.restore();
    }else{
      g.translate(0,-768);g.translate(0,jolts*.30);g.rotate(-p.ay*.00013);
      const stretch=Math.max(1,W/(scale*1360));
      g.save();g.scale(stretch,1);
      g.drawImage(this.atlas,0,0,1366,363,-683,405,1366,363);
      if(this.set.halo){
        const pillar=H/scale-768;
        g.drawImage(this.atlas,0,363,1366,154,-683,95-pillar*.55,1366,154);
        g.drawImage(this.atlas,0,517,1366,236,-683,248-pillar*.55,1366,237+pillar*.55);
      }
      g.restore();
      g.translate(0,601);g.rotate(clamp(p.steer*8.7,-1.05,1.05));
      for(let side of [-1,1]){
        g.strokeStyle='#131827';g.lineWidth=118;g.beginPath();
        g.moveTo(340*side,159);g.lineTo(560*side,430);g.stroke();
      }
      g.drawImage(this.atlas,0,753,846,288,-423,-121,846,288);
      const label=(s,x,y,size,col='#f8fdff')=>{
        g.font='bold '+size+'px Barlow, sans-serif';g.fillStyle=col;
        g.textAlign='center';g.textBaseline='middle';g.fillText(s,x,y);
      };
      g.fillStyle='#050b1b';g.fillRect(-106,-68,212,119);
      g.fillStyle=p.deploy?'#f45116':'#174090';g.fillRect(-105,-67,210,20);
      label('L'+race.lap+'     '+timeString(race.lapTime).slice(0,-2)+'     P'+race.place,0,-57,15);
      label(p.gear,0,-5,69);label(Math.round(p.u*3.6),-68,-15,33,'#6dffd1');label('KM/H',-68,11,13);
      label(100*Math.round(p.rpm/100),68,-16,20,'#ffe468');label('RPM',68,8,13);
      g.fillStyle=p.deploy?'#f66c28':'#26c6ba';g.fillRect(-101,29,202*p.energy,19);
      label('ERS   '+Math.round(100*p.energy)+'%',0,39,14,'#071427');
      for(let i=0;i<15;i++){
        g.fillStyle=p.rpm>7900+i*405?(i<5?'#1fff90':i<10?'#ff3333':'#518bff'):'#344059';
        g.beginPath();g.arc(-98+14*i,-90,5.6,0,TAU);g.fill();
      }
    }
    g.restore();
  }
}
