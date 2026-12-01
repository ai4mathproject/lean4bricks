// Use a fresh V8 isolate with a constrained host stack. The default Node
// worker stack masks the overflow previously seen in Chromium workers.
import assert from 'node:assert/strict';
import {createNodeChecker} from '../scripts/lean-node.mjs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {makeProofChecker} from '../proof.js';

export async function verifySmallStack(first) {
  const checker = await createNodeChecker({stackSizeMb:0.5});
  const check = makeProofChecker(checker.check);
  try {
    const solved = await check(first, 'rfl', undefined, {steps:['rfl']});
    assert.equal(solved.completion, 'proof');
    assert.deepEqual(solved.stepGoals.map(goals => goals.length), [1,0]);
    assert.equal((await check(first,'skip',undefined,{steps:['skip']})).incomplete,true);
    assert.equal((await check(first,'sorry')).ok,false);
    console.log('Tutorial 1 verified with a 512 KiB Worker stack.');
  } finally { await checker.dispose(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {levels} = await import('../course/levels.js');
  await verifySmallStack(levels.find(level => level.id === 'tutorial-1'));
}
