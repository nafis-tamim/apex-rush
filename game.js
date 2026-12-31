import * as T from './three.js';
import {Race,STEP} from './physics.js';
import {track,clamp,mix,timeString,wrap} from './track.js';
import {Controls,Motor} from './input.js';
import {Portable} from './lite.js';
import {Graphics} from './render.js';

const $=id=>document.getElementById(id);
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const defaults={control:'arrows',view:'cockpit',quality:'auto',laps:1,difficulty:1,assist:'sport',wet:true,halo:true,sound:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,guide:true};
function read(key,fallback){try{return JSON.parse(localStorage.getItem('rush.1.'+key))??fallback}catch{return fallback}}
function write(key,value){try{localStorage.setItem('rush.1.'+key,JSON.stringify(value))}catch{}}
const options={...defaults,...read('options',{})};
const save=()=>write('options',options);
const keyForBest=()=>[options.wet?'wet':'dry',options.assist,options.laps?'grid':'solo'].join('.');
let phase='home',race,graphics,count,prev,acc=0,record,flashUntil=0,lastLap,screenName='',noticeHandle,goEnd;
const sound=new Motor(),input=new Controls(options,notify,save);
const views=['cockpit','chase','nose'],modes={0:'Time trial',1:'Sprint',3:'Grand prix',5:'Endurance'};
const turns=track.turns();
const text=(id,value)=>{const el=$(id);value=String(value);if(el.textContent!==value)el.textContent=value};
function notify(message){
  clearTimeout(noticeHandle);text('toast',message);
  noticeHandle=setTimeout(()=>text('toast',''),3000);
}
function sync(){
  text('modeLabel',modes[options.laps]);
  text('lapLabel',options.laps?options.laps+' Lap'+(options.laps>1?'s':''):'Open laps');
  text('fieldLabel',options.laps?'8 Drivers':'Solo');
  $('sound').innerHTML=icon(options.sound?'volume':'mute');
  $('sound').setAttribute('aria-pressed',options.sound);
  input.show();save();
}
function map(canvas,session){
  const w=canvas.width,h=canvas.height,g=canvas.getContext('2d');
  g.clearRect(0,0,w,h);g.save();
  const scale=Math.min((w-33)/944,(h-24)/816);
  const project=(x,z)=>[w*.52+scale*((x-365)*1.15-(z+180)*.14),h*.50+scale*(z+180)];
  g.beginPath();
  for(let i=0;i<track.n;i+=4){const a=track.nodes[i];g.lineTo(...project(a.x,a.z))}
  g.closePath();g.lineJoin='round';g.lineWidth=session?19:12;g.strokeStyle='#04070ab0';g.stroke();
  g.lineWidth=session?8:5.8;g.strokeStyle=session?'#f3f7ffe3':'#e8eefa';g.stroke();
  function point(s,size,color){
    const a=track.frame(s);g.fillStyle=color;g.strokeStyle='#080b11';g.lineWidth=3;
    g.beginPath();g.arc(...project(a.x,a.z),size,0,Math.PI*2);g.fill();g.stroke();
  }
  if(session){
    for(let a of session.ai)point(a.s,8,'#b1d2f8');
    point(session.p.s,13,'#ff671a');
  }else point(0,9,'#ff671a');
  g.restore();
}
map($('trackIcon'));sync();
const fields={
  laps:['Event',[[1,'Sprint • 1 lap'],[3,'Grand Prix • 3 laps'],[5,'Endurance • 5 laps'],[0,'Time trial']]],
  difficulty:['Opponents',[[0,'Club'],[1,'Sport'],[2,'Elite']]],
  wet:['Track surface',[[true,'Wet'],[false,'Dry']]],
  assist:['Driving assists',[['guided','Guided'],['sport','Sport'],['pro','Pro']]],
  view:['Camera',views.map(v=>[v,v])],
  quality:['Graphics',['auto','low','balanced','high','ultra'].map(v=>[v,v])],
  halo:['Cockpit halo',[[true,'Visible'],[false,'Hidden']]],
  motion:['Speed blur',[[true,'On'],[false,'Off']]],
  guide:['Corner cues',[[true,'On'],[false,'Off']]],
  sound:['Engine audio',[[true,'On'],[false,'Off']]]
};
function row(id){
  const [label,list]=fields[id];
  return '<label class="row">'+label+'<select id="pick-'+id+'" data-option="'+id+'">'+list.map(([k,v])=>'<option value="'+k+'" '+(options[id]===k?'selected':'')+'>'+v+'</option>').join('')+'</select></label>';
}
const btn=(id,label,main=false)=>'<button class="'+(main?'primary':'secondary')+'" data-cmd="'+id+'">'+label+(main?icon('next'):'')+'</button>';
const stat=(name,value)=>'<div class="row">'+name+'<strong class="time">'+value+'</strong></div>';
function hideDialog(){
  $('modal').hidden=true;screenName='';$('pane').replaceChildren();
}
function back(){
  if(['settings','setup'].includes(screenName)&&phase==='paused')return dialog('pause');
  if(screenName==='pause')return resume();
  if(screenName==='result')return home();
  hideDialog();
}
const assistInfo={
  guided:'Steer to pick a line. Strong corner braking and centering help you stay on track.',
  sport:'Steer to overtake. Corner braking and light centering help you hold a line.',
  pro:'Control steering and braking yourself. Use short taps at speed. ABS and traction control stay active.'
};
function dialog(name){
  screenName=name;
  let body='',title='';
  if(name==='setup'){
    title='Race setup';
    body=['laps','difficulty','wet','assist','view'].map(row).join('')+
      '<p id="assistInfo">'+assistInfo[options.assist]+'</p>'+btn('back','Ready',true);
  }else if(name==='settings'){
    title='Settings';
    body='<div class="choose">'+$('quickControl').innerHTML+'</div>'+
      ['quality','view','halo','motion','guide','sound'].map(row).join('')+
      '<p id="qualityInfo"></p>'+btn('back','Done',true);
  }else if(name==='pause'){
    title='Race paused';
    body='<div class="micro">Bayfront Circuit &nbsp; / &nbsp; '+modes[options.laps]+'</div>'+
      stat('Current lap',timeString(race.lapTime))+btn('resume','Resume',true)+btn('recover','Recover car')+
      btn('settings','Settings')+btn('restart','Restart race')+btn('exit','Main menu');
  }else if(name==='result'){
    title=options.laps?(race.place===1?'Race won':'Finish  /  P'+race.place):'Session complete';
    body='<div class="micro">Bayfront Circuit &nbsp; / &nbsp; '+modes[options.laps]+'</div>'+
      stat('Total time',timeString(race.clock))+stat('Best lap',timeString(race.record))+stat('Personal best',timeString(record))+
      race.times.slice(-5).map((t,i)=>stat('Lap '+(i+1+Math.max(0,race.times.length-5)),timeString(t))).join('')+
      btn('restart','Race again',true)+btn('exit','Main menu');
  }
  $('pane').innerHTML='<div class="head"><h2 id="dialogTitle">'+title+'</h2><button class="icon" data-cmd="back" aria-label="Close">'+icon('close')+'</button></div>'+body;
  $('modal').hidden=false;$('pane').scrollTop=0;
  if(name==='pause'&&!options.laps&&race.times.length)$('pane').insertAdjacentHTML('beforeend',btn('finish','End time trial'));
  updateHelp();input.show();
}
function updateHelp(){
  if($('assistInfo')){
    text('assistInfo',assistInfo[options.assist]);
    $('pick-difficulty').closest('.row').hidden=!options.laps;
  }
  if(graphics?.portable&&$('qualityInfo')){
    $('pick-motion').closest('.row').hidden=true;
    return text('qualityInfo','WebGL 2 is unavailable. Portable mode uses a lighter renderer. Graphics adjusts resolution.');
  }
  if($('qualityInfo'))text('qualityInfo',({
    auto:'Adjusts resolution and effects to keep the frame rate steady.',
    low:'Reduced resolution with no bloom or wet-track reflections.',
    balanced:'Reduced reflection detail and bloom for mobile GPUs.',
    high:'Full lighting and live wet-track reflections for faster devices.',
    ultra:'Higher resolution, multisampling on supported GPUs and detailed reflections.'
  })[options.quality]);
}
$('pane').onchange=e=>{
  const k=e.target.dataset.option;
  if(!k)return;
  const old=options[k];
  options[k]=typeof old==='number'?+e.target.value:typeof old==='boolean'?e.target.value==='true':e.target.value;
  if(k==='sound'&&options.sound)sound.open();
  sync();updateHelp();
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(b?.dataset.control)input.select(b.dataset.control);
  const cmd=b?.dataset.cmd;
  if(!cmd)return;
  ({back,resume,settings:()=>dialog('settings'),restart:start,exit:home,finish:finish,
    recover:()=>{race.recover();resume()}})[cmd]?.();
});
$('modal').onclick=e=>{if(e.target===$('modal'))back()};
$('settings').onclick=()=>dialog('settings');
$('setup').onclick=()=>dialog('setup');
$('sound').onclick=()=>{options.sound=!options.sound;if(options.sound)sound.open();sync()};
$('full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else if(document.documentElement.webkitRequestFullscreen)document.documentElement.webkitRequestFullscreen();
    else notify('Fullscreen is unavailable in this browser.');
  }catch{notify('Fullscreen is unavailable in this window.')}
};
function pause(){
  if(!['race','grid'].includes(phase))return;
  phase='paused';input.clear();sound.update(race.p,false);dialog('pause');
}
function resume(){
  if(phase!=='paused')return;
  hideDialog();input.clear();if(options.sound)sound.open();
  graphics.configure(options);phase=count>0?'grid':'race';prev=performance.now();requestFrame();
}
function home(){
  phase='home';input.clear();hideDialog();sound.update(race?.p,false);$('home').hidden=false;$('race').hidden=true;
  $('loading').hidden=true;sync();
}
function finish(){
  phase='finished';sound.update(race.p,false);input.clear();dialog('result');
}
function notice(s,ms=1700){
  text('notice',s);flashUntil=performance.now()+ms;
}
function view(){
  if(!['race','grid'].includes(phase))return;
  options.view=views[(views.indexOf(options.view)+1)%3];save();
  notice(options.view+' camera');
}
$('changeView').onclick=view;$('pauseRace').onclick=pause;
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.code==='Escape'){if(screenName)back();else pause();return}
  if(screenName)return;
  if(phase==='home'){if(e.code==='Enter'&&document.activeElement===document.body)start();return}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  if(e.code==='KeyP')pause();
  if(e.code==='KeyC')view();
  if(e.code==='KeyR'&&phase==='race'){race.recover();notice('Car recovered')}
});
window.addEventListener('resize',()=>{input.show();graphics?.resize()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('blur',()=>{if(phase==='race')pause()});
$('screen').addEventListener('webglcontextlost',e=>{e.preventDefault();pause();notify('Graphics interrupted. Reload if the track stays blank.')});
$('screen').addEventListener('webglcontextrestored',()=>{graphics?.resize();notify('Graphics restored')});
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const sky=new T.TextureLoader().load('dusk.webp');
async function start(){
  if(phase==='loading')return;
  phase='loading';hideDialog();input.clear();$('loading').hidden=false;
  if(options.sound)sound.open();
  if(options.control==='tilt'&&!input.armed)input.select('tilt');
  if(input.coarse&&innerWidth<innerHeight)notify('Landscape gives you a wider cockpit view.');
  try{
    await nextPaint();await nextPaint();
    if(!graphics){
      if(!sky.image)await new Promise((resolve,reject)=>{
        const id=setTimeout(()=>reject(Error('Sky texture could not load. Please reload.')),11000);
        const poll=()=>{if(sky.image){clearTimeout(id);resolve()}else if(phase==='loading')setTimeout(poll,80)};
        poll();
      });
      const surface=$('screen');
      const context=surface.getContext('webgl2',{antialias:false,powerPreference:'high-performance',alpha:false});
      graphics=context?new Graphics(surface,sky,context):await Portable.load(surface,sky.image);
    }
    graphics.configure(options);
    race=new Race(options);
    acc=0;count=3.45;lastLap=0;record=read(keyForBest(),Infinity);goEnd=0;
    text('total',options.laps?'/ '+options.laps:'/ ∞');text('field',options.laps?'/ 8':'/ 1');
    text('place',race.place);text('lap',1);text('hint','');text('guide','');text('notice','');
    $('home').hidden=true;$('race').hidden=false;$('signals').hidden=false;
    input.show();
    graphics.draw(race,options.view,0);
    await nextPaint();
    $('loading').hidden=true;phase='grid';prev=performance.now();
    hud(prev);requestFrame();
  }catch(error){console.error(error);home();notify(error.message||'Could not load the circuit.')}
}
$('start').onclick=start;
let frameHandle=0;
function requestFrame(){cancelAnimationFrame(frameHandle);frameHandle=requestAnimationFrame(loop)}
function loop(now){
  if(!['race','grid'].includes(phase))return;
  let delta=Math.max(0,(now-prev)/1000);prev=now;
  const raw=input.read();
  if(phase==='grid'){
    count-=Math.min(delta,.13);
    race.p.rpm=mix(race.p.rpm,raw.gas?10800:4050,.22);
    if(count<=0){phase='race';count=0;goEnd=now+790;$('signals').hidden=true;notice('GO',760)}
  }else{
    acc+=Math.min(delta,.12);
    while(acc>=STEP){race.tick(raw);acc-=STEP}
    if(lastLap!==race.times.length){
      lastLap=race.times.length;
      if(race.record<record){record=race.record;write(keyForBest(),record);notice('Personal best  '+timeString(record),2700)}
      else notice('Lap '+lastLap+'  '+timeString(race.times.at(-1)),2500);
    }
  }
  sound.update(race.p,options.sound);
  graphics.adapt(delta);graphics.draw(race,options.view,delta);
  hud(now);
  if(race.finished){finish();return}
  requestFrame();
}
const pods=document.querySelectorAll('.pods i');
function hud(now){
  const p=race.p;
  if(phase==='grid'){
    pods.forEach((el,i)=>el.classList.toggle('on',count<3.32-.52*i));
    text('readyText',(input.touch?'Hold gas to launch':'Hold ↑ to launch')+(graphics.portable?'  •  Portable graphics':''));
  }
  if(flashUntil<now)text('notice','');
  text('lap',race.lap);text('place',race.place);text('time',timeString(race.lapTime));text('best','Best '+timeString(record));
  if(graphics.frames%3===0||phase==='grid')map($('minimap'),race);
  $('readout').hidden=options.view==='cockpit'&&innerWidth>innerHeight;
  text('speed',Math.round(p.u*3.6));text('gear',p.gear);
  $('rev').firstElementChild.style.width=100*clamp(p.rpm/14500)+'%';
  const energy=$('energy');energy.querySelector('i').style.width=100*p.energy+'%';
  energy.querySelector('i').style.background=p.deploy?'#ff681c':'#4ce8c8';energy.querySelector('span').textContent=Math.round(p.energy*100)+'%';
  $('keys').hidden=input.touch||race.clock>8;
  let marker='';
  if(options.guide&&phase==='race'&&goEnd<now){
    const s=wrap(p.s,track.length),index=turns.findIndex(t=>t.s>s),t=turns[index<0?0:index];
    const distance=wrap(t.s-s,track.length),slow=p.u>track.limit(p.s+12,options.wet)+1;
    if(distance<Math.max(85,p.u*3.15)){
      marker=(slow?'Brake  •  ':'')+(t.k>0?'Right ↗':'↖ Left')+'   '+5*Math.round(distance/5)+' m';
    }
  }
  text('guide',marker);
  text('hint',phase==='race'?(Math.abs(p.d)>8.6?'Off track':p.deploy?'ERS active':p.draft>.22?'Slipstream':p.u<.45&&race.clock>1.3?(input.touch?'Hold gas':'Hold ↑ to drive'):''):'');
}
