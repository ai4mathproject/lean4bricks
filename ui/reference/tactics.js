// Practical summaries for the adapted tool box. Upstream TacticDoc is available separately.
const descriptions = {
  rfl:['用自反性完成两边已经相同的等式。','Close an equality whose two sides are already identical.','rfl'],
  rw:['按等式或等价式改写；← 反转方向。','Rewrite using an equality or equivalence. Use ← for the reverse direction.','rw [h]'],
  nth_rewrite:['只改写匹配的第 n 处。','Rewrite the n-th matching occurrence.','nth_rewrite 2 [h]'],
  induction:['证明基础情形和后继情形，并在后继情形中使用归纳假设。','Prove the base and successor cases, using the induction hypothesis in the latter.','induction n with d hd'],
  exact:['给出类型与当前目标相符的证明。','Supply a proof whose type matches the current goal.','exact h'],
  apply:['将定理的结论和目标匹配，留下尚需证明的前提。','Match a result against the goal and prove its remaining premises.','apply h'],
  intro:['为任意输入或蕴含的前提命名。','Introduce a name for an input or for the premise of an implication.','intro h'],
  symm:['交换等式两端。','Reverse the sides of an equality.','symm'],
  cases:['按构造方式拆分已知对象或证明。','Split into cases according to how an object or proof was constructed.','cases h'],
  rcases:['按给出的模式为分情况产生的分量命名。','Destructure a hypothesis and name its parts with a pattern.','rcases h with ⟨a, ha⟩'],
  obtain:['先得到一份证据，再将其分量引入上下文。','Obtain evidence and introduce the pieces named by the pattern.','obtain ⟨x, hx⟩ := h'],
  use:['为存在命题提供见证，留下它需要满足的性质。','Supply a witness for an existential claim and prove its property.','use 0'],
  have:['先证明或保存一个中间结论。','Prove or save an intermediate result.','have hp := h.left'],
  replace:['用新的结果更新一个局部假设。','Replace a local hypothesis with a new result.','replace h := h.symm'],
  rename_i:['为当前上下文中的匿名局部变量取名。','Choose names for inaccessible variables in the local context.','rename_i d hd'],
  by_cases:['分别处理一个命题成立与不成立的情形。','Prove both cases of a proposition, assuming it and its negation in turn.','by_cases h : a = 0'],
  contrapose:['把蕴含改为逆否方向。','Switch an implication to its contrapositive.','contrapose h'],
  left:['为析取目标选择左侧命题。','Choose the left side of a disjunction.','left'],
  right:['为析取目标选择右侧命题。','Choose the right side of a disjunction.','right'],
  tauto:['尝试用命题逻辑规则解决目标。','Try to solve the goal by propositional reasoning.','tauto'],
  simp:['用化简规则整理目标。','Simplify the goal using rewrite rules.','simp [h]'],
  simp_add:['使用本课程的加法整理规则化简。','Simplify with the normalization rules for addition taught in this course.','simp_add'],
  trivial:['当本关目标化为 True 时，用 trivial 给出它的证明。','In this level, use trivial to finish once the goal has become True.','trivial'],
  decide:['运行可判定过程；若判定结果为真，生成证明。','Compute a decidable proposition and prove it when the result is true.','decide'],
  refine:['搭建带孔的证明项，把缺失的部分变成目标。','Build a proof term with holes and fill the resulting goals.','refine ⟨?_, ?_⟩'],
  assumption:['在局部上下文中寻找能直接证明目标的假设。','Find a local assumption matching the goal.','assumption'],
  constructor:['用构造子建立目标，并证明它的各个输入。','Build the goal using a constructor and provide its arguments.','constructor'],
  contradiction:['从上下文中相互矛盾的证据推出结论。','Use contradictory hypotheses in the local context.','contradiction'],
  exfalso:['把当前目标变为 False，然后推出矛盾。','Reduce the current goal to False and derive a contradiction.','exfalso'],
  repeat:['重复应用给定的策略，直到它无法再执行。','Repeatedly apply a tactic until it no longer succeeds.','repeat rw [h]'],
  xyzzy:['触发费马关的剧情彩蛋。该动作仅记录故事完成。','Trigger the Fermat epilogue. This action records story completion.','xyzzy'],
};

export function tacticsFor(level, lang, all, docs = {}) {
  const zh = lang === 'zh';
  const names = [...new Set(level.blocks.map(b=>b.code.split(' ')[0]))];
  return names.filter(name=>name !== 'trivial' || level.id === 'algorithm-6').map(name=>{
    const def = descriptions[name];
    const sample = level.fixtures.valid[0].split('\n').find(line=>line.split(' ')[0] === name);
    const first = all.find(l=>(l.gameId || 'nng') === (level.gameId || 'nng') &&
      l.blocks.some(b=>b.code.split(' ')[0] === name));
    return {name, description:def?.[zh ? 0 : 1] ?? name, example:sample || def?.[2] || name,
      origin:docs[name]?.intro || first?.id};
  });
}

export const codeExamples = [
  {kind:'calc', zh:'连接两段等式', en:'Chain two equalities',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : a = c := by',
    body:'calc\n  a = b := hab\n  _ = c := hbc'},
  {kind:'calc', zh:'先将一条等式反向', en:'Reverse an equality first',
    header:'example (a b c : Nat) (hca : c = a) (hcb : c = b) : a = b := by',
    body:'calc\n  a = c := hca.symm\n  _ = b := hcb'},
  {kind:'calc', zh:'在函数内部替换相等的输入', en:'Substitute equal arguments under a function',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : Nat.succ a = Nat.succ c := by',
    body:'calc\n  Nat.succ a = Nat.succ b := congrArg Nat.succ hab\n  _ = Nat.succ c := congrArg Nat.succ hbc'},
  {kind:'calc', zh:'用两个不等式推出第三个', en:'Compose two inequalities',
    header:'example (a b c : Nat) (hab : a ≤ b) (hbc : b ≤ c) : a ≤ c := by',
    body:'calc\n  a ≤ b := hab\n  _ ≤ c := hbc'},
  {kind:'grind', zh:'让自动化使用已有等式', en:'Use the available equalities automatically',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : a = c := by',
    body:'grind'},
];
