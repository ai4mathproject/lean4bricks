// Compare against actual Game.lean and world imports in local upstream checkouts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { levels } from '../course/levels.js';
import { sourceByLevel } from '../course/sources.js';

const roots = process.argv.slice(2);
if (roots.length !== 2) throw new Error('Usage: node scripts/audit-curriculum.mjs <NNG4 checkout> <lean4game-logic checkout>');
const normalized = source => source.replace(/--[^\n]*/g, '').replace(/\s+/g, '');
let exact = 0, equivalent = 0;
for (const [index, game] of ['nng', 'logic'].entries()) {
  const root = roots[index];
  const pinned = [...sourceByLevel.values()].find(url => url.includes(game === 'nng' ? '/NNG4/' : '/lean4game-logic/')).split('/blob/')[1].split('/')[0];
  assert.equal(execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim(), pinned);
  const read = path => readFileSync(join(root, path), 'utf8');
  const imports = (text, pattern) => [...text.matchAll(pattern)].map(m => m[1]);
  const worlds = imports(read('Game.lean'), /^import Game\.Levels\.(\w+)\s*$/gm);
  const files = worlds.flatMap(world => imports(read('Game/Levels/' + world + '.lean'),
    /^import Game\.Levels\.(\w+\.\w+)\s*$/gm).map(file => 'Game/Levels/' + file.replace('.', '/') + '.lean'));
  const course = levels.filter(level => (level.gameId || 'nng') === game && sourceByLevel.has(level.id));
  assert.equal(files.length, course.length);
  for (const [i, file] of files.entries()) {
    const level = course[i];
    assert.ok(sourceByLevel.get(level.id).endsWith('/' + file), level.id + ' order mismatch');
    const statement = read(file).match(/^Statement\s*([\s\S]*?)\s*:=\s*by\b/m)?.[1];
    assert.ok(statement, file);
    const original = statement.replace(/^\s*[\p{L}_][\p{L}\p{N}_'₀-₉.]*\s*/u, '');
    const adapted = level.theoremHeader.replace(/^theorem brickChallenge\s*/, '').replace(/\s*:=\s*by\s*$/, '');
    if (normalized(original) === normalized(adapted)) { exact++; continue; }
    // A visible type annotation or an explicit spelling of an originally
    // inferred binder is allowed only if Lean confirms definitional equality.
    const probe = [level.prelude, 'axiom upstreamShape ' + original, 'axiom gameShape ' + adapted,
      'universe u', 'def typeOfProof {α : Sort u} (_ : α) : Sort u := α',
      'example : typeOfProof (@upstreamShape) = typeOfProof (@gameShape) := by exact Eq.refl _'].join('\n');
    try {
      execFileSync('elan', ['run', 'leanprover/lean4:v4.28.0', 'lean', '--stdin'], {input: probe, stdio:['pipe', 'pipe', 'pipe']});
    } catch (error) { throw new Error(level.id + ': ' + error.stdout?.toString(), {cause:error}); }
    equivalent++;
  }
}
console.log(exact + ' identical signatures; Lean verified ' + equivalent + ' elaborated equivalents.');
