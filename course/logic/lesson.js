// The upstream lessons name elementary proof constructors explicitly. These
// wrappers keep the original code exercises usable with Lean's Init library.
const prelude = `set_option tactic.hygienic false
namespace GameLogic
export _root_ (and_comm or_comm and_assoc or_assoc not_not_not)
theorem and_left {P Q : Prop} (h : P ∧ Q) : P := h.1
theorem and_right {P Q : Prop} (h : P ∧ Q) : Q := h.2
theorem and_intro {P Q : Prop} (left : P) (right : Q) : P ∧ Q := ⟨left, right⟩
theorem false_elim {P : Prop} (h : False) : P := False.elim h
theorem or_inl {P Q : Prop} (p : P) : P ∨ Q := Or.inl p
theorem or_inr {P Q : Prop} (q : Q) : P ∨ Q := Or.inr q
theorem or_elim {P Q R : Prop} (h : P ∨ Q) (left : P → R) (right : Q → R) : R :=
  Or.elim h left right
theorem iff_intro {P Q : Prop} (mp : P → Q) (mpr : Q → P) : P ↔ Q := ⟨mp, mpr⟩
theorem iff_mp {P Q : Prop} (h : P ↔ Q) : P → Q := h.mp
theorem iff_mpr {P Q : Prop} (h : P ↔ Q) : Q → P := h.mpr
theorem modus_ponens {P Q : Prop} (hpq : P → Q) (p : P) : Q := hpq p
theorem imp_trans {P Q R : Prop} (hpq : P → Q) (hqr : Q → R) (p : P) : R := hqr (hpq p)
theorem modus_tollens {P Q : Prop} (h : P → Q) (nq : ¬Q) (p : P) : False := nq (h p)
theorem identity {P : Prop} (p : P) : P := p
end GameLogic
open GameLogic
open Lean.Parser.Tactic in
macro "nth_rewrite" n:num rules:rwRuleSeq : tactic =>
  \`(tactic| rewrite (occs := .pos [$n]) $rules:rwRuleSeq)
local infixl:85 " ≫ " => fun a b => Function.comp b a`;

const labels = {
  exact: '恰好就是', refine: '搭建证明项', have: '保存中间证据',
  assumption: '寻找已有证据', intro: '引入假设', apply: '应用规则',
  cases: '拆开证据', constructor: '构造目标', left: '选择左侧', right: '选择右侧',
  contradiction: '从矛盾推出', exfalso: '转为证明假', repeat: '重复操作',
  rw: '按等价式改写', nth_rewrite: '改写指定位置',
};

const simple = new Set(['intro', 'assumption', 'constructor', 'left', 'right', 'contradiction', 'exfalso']);

function palette(steps, context, tools) {
  const commands = new Map(tools.map(op => [op, new Set()]));
  for (const step of steps) {
    const op = step.split(' ')[0];
    if (!commands.has(op)) commands.set(op, new Set());
    if (step !== op) commands.get(op).add(step.slice(op.length + 1));
  }
  // The player can select any initial hypothesis when an operation needs
  // evidence, including alternatives unrelated to the reference solution.
  const hypotheses = context.filter(item => !item.endsWith(': Prop'))
    .flatMap(item => item.split(' : ')[0].split(' '));
  for (const op of ['exact', 'apply', 'cases']) {
    const args = commands.get(op);
    if (args) for (const name of hypotheses) args.add(name);
  }
  const intermediate = commands.get('have');
  if (intermediate) for (const name of hypotheses) intermediate.add('saved := ' + name);
  commands.get('repeat')?.add('assumption');
  const rewrite = commands.get('rw');
  for (const item of context.filter(item => item.includes(' ↔ '))) {
    const [name] = item.split(' : ');
    rewrite?.add('[' + name + ']');
  }
  const nth = commands.get('nth_rewrite');
  if (nth && rewrite) {
    for (const rule of rewrite) {
      for (const lemma of rule.slice(1, -1).split(', ')) {
        nth.add('1 [' + lemma + ']');
        nth.add('2 [' + lemma + ']');
      }
    }
  }
  return Object.keys(labels).filter(op => commands.has(op)).flatMap(op => {
    const args = [...commands.get(op)].sort();
    if (!args.length && !simple.has(op)) return [];
    const block = {
      id: 'logic-' + op, label: labels[op], code: args.length ? op + ' {arg}' : op,
      ...(args.length ? { args: args.map(value => ({ value, label: value })) } : {}),
    };
    if (args.length && simple.has(op)) {
      return [{ id: 'logic-' + op + '-auto', label: labels[op] + '（自动命名）', code: op }, block];
    }
    return [block];
  });
}

// A constructor application can also be completed as a single proof term.
// Offer candidate inputs independently of the solution, including ill-typed
// pairings. Lean supplies the feedback when the student tries one.
function constructorBrick(worldId, index, context) {
  const rules = {
    'and-intro-2': ['and_intro', '用两份证据构造合取', 2],
    'or-intro-1': ['or_inl', '从左侧构造析取', 1],
    'or-intro-2': ['or_inr', '从右侧构造析取', 1],
    'iff-intro-1': ['iff_intro', '用两个方向构造等价', 2],
  };
  const rule = rules[worldId + '-' + (index + 1)];
  if (!rule) return [];
  const [theorem, label, arity] = rule;
  const names = context.filter(item => !item.endsWith(': Prop'))
    .flatMap(item => item.split(' : ')[0].split(' '));
  const args = arity === 1 ? names.map(value => ({value, label: value}))
    : names.flatMap(a => names.map(b => ({value: a + ' ' + b, label: a + '，' + b})));
  return [{ id: 'term-' + theorem, label, code: 'exact ' + theorem + ' {arg}', args }];
}

export function logicWorld(worldId, world, lessons) {
  const upstreamWorld = worldId.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join('');
  return lessons.map((lesson, index) => {
    const {title, context, goal, steps, idea, detail, alternative} = lesson;
    const body = steps.join('\n');
    const signature = context.map(item =>
      lesson.implicit?.includes(item) ? '{' + item + '}' : '(' + item + ')').join(' ');
    return {
      id: 'logic-' + worldId + '-' + (index + 1), gameId: 'logic',
      sourcePath: 'Game/Levels/' + upstreamWorld + '/L' + String(index + 1).padStart(2, '0') + '.lean',
      world: '逻辑 · ' + world, title, statement: goal, context, intro: idea,
      conclusion: detail, prelude, theoremHeader: 'theorem brickChallenge ' + signature + ' : ' + goal + ' := by',
      blocks: [...palette(steps, context, lesson.tools || []), ...constructorBrick(worldId, index, context)],
      hints: [
        { trigger: 'help', anchor: 'stage', kind: 'text', text: detail },
        { trigger: 'help', anchor: 'toolbox', kind: 'example', text: steps[0] },
        { trigger: 'error', anchor: 'workspace', kind: 'text', text: '比较这一步要证明的命题和所选证据的类型。' + detail },
      ],
      fixtures: {
        valid: [...new Set([body, alternative, lesson.directTerm].filter(Boolean))],
        invalid: ['skip', 'exact True.intro', ...(lesson.wrongTerm ? [lesson.wrongTerm] : [])],
      },
    };
  });
}
