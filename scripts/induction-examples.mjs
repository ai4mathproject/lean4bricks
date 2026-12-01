// Regenerate with --write after changing an induction-capable NNG level.
// An optional course directory selects a standalone game using the same engine.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {makeProofChecker} from '../proof.js';
import {createNodeChecker} from './lean-node.mjs';

const args = process.argv.slice(2);
const root = args.find(arg => arg !== '--write') ?? fileURLToPath(new URL('..', import.meta.url));
const {levels} = await import(pathToFileURL(resolve(root,'course/levels.js')));
const runtime = await createNodeChecker();
const check = makeProofChecker(runtime.check);
let count = 0;
const lines = ['// Initial proof states reported by Lean. Regenerate with scripts/induction-examples.mjs.', 'export const inductionExamples = {'];
try {
  for (const level of levels) {
    if ((level.gameId || 'nng') !== 'nng') continue;
    const block = level.blocks.find(b => b.code.startsWith('induction '));
    if (!block) continue;
    lines.push('  ' + JSON.stringify(level.id) + ': {');
    for (const choice of block.args) {
      const command = block.code.replace('{arg}',choice.value);
      const run = await check(level,command);
      assert.equal(run.incomplete,true,level.id + ': ' + command);
      assert.deepEqual(run.goalStates.map(g=>g.name), ['zero','succ'], level.id);
      lines.push('    ' + JSON.stringify(command) + ': ' + JSON.stringify(run.goalStates) + ',');
      count++;
    }
    lines.push('  },');
  }
} finally { await runtime.dispose(); }
lines.push('};','');
const snapshot = lines.join('\n'), path = join(root,'course/induction-examples.js');
if (args.includes('--write')) await writeFile(path,snapshot);
else assert.equal(await readFile(path,'utf8'),snapshot);
console.log(count + ' induction examples verified against Lean Wasm.');
