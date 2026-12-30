import * as T from './three.js';
import {group,standard,basic,texture,part,box,panel,beam,surface,instance,stencil,v3} from './geometry.js';
import {track,randomStream,TAU,clamp} from './track.js';

const PI=Math.PI;
const matWithMap=(map,extra={})=>standard(0xffffff,.73,.09,{map,...extra});
function roadMaps(){
  const grit=texture(1024,1024,(c,w,h,r)=>{
    const px=c.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=4*(x+y*w);
      const rubber=Math.pow(Math.cos((x/w-.5)*PI*4.6),16);
      let n=65+(r()-.5)*38+(r()-.5)*19-10*rubber+3*Math.sin(x*.36)+r()*r()*10;
      if(r()<.019)n*=1.55;
      px.data.set([n,n+2,n+6,255],i);
    }
    c.putImageData(px,0,0);
    for(let i=0;i<1200;i++){
      const x=(r()>.5?.41:.59)*w+(r()-.5)*100;
      c.fillStyle='rgba(5,7,10,.042)';c.fillRect(x,r()*h,1+5*r(),h*r()*.4);
    }
  });
  const rough=texture(512,512,(c,w,h,r)=>{
    c.fillStyle='#acacac';c.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){
      const x=r()*w,y=r()*h,u=4+r()*44,v=2+r()*16;
      const shade=r()>.48?240:45;
      for(let dx of [-w,0,w])for(let dy of [-h,0,h]){
        if(x+dx<-u||x+dx>w+u||y+dy<-v||y+dy>h+v)continue;
        c.fillStyle='rgba('+[shade,shade,shade,.08+r()*.17].join(',')+')';
        c.beginPath();c.ellipse(x+dx,y+dy,u,v,0,0,TAU);c.fill();
      }
    }
  },true);
  const normal=texture(256,256,(c,w,h,r)=>{
    const px=c.createImageData(w,h);
    for(let i=0;i<px.data.length;i+=4)px.data.set([129+r()*52-26,129+r()*60-30,247,255],i);
    c.putImageData(px,0,0);
  },true);
  normal.repeat.set(6,7);grit.anisotropy=8;rough.anisotropy=8;
  return {grit,rough,normal};
}
function roadMaterial(reflection){
  const {grit,rough,normal}=roadMaps();
  const mat=standard(0xffffff,.73,.07,{map:grit,roughnessMap:rough,normalMap:normal,normalScale:new T.Vector2(.28,.28)});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,reflection);
    shader.vertexShader='varying vec4 vReflect; uniform mat4 mirrorVP;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvReflect=mirrorVP*modelMatrix*vec4(transformed,1.0);');
    shader.fragmentShader='varying vec4 vReflect; uniform sampler2D reflected; uniform float wetness;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(wetness>0.0){
        vec2 mirrorUV=vReflect.xy/max(.001,vReflect.w)*.5+.5;
        float wet=1.-smoothstep(.38,.9,texture2D(roughnessMap,vRoughnessMapUv).g);
        vec2 ripple=texture2D(normalMap,vNormalMapUv*.27).rg-.5;
        float edge=smoothstep(0.0,.04,min(min(mirrorUV.y,mirrorUV.x),min(1.-mirrorUV.y,1.-mirrorUV.x)));
        vec3 mirrored=texture2D(reflected,clamp(mirrorUV+ripple*vec2(.026,.074)*(.98-.64*wet),.003,.997)).rgb;
        float fresnel=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight=mix(outgoingLight*.77,mirrored,edge*wetness*(.12+.41*wet)*(.24+.76*fresnel));
      }
      #include <opaque_fragment>`);
  };
  return mat;
}
function strip(parent,mat,x0,x1,y,tile=12){
  const pos=[],uv=[],ind=[];
  const repeat=Math.round(track.length/tile);
  for(let i=0;i<=track.n;i++){
    const a=track.nodes[i],c=Math.cos(a.h),f=Math.sin(a.h);
    for(const x of [x0,x1]){pos.push(a.x+c*x,y,a.z+f*x);uv.push(x===x0?0:1,i/track.n*repeat)}
    if(i){const j=i*2;ind.push(j-2,j-1,j,j,j-1,j+1)}
  }
  return part(parent,surface(pos,uv,ind),mat,0,0,0);
}
function branding(){
  return texture(2048,128,(c,w,h)=>{
    c.fillStyle='#0b101c';c.fillRect(0,0,w,h);
    c.textAlign='center';c.textBaseline='middle';c.font='italic 900 82px Arial,sans-serif';
    for(let i=0;i<3;i++){
      let x=683*i;c.fillStyle=i===1?'#ff641f':'#121825';c.fillRect(x,0,684,128);
      c.fillStyle=i===1?'#0e1421':'#eef7ff';c.fillText(['APEX RUSH','BAYFRONT','V E L O X'][i],x+342,68,530);
      c.fillStyle='#ff6c22';c.fillRect(x,119,683,9);
    }
  });
}
function façade(){
  return texture(512,1024,(c,w,h,r)=>{
    c.fillStyle='#161e31';c.fillRect(0,0,w,h);
    for(let i=0;i<14;i++)for(let j=0;j<32;j++){
      c.fillStyle=r()<.21?(r()>.45?'#ffca8c':'#9fb9de'):['#25344d','#222b3c','#33465b','#222637'][r()*4|0];
      c.fillRect(36*i+3,32*j+5,30,21);
      if(r()<.48){c.fillStyle='rgba(9,12,24,.67)';c.fillRect(36*i+5,32*j+7,12,22)}
    }
    for(let y=0;y<h;y+=128){c.fillStyle='#111729';c.fillRect(0,y,w,3)}
  });
}
function grandstand(){
  return texture(1024,256,(c,w,h,r)=>{
    c.fillStyle='#1c2029';c.fillRect(0,0,w,h);
    const colors=['#e24b26','#aeb9d3','#347ade','#edf2fe','#ff8c13','#232a43','#414658','#11131c','#ededed'];
    for(let j=0;j<14;j++){
      c.fillStyle='#414553';c.fillRect(0,18*j,w,4);
      for(let i=0;i<85;i++){
        let x=i*12+r()*4,y=j*18+r()*5;
        if(i%22<2||r()<.07)continue;
        c.fillStyle=colors[r()*colors.length|0];c.fillRect(x,y+5,10,12);
        c.fillStyle=r()>.5?'#b67657':'#edb896';c.fillRect(x+2,y,6,7);
        c.fillStyle='#221b1c';c.fillRect(x+1,y-1,8,3);
      }
    }
  });
}
function pitTexture(){
  return texture(1024,512,(c,w,h,r)=>{
    c.fillStyle='#333c4c';c.fillRect(0,0,w,h);
    c.fillStyle='#171f32';c.fillRect(0,27,w,155);
    for(let i=0;i<28;i++){
      c.fillStyle=r()<.4?'#373f50':'#677487';c.fillRect(i*38+2,37,32,118);
      c.fillStyle='#ffe6b7';c.fillRect(i*38+2,41,32,5);
    }
    for(let i=0;i<4;i++){
      c.fillStyle=['#e94f30','#1e9cc1','#f59a14','#343bd8'][i];c.fillRect(i*256,185,256,58);
      c.fillStyle='#fff';c.font='italic bold 38px Arial';c.fillText('0'+(i+1)+'   /    PIT',i*256+24,229);
      c.fillStyle='#141620';c.fillRect(i*256+9,254,238,258);
      for(let j=0;j<7;j++){c.fillStyle=j===0?'#f7fbff':'#495365';c.fillRect(i*256+15,267+j*24,222,6)}
      c.fillStyle='#9faaba';c.fillRect(i*256+112,392,8,96);
    }
  });
}
function addSky(scene,map){
  map.colorSpace=T.SRGBColorSpace;
  map.mapping=T.EquirectangularReflectionMapping;
  scene.environment=map;scene.environmentIntensity=1.32;
  scene.environmentRotation.y=1.12;
  const sky=part(scene,new T.SphereGeometry(1500,64,32),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,uniforms:{pano:{value:map}},
    vertexShader:`varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 ray;uniform sampler2D pano;
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(fract(.455+atan(d.x,-d.z)/6.283185),.464+asin(d.y)/3.141593);
        vec3 c=texture2D(pano,uv).rgb;
        float k=dot(d,normalize(vec3(-.25,.1,-1.)));
        c=mix(c,vec3(dot(c,vec3(.22,.62,.16))),.16);
        c*=vec3(.96,.99,1.05);
        c+=vec3(1.,.48,.14)*(4.0*pow(max(0.,k),4500.)+.28*pow(max(0.,k),68.));
        gl_FragColor=vec4(c*.93+.018,1.);
      }`
  }),0,0,0);sky.renderOrder=-5;sky.frustumCulled=false;
  sky.onBeforeRender=(_,scene,camera)=>{sky.position.copy(camera.position);sky.updateMatrixWorld()};
}
export function buildWorld(scene,map,reflection){
  const r=randomStream(921);
  scene.fog=new T.FogExp2(0x9b9bab,.00158);
  const sun=new T.DirectionalLight(0xffe3c2,1.72);sun.position.set(-64,46,-245);scene.add(sun);
  scene.add(new T.HemisphereLight(0xe3eaff,0x96add1,1.68));
  addSky(scene,map);
  const ground=group(scene),road=roadMaterial(reflection);
  panel(ground,standard(0x303340,.88),350,-.16,-210,3200,3200,-PI/2);
  strip(ground,road,-track.half,track.half,0,15);
  const paint=standard(0xf6f6f5,.48),slate=standard(0x303b48,.83),tar=standard(0x263240,.7),
    steel=standard(0x777e8b,.39,.65),dark=standard(0x131a25,.59,.32),red=standard(0xc93724,.6),
    edge=matWithMap(texture(128,512,(c,w,h)=>{
      c.fillStyle='#e84935';c.fillRect(0,0,w,h);
      c.fillStyle='#eee9db';c.fillRect(0,0,w,h/2);
      c.fillStyle='#0002';for(let y=0;y<h;y+=16)c.fillRect(0,y,w,3);
    }));
  for(const side of [-1,1]){
    const band=(mat,a,b,y=0,t=12)=>strip(ground,mat,side>0?a:-b,side>0?b:-a,y,t);
    band(paint,7.39,7.56,.008);band(edge,7.65,8.54,.014,5.22);
    band(tar,8.51,11.7);band(paint,8.69,8.78,.006);
    band(red,10.78,11.19,.007);
  }
  const stripe=matWithMap(texture(1024,128,(c,w,h)=>{
    for(let j=0;j<2;j++)for(let i=0;i<16;i++){
      c.fillStyle=(j+i)%2?'#f2f2f2':'#101018';c.fillRect(64*i,64*j,64,64);
    }
  }));
  panel(ground,stripe,0,.013,0,15.28,1.82,-PI/2);
  const lines=group(ground);
  for(let i=0;i<8;i++){
    let s=-7-i*8,a=track.frame(s,i%2?2.45:-2.45);
    const grid=group(lines,a.x,.016,a.z);grid.rotation.y=-a.h;
    box(grid,paint,0,0,-2.91,3.5,.007,.121);
    for(const side of [-1,1])box(grid,paint,side*1.68,0,-1.88,.1,.006,2);
  }
  instance(lines);
  const sponsors=basic(0xffffff,1.18,{map:branding()});
  const fence=basic(0xb1bfd4,.86,{map:texture(256,128,(c,w,h)=>{
    c.strokeStyle='#a0a3a8';c.lineWidth=1.5;c.beginPath();
    for(let x=-h;x<w+h;x+=14){c.moveTo(x,0);c.lineTo(x+h,h);c.moveTo(x,0);c.lineTo(x-h,h)}
    c.stroke();
  }),transparent:true,opacity:.51,depthWrite:false,side:T.DoubleSide});
  const flood=basic(0xfff3da,4.24),orange=basic(0xff6716,2.35);
  const fabric=basic(0xffffff,1.24,{map:grandstand(),side:T.DoubleSide});
  const pits=basic(0xffffff,1.25,{map:pitTexture()});
  const walls=group(scene),scenery=group(scene),lights=group(scene);
  const intervals=Math.ceil(track.length/6),ds=track.length/intervals;
  const segments=[];
  for(let i=0;i<intervals;i++)for(let side of [-1,1]){
    const s=(i+.5)*ds,a=track.frame(s,side*11.29);
    const len=ds*(1-a.k*side*11.29)+.105;
    const wall=group(walls,a.x,0,a.z);wall.rotation.y=-a.h;
    box(wall,slate,0,.54,0,.3,1.12,len);
    box(wall,steel,0,1.128,0,.34,.064,len);
    box(wall,steel,0,2.569,-len*.5,.076,3.14,.095);
    beam(wall,steel,[0,4.1,-len*.5],[-side*.43,4.74,-len*.5],.047);
    box(wall,steel,-side*.432,4.74,0,.052,.052,len);
    box(wall,steel,0,3.97,0,.04,.04,len);
    panel(wall,fence,0,2.572,0,len,2.92,0,-side*PI/2);
    const ad=panel(wall,sponsors,-side*.159,.56,0,len,1.05,0,-side*PI/2);
    segments.push(ad);
    if(i%5===0){
      const mast=group(lights,a.x,0,a.z);mast.rotation.y=-a.h;
      box(mast,steel,side*.56,6.4,0,.15,12.81,.15);
      beam(mast,steel,[side*.56,12,0],[-side*2.1,13.04,0],.074);
      box(mast,dark,-side*2.18,13,0,.52,.69,3.93);
      for(let j=-2;j<=2;j++)box(mast,flood,-side*2.414,12.8,j*.76,.22,.47,.7,0,0,side*.37);
      box(mast,orange,side*.56,7,0,.168,2.14,.17);
    }
  }
  // Three ad sections form one repeat, without separate shader programs.
  const ads=[0,1,2].map(i=>{const m=sponsors.clone();m.map=sponsors.map.clone();m.map.repeat.x=1/3;m.map.offset.x=i/3;m.map.needsUpdate=true;return m});
  segments.forEach((a,i)=>a.material=ads[Math.floor(i/12)%3]);
  instance(walls);instance(lights);
  for(const [start,end,side,pit] of [[-78,241,-1,false],[-48,183,1,true],[437,600,-1,false],[900,1036,-1,false],[1364,1454,1,false],[2570,2720,-1,false]]){
    for(let s=start;s<end;s+=30){
      const a=track.frame(s,side*20.6),stand=group(scenery,a.x,0,a.z);
      stand.rotation.y=-a.h;
      if(pit){
        box(stand,slate,0,5.6,0,13,11.2,30.5);
        panel(stand,pits,-side*6.56,5.61,0,30.4,11.2,0,-side*PI/2);
        box(stand,steel,-side*6.41,6.9,0,1.24,.15,30.7);
        box(stand,orange,-side*6.56,11.16,0,.17,.118,30.7);
      }else{
        box(stand,slate,0,1,0,17,2,30.6);
        panel(stand,fabric,0,5.34,0,30.5,17.85,-1.132,-side*PI/2);
        box(stand,dark,side*7,5.06,0,1.1,10.1,30.8);
        for(let z of [-14.9,0,14.9]){
          beam(stand,steel,[side*7.8,7,z],[side*6.8,15.54,z],.18);
          beam(stand,steel,[side*6.8,15.54,z],[-side*7.77,12.7,z],.098);
          beam(stand,steel,[side*6.8,12.56,z],[-side*10,12.56,z],.13);
        }
      }
      const h=pit?11.61:12.83;
      box(stand,dark,0,h,0,21,.36,30.9);
      box(stand,paint,-side*10.4,h,0,.32,.57,30.75);
      box(stand,orange,-side*10.61,h,0,.07,.195,30.75);
      for(let j=-1;j<=1;j++)box(stand,flood,-side*8.8,h-.26,j*10,.24,.15,7.3);
    }
  }
  const board=[0,1,2].map(i=>basic(0xffffff,1.13,{map:stencil(String(50*(i+1)),'#141826','#f2f5fc',256,132)}));
  for(const turn of track.turns()){
    if(Math.abs(turn.k)<.009)continue;
    for(let i=0;i<3;i++){
      const side=-Math.sign(turn.k),a=track.frame(turn.s-(i+1)*50,side*10.28);
      box(scenery,dark,a.x,1.32,a.z,.098,2.5,.096);
      panel(scenery,board[i],a.x,2.56,a.z,1.9,1.02,0,-a.h);
    }
  }
  const gantry=basic(0xffffff,1.12,{map:stencil('A P E X    /    R U S H','#ffffff','#101527',1280,160)});
  for(let s of [13,555,1105,1586,2170,2728]){
    const a=track.frame(s),over=group(scenery,a.x,0,a.z);over.rotation.y=-a.h;
    for(let side of [-1,1]){
      box(over,steel,side*11.62,4,0,.76,8,.73);
      beam(over,steel,[side*11.6,4.45,0],[side*8.6,7.5,0],.197);
    }
    box(over,dark,0,7.9,0,24.24,2.62,1.53);
    panel(over,gantry,0,7.94,.783,20,2.5);
    box(over,orange,0,6.61,.79,24.17,.093,.08);
    for(let j=-2;j<=2;j++)box(over,flood,j*4,6.57,0,2,.095,.23);
  }
  instance(scenery);
  skyline(scene,r,flood,orange,steel,dark);
  return {ground,road};
}

