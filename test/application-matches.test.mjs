import assert from 'node:assert/strict';
import test from 'node:test';
import {makeApplicationMatchChecker} from '../ui/application-matches.js';

const level={id:'test',prelude:'',theoremHeader:'theorem brickChallenge : True := by'};
test('only named theorem types can be inspected in Hard, without listing solutions',async()=>{
  const query=makeApplicationMatchChecker(()=>{throw Error('unexpected compiler call');});
  for(const text of ['exact','rw [h]','refine','intro','exact sorry']) {
    assert.equal((await query(level,'',text,{schemaOnly:true})).available,false);
  }
});

test('aborting application metadata retires the request and a fresh read can retry',async()=>{
  let resolve,calls=0;
  const query=makeApplicationMatchChecker(()=>{calls++;return new Promise(yes=>{resolve=yes;});});
  const controller=new AbortController();
  const p=query(level,'','apply Eq.trans',{signal:controller.signal});
  await new Promise(yes=>setImmediate(yes));
  controller.abort();
  await assert.rejects(p,{name:'AbortError'});
  resolve({diagnostics:[]});
  await new Promise(yes=>setImmediate(yes));
  assert.equal(calls,1);
  const next=query(level,'','apply Eq.trans');
  await new Promise(yes=>setImmediate(yes));
  assert.equal(calls,2);
  resolve({diagnostics:[]});
  assert.equal((await next).available,false);
});
