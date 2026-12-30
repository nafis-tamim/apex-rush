import * as T from './three.js';
import {track,clamp,TAU,timeString} from './track.js';
import {group,standard,basic,texture,part,box,panel,beam,tube,ball,shell,instance,stencil,shadowTexture} from './geometry.js';

const pi=Math.PI,ink=0x0d1018;
const alloy=standard(0x8793a4,.26,.79),black=standard(ink,.46,.35),cold=standard(0x202738,.24,.36),
  visor=standard(0x9a5b1e,.08,.84),white=standard(0xfafaff,.29,.2),leather=standard(0x242834,.79,0);
let kit;
function materials(){
  const weave=texture(256,256,(c,w,h,r)=>{
    c.fillStyle='#11141b';c.fillRect(0,0,w,h);
    for(let i=0;i<32;i++)for(let j=0;j<32;j++){
      c.save();c.translate(i*8+4,j*8+4);if((i+j)%4<2)c.rotate(pi/2);
      for(let y=-4;y<4;y++){
        const lum=32+Math.sin((y+4)*.37)*25+r()*6;
        c.fillStyle='rgb('+lum+','+(lum+3)+','+(lum+10)+')';c.fillRect(-4,y,8,1);
      }c.restore();
    }
  });
  weave.repeat.set(2.75,2.75);
  const carbon=standard(0xffffff,.37,.34,{map:weave});
  const tread=texture(1024,256,(c,w,h,r)=>{
    c.fillStyle='#20232a';c.fillRect(0,0,w,h);
    for(let i=0;i<22000;i++){
      c.fillStyle=r()>.52?'rgba(190,188,180,.048)':'rgba(0,0,0,.2)';
      c.fillRect(w*r(),h*r(),4+65*r(),.2+1.6*r());
    }
    for(let i of [9,13,126,244,248]){c.fillStyle='#0d0e11';c.fillRect(0,i,w,1)}
  });
  const tire=standard(0xffffff,.49,.033,{map:tread,bumpMap:tread,bumpScale:.009});
  const side=texture(512,512,(c,w,h)=>{
    c.translate(256,256);
    const ring=(r,width,color)=>{c.beginPath();c.arc(0,0,r,0,TAU);c.strokeStyle=color;c.lineWidth=width;c.stroke()};
    c.fillStyle='#131519';c.fillRect(-256,-256,w,h);
    for(const r of [245,242,231,213,171,160,147])ring(r,2,'#313237');
    ring(223,7,'#fe8b25');ring(173,2,'#d66421');
    c.fillStyle='#ff942b';c.font='900 33px Arial';c.textAlign='center';
    for(let n=0;n<2;n++){
      c.save();c.rotate(pi*n-.66);
      for(let ch of 'V E L O X'){c.fillText(ch,0,-186);c.rotate(.156)}
      c.restore();
    }
    ring(149,4,'#69717d');ring(124,28,'#090c10');
    for(let i=0;i<22;i++){c.rotate(TAU/22);c.fillStyle='#36393e';c.fillRect(-5,-143,10,102)}
    ring(53,17,'#303338');ring(34,6,'#b7b7b7');ring(20,14,'#151820');
  });
  const sidewall=standard(0xffffff,.47,.11,{map:side});
  const profile=[[0,-.50],[.90,-.50],[.948,-.483],[.982,-.44],[.998,-.36],[1,.36],[.982,.44],[.948,.483],[.90,.50],[0,.50]];
  const tireGeo=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),52);
  const diskGeo=new T.CircleGeometry(.34,48);
  const under=basic(0xffffff,1,{transparent:true,map:shadowTexture(),depthWrite:false,opacity:.92});
  const number=basic(0xffffff,1,{map:stencil('27','#ffffff','rgba(0,0,0,0)',256,192),transparent:true,depthWrite:false});
  const brand=basic(0xffffff,1.4,{map:stencil('A P E X   /   R U S H','#f0f3fc','#121622')});
  return {carbon,tire,tireGeo,diskGeo,sidewall,under,brand,number};
}
function wheel(g,sign,front){
  const {tire,tireGeo,diskGeo,sidewall}=kit;
  const hub=group(g,.861*sign,.362,front?-1.57:1.63);
  const spin=group(hub);
  part(spin,tireGeo,tire,0,0,0,.366,front?.33:.412,.366,0,0,pi/2);
  for(const s of [-1,1])part(spin,diskGeo,sidewall,(front?.166:.207)*s,0,0,1,1,1,0,s*pi/2);
  return {hub,spin,front};
}
function buildWheel(g,paint){
  const base=group(g,0,.813,-.09),rig=group(base),{carbon}=kit;
  base.rotation.x=-.21;
  box(rig,carbon,0,0,0,.331,.199,.039);
  const labels=texture(512,256,(c,w,h)=>{
    c.fillStyle='#121723';c.fillRect(0,0,w,h);
    c.fillStyle='#f0f7ff';c.font='bold 26px sans-serif';c.textAlign='center';
    for(let i=0;i<3;i++){
      const x=95+161*i;c.fillText(['STRAT','MODE','BIAS'][i],x,38);
      for(let j=0;j<13;j++){
        const a=3.14+j*.26;c.fillStyle=j<8?'#cccccc':'#f55927';
        c.fillRect(x+Math.cos(a)*66,148+Math.sin(a)*88,5,14);
      }
    }
  });
  panel(rig,basic(0xffffff,1.1,{map:labels}),0,-.078,.021,.219,.048);
  const bolts=standard(0x8b96a0,.36,.64);
  for(const sign of [-1,1])for(const sy of [-1,1]){
    part(rig,ball,bolts,.155*sign,.09*sy,.02,.005,.005,.004);
    part(rig,ball,black,.155*sign,.09*sy,.023,.002,.002,.0014);
  }
  box(rig,cold,0,.006,.014,.219,.134,.016);
  const dash=texture(640,352,()=>{});
  dash.wrapS=dash.wrapT=T.ClampToEdgeWrapping;dash.minFilter=T.LinearFilter;dash.generateMipmaps=false;
  panel(rig,basic(0xffffff,1.15,{map:dash}),0,.005,.023,.206,.114);
  const keyColors=[0x00dcf0,0xffb921,0xf8383e,0x44df75,0x2a63fe];
  for(const s of [-1,1]){
    tube(rig,leather,[[s*.14,.084,0],[s*.193,.081,.003],[s*.205,.06,.005],[s*.203,-.074,.003],[s*.17,-.094,0],[s*.133,-.084,0]],.021);
    for(let j=0;j<5;j++){
      const x=s*(j%2===0?.134:.146),y=.076-j*.035;
      part(rig,ball,alloy,x,y,.021,.013,.013,.007);
      part(rig,ball,basic(keyColors[s>0?4-j:j],1.18),x,y,.026,.0097,.0097,.006);
    }
    // Paddles, thumb rollers and the driver's stitched racing gloves.
    box(rig,alloy,.161*s,0,-.044,.032,.16,.007);
    box(rig,black,.119*s,0,.024,.013,.057,.008);
    for(let i=0;i<5;i++)box(rig,alloy,.119*s,.01*i-.02,.029,.012,.0015,.002);
    const hand=group(rig,.218*s,-.009,.021);
    part(hand,ball,leather,0,-.01,0,.047,.078,.048,0,0,-s*.16);
    part(hand,ball,paint,.012*s,-.01,.018,.037,.066,.036,0,0,-s*.15);
    for(let i=0;i<4;i++){
      part(hand,ball,leather,-s*.013,.046-i*.026,-.022,.039,.019,.033);
      part(hand,ball,paint,-s*.012,.052-i*.026,-.019,.039,.012,.032);
    }
    part(hand,ball,leather,-.031*s,.019,.028,.019,.041,.025,.35,0,s*.51);
    part(hand,ball,paint,-.034*s,.031,.032,.015,.027,.022,.35,0,s*.51);
    for(let i=0;i<3;i++)box(hand,white,.009*s,.019-i*.012,.054,.031,.004,.001,0,0,s*.18);
    beam(hand,leather,[0,-.055,0],[s*.11,-.227,.17],.049,.061);
    beam(hand,paint,[s*.022,-.084,.03],[s*.035,-.110,.06],.057);
    beam(hand,white,[s*.026,-.094,.04],[s*.029,-.099,.046],.058);
  }
  for(let i=-1;i<2;i++){
    const x=i*.07;
    part(rig,ball,alloy,x,-.076,.021,.021,.021,.009);
    part(rig,ball,black,x,-.076,.026,.018,.018,.009);
    box(rig,basic(keyColors[i+2],1.5),x,-.071,.035,.006,.018,.002,0,0,i*.48);
  }
  const lights=Array.from({length:15},(_,i)=>part(rig,ball,basic(0x32373a),.014*(i-7),.085,.022,.0054,.0054,.0054));
  instance(rig);
  let last='';
  function update(race){
    const p=race.p;
    rig.rotation.z=-clamp(p.steer*10.3,-1.8,1.8);
    let speed=Math.round(p.u*3.6),rpm=Math.round(p.rpm/100)*100,ers=Math.round(100*p.energy);
    let key=[speed,p.gear,rpm,ers,Math.floor(race.lapTime*10)].join();
    if(last===key)return;last=key;
    const c=dash.image.getContext('2d');
    c.fillStyle='#030614';c.fillRect(0,0,640,352);
    const label=(text,x,y,size,color='#f4faff')=>{
      c.textAlign='center';c.font='bold '+size+'px Arial, sans-serif';c.fillStyle=color;c.fillText(text,x,y);
    };
    c.fillStyle=p.deploy?'#f95714':'#09439a';c.fillRect(0,0,640,50);
    label('L'+race.lap+'    '+timeString(Math.floor(race.lapTime*10)/10).slice(0,-2)+'   P'+race.place,320,38,38);
    label(p.gear,320,245,228,'#f9fdfd');label(speed,116,182,94,'#73ffbd');
    label('KM/H',112,231,34);label(rpm,520,160,51,'#fee057');label('RPM',520,212,33);
    c.fillStyle='#202938';c.fillRect(16,281,608,55);c.fillStyle=p.deploy?'#f56b19':'#12cbb2';c.fillRect(16,281,608*p.energy,55);
    label('ERS '+ers+'%',320,324,42,'#050a12');
    dash.needsUpdate=true;
    lights.forEach((l,i)=>l.material.color.set(rpm>7900+i*405?(i<5?0x23ff90:i<10?0xff2520:0x488dff):0x252a33).multiplyScalar(3));
  }
  return {base,update};
}

