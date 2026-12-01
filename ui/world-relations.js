import { ruleIntroductions } from './rule-introductions.js';

// The edges are the published GameServer worlds.edges, after its transitive
// reduction (2026-11-30). Keep this data local so the graph also works offline.
export const worldGraphs = {
  nng: {
    source: 'https://adam.math.hhu.de/api/data/leanprover-community/nng4/game',
    width: 164,
    nodes: {
      tutorial: [240, 0], addition: [240, 1],
      multiplication: [131, 2], implication: [349, 2],
      power: [131, 3], algorithm: [349, 3],
      advaddition: [349, 4], 'less-or-equal': [349, 5],
      'advanced-multiplication': [240, 6],
    },
    edges: [
      ['tutorial', 'addition'], ['addition', 'multiplication'], ['addition', 'implication'],
      ['multiplication', 'power'], ['implication', 'algorithm'], ['algorithm', 'advaddition'],
      ['advaddition', 'less-or-equal'], ['less-or-equal', 'advanced-multiplication'],
      ['multiplication', 'advanced-multiplication', 'left'],
    ],
  },
  logic: {
    source: 'https://adam.math.hhu.de/api/data/trequetrum/lean4game-logic/game',
    width: 108,
    nodes: {
      'logic-and-intro': [236, 0], 'logic-and-tactic': [75, 1], 'logic-imp-intro': [279, 1],
      'logic-imp-tactic': [60, 2], 'logic-not-intro': [180, 2],
      'logic-or-intro': [300, 2], 'logic-iff-intro': [420, 2],
      'logic-not-tactic': [146, 3], 'logic-or-tactic': [284, 3], 'logic-iff-tactic': [284, 4],
    },
    edges: [
      ['logic-and-intro', 'logic-and-tactic'], ['logic-and-intro', 'logic-imp-intro'],
      ['logic-and-tactic', 'logic-imp-tactic'], ['logic-imp-intro', 'logic-imp-tactic'],
      ['logic-imp-intro', 'logic-not-intro'], ['logic-imp-intro', 'logic-or-intro'],
      ['logic-imp-intro', 'logic-iff-intro'], ['logic-imp-tactic', 'logic-not-tactic'],
      ['logic-imp-tactic', 'logic-or-tactic'], ['logic-not-intro', 'logic-not-tactic'],
      ['logic-or-intro', 'logic-or-tactic'], ['logic-not-tactic', 'logic-iff-tactic'],
      ['logic-or-tactic', 'logic-iff-tactic'], ['logic-iff-intro', 'logic-iff-tactic', 'right'],
    ],
  },
};

export function connections(graph, id) {
  return {
    before: graph.edges.filter(([, target]) => target === id).map(([from]) => from),
    after: graph.edges.filter(([source]) => source === id).map(([, to]) => to),
  };
}

// References are to rules explicitly named in the playable sample solution.
// Prioritize an earlier introduction in the same world, then the nearest
// prerequisite world. These links explain one proof, not a gate on other proofs.
export function solutionReferences(graph, worlds, levels) {
  const introductions = new Map();
  for (const world of worlds) {
    for (const entry of world.entries) {
      const level = levels[entry.index];
      const rules = level.authoredCourse
        ? (level.authoredCourse.library?.theorems || []).filter(f => f.origin === entry.id).map(f => f.name || f.id)
        : ruleIntroductions[entry.id] || [];
      for (const rule of rules) {
        if (!introductions.has(rule)) introductions.set(rule, []);
        introductions.get(rule).push({ world, entry });
      }
    }
  }
  const all = new Map();
  for (const world of worlds) {
    const distance = new Map([[world.id, 0]]);
    const queue = [world.id];
    for (const id of queue) {
      for (const parent of connections(graph, id).before) {
        if (distance.has(parent)) continue;
        distance.set(parent, distance.get(id) + 1);
        queue.push(parent);
      }
    }
    for (const entry of world.entries) {
      const source = levels[entry.index].fixtures?.valid?.[0] || '';
      const references = new Map();
      for (const name of new Set(source.match(/[A-Za-z_][A-Za-z_0-9']*/g))) {
        const candidates = (introductions.get(name) || []).filter(origin =>
          distance.has(origin.world.id) && (origin.world !== world || origin.entry.number < entry.number));
        candidates.sort((a,b) => distance.get(a.world.id) - distance.get(b.world.id) || b.entry.number - a.entry.number);
        const origin = candidates[0];
        if (!origin) continue;
        if (!references.has(origin.entry.id)) references.set(origin.entry.id, {
          id: origin.entry.id, index: origin.entry.index, title: origin.entry.title, world: origin.world.title, rules: [],
        });
        references.get(origin.entry.id).rules.push(name);
      }
      all.set(entry.id, [...references.values()]);
    }
  }
  return all;
}

// Geometry is expressed in a 480-unit-wide board, with one 72-unit row
// per dependency layer. Tall bypass edges run outside the intervening nodes.
export function edgePath(graph, [from, to, side]) {
  const [x, layer] = graph.nodes[from], [u, targetLayer] = graph.nodes[to];
  if (side) {
    const direction = side === 'left' ? -1 : 1;
    const rail = side === 'left' ? 7 : 477;
    return 'M ' + (x + direction * graph.width / 2) + ' ' + (layer * 72 + 28)
      + ' H ' + rail + ' V ' + (targetLayer * 72 + 28)
      + ' H ' + (u + direction * (graph.width / 2 + 1));
  }
  const y = layer * 72 + 50, v = targetLayer * 72 + 4;
  const mid = (y + v) / 2;
  return 'M ' + x + ' ' + y + ' C ' + x + ' ' + mid + ' ' + u + ' ' + mid + ' ' + u + ' ' + v;
}
