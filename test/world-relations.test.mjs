import assert from 'node:assert/strict';
import test from 'node:test';
import { levels } from '../course/levels.js';
import { buildCatalog } from '../ui/catalog.js';
import { courseMapData } from '../ui/world-map.js';
import { connections, edgePath, worldGraphs } from '../ui/world-relations.js';
import { mapFormat, mapStrings } from '../ui/world-map-text.js';

const common = {levels, catalog: buildCatalog(levels), drafts: new Map(), lastVisits: new Map()};
function dataFor(id) {
  return courseMapData({...common, index: levels.findIndex(level => level.id === id)});
}

test('both dependency charts cover the published worlds with forward edges and visible endpoints', () => {
  for (const [course, first, count] of [['nng','tutorial-1',10], ['logic','logic-and-intro-1',14]]) {
    const graph = dataFor(first).graph;
    assert.deepEqual(new Set(Object.keys(graph.nodes)), new Set(dataFor(first).worlds.map(w => w.id)));
    assert.equal(graph.edges.length, count);
    assert.equal(new Set(graph.edges.map(([a,b]) => a + ':' + b)).size, count);
    for (const [from, to, side] of graph.edges) {
      assert.ok(graph.nodes[from][1] < graph.nodes[to][1]);
      assert.ok(connections(graph, from).after.includes(to));
      assert.ok(connections(graph, to).before.includes(from));
      assert.ok(!/undefined|NaN/.test(edgePath(graph, [from,to,side])));
    }
  }
  assert.deepEqual(connections(dataFor('tutorial-1').graph,'workshop').before, ['implication']);
  assert.deepEqual(connections(worldGraphs.nng,'advaddition').before, ['algorithm']);
  assert.deepEqual(new Set(connections(worldGraphs.nng,'advanced-multiplication').before), new Set(['multiplication','less-or-equal']));
  assert.deepEqual(new Set(connections(worldGraphs.logic,'logic-iff-tactic').before),
    new Set(['logic-iff-intro','logic-not-tactic','logic-or-tactic']));
});

test('per-level references name the earlier exercise that introduced a rule used in the sample proof', () => {
  const math = dataFor('addition-1'), logic = dataFor('logic-and-intro-1');
  const byId = new Map([...math.worlds,...logic.worlds].flatMap(w => w.entries).map(e => [e.id,e]));
  assert.ok(byId.get('addition-3').references.some(r => r.id === 'addition-2' && r.rules.includes('succ_add')));
  assert.ok(byId.get('logic-and-intro-3').references.some(r => r.id === 'logic-and-intro-2' && r.rules.includes('and_intro')));
  for (const entry of byId.values()) {
    for (const ref of entry.references) {
      assert.notEqual(ref.id,entry.id);
      assert.ok(byId.has(ref.id));
      assert.equal(levels[ref.index].id,ref.id);
      assert.ok(ref.rules.length > 0);
    }
  }
});

test('map navigation and progress can be read in all supported interface languages', () => {
  for (const locale of ['zh-CN','en','de','es','fr','it','ko','pt-BR','ru','uk']) {
    const copy = mapStrings(locale);
    for (const entry of Object.values(copy)) assert.ok(entry);
    assert.ok(!mapFormat(copy.summary, {w:9,p:1,n:79}).includes('{'));
    assert.ok(mapFormat(copy.jump, {v:copy.resume,n:2}).includes('2'));
  }
});
