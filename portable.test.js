import test from 'node:test';
import assert from 'node:assert/strict';
import {Portable} from './lite.js';
import {Race} from './physics.js';
import {track} from './track.js';

test('Portable renderer draws three views on narrow and wide screens without a GPU',()=>{
  let count=0;
  const gradient=()=>({addColorStop(){}});
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    createPattern:()=>({}),drawImage(image,...coords){
      assert.ok(coords.every(Number.isFinite));
      count++;
    }},{get:(o,k)=>o[k]??(()=>{})});
  const canvas=()=>({getContext(name){assert.equal(name,'2d');return ctx}});
  Object.assign(globalThis,{document:{createElement:canvas},devicePixelRatio:2,innerWidth:1366,innerHeight:768});
  const graph=new Portable(canvas(),{},{}),race=new Race();
  for(const [w,h] of [[1366,768],[390,844],[844,390]]){
    globalThis.innerWidth=w;globalThis.innerHeight=h;
    graph.configure({quality:'auto',halo:true});
    assert.ok(graph.canvas.width*graph.canvas.height<1083000);
    for(const x of [-63,0,110,track.length*.55,track.length+.2]){
      race.p.s=x;
      for(const view of ['cockpit','nose','chase']){
        const prior=count;
        graph.draw(race,view);
        assert.ok(count>prior);
      }
    }
  }
  assert.equal(graph.frames,45);
});
