import {simpSpans} from './focused-simp.js';
import {practiceContext} from './rewrite-scope.js';
import { msg } from '../i18n/ui.js';
import { stageGoal } from './stage.js';

// Interpret only the familiar outer notation of a pretty-printed goal.
// Lean's own text remains available even when the notation has no reading here.
function outerForm(source) {
  let text = source.trim();
  if (!text || /["«»|]|:=|=>|==|<-|>=|<=|\b(?:if|then|else|match|fun|let|by|do)\b/u.test(text)) return {};
  const operators = ['↔', '→', '∨', '∧', '≠', '≤', '≥', '=', '<', '>'];
  while (text) {
    let depth = 0;
    let wraps = text.startsWith('(') && text.endsWith(')');
    const found = new Map();
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if ('([{⟨'.includes(char)) depth++;
      else if (')]}⟩'.includes(char)) depth--;
      if (depth !== 0) continue;
      if (i < text.length - 1) wraps = false;
      // A binder extends across its body, including any infix operators there.
      if (char === '∀' || char === '∃') break;
      if (operators.includes(char) && !found.has(char)) found.set(char, i);
    }
    if (wraps) { text = text.slice(1, -1).trim(); continue; }
    if (/^[∀∃]/u.test(text)) return { op: text.startsWith('∃!') ? '∃!' : text[0] };
    const op = operators.find(key => found.has(key));
    if (text.startsWith('¬') && !['↔', '→', '∨', '∧'].includes(op)) return { op: '¬' };
    if (!op) return { atom: text };
    const i = found.get(op);
    return { op, left: text.slice(0, i).trim(), right: text.slice(i + 1).trim() };
  }
  return {};
}

// Bare intros doesn't unfold a negation or an inequality like intro h does.
export function canIntroduceAll(target) {
  const {op}=outerForm(target);
  return op==='∀' || op==='→';
}

function contextRows(context) {
  const rows = [];
  for (const line of context.split('\n').filter(Boolean)) {
    if (rows.length && /^\s/u.test(line)) rows[rows.length - 1] += '\n' + line;
    else rows.push(line);
  }
  return rows;
}

function propNames(rows) {
  return new Set(rows.flatMap(row => /^(.+?)\s+:\s+Prop$/u.exec(row)?.[1].split(/\s+/u) || []));
}

function isProposition(text, props, depth = 0) {
  const {op, atom, right} = outerForm(text);
  if (op === '→') return depth < 12 && isProposition(right, props, depth + 1);
  return ['∃', '∃!', '¬', '∧', '∨', '↔', '=', '≠', '≤', '≥', '<', '>'].includes(op)
    || atom === 'False' || atom === 'True' || props.has(atom);
}

const shortName = text => /^[\p{L}\p{N}_][\p{L}\p{N}_'✝]*$/u.test(text);

export function goalReading(target, context = '') {
  const {op, atom, left, right} = outerForm(target);
  const props = propNames(contextRows(context));
  const simple = left && shortName(left) && shortName(right);
  switch (op) {
    case '∧': return simple ? msg("需要分别证明 {left} 和 {right}。", "Prove both {left} and {right}.", {left, right}) : msg("分别证明合取式两边的命题。", "Prove each side of the conjunction.");
    case '∨': return simple ? msg("给出 {left} 或 {right} 的证明就够了。", "A proof of either {left} or {right} suffices.", {left, right}) : msg("选择析取式的一边，证明这一边即可。", "Choose a side of the disjunction and prove it.");
    case '↔': return simple ? msg("既要从 {left} 推出 {right}，也要从 {right} 推出 {left}。", "Show that {left} implies {right} and that {right} implies {left}.", {left, right}) : msg("既要从左边推出右边，也要从右边推出左边。", "Prove the implication in both directions.");
    case '→':
      if (isProposition(left, props) && isProposition(right, props)) {
        return simple ? msg("可以先假设 {left} 成立，再证明 {right}。", "Assume {left}, then prove {right}.", {left, right}) : msg("可以先引入箭头左侧的假设，再证明右侧的结论。", "Introduce the premise on the left, then prove the conclusion on the right.");
      }
      return msg("给定一个左侧类型的输入，构造一个右侧类型的值。", "Given an input of the type on the left, construct a result of the type on the right.");
    case '¬': case '≠': return op === '≠' ? msg("先假设两边相等，再推出矛盾。", "Assume the two sides are equal and derive a contradiction.") : msg("先假设被否定的命题成立，再推出矛盾。", "Assume the negated proposition and derive a contradiction.");
    case '∃': return msg("需要给出一个具体对象，并证明它满足条件。", "Give a witness and prove that it satisfies the condition.");
    case '∃!': return msg("需要给出满足条件的对象，并证明它是唯一的。", "Give a witness that satisfies the condition and prove it is unique.");
    case '∀': return msg("任取一个满足条件的对象，给出相应的结果。", "Take an arbitrary input and provide the required result.");
    case '=':
      if (left === right) return msg("等号两边已经是同一个式子。", "Both sides of the equation are the same expression.");
      if (/[?][\p{L}\p{N}_]/u.test(target)) return msg("问号开头的项还未确定。目标是证明等号两边相等。", "Terms with a question mark are still undetermined. The two sides must be equal.");
      return '';
    case '≤': return msg("需要说明左边小于或等于右边。", "Show that the left side is at most the right side.");
    case '≥': return msg("需要说明左边大于或等于右边。", "Show that the left side is at least the right side.");
    case '<': return msg("请证明左边小于右边。", "Show that the left side is strictly smaller.");
    case '>': return msg("请证明左边大于右边。", "Show that the left side is strictly larger.");
  }
  if (atom === 'False') return msg("请从已知条件推出矛盾。", "Derive a contradiction from the assumptions.");
  if (atom === 'True') return msg("请证明 True。", "Provide a proof of True.");
  if (['Nat', 'MyNat', 'ℕ'].includes(atom)) return msg("请给出一个自然数。", "Provide a natural number.");
  if (props.has(atom)) return msg("请证明 {atom}。", "Give a proof of {atom}.", {atom});
  return '';
}

const caseNames = new Map([
  ['zero', ['零的情形', 'Zero case']], ['succ', ['后继情形', 'Successor case']],
  ['left', ['左分支', 'Left branch']], ['right', ['右分支', 'Right branch']],
  ['inl', ['左侧成立的情形', 'Left alternative']], ['inr', ['右侧成立的情形', 'Right alternative']],
  ['mp', ['正向推导', 'Forward implication']], ['mpr', ['反向推导', 'Reverse implication']],
]);

export function branchName(name, index) {
  return name ? name.split('.').map(part => caseNames.has(part) ? msg(...caseNames.get(part)) : part).join(' › ') : msg("目标 {n}", "Goal {n}", {n:index + 1});
}

export function describeContext(context) {
  const rows = contextRows(context);
  const props = propNames(rows);
  return rows.map(text => {
    const type = /^[^:\n]+?\s+:\s+([\s\S]+)$/u.exec(text)?.[1];
    let kind = msg("局部对象", "Available term");
    if (type === 'Prop') kind = msg("命题", "Proposition");
    else if (['ℕ', 'Nat', 'MyNat'].includes(type)) kind = msg("自然数", "Natural number");
    else if (type && isProposition(type, props)) kind = msg("已知条件", "Assumption");
    else if (type && outerForm(type).op === '→') kind = msg("函数", "Function");
    return {text, kind};
  });
}

// Preserve the original Lean text for copying. Only the chosen occurrence
// is marked; the action stays on the normal simp brick in the toolbox.
function paintSubterms(host,location,focus) {
  if (!focus) return;
  const text=host.textContent;
  const parts=simpSpans(focus.block,text,location);
  if (!parts.length) return;
  host.replaceChildren();
  let pos=0;
  for (const part of parts) {
    const pick=host.ownerDocument.createElement('button');
    pick.type='button';
    pick.className='simp-subterm';
    pick.textContent=part.expression;
    pick.dataset.simpCommand=part.command;
    pick.title=msg('选中 {expr} 进行化简','Select {expr} for simplification',{expr:part.label});
    pick.setAttribute('aria-label',pick.title);
    pick.setAttribute('aria-pressed',String(focus.menu.value===part.command));
    pick.addEventListener('click',()=>focus.pick(part.command,location));
    host.append(text.slice(pos,part.start),pick);
    pos=part.end;
  }
  host.append(text.slice(pos));
}

export function renderGoalStage(root, level, result, selected = 0, focus) {
  const find = selector => root.querySelector(selector);
  if (!result && level.initialGoals) result = {goalStates:level.initialGoals};
  const current = stageGoal(level, result, selected);
  const visibleContext=practiceContext(level,contextRows(current.context));
  const states = result?.goalStates || [];
  const active = states[current.index];
  const count = find('[data-goal-count]');
  const branches = find('[data-branch]');
  const guide = level.courseLocale === 'zh' && level.guide;
  const options = states.map((state, i) => {
    const text = guide && guide.describe(state.target,state.context.join('\n'),state.name)?.label;
    if (text && level.initialGoals) return text;
    return text ? (i+1)+' · '+text : branchName(state.name,i);
  });
  find('[data-branch-wrap]').hidden = options.length < 2;
  if (branches.options.length !== options.length || options.some((name, i) => branches.options[i].textContent !== name)) {
    branches.replaceChildren(...options.map((text, i) => {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = text;
      return option;
    }));
  }
  branches.value = String(current.index);
  count.hidden = states.length < 2;
  count.textContent = active ? (result?.beforeError ? msg("当时有 {n} 个目标", "Goals at this point: {n}", {n:states.length}) : msg("剩余 {n} 个目标", "Goals remaining: {n}", {n:states.length})) : '';
  const prefixClosed = Boolean(result?.prefixComplete && !active);
  const cursor = Number.isInteger(result?.cursorLine) ? msg("第 {n} 行", "Line {n}", {n:result.cursorLine}) : '';
  const cursorClosed = !!result?.cursorClosed;
  const noCursor = !!result?.cursorUnavailable;
  const cursorPending = !!result?.cursorPending;
  let label = msg("本关要证明", "Level goal");
  if (prefixClosed) label = msg("这一步之后", "After this step");
  else if (result?.completion === 'story') label = msg("彩蛋中的命题", "Epilogue statement");
  else if (result?.ok) label = msg("已证明", "Proved");
  else if (result?.beforeError && active) label = msg("出错前的目标", "Goal before the error");
  else if (active) label = states.length === 1 && active.name ? msg("还要证明 · {branch}", "To prove · {branch}", {branch:options[0]}) : msg("还要证明", "To prove");
  if (cursor) {
    label = cursor;
    if (result.beforeError && active) label += msg(" · 出错前", " · before the error");
    else if (active?.name && states.length === 1) label += ' · ' + options[0];
  }
  if (guide && active && !cursor && !result?.beforeError) label = '现在要证';
  find('[data-goal-label]').textContent = label;
  // A cleared practice stack should not fall back to the original problem.
  const complete = level.guidedPractice && result?.ok && !active && !cursor && result.completion!=='story';
  const noOpenGoal = complete || prefixClosed || cursorClosed || noCursor || cursorPending;
  const note = guide && !noOpenGoal && guide.describe(current.target,current.context,active?.name);
  const facts = find('[data-facts]');
  const paired = guide && !noOpenGoal;
  facts.hidden = !paired || !visibleContext.length;
  if (facts.hidden) facts.replaceChildren();
  else {
    const rules = new Map(level.priorTheorems.map(r=>[r.name,r.description]));
    facts.replaceChildren(...visibleContext.map(binding=>{
      const row = document.createElement('div');
      const code = document.createElement('code');
      code.textContent = binding;
      row.append(code);
      const name = binding.split(/\s+:\s+/u,1)[0];
      paintSubterms(code,name,focus);
      const explanation = rules.get(name) || guide.explainBinding(binding);
      if (explanation) {
        const text = document.createElement('span');
        text.className = 'proof-meaning';
        text.textContent = explanation;
        row.append(text);
      }
      return row;
    }));
  }
  find('[data-turnstile]').hidden = noOpenGoal || !!result?.ok;
  find('[data-goals]').textContent = cursorPending ? msg("正在读取这里的目标…", "Reading the goal here…") : noCursor ? msg("此处没有策略状态", "No tactic state is available here") :
    noOpenGoal ? msg("没有待证目标", "No Goals") : current.target;
  paintSubterms(find('[data-goals]'),'⊢',focus);
  const meaning = find('[data-goal-meaning]');
  meaning.textContent = note?.text || '';
  meaning.hidden = !meaning.textContent;
  const reading = find('[data-goal-reading]');
  reading.textContent = level.guidedPractice || result?.ok || noOpenGoal ? '' : goalReading(current.target, current.context);
  reading.hidden = !reading.textContent;
  find('[data-context-wrap]').hidden = !!paired || !visibleContext.length || noOpenGoal;
  find('[data-context-label]').textContent = result?.ok ? msg("题目给出的变量与假设", "Original assumptions and objects") : msg("当前变量与假设", "Available assumptions and objects");
  if (paired) return;
  current.context=visibleContext.join('\n');
  const context = find('[data-context]');
  if (!level.blocks?.some(b=>b.simpExpressions) && context.dataset.source === current.context) return;
  context.dataset.source = current.context;
  context.replaceChildren(...describeContext(current.context).map(({text, kind}) => {
    const row = document.createElement('li');
    const type = document.createElement('span');
    type.className = 'context-kind';
    type.textContent = kind;
    const code = document.createElement('code');
    code.textContent = text;
    paintSubterms(code,text.split(/\s+:\s+/u,1)[0],focus);
    row.append(type, code);
    return row;
  }));
}
