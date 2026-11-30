// A move selects one tactic and its argument. Each move can be run on its own.
const commands = [
  ['nth_rewrite', '指定出现位置'], ['repeat rw', '反复改写'], ['rw', '等式改写'],
  ['induction', '数学归纳'], ['cases', '分类讨论'], ['rcases', '拆开条件'],
  ['obtain', '提取见证'], ['use', '给出见证'], ['intro', '引入假设'],
  ['apply', '应用定理'], ['exact', '交出证明'], ['symm', '交换等式两侧'],
  ['have', '建立中间结论'], ['replace', '更新假设'], ['rename_i', '命名局部变量'],
  ['by_cases', '按命题分类'], ['contrapose', '改证逆否'], ['left', '选择左命题'],
  ['right', '选择右命题'], ['rfl', '自反'], ['trivial', '证明真命题'],
  ['tauto', '命题推理'], ['simp_add', '整理加法'], ['simp', '化简'],
  ['decide', '用判定算法'],
];

function palette(steps, alternatives = []) {
  const code = new Set(['rfl', ...steps, ...alternatives]);
  const groups = new Map();
  for (const move of code) {
    const command = commands.find(([prefix]) => move === prefix || move.startsWith(prefix + ' '));
    if (!command) throw new Error('Unrecognized course tactic: ' + move);
    const [prefix, label] = command;
    const argument = move.slice(prefix.length).trimStart();
    const key = prefix + (argument ? '-arg' : '');
    if (!groups.has(key)) {
      groups.set(key, argument
        ? {id: key, label, code: prefix + ' {arg}', args: []}
        : {id: key, label, code: prefix});
    }
    if (argument) groups.get(key).args.push({value: argument, label: argument});
  }
  return [...groups.values()];
}

// Declarations are added only after their own level. Anonymous exercises never
// leak reference answers into later environments.
export function buildLessons(id, world, base, lessons) {
  let prelude = base;
  const levels = lessons.map((lesson, i) => {
    if (lesson.unlock) prelude += '\n\n' + lesson.unlock;
    const {binders = '', goal, title, intro, hint, steps, name} = lesson;
    const signature = (binders ? binders + ' ' : '') + ': ' + goal + ' := by';
    const level = {
      id: id + '-' + (i + 1), world, title, intro, upstreamFile: lesson.file,
      statement: goal,
      context: binders ? binders.slice(1, -1).split(/\)\s+\(/) : [],
      conclusion: lesson.conclusion ?? '证明通过。' + (name ? '后续关卡可以使用 ' + name + '。' : ''),
      blocks: palette(steps, lesson.tools),
      hints: [
        {trigger: 'help', anchor: 'stage', text: hint},
        {trigger: 'help', anchor: 'toolbox', kind:'focus', text: lesson.next ?? '可以从这一步开始：' + steps[0]},
        {trigger: 'error', anchor: 'workspace', text: lesson.error ?? '回看出错前的目标，比较你给出的证明与这一步需要的类型。'},
        ...(lesson.goalHints || []),
      ],
      prelude, theoremHeader: 'theorem brickChallenge ' + signature,
      fixtures: {valid: [steps.join('\n'), ...(lesson.alternatives || [])], invalid: ['skip', lesson.invalid || 'exact True.intro']},
    };
    if (name) {
      prelude += '\n\ntheorem ' + name + ' ' + signature + '\n  ' + steps.join('\n  ');
    }
    return level;
  });
  return {levels, environment: prelude};
}

export const useWitness = 'macro "use " witness:term : tactic => `(tactic| refine ⟨$witness, ?_⟩)';
