import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=existsSync(new URL('./index.html',import.meta.url))?'./':'../';
const page=readFileSync(new URL(root+'index.html',import.meta.url),'utf8');
test('Menu IDs are unique and all symbol references resolve',()=>{
  const ids=[...page.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  for(const [,id] of page.matchAll(/<use href="#([^"]+)"/g))assert.ok(ids.includes(id),id);
  for(const id of ['setup','start','settings','changeView','pauseRace'])assert.ok(page.includes('<button id="'+id+'"')||page.includes('class="icon" id="'+id+'"'));
});
test('Local styles, module entry point and menu artwork exist',()=>{
  for(const [,path] of page.matchAll(/(?:href|src)="([^#"]+)"/g)){
    assert.ok(existsSync(new URL(root+path,import.meta.url)),path);
  }
});
