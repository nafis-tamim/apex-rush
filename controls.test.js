import test from 'node:test';
import assert from 'node:assert/strict';
import {Controls} from './input.js';

function rig(){
  let elements=new Map(),handlers={},data=[];
  function element(id){
    if(!elements.has(id))elements.set(id,{
      listeners:{},style:{},classList:{add(){},toggle(){},remove(){}},
      setPointerCapture(){},getBoundingClientRect(){return {left:0,top:0,width:160,height:160}},
      addEventListener(name,call){this.listeners[name]=call}
    });
    return elements.get(id);
  }
  for(let action of ['left','right','gas','brake','boost']){
    const b=element(action);b.dataset={action};data.push(b);
  }
  Object.assign(globalThis,{innerWidth:720,matchMedia:()=>({matches:true}),
    screen:{orientation:{angle:0}},document:{getElementById:element,querySelectorAll:q=>q==='[data-action]'?data:[]},
    window:{addEventListener:(k,v)=>handlers[k]=v,removeEventListener:k=>delete handlers[k],isSecureContext:true,DeviceOrientationEvent:class {}}});
  const input=new Controls({control:'arrows'},()=>{},()=>{});
  return {element,handlers,input};
}

test('Simultaneous touch pedals, arrows and keyboard release',()=>{
  const {element,handlers,input}=rig();
  const press=id=>({pointerId:id,preventDefault(){}});
  element('gas').listeners.pointerdown(press(1));element('left').listeners.pointerdown(press(2));
  assert.deepEqual(input.read(),{steer:-1,gas:1,brake:0,boost:false});
  element('left').listeners.pointercancel(press(2));assert.equal(input.read().gas,1);assert.equal(input.read().steer,0);
  handlers.keydown({code:'ArrowRight'});assert.equal(input.read().steer,1);
  handlers.blur();assert.equal(input.read().gas,0);assert.equal(input.read().steer,0);
});
test('Wheel tracks clockwise and counterclockwise drags, then centers',async()=>{
  const {element,input}=rig();await input.select('wheel');const b=element('wheelControl');
  b.onpointerdown({pointerId:7,clientX:80,clientY:0});b.onpointermove({pointerId:7,clientX:160,clientY:80});
  assert.ok(input.read().steer>.7);b.onpointerup({pointerId:7});assert.equal(input.read().steer,0);
  b.onpointerdown({pointerId:9,clientX:80,clientY:0});b.onpointermove({pointerId:9,clientX:0,clientY:80});
  assert.ok(input.read().steer<-.7);b.onpointercancel({pointerId:9});assert.equal(input.read().steer,0);
});
test('Simulated orientation calibrates both axes and handles permission denial',async()=>{
  const {element,handlers,input}=rig();await input.select('tilt');
  handlers.deviceorientation({beta:3,gamma:14});assert.equal(input.read().steer,0);
  for(let i=0;i<16;i++)handlers.deviceorientation({beta:3,gamma:37});
  assert.ok(input.read().steer>.8);
  element('tiltControl').onclick();handlers.deviceorientation({beta:3,gamma:37});assert.equal(input.read().steer,0);
  screen.orientation.angle=90;
  handlers.deviceorientation({beta:4,gamma:77});
  for(let i=0;i<12;i++)handlers.deviceorientation({beta:-18,gamma:71});
  assert.ok(input.read().steer<-.7);
  await input.select('arrows');window.DeviceOrientationEvent.requestPermission=async()=>'denied';
  await input.select('tilt');assert.equal(input.options.control,'arrows');
});
