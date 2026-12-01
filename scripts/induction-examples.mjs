// Compare all course-authored induction examples with the real initial Lean states.
// An optional course directory selects a standalone game using the same engine.
import assert from 'node:assert/strict';
import {resolve, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {makeProofChecker} from '../proof.js';
import {createNodeChecker} from './lean-node.mjs';

const args = process.argv.slice(2);
const root = args[0] ?? fileURLToPath(new URL('..', import.meta.url));
const {levels} = await import(pathToFileURL(resolve(root,'course/levels.js')));
const runtime = await createNodeChecker();
const check = makeProofChecker(runtime.check);
let count = 0;
try {
  for (const level of levels) {
    if ((level.gameId || 'nng') !== 'nng') continue;
    const block = level.blocks.find(b => b.code.startsWith('induction '));
    if (!block) continue;
    for (const choice of block.args) {
      const command = block.code.replace('{arg}',choice.value);
      const run = await check(level,command);
      assert.equal(run.incomplete,true,level.id + ': ' + command);
      assert.deepEqual(run.goalStates.map(g=>g.name), ['zero','succ'], level.id);
      assert.deepEqual(run.goalStates,level.inductionExamples?.[command], level.id + ': ' + command);
      count++;
    }
  }
} finally { await runtime.dispose(); }
console.log(count + ' induction examples verified against Lean Wasm.');
