import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareRuntime } from '../runtime/preparation.mjs';

test('opening an isolated page starts a warm worker before any input, and progress never grades a draft', async t => {
  const wasIsolated = Object.getOwnPropertyDescriptor(globalThis, 'crossOriginIsolated');
  Object.defineProperty(globalThis, 'crossOriginIsolated', {configurable:true, value:true});
  t.after(() => {
    if (wasIsolated) Object.defineProperty(globalThis, 'crossOriginIsolated', wasIsolated);
    else delete globalThis.crossOriginIsolated;
  });
  const jobs = [], phases = [];
  const prepare = prepareRuntime((source, opts) => new Promise(resolve => jobs.push({source, opts, resolve})), () => {});
  prepare.observe(status => phases.push(status.phase));
  const level = {id:'test',prelude:'def testCourse := 1'};
  prepare.warm(level); prepare.warm(level);
  assert.equal(jobs.length, 1);
  assert.match(jobs[0].source,/example : True/);
  assert.equal(jobs[0].opts.levelId,'test');
  jobs[0].opts.onProgress('warm', {phase:'assets',networkBytes:3,cachedBytes:4,totalBytes:10});
  const grade = prepare.check('example : True := True.intro');
  jobs[0].resolve({ok:true});
  await new Promise(resolve => setImmediate(resolve));
  jobs[1].resolve({ok:false});
  assert.equal((await grade).ok, false);
  assert.deepEqual(phases,['idle','starting','assets','ready']);
});
