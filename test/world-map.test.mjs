import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { buildCatalog } from '../ui/catalog.js';
import { courseMapData } from '../ui/world-map.js';

const catalog = buildCatalog(levels);
function mapFor(id, drafts = new Map(), lastVisits = new Map()) {
  return courseMapData({ catalog, levels, index: levels.findIndex(l => l.id === id), drafts, lastVisits });
}

test('each course map contains exactly its playable worlds and levels', () => {
  for (const [id, worlds] of [['tutorial-2', 10], ['logic-or-intro-1', 10]]) {
    const data = mapFor(id);
    assert.equal(data.worlds.length, worlds);
    assert.equal(data.worlds.flatMap(w => w.entries).length, data.total);
    assert.equal(data.passed, 0);
    assert.equal(data.worlds.filter(w => w.current).length, 1);
    assert.ok(data.worlds.every(w => w.detail && !w.complete));
  }
  const logic = mapFor('logic-or-intro-1');
  const topics = new Set(logic.worlds.map(w => w.group));
  assert.equal(topics.size, 5);
  for (const topic of topics) assert.equal(logic.worlds.filter(w => w.group === topic).length, 2);
});

test('a deep link takes precedence over another saved visit in the current world', () => {
  const last = new Map([['nng/自然数 · 教程世界', 'tutorial-6']]);
  const here = mapFor('tutorial-2', new Map(), last).worlds.find(w => w.current);
  assert.equal(here.resume.id, 'tutorial-2');
});

test('entering another world resumes the last unfinished visit or an older unfinished draft', () => {
  const last = new Map([['nng/自然数 · 加法世界', 'addition-4']]);
  const drafts = new Map([['addition-1', { passed: true }], ['addition-3', { source: 'induction n' }]]);
  const world = (visits) => mapFor('tutorial-1', drafts, visits).worlds.find(w => w.name === '自然数 · 加法世界');
  assert.equal(world(last).resume.id, 'addition-4');
  assert.equal(world(new Map()).resume.id, 'addition-3');
  drafts.set('addition-4', { passed: true }); drafts.delete('addition-3');
  assert.equal(world(last).resume.id, 'addition-2');
  assert.equal(world(last).passed, 2);
});

test('a fully completed world still allows revisiting every level, including the last visit', () => {
  const last = new Map([['nng/自然数 · 教程世界', 'tutorial-5']]);
  const drafts = new Map(levels.filter(l => l.id.startsWith('tutorial-')).map(l => [l.id, { passed: true }]));
  const data = mapFor('addition-2', drafts, last);
  assert.equal(data.passed, 8);
  const tutorial = data.worlds[0];
  assert.ok(tutorial.complete);
  assert.equal(tutorial.resume.id, 'tutorial-5');
  assert.ok(tutorial.entries.every(l => l.passed && levels[l.index].id === l.id));
});
