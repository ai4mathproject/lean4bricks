import { additionFacts } from '../addition.js';
import { makePrelude } from '../core.js';
import { gameInduction } from '../world.js';

export const baseEnvironment = [makePrelude(), gameInduction, additionFacts].join('\n\n');

const tacticLabels = new Map([
  ['rfl', '自反'], ['rw', '改写'], ['repeat rw', '反复改写'],
  ['nth_rewrite', '改写指定位置'], ['induction', '数学归纳'], ['intro', '引入假设'],
  ['exact', '给出证明'], ['apply', '应用定理'], ['repeat apply', '反复应用定理'],
  ['symm', '交换两边'], ['cases', '分类讨论'], ['xyzzy', '剧情彩蛋'],
]);

function palette(steps, extra) {
  const groups = new Map();
  for (const step of [...extra, ...steps]) {
    const operation = step.match(/^(?:repeat \w+|\w+)/)?.[0];
    if (!tacticLabels.has(operation)) throw Error('Unknown course operation: ' + step);
    if (!groups.has(operation)) groups.set(operation, new Set());
    const operand = step.slice(operation.length).trim();
    if (operand) groups.get(operation).add(operand);
  }
  return [...groups].map(([operation, operands]) => ({
    id: 'nng-' + operation.replaceAll(' ', '-'), label: tacticLabels.get(operation),
    code: operands.size ? operation + ' {arg}' : operation,
    args: [...operands].map(value => ({ value, label: value })),
  }));
}

// Bindings contain Lean's actual declaration fragments, e.g. "h : x = 1".
// The same signature is used for the exercise and subsequent unlocked facts.
export function buildLessons({ prefix, world, initial, lessons, available = [] }) {
  const levels = [];
  let facts = '';
  for (const [i, item] of lessons.entries()) {
    const args = (item.bindings || []).map(binding => '(' + binding + ')').join(' ');
    const signature = [args, ':', item.goal, ':= by'].filter(Boolean).join(' ');
    const reference = item.steps.join('\n');
    const hypotheses = (item.bindings || []).filter(binding => !binding.endsWith(' : ℕ'))
      .map(binding => binding.split(' : ')[0]);
    levels.push({
      id: prefix + '-' + (i + 1), world, upstreamFile: item.file,
      upstreamTitle: item.sourceTitle ?? item.name, title: item.title,
      statement: item.goal, context: item.bindings || [], intro: item.intro,
      conclusion: item.conclusion, blocks: palette(item.steps, [
        ...available, ...hypotheses.map(name => 'exact ' + name), ...(item.extra || []),
      ]),
      hints: [
        { trigger: 'help', anchor: 'stage', kind: 'text', text: item.idea },
        { trigger: 'help', anchor: 'toolbox', kind: 'focus', text: item.next },
        { trigger: 'error', anchor: 'workspace', kind: 'text', text: item.error || item.idea },
      ],
      prelude: [initial, facts, item.setup].filter(Boolean).join('\n\n'),
      theoremHeader: 'theorem brickChallenge ' + signature,
      fixtures: {
        valid: [reference, ...(item.alternatives || [])],
        invalid: ['skip', 'rfl', ...(item.invalid || [])],
      },
      ...(item.storyAxiom ? { storyAxiom: item.storyAxiom } : {}),
    });
    if (item.name) {
      facts += '\n\ntheorem ' + item.name + ' ' + signature + '\n'
        + item.steps.map(step => '  ' + step).join('\n');
    }
  }
  return { levels, facts };
}
