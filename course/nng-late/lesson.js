// A move selects one tactic and its argument. Each move can be run on its own.
const commands = [
  ['nth_rewrite', '改写指定位置'], ['repeat rw', '反复改写'], ['rw', '改写'],
  ['induction', '数学归纳'], ['cases', '分类讨论'], ['rcases', '拆分假设'],
  ['obtain', '取出对象和证明'], ['use', '给出存在的对象'], ['intro', '引入假设'],
  ['apply', '应用定理'], ['exact', '给出证明'], ['symm', '交换两边'],
  ['have', '建立中间结论'], ['replace', '更新假设'], ['rename_i', '命名局部变量'],
  ['by_cases', '按命题真假分类'], ['contrapose', '证明逆否命题'], ['left', '证明左边'],
  ['right', '证明右边'], ['rfl', '自反'], ['trivial', '证明真命题'],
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
        {trigger: 'help', anchor: 'toolbox', kind:'focus', text: lesson.next ?? '可以先试试 ' + steps[0] + '。'},
        {trigger: 'error', anchor: 'workspace', text: lesson.error ?? '回到出错的那一步，比较当前目标和你使用的定理。需要的假设是否已经有了？'},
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
