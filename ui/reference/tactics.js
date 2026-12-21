import {entryMeaning} from './course-library.js';

// Practical summaries for the adapted tool box. Upstream TacticDoc is available separately.
const descriptions = {
  interval_cases:['按已有的严格上下界逐一枚举自然数，每个取值生成一个待证目标。','Use strict bounds to split a natural number into one goal per possible value.','interval_cases j'],
  clear:['移除不再使用的假设，避免归纳时它随变量一起被推广。','Remove a spent hypothesis before induction.','clear h'],
  change:['用按定义等价的表达式重写目标，可以借此展开核或陪集的成员条件。','Restate the goal by unfolding a definition, such as membership in a kernel or a coset.','change f x = 1'],
  funext:['把函数相等的目标化为对每个输入证明输出相等。','Reduce equality of functions to equality of their values at each input.','funext x'],
  omega:['用上下文中的自然数或整数等式、不等式和常数模数约束求证目标。','Prove a natural-number or integer arithmetic goal using equalities, inequalities and constant moduli in the context.','omega'],
  subst:['用已有等式给变量代值，并在条件和目标中替换它。','Use an equality to replace a variable throughout the hypotheses and the goal.','subst n₃'],
  rfl:["等号两边本来就是同一个式子时，用 rfl 即可证明。这用的是等号的自反性。","When both sides of an equality are the same expression, rfl closes the goal by reflexivity. Compare the sides before doing any arithmetic.",'rfl'],
  rw:["若 h : A = B，rw [h] 把目标中匹配的 A 换成 B，rw [← h] 则把 B 换成 A。要改写假设 hx，用 rw [h] at hx。","Given h : A = B, rw [h] replaces matching A with B. Use rw [← h] to replace B with A, or rw [h] at hx to rewrite the hypothesis hx.",'rw [h]'],
  nth_rewrite:["同一个式子出现多次时，可以只改其中一处。匹配位置从 1 开始数，nth_rewrite 2 [h] 只改第二处。","When an expression occurs several times, count the matches starting at 1. nth_rewrite 2 [h] rewrites just the second match.",'nth_rewrite 2 [h]'],
  induction:["对自然数 n 做归纳，先证 n = 0 的情形，再证后继情形。induction n with d hd 中，d 是任意自然数，hd 是归纳假设。用 hd 证明结论对 succ d 也成立。","Induction gives a zero case and a successor case. In with d hd, d names the smaller natural number and hd is a proof of the claim for d. Use hd to prove the claim for succ d.",'induction n with d hd'],
  exact:["若假设 h 恰好就是要证的命题，用 exact h 即可。也可以给出一个已经证明的定理。","When the type of a hypothesis or theorem matches the goal, give its name or proof term to exact. Compare what follows the colon with the current goal.",'exact h'],
  apply:["若 h : P → Q，要证 Q，可用 apply h 将目标化为 P。若已有 hp : P，用 apply h at hp 可把 hp 改为 Q 的证明。","If h takes a proof of P to a proof of Q, use apply h on a goal Q to leave P to prove. If you already have hp : P, apply h at hp changes hp into evidence for Q.",'apply h'],
  intros:['把当前目标开头的全称变量和前提一次引入。名字由 Lean 选取，可在证明状态中查看。对 ¬P 或 x ≠ y，用 intro h 引入反设。','Introduce all leading variables and hypotheses at once. Read their names in the proof state, or use intro h for a negation or inequality.','intros'],
  intro:['同一个 intro 可以引入变量或假设。看目标的开头。若是 ∀ x，intro x 就是任取一个 x。若是 P → Q，intro h 就是假设 P 成立，给它起名 h，接着证明 Q。名字可以自己选。','Use intro for both variables and hypotheses. For ∀ x, use intro x to take an arbitrary x. For P → Q, use intro h to assume P under the name h, leaving Q to prove. You choose the name.','intro x'],
  symm:["symm 交换等式两边。比如，要证 b = a，而手里的定理写成 a = b，就可以先用 symm。","Use symm when a known fact points the other way. For instance, it changes a goal b = a into a = b.",'symm'],
  cases:["对自然数用 cases，可以分零和后继两种情况讨论。对假设 h : P ∨ Q 用 cases，则分 P 成立和 Q 成立两种情况。","Inspect how an object was constructed. A natural number gives zero and successor cases. A hypothesis h : P ∨ Q gives one case assuming P and one assuming Q.",'cases h'],
  rcases:["按指定的形式拆开假设。h₁ | h₂ 表示分两种情况讨论，⟨a, ha⟩ 表示取出一个对象 a 以及它满足条件的证明 ha。","Break a hypothesis into named pieces. The pattern h₁ | h₂ describes two alternatives. The pattern ⟨a, ha⟩ extracts a witness and its evidence.",'rcases h with ⟨a, ha⟩'],
  obtain:["若 h 说明存在满足条件的对象，obtain ⟨d, hd⟩ := h 就给这个对象取名 d，给它满足条件的证明取名 hd。","Given h asserting existence, obtain ⟨d, hd⟩ := h names the witness d and its evidence hd for use in later steps.",'obtain ⟨x, hx⟩ := h'],
  use:['目标是 ∃ x, P x 时，用 use w 给出一个候选对象 w。接着证明 P w。若有多个对象，每次给出一个。','For ∃ x, P x, choose a witness with use w. Then prove P w. Supply one witness at a time.','use w'],
  have:["用 have 给中间结论取名。已有证明 t 时可写 have hp := t；要先证一个命题 P，可写 have hp : P，然后给出证明。","Name an intermediate fact for later steps. Write have hp := t to save existing evidence, or have hp : P and supply a proof of P.",'have hp := h.left'],
  replace:['用新结论替换同名假设。例如，replace h := h.symm 会将等式 h 换成反向的等式。','Replace a local hypothesis with a new result.','replace h := h.symm'],
  rename_i:['给 Lean 自动引入的变量或假设取名，方便在后面引用。','Choose names for inaccessible variables in the local context.','rename_i d hd'],
  by_cases:["by_cases h : P 把证明分成两种情况。在第一种情况下可以用 h : P，在第二种情况下可以用 h : ¬ P。两种情况都要证明。","Choose a proposition P and prove two cases. The first assumes h : P and the second h : ¬ P. Both cases must be proved.",'by_cases h : a = 0'],
  contrapose:["用逆否命题来证明原命题。若已知 h : P，目标是 Q，就改为从 ¬ Q 推出 ¬ P。","With h : P and a goal Q, contraposition lets you reason from ¬ Q toward ¬ P. Look at the new assumption and goal before continuing.",'contrapose h'],
  left:["要证 P ∨ Q，若打算证明 P，就用 left。接下来的目标是 P。","For a goal P ∨ Q, choose the left alternative. After left, the remaining goal is P.",'left'],
  right:["要证 P ∨ Q，若打算证明 Q，就用 right。接下来的目标是 Q。","For a goal P ∨ Q, choose the right alternative. After right, the remaining goal is Q.",'right'],
  tauto:['用命题逻辑自动推理。例如，假设中同时有 P 和 ¬ P 时，可以用 tauto 从矛盾推出结论。','Try to solve the goal by propositional reasoning.','tauto'],
  simp:["反复使用化简规则整理目标。写 simp [h] 可以把 h 加入这次化简。","Add facts to the simplifier and let it apply rules repeatedly. With simp [h], Lean can use h together with its existing simplification rules.",'simp [h]'],
  simp_add:["用加法结合律、交换律和左交换律整理加数的顺序和括号。","This course tactic uses associativity, commutativity, and left commutativity to arrange sums in a common order and grouping.",'simp_add'],
  trivial:['当目标已经化为 True 时，用 trivial 即可完成证明。','In this level, use trivial to finish once the goal has become True.','trivial'],
  decide:["如果待证命题可以直接计算判定，decide 会让 Lean 算出结果。例如，具体数字之间的等式就可以这样证明。","For a proposition with a decision procedure, Lean can compute its truth and supply evidence. With concrete numbers, predict the answer before using decide.",'decide'],
  refine:['先写出证明的大致形式，用 ?_ 留出待补的部分。每个尚未确定的部分都会成为新的目标。','Build a proof term with holes and fill the resulting goals.','refine ⟨?_, ?_⟩'],
  assumption:['自动在当前分支的假设中寻找能直接证明目标的一条，无需填写名字。比如目标是 P，已有 h : P，点击一次就完成。若选择 exact，则要自己指出依据，例如 exact h。','Automatically find a local hypothesis that proves the current goal. For a goal P and a hypothesis h : P, assumption finds h, while exact h uses the name you specify.','assumption'],
  constructor:['用构造子证明目标。例如，要证 P ∧ Q，constructor 会让你分别证明 P 和 Q。','Build the goal using a constructor and provide its arguments.','constructor'],
  contradiction:['从已有假设中找出矛盾，用它完成证明。','Use contradictory hypotheses in the local context.','contradiction'],
  exfalso:['把当前目标改成 False。接下来只要推出矛盾，就能证明原来的命题。','Reduce the current goal to False and derive a contradiction.','exfalso'],
  repeat:['反复执行指定策略，直到这一步不能再用。','Repeatedly apply a tactic until it no longer succeeds.','repeat rw [h]'],
  xyzzy:['完成费马大定理这一关的剧情彩蛋。这里记录的是剧情进度。','Trigger the Fermat epilogue. This action records story completion.','xyzzy'],
};