function skyline(scene,r,flood,orange,steel,dark){
  const city=group(scene),glass=façade(),windowMat=basic(0xffffff,.76,{map:glass});
  const silver=standard(0x505f75,.26,.61),beacon=basic(0xff1b10,6);
  for(let i=0;i<178;i++){
    const t=TAU*r(),x=370+(550+r()*316)*Math.cos(t),z=-164+(550+r()*428)*Math.sin(t);
    const height=27+Math.pow(r(),2)*166,w=14+r()*37,depth=13+r()*24;
    if(x<55&&x>-90&&z<-410)continue;
    const b=group(city,x,0,z);b.rotation.y=r()*.5;
    box(b,windowMat,0,height/2,0,w,height,depth);
    box(b,silver,0,height+.54,0,w+1.1,1.1,depth+1);
    if(i%2===0){
      box(b,windowMat,0,height,0,w*.75,height*.36,depth*.74);
      box(b,i%6?flood:orange,0,height*1.175,0,w*.77,.56,depth*.77);
      box(b,dark,0,height*1.225,0,.86,height*.135,.86);
      box(b,beacon,0,height*1.301,0,1.55,1.55,1.55);
    }
    if(i%3===0)for(let a of [-1,1])box(b,steel,w*.497*a,height/2,0,1.34,height,depth*1.04);
  }
  instance(city);
  // The Bayfront observation wheel beside the first right-hander.
  const landmark=group(scene,119,0,-244);
  landmark.rotation.y=-.46;
  for(const s of [-1,1]){
    beam(landmark,steel,[s*33,0,0],[0,62,0],1.43);
    part(landmark,new T.TorusGeometry(53,.75,6,96),steel,0,62,s*2);
    part(landmark,new T.TorusGeometry(53,.31,5,96),s<0?flood:orange,0,62,s*2.6);
  }
  for(let i=0;i<36;i++){
    const a=TAU*i/36,x=53*Math.cos(a),y=62+53*Math.sin(a);
    beam(landmark,steel,[0,62,0],[x,y,0],.145);
    box(landmark,dark,x,y-1.4,0,4,3.54,6.79);
    box(landmark,i%2?orange:flood,x,y-1.4,0,4.14,.63,6.86);
  }
  instance(landmark);
  // Lightweight palms, each frond is a tapered folded mesh.
  const palms=group(scene),wood=standard(0x5d4434),frond=standard(0x224637,.82,0,{side:T.DoubleSide});
  const leaf=surface([0,0,0,1,1,-.5,1,1.16,0,1,1,.5,2.6,.84,-.68,2.6,1,0,2.6,.84,.68,4.5,-.53,0],
    Array(16).fill(0),[0,1,2,0,2,3,1,4,2,2,4,5,2,5,6,2,6,3,4,7,5,5,7,6]);
  for(let i=0;i<169;i++){
    const s=253+r()*(track.length-360),side=r()<.5?-1:1;
    const a=track.frame(s,side*(14+r()*28)),h=7+r()*10;
    const palm=group(palms,a.x,0,a.z);
    beam(palm,wood,[0,0,0],[.67,h,0],.236);
    for(let j=0;j<11;j++){
      const l=.76+r()*.63;
      part(palm,leaf,frond,.67,h,0,l,l,l,0,j*2.4+r()*.2,r()*.96-.49);
    }
  }
  instance(palms);
}
