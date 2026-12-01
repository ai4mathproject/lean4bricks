import { makePrelude, reflexivity, rewrite } from './core.js';

// NNG introduces the Lean 3-style induction syntax before named case blocks.
// These worlds use the two constructors of MyNat. Focus keeps any outer goals.
export const gameInduction = [
  'theorem MyNat.gameInduction {P : ℕ → Prop} (zero : P 0)',
  '    (succ : (n : ℕ) → P n → P (MyNat.succ n)) (n : ℕ) : P n :=',
  '  MyNat.rec zero succ n',
  '',
  'open Lean Lean.Parser.Tactic in',
  'macro (priority := high) "induction " n:elimTarget " with " d:binderIdent ih:binderIdent : tactic =>',
  '  `(tactic| focus',
  '    induction $n:elimTarget using MyNat.gameInduction',
  '    rotate_left',
  '    rename_i $d:binderIdent $ih:binderIdent',
  '    rotate_left)',
].join('\n');

export function createWorld({ id, title, priorFacts = '', lessons }) {
  let facts = priorFacts;
  const levels = [];
  for (const lesson of lessons) {
    const variables = lesson.vars.split(' ');
    const signature = '(' + lesson.vars + ' : ℕ) : ' + lesson.goal + ' := by';
    const usesInduction = lesson.steps.some(step => step.startsWith('induction '));
    const rulesUsed = lesson.steps.flatMap(step => {
      const match = /^rw \[(.+)\]$/.exec(step);
      return match ? [match[1]] : [];
    });
    const earlier = Array.from(facts.matchAll(/^theorem (\w+)/gm), match => match[1]);
    const rules = new Set([
      'add_zero', 'add_succ', ...(id === 'multiplication' ? ['mul_zero', 'mul_succ'] : []),
      ...earlier, ...rulesUsed, ...(lesson.extraRules || []),
    ]);
    const blocks = [
      reflexivity,
      rewrite(Array.from(rules, value => ({ value, label: value }))),
    ];
    if (usesInduction || id === 'multiplication' || levels.length) {
      blocks.push({
        id: 'induction', label: '数学归纳', code: 'induction {arg} with d hd',
        args: variables.map(value => ({ value, label: value })),
      });
    }
    const reference = lesson.steps.join('\n');
    levels.push({
      id: id + '-' + (levels.length + 1), world: title, title: lesson.title,
      statement: lesson.goal, context: [lesson.vars + ' : ℕ'], intro: lesson.intro,
      conclusion: lesson.conclusion, blocks,
      hints: [
        { trigger: 'help', anchor: 'stage', kind: 'text', text: lesson.idea },
        { trigger: 'help', anchor: 'toolbox', kind: 'focus', text: lesson.nextHint || '可以先试试 ' + lesson.steps[0] + '。' },
        { trigger: 'error', anchor: 'workspace', kind: 'text', text: lesson.errorHint || '回到这一步之前，看看当时要证的是什么。如果正在改写，检查规则要替换的那一边是否出现在目标里。' },
      ],
      prelude: [makePrelude(), gameInduction, facts].filter(Boolean).join('\n\n'),
      theoremHeader: 'theorem brickChallenge ' + signature,
      fixtures: { valid: [reference, ...(lesson.alternatives || [])], invalid: ['skip'] },
    });
    facts += '\n\ntheorem ' + lesson.name + ' ' + signature + '\n'
      + lesson.steps.map(step => '  ' + step).join('\n');
  }
  return { levels, facts };
}
