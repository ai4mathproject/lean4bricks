import {activeLocale,msg,uiText} from '../i18n/ui.js';

// The studio owns the names of built-in tactics. Project-specific operands,
// availability, help text and proof syntax remain course data.
const names={
  intro:['引入','Introduce'], intros:['全部引入','Introduce all'],
  apply:['应用定理','Apply a theorem'], exact:['恰好是','Specify proof'],
  assumption:['自动匹配假设','Match assumption'], have:['建立中间结论','Establish a fact'],
  use:['给出','Supply'], obtain:['提取见证','Obtain witnesses'],
  simp:['化简','Simplify'], decide:['核对计算','Check computation'],
  rw:['改写','Rewrite'], rewrite:['改写','Rewrite'],
  nth_rewrite:['改写指定位置','Rewrite an occurrence'], nth_rw:['改写指定位置','Rewrite an occurrence'],
  rfl:['自反','Reflexivity'], symm:['对称','Symmetry'],
  unfold:['展开定义','Unfold definition'], constructor:['拆分目标','Split goal'],
  contradiction:['推出矛盾','Contradiction'], interval_cases:['区间枚举','Enumerate interval'],
  by_cases:['按排中律分类','Split by cases'], induction:['数学归纳','Induction'],
  cases:['分情况','Cases'], rcases:['拆分假设','Split a hypothesis'],
  clear:['移除已用条件','Clear a hypothesis'], left:['选择左侧','Choose left'], right:['选择右侧','Choose right'],
  refine:['搭建证明项','Refine'], repeat:['重复操作','Repeat'], split:['拆开条件式','Split a conditional'],
  change:['展开目标','Change goal'], show:['重述目标','Restate goal'], subst:['代入等式','Substitute'],
  funext:['函数外延','Function extensionality'], omega:['整数推理','Integer arithmetic'],
  simp_add:['整理加法','Normalize addition'], calc:['等式链','Calculation'],
  trivial:['证明真命题','Trivial'], contrapose:['证明逆否命题','Contrapose'],
  tauto:['命题推理','Propositional reasoning'], exfalso:['转为证明假','Prove false'],
  if:['条件证明','Conditional proof'], replace:['替换条件','Replace a hypothesis'],
  rename_i:['重命名','Rename'], xyzzy:['剧情彩蛋','Story secret'],
  conv:['局部变换','Conversion'], simp_all:['化简全部','Simplify all'],
  norm_num:['数值计算','Normalize numbers'], ring:['环运算','Ring identities'],
};
export const tacticNames=Object.freeze(Object.fromEntries(Object.entries(names)
  .map(([op,[zh,en]])=>[op,Object.freeze({zh,en})])));

export const tacticHead=code=>code.trimStart().split(/\s+/u,1)[0];

export function tacticLabel(code,lang=activeLocale()) {
  const head=tacticHead(code);
  if(!Object.hasOwn(tacticNames,head)) return head;
  const {zh,en}=tacticNames[head];
  if(lang==='zh'||lang==='en') return tacticNames[head][lang];
  return lang===activeLocale()?msg(zh,en):en;
}

// A fixed operand is separate from the tactic caption, so even in the
// blocks-only display two fixed templates can be distinguished.
export function brickOperand(block) {
  if(block?.code==='intro') return msg('自动取名','Automatic name');
  return /^(?:exact|apply|repeat) (\S+) \{arg\}$/u.exec(block?.code)?.[1] || '';
}

export function brickLabel(block,showName=false) {
  if(!block?.code) return '';
  if(showName==='lean') return tacticHead(block.code);
  if(Object.hasOwn(tacticNames,tacticHead(block.code))) {
    const label=tacticLabel(block.code), op=tacticHead(block.code);
    return showName && label!==op ? label+' · '+op : label;
  }
  return block.labels?.[activeLocale()] || block.labels?.en || uiText(block.label || tacticHead(block.code));
}

// Apply to exported and in-memory courses as well as the renderer. Do not
// mutate a source level: courses may reuse frozen brick objects.
export function withTacticLabels(level) {
  const blocks=level.blocks.map(block=>{
    const head=tacticHead(block.code);
    if(!Object.hasOwn(tacticNames,head)) return block;
    const labels=tacticNames[head];
    return {...block,label:labels.zh,labels};
  });
  return {...level,blocks};
}