export function tacticName(source) {
  return source.trimStart().split(/\s+/u, 1)[0];
}

export function tacticsFor(level, lang, all, docs = {}) {
  const zh = lang === 'zh';
  const names = [...new Set(level.blocks.map(b=>tacticName(b.code)))];
  const course = level.gameId || 'nng';
  return names.filter(name => level.courseLibrary || name !== 'trivial' || level.id === 'algorithm-6').map(name => {
    const entry = level.courseLibrary?.tactics.get(name)
      || level.authoredCourse?.library?.tactics?.find(t => t.id === name);
    const first = all.find(l => (l.gameId || 'nng') === course &&
      l.blocks.some(b => tacticName(b.code) === name));
    const demonstration = level.tacticExamples?.find(ex => tacticName(ex.command) === name);
    const sample = name==='use' ? undefined : (level.fixtures?.valid?.[0] || '').split('\n').find(line => tacticName(line) === name);
    const legacy = level.tacticNotes?.[name] ?? descriptions[name];
    return {name, demonstration, ...(entry ? entryMeaning(entry, lang)
      : {description:legacy?.[zh ? 0 : 1] || name}),
      example:demonstration?.command || level.tacticSamples?.[name] || sample || entry?.example || legacy?.[2] || name,
      firstAppearance:first?.id, origin:entry?.origin || docs[name]?.intro || first?.id};
  });
}

