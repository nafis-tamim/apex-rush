import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,STEP} from './physics.js';
import {track,timeString,signed} from './track.js';

function run(r,seconds,controls){
  for(let i=0;i<seconds/STEP&&!r.finished;i++)r.tick(controls);
}
test('Circuit is continuous through the timing line',()=>{
  assert.ok(Math.abs(track.length-2978)<1);
  assert.equal(track.turns().length,14);
  for(const d of [0,7,-7]){
    const a=track.frame(-.001,d),b=track.frame(.001,d);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.003);
    assert.ok(Math.abs(signed(a.h-b.h))<.002);
  }
  assert.equal(timeString(59.9999),'1:00.000');
});
for(const wet of [false,true]) for(const assist of ['guided','sport']){
  test(assist+' completes a clean solo lap, wet='+wet,()=>{
    const r=new Race({laps:0,wet,assist});
    for(let i=0;i<110/STEP&&!r.times.length;i++)r.tick({gas:1});
    assert.equal(r.times.length,1);assert.equal(r.bumps,0);
    assert.ok(r.record>40&&r.record<90);
    assert.equal(r.lap,2);assert.equal(r.finished,false);
  });
}
test('Race grids, rivals, lap count and finish lock',()=>{
  for(const laps of [1,3,5]){
    const r=new Race({laps});assert.equal(r.place,8);
    run(r,120*laps,{gas:1});
    assert.ok(r.finished);assert.equal(r.times.length,laps);assert.equal(r.lap,laps);
    assert.ok(r.ai.every(a=>a.s>1800*laps));
    assert.ok(r.place>0&&r.place<=8);
    const end=r.clock;r.tick({gas:1});assert.equal(r.clock,end);
  }
});
test('Pro steers, coasts, brakes and recovers without jumping ahead',()=>{
  for(const dir of [1,-1]){
    const r=new Race({laps:0,assist:'pro'});
    run(r,2,{gas:1});assert.ok(r.p.u>13);
    run(r,.42,{gas:1,steer:dir});assert.ok(r.p.d*dir>.1);
    const last=r.p.s;
    r.recover();assert.equal(r.p.s,last);assert.equal(r.p.yaw,0);
    run(r,3,{brake:1});assert.equal(r.p.u,0);
  }
});
test('ERS spends energy only under load, recharges under braking',()=>{
  const r=new Race({laps:0});run(r,4,{gas:1,boost:true});
  const e=r.p.energy;assert.ok(e<1&&e>0);assert.ok(r.p.gear>=2);
  run(r,1,{brake:1});assert.ok(r.p.energy>e);assert.ok(!r.p.deploy);
});
test('Wall contact and side-by-side racing remain bounded',()=>{
  const r=new Race({assist:'pro'});run(r,15,{gas:1,steer:-1});
  assert.ok(r.bumps>0);assert.ok(Math.abs(r.p.d)<track.wall);
  for(const car of r.order)assert.ok(Number.isFinite(car.s)&&Number.isFinite(car.d));
});