export function buildCar(scene,color,hero=false,mirrorMap=null){
  if(!kit) kit=materials();
  const {carbon,under,brand,number}=kit;
  const root=group(scene),body=group(root),solid=group(body);
  const paint=standard(color,.238,.33),trim=standard(0xe9ecff,.32,.28);
  panel(root,under,0,.022,0,3.65,6.65,-pi/2);
  const wheels=[];
  // Survival cell, nose and raised engine cover.
  shell(solid,paint,[[-2.85,.222,.046,.051],[-2.69,.246,.135,.082],[-2.3,.326,.15,.09],
    [-1.63,.476,.176,.143],[-1.04,.55,.246,.167],[-.61,.55,.306,.195],[-.29,.50,.36,.217],
    [.28,.38,.376,.235],[.85,.44,.368,.269],[1.52,.356,.23,.235],[2,.335,.14,.115]]);
  shell(solid,paint,[[.67,.635,.266,.202],[.815,.793,.273,.26],[.929,.826,.229,.355],[1.19,.769,.196,.332],
    [1.6,.64,.13,.289],[2,.478,.074,.207],[2.17,.427,.027,.089]]);
  part(solid,ball,black,0,1.045,.886,.132,.098,.061);
  for(const s of [-1,1]){
    tube(solid,carbon,[[.06*s,1.155,.98],[.072*s,1.085,1.16],[.06*s,.992,1.4],[.038*s,.81,1.8]],.023,14);
    tube(solid,white,[[.087*s,1.134,.99],[.099*s,1.075,1.16],[.082*s,.98,1.4],[.057*s,.8,1.8]],.009,14);
  }
  box(solid,black,0,1.199,1,.038,.081,.057);
  box(solid,paint,0,1.24,1,.305,.042,.074);
  box(solid,carbon,0,.109,.31,1.86,.06,2.2);
  box(solid,black,0,.19,1.7,1.36,.16,1.29,-.12);
  for(let i=-4;i<=4;i++)box(solid,black,i*.14,.175,2.09,.018,.252,.612,-.12);
  const halo=group(body);
  tube(halo,carbon,[[-.355,.7,.65],[-.387,.998,.35],[-.34,1.174,-.25],[-.223,1.206,-.526],[0,1.187,-.624],[.223,1.206,-.526],[.34,1.174,-.25],[.387,.998,.35],[.355,.7,.65]],.034,52);
  tube(halo,carbon,[[0,.715,-.84],[0,.84,-.807],[0,1.115,-.699],[0,1.187,-.624]],.024);
  const driver=group(body);
  part(driver,ball,black,0,.714,.255,.226,.27,.187);
  part(driver,ball,paint,0,.952,.297,.168,.157,.183);
  part(driver,ball,black,0,.971,.275,.177,.071,.193);
  part(driver,ball,visor,0,.968,.232,.166,.063,.172);
  for(const s of [-1,1]){
    const pod=group(solid,.54*s,0,.05);
    shell(pod,paint,[[-.63,.526,.116,.064],[-.48,.438,.293,.155],[-.16,.448,.323,.215],
       [.45,.422,.294,.206],[1.1,.354,.229,.151],[1.46,.29,.108,.079]]);
    part(pod,ball,carbon,0,.456,-.47,.246,.115,.082);
    tube(solid,carbon,[[.273*s,.705,-.665],[.337*s,.69,-.254],[.378*s,.685,.32],[.32*s,.736,.66]],.073);
    tube(solid,carbon,[[.294*s,.771,-.595],[.323*s,.772,-.24],[.36*s,.767,.31],[.31*s,.817,.65]],.006);
    tube(solid,paint,[[.284*s,.744,-.625],[.334*s,.756,-.24],[.372*s,.751,.31],[.31*s,.794,.65]],.019);
    tube(solid,trim,[[.124*s,.282,-2.683],[.151*s,.456,-2.147],[.175*s,.573,-1.58],[.235*s,.67,-1.02],[.274*s,.725,-.675]],.007);
    // Mirrors and exposed wishbones.
    beam(solid,carbon,[.29*s,.693,-.485],[.568*s,.797,-.377],.012);
    beam(solid,carbon,[.48*s,.539,-.54],[.575*s,.795,-.377],.009);
    box(solid,paint,.574*s,.812,-.381,.206,.081,.079,0,-s*.155);
    box(solid,black,.574*s,.815,-.342,.197,.073,.012,0,-s*.155);
    if(mirrorMap){
      const mat=basic(0xffffff,.88,{map:mirrorMap});
      const mirror=panel(solid,mat,.573*s,.815,-.332,.18,.06,0,-s*.155);
      const geo=mirror.geometry=mirror.geometry.clone(),uv=geo.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setX(i,(s<0?1:.5)-uv.getX(i)*.5);
    }
    for(const front of [true,false]){
      let z=front?-1.57:1.63;
      if(hero)wheels.push(wheel(root,s,front));
      else{
        part(solid,kit.tireGeo,kit.tire,.861*s,.362,z,.366,front?.33:.412,.366,0,0,pi/2);
        part(solid,kit.diskGeo,kit.sidewall,(front?1.027:1.068)*s,.362,z,1,1,1,0,s*pi/2);
      }
      panel(root,under,s*.861,.024,z,.73,1.07,-pi/2);
      for(const layer of [0,.218]){
        for(const j of [-1,1])beam(solid,carbon,[.129*s,.248+layer,z+j*.46],[s*.737,.239+layer,z],.019,.032);
      }
      beam(solid,alloy,[.175*s,.536,z+.278],[s*.725,.198,z-.04],.014);
      beam(solid,carbon,[.195*s,.39,z+.41],[s*.732,.338,z+.122],.021);
      part(solid,ball,black,s*.695,.356,z,.086,.18,.156);
    }
    // Front wing stack, rear endplates and rain lights.
    box(solid,carbon,s*.145,.19,-2.565,.019,.203,.184);
    for(let i=0;i<4;i++)box(solid,i===3?paint:carbon,s*.512,.108+i*.047,-2.708+i*.112,.992,.029,.171,-.245,0,-s*.054);
    box(solid,carbon,s*1.007,.19,-2.52,.036,.268,.595,-.134);
    box(solid,paint,s*1.029,.211,-2.529,.013,.083,.543,-.134);
    beam(solid,carbon,[.155*s,.275,2.064],[.194*s,.882,2.225],.035,.061);
    box(solid,carbon,s*.55,.781,2.179,.035,.442,.485,-.082);
    box(solid,paint,s*.553,.943,2.135,.046,.162,.42,.062);
    box(solid,basic(0xff2512,3.2),s*.55,.781,2.426,.034,.134,.016);
  }
  box(solid,carbon,0,.745,2.16,1.09,.058,.471,.2);
  box(solid,paint,0,.85,2.284,1.094,.086,.182,.416);
  box(solid,carbon,0,.941,2.351,1.09,.14,.092,.067);
  panel(solid,brand,0,.937,2.399,1.064,.136,.073);
  const stop=basic(0xff1608,2.2);box(solid,stop,0,.34,2.373,.1,.188,.026);
  if(hero)panel(solid,number,0,.633,-1.57,.22,.21,-pi/2-.193);
  const wheelDisplay=hero?buildWheel(body,paint):null;
  if(hero){
    box(wheelDisplay.base,carbon,0,-.219,.063,.67,.17,.31);
    box(wheelDisplay.base,carbon,0,-.183,.162,.44,.134,.118);
  }
  instance(solid);instance(driver);
  // Combine the identical tire shadows, leaving all moving parts independent.
  const shadows=group(root);
  for(const o of root.children.slice())if(o.material===under)shadows.add(o);
  instance(shadows);
  let rotation=0;
  const proxy=group(root);
  if(!hero){
    box(proxy,paint,0,.401,0,1.64,.43,2.5);
    box(proxy,paint,0,.753,.53,.53,.57,1.28);
    box(proxy,black,0,.35,-1.57,1.99,.62,.65);
    box(proxy,black,0,.35,1.64,2.065,.68,.71);
    box(proxy,paint,0,.32,-1.76,.36,.26,1.48);
    box(proxy,black,0,.16,-2.5,1.98,.16,.42);
    box(proxy,black,0,.858,2.12,1.15,.236,.44);
    box(proxy,stop,0,.34,2.26,.13,.187,.031);
    instance(proxy);
  }
  function detail(far){
    if(hero)return;
    body.visible=!far;proxy.visible=far;shadows.visible=!far;
  }
  function move(p,race,view,dt){
    const a=track.frame(p.s,p.d);
    root.position.set(a.x,0,a.z);root.rotation.y=-a.h-p.yaw;
    stop.color.setHex(0xff1909).multiplyScalar(p.brake>.12?7:1.3);
    if(!hero)return;
    const vibration=(Math.abs(p.d)>track.half?.017:.002)*Math.sin(p.s*3.3)*clamp(p.u/12);
    body.position.y=vibration+Math.sin(p.s*1.83)*p.impact*.02;
    body.rotation.x=p.ax*.00094;
    body.rotation.z=p.ay*.00086;
    driver.visible=view!=='cockpit';
    wheelDisplay.base.visible=view==='cockpit';
    if(wheelDisplay.base.visible)wheelDisplay.update(race);
    rotation=(rotation-dt*p.u/.366)%TAU;
    for(let w of wheels){
      w.spin.rotation.x=rotation;
      w.hub.rotation.y=w.front?-p.steer:0;
    }
  }
  return {root,body,halo,move,detail};
}