export const codeExamples = [
  {kind:'calc', zh:'用两个等式推出第三个等式', en:'Chain two equalities',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : a = c := by',
    body:'calc\n  a = b := hab\n  _ = c := hbc'},
  {kind:'calc', zh:'先将一条等式反向', en:'Reverse an equality first',
    header:'example (a b c : Nat) (hca : c = a) (hcb : c = b) : a = b := by',
    body:'calc\n  a = c := hca.symm\n  _ = b := hcb'},
  {kind:'calc', zh:'用相等的参数替换函数的输入', en:'Substitute equal arguments under a function',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : Nat.succ a = Nat.succ c := by',
    body:'calc\n  Nat.succ a = Nat.succ b := congrArg Nat.succ hab\n  _ = Nat.succ c := congrArg Nat.succ hbc'},
  {kind:'calc', zh:'用两个不等式推出第三个', en:'Compose two inequalities',
    header:'example (a b c : Nat) (hab : a ≤ b) (hbc : b ≤ c) : a ≤ c := by',
    body:'calc\n  a ≤ b := hab\n  _ ≤ c := hbc'},
  {kind:'grind', zh:'用已有等式自动推理', en:'Use the available equalities automatically',
    header:'example (a b c : Nat) (hab : a = b) (hbc : b = c) : a = c := by',
    body:'grind'},
];
