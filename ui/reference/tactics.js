// Practical summaries for the adapted tool box. Upstream TacticDoc is available separately.
const descriptions = {
  rfl:["当等号两边是同一个式子时，rfl 用自反性结束这个目标。先比较两边；不用计算字母的值。","When both sides of an equality are the same expression, rfl closes the goal by reflexivity. Compare the sides before doing any arithmetic.",'rfl'],
  rw:["若 h : A = B，rw [h] 把匹配到的 A 换成 B；rw [← h] 把 B 换成 A。要改写假设 hx，写 rw [h] at hx。","Given h : A = B, rw [h] replaces matching A with B. Use rw [← h] to replace B with A, or rw [h] at hx to rewrite the hypothesis hx.",'rw [h]'],
  nth_rewrite:["只想改变重复出现的某一项时，从 1 开始数匹配位置。nth_rewrite 2 [h] 只改写第 2 个匹配项。","When an expression occurs several times, count the matches starting at 1. nth_rewrite 2 [h] rewrites just the second match.",'nth_rewrite 2 [h]'],
  induction:["归纳把目标分成零和后继两种情形。with d hd 为后继分支引入两个名字：d 是任意较小的自然数，hd 是命题对 d 成立的证明。用 hd 去证明命题也对 succ d 成立。","Induction gives a zero case and a successor case. In with d hd, d names the smaller natural number and hd is a proof of the claim for d. Use hd to prove the claim for succ d.",'induction n with d hd'],
  exact:["如果某条假设或定理的类型正好是待证命题，把它交给 exact 即可结束这个目标。看冒号后面的命题，再选证明的名字。","When the type of a hypothesis or theorem matches the goal, give its name or proof term to exact. Compare what follows the colon with the current goal.",'exact h'],
  apply:["若 h 能从 P 推出 Q，目标为 Q 时，apply h 把待证目标变成 P。若已经有 hp : P，apply h at hp 会把这个假设更新为 Q 的证明。","If h takes a proof of P to a proof of Q, use apply h on a goal Q to leave P to prove. If you already have hp : P, apply h at hp changes hp into evidence for Q.",'apply h'],
  intro:["对目标 P → Q 使用 intro h，会把 h : P 加进已知条件，只留下 Q 要证。处理“对于任意 x”时，可以用同样的方法给 x 命名。","For a goal P → Q, intro h adds h : P to the assumptions and leaves Q to prove. It can also name an input of a universally quantified goal.",'intro h'],
  symm:["当目标的两端与已知定理正好相反时，symm 交换目标的左右两端。例如要证 b = a，就可以转而证 a = b。","Use symm when a known fact points the other way. For instance, it changes a goal b = a into a = b.",'symm'],
  cases:["查看一个对象有哪些可能的构造。对自然数分类得到零和后继两个目标；对 h : P ∨ Q 分类，则分别得到 P 或 Q 的假设。","Inspect how an object was constructed. A natural number gives zero and successor cases. A hypothesis h : P ∨ Q gives one case assuming P and one assuming Q.",'cases h'],
  rcases:["拆开一条假设并给每部分起名。模式 h₁ | h₂ 表示两种可能，⟨a, ha⟩ 表示取出一个对象及其证据。","Break a hypothesis into named pieces. The pattern h₁ | h₂ describes two alternatives. The pattern ⟨a, ha⟩ extracts a witness and its evidence.",'rcases h with ⟨a, ha⟩'],
  obtain:["已知“存在某个数满足条件”时，obtain ⟨d, hd⟩ := h 取出数 d 和证明 hd，后续步骤可以用这两个名字。","Given h asserting existence, obtain ⟨d, hd⟩ := h names the witness d and its evidence hd for use in later steps.",'obtain ⟨x, hx⟩ := h'],
  use:["展开存在目标，想清楚要找的对象。use 0 选 0 作见证，接下来只需证明 0 满足所要求的性质。","For an existential goal, choose a witness. With use 0 the remaining task is to prove the required property for 0.",'use 0'],
  have:["给中间结论取名，以便稍后复用。have hp := t 保存已有证明 t；写 have hp : P 时要另外给出 P 的证明。","Name an intermediate fact for later steps. Write have hp := t to save existing evidence, or have hp : P and supply a proof of P.",'have hp := h.left'],
  replace:['用新的结果更新一个局部假设。','Replace a local hypothesis with a new result.','replace h := h.symm'],
  rename_i:['为当前上下文中的匿名局部变量取名。','Choose names for inaccessible variables in the local context.','rename_i d hd'],
  by_cases:["选择命题 P 后得到两个待证目标。第一个分支可用 h : P，第二个可用 h : ¬ P；两个分支都要证明。","Choose a proposition P and prove two cases. The first assumes h : P and the second h : ¬ P. Both cases must be proved.",'by_cases h : a = 0'],
  contrapose:["若已知 h : P 并想证 Q，改证逆否后就从 ¬ Q 出发去证 ¬ P。比较新假设和新目标，再选择下一步。","With h : P and a goal Q, contraposition lets you reason from ¬ Q toward ¬ P. Look at the new assumption and goal before continuing.",'contrapose h'],
  left:["当目标是 P ∨ Q 时，选择证明 P 这条路线。使用 left 后，待证目标就是 P。","For a goal P ∨ Q, choose the left alternative. After left, the remaining goal is P.",'left'],
  right:["当目标是 P ∨ Q 时，选择证明 Q 这条路线。使用 right 后，待证目标就是 Q。","For a goal P ∨ Q, choose the right alternative. After right, the remaining goal is Q.",'right'],
  tauto:['尝试用命题逻辑规则解决目标。','Try to solve the goal by propositional reasoning.','tauto'],
  simp:["把给定的定理加入化简规则，然后反复化简目标。simp [h] 会尝试在目标中使用 h 和已有化简规则。","Add facts to the simplifier and let it apply rules repeatedly. With simp [h], Lean can use h together with its existing simplification rules.",'simp [h]'],
  simp_add:["这个课程积木反复使用加法的结合律、交换律和左交换律，把两个和整理成同一种次序和括号。","This course tactic uses associativity, commutativity, and left commutativity to arrange sums in a common order and grouping.",'simp_add'],
  trivial:['当本关目标化为 True 时，用 trivial 给出它的证明。','In this level, use trivial to finish once the goal has become True.','trivial'],
  decide:["当命题带有判定算法时，让 Lean 计算它的真假。对具体数字先自己算一次，再用 decide 让 Lean 核验。","For a proposition with a decision procedure, Lean can compute its truth and supply evidence. With concrete numbers, predict the answer before using decide.",'decide'],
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
    const sample = (level.fixtures?.valid?.[0] || '').split('\n').find(line=>line.split(' ')[0] === name);
    const first = all.find(l=>(l.gameId || 'nng') === (level.gameId || 'nng') &&
      l.blocks.some(b=>b.code.split(' ')[0] === name));
    return {name, description:def?.[zh ? 0 : 1] ?? name, example:sample || def?.[2] || name,
      firstAppearance:first?.id, origin:docs[name]?.intro || first?.id};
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
