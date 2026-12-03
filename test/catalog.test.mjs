import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { buildCatalog, resumeIndex } from '../ui/catalog.js';

test('world navigation remembers a visited exercise and otherwise resumes at the next open one', () => {
  const catalog = buildCatalog(levels);
  const logic = catalog.get('logic');
  assert.equal(catalog.get('nng').worlds.size, 10);
  assert.equal(logic.worlds.size, 10);
  const world = [...logic.worlds.values()][0];
  const drafts = new Map([[levels[world[0]].id, {passed:true}]]);
  assert.equal(resumeIndex(world, levels, drafts), world[1]);
  assert.equal(resumeIndex(world, levels, drafts, levels[world[5]].id), world[5]);
  assert.equal(resumeIndex(world, levels, drafts, 'addition-1'), world[1]);
});

test('the story-only axiom is confined to the original FLT epilogue', () => {
  const story = levels.filter(l => l.storyAxiom || l.prelude.includes('NNGStory'));
  assert.deepEqual(story.map(l => l.id), ['power-10']);
  assert.match(story[0].prelude, /axiom xyzzyAxiom \(a b c n : ℕ\)/);
});
