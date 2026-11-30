import assert from 'node:assert/strict';
import test from 'node:test';
import {makeRewriteMatchChecker} from '../ui/rewrite-matches.js';

const sample = {id:'test',prelude:'',theoremHeader:'theorem brickChallenge : True := by'};

test('unsupported commands and locations do not pretend there are zero matches', async () => {
  const probe = makeRewriteMatchChecker(() => {throw new Error('unexpected compilation');});
  for (const rule of ['rfl','rw [h₁, h₂]','rw [h] at *','repeat rw [h]','nth_rewrite 2 [h]']) {
    const result = await probe(sample,'',rule);
    assert.equal(result.available,false);
  }
});

test('coalesces the same read-only query, separates prefixes and retries failed runtimes', async () => {
  let calls = 0, fail = true;
  const probe = makeRewriteMatchChecker(async () => {
    calls++;
    if (fail) throw new Error('unavailable Wasm');
    return {diagnostics:[]};
  });
  await assert.rejects(probe(sample,'','rw [h]'), /unavailable Wasm/);
  fail = false;
  const [a,b] = await Promise.all([probe(sample,'','rw [h]'),probe(sample,'','rw [h]')]);
  assert.equal(a.available,false); assert.deepEqual(a,b);
  assert.equal(calls,2);
  await probe(sample,'intro h','rw [h]');
  await probe({...sample},'intro h','rw [h]');
  assert.equal(calls,4);
});

test('an aborted reader cannot continue scheduling batches or poison a later query', async () => {
  let resolve, calls = 0;
  const probe = makeRewriteMatchChecker(() => {
    calls++;
    return new Promise(yes => {resolve = yes;});
  });
  const controller = new AbortController();
  const first = probe(sample,'','rw [h]',{signal:controller.signal});
  controller.abort();
  await assert.rejects(first,{name:'AbortError'});
  resolve({diagnostics:[]});
  await new Promise(yes => setImmediate(yes));
  assert.equal(calls,1);
  const next = probe(sample,'','rw [h]');
  assert.equal(calls,2);
  resolve({diagnostics:[]});
  assert.equal((await next).available,false);
});
