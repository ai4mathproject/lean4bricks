import { msg } from '../i18n/ui.js';
import { facts } from './reference/catalog.js';

const ident = "[\\p{L}_][\\p{L}\\p{N}\\p{M}_'₀-₉]*(?:\\.[\\p{L}_][\\p{L}\\p{N}\\p{M}_'₀-₉]*)*";
const application = new RegExp('^(apply|refine|exact) (?:(' + ident + ') )?\\{arg\\}$','u');
const nameStart = new RegExp('^(@?' + ident + ')(?=\\s|$)','u');
const knownDeclarations = new Map(facts.map(fact => [fact.name, fact.declaration]));

export function applicationOperation(block) {
  return application.exec(block?.code || '')?.[1] ?? null;
}

// Only decode the editable slot. The kernel decides whether the tactic fits.
export function applicationArgument(block, tactic) {
  if (!applicationOperation(block) || typeof tactic !== 'string' || /[\n\r\u2028\u2029]/u.test(tactic)) return null;
  const fixed = block.code.slice(0,-'{arg}'.length);
  const argument = tactic.startsWith(fixed) ? tactic.slice(fixed.length) : '';
  return argument.trim() && argument === argument.trim() ? argument : null;
}

function fixedTerm(block) { return application.exec(block.code)?.[2] || ''; }

function namedTerm(operation, selected) {
  return selected?.startsWith(operation + ' ') ? nameStart.exec(selected.slice(operation.length+1))?.[1] : null;
}

// Read display names from declarations already checked when the reference
// catalog was built. Unknown syntax falls back to Lean's declaration query.
function knownSchema(term, level) {
  const name = term?.replace(/^@/, '');
  const decl = level?.referencePage ? level.referencePage.theorems.find(f=>f.name===name)?.declaration : knownDeclarations.get(name);
  if (!decl) return null;
  let text = decl.slice(term.replace(/^@/, '').length).trimStart();
  const parameters = [];
  while (text.startsWith('(') || text.startsWith('{')) {
    const close = text.startsWith('(') ? ')' : '}';
    let depth = 1, i = 1;
    for (; i < text.length && depth; i++) {
      if (text[i] === text[0]) depth++;
      else if (text[i] === close) depth--;
    }
    if (depth) return null;
    const binder = text.slice(1,i-1);
    const colon = binder.indexOf(' : ');
    if (colon < 1) return null;
    for (const name of binder.slice(0,colon).split(/\s+/u)) {
      if (!new RegExp('^'+ident+'$','u').test(name)) return null;
      parameters.push({name, type:binder.slice(colon+3), implicit:text[0] === '{'});
    }
    text = text.slice(i).trimStart();
  }
  return text.startsWith(':') ? {term, type:decl, parameters} : null;
}

export function applicationTemplate(block, level) {
  const operation = applicationOperation(block);
  if (!operation) return '';
  const theorem = fixedTerm(block);
  const schema = theorem ? knownSchema(theorem, level) : null;
  const visible = schema?.parameters.filter(parameter => !parameter.implicit).map(p => '?' + p.name);
  return theorem ? operation + ' ' + theorem + ' ' + (visible?.length ? visible.join(' ') : '?arg')
    : operation + ' ' + ({apply:'?rule',refine:'?term',exact:'?proof'})[operation];
}

// Lean accepts named arguments immediately after the head. Keep the existing
// operand text. Replacing an already named argument is left to the text field.
export function withNamedArgument(operation, selected, term, name, value) {
  if (typeof selected !== 'string' || !['apply','refine','exact'].includes(operation) || !new RegExp('^@?' + ident + '$','u').test(term || '') ||
      !new RegExp('^'+ident+'$','u').test(name) || !value?.trim() || /[\r\n\u2028\u2029]/u.test(value)) return null;
  const head = operation + ' ' + term;
  if (selected !== head && !selected.startsWith(head + ' ')) return null;
  if (new RegExp('\\(\\s*'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*:=','u').test(selected.slice(head.length))) return null;
  return head + ' (' + name + ' := ' + value.trim() + ')' + selected.slice(head.length);
}

export function createApplicationControl(doc, probe, onChoice, onManual) {
  const el = (tag, name, text) => {
    const n = doc.createElement(tag);
    if (name) n.className = name;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const btn = (name, text) => { const b=el('button',name,text); b.type='button'; return b; };
  const option = (value, text) => {const o = el('option','',text); o.value=value; return o;};
  const node = el('div','application-choices');
  const schemaText = el('code','application-schema');
  const actions = el('div','application-actions');
  const query = btn('application-query','');
  const manual = btn('application-manual',msg('手动输入参数…','Enter an argument…'));
  const status = el('small','application-status');
  status.setAttribute('role','status');
  const select = el('select','application-results');
  select.setAttribute('aria-label',msg('Lean 已确认可用的步骤','Steps checked by Lean'));
  const more = btn('application-more',msg('更多选项','Show more choices'));
  const detail = el('div','application-detail');
  const named = el('div','application-named');
  const binder = el('select','application-binder');
  binder.setAttribute('aria-label',msg('选择要指定的参数','Parameter to fill'));
  const value = el('input','application-value');
  value.type='text'; value.autocomplete='off'; value.spellcheck=false;
  value.setAttribute('aria-label',msg('参数的 Lean 表达式','Lean argument expression'));
  value.placeholder = msg('输入 Lean 表达式','Enter a Lean expression');
  const use = btn('application-set',msg('填入参数','Set argument'));
  named.append(binder,value,use);
  actions.append(query, manual);
  node.append(schemaText,actions,status,select,more,detail,named);
  manual.hidden = !onManual;

  let spec, key, generation = 0, abort, pending = false, opened = false, destroyed = false;
  let rows = [], nextPage = null, schema = null, problem = '';
  const isHard = () => spec?.difficulty === 'hard';
  const operation = () => applicationOperation(spec.block);
  const chosenTerm = () => fixedTerm(spec.block) || (spec.explicit && namedTerm(operation(),spec.selected)) || '';
  const currentTactic = () => (spec.explicit && spec.selected) || (operation() + ' ' + chosenTerm());

  function updateDetails(row) {
    detail.replaceChildren();
    detail.hidden = !row;
    if (!row) return;
    const binding = (row.assignments || []).filter(a => a.name && a.value && !a.value.startsWith('?'))
      .map(a => a.name.replace(/^\?/,'') + ' := ' + a.value);
    if (binding.length) detail.append(el('code','application-bindings',binding.join(' · ')));
    const goals = row.goals || [];
    detail.append(el('small','', goals.length
      ? msg('还需证明 {n} 个目标','Remaining goals: {n}',{n:goals.length})
      : msg('这一步可以完成当前目标。','This step closes the current goal.')));
    if (goals.length) {
      const list = el('ul','application-goals');
      for (const goal of goals) {
        const item = el('li');
        item.append(el('code','',typeof goal === 'string' ? goal : goal.target));
        list.append(item);
      }
      detail.append(list);
    }
  }

  function renderNamed() {
    let remembered = binder.value;
    const parameters = schema?.parameters || [];
    binder.replaceChildren(...parameters.filter(p => !p.anonymous && p.name && p.name !== '_').map(p =>
      option(p.name, '?' + p.name + (p.type ? ' : ' + p.type : ''))));
    if (parameters.some(p => p.name === remembered)) binder.value = remembered;
    named.hidden = !opened || !binder.children.length || !isHard();
    use.disabled = !withNamedArgument(operation(), currentTactic(), chosenTerm(), binder.value, value.value);
  }

  function paint() {
    const hard = isHard();
    const ready = spec.state === 'ready';
    const term = chosenTerm();
    schemaText.hidden = !hard;
    schemaText.textContent = !hard ? '' : (spec.explicit && spec.selected) || applicationTemplate(spec.block,spec.level);
    query.hidden = hard && !term;
    manual.hidden = !onManual || !hard;
    query.disabled = pending || (!hard && !ready) || (hard && !knownSchema(term,spec.level) && !ready);
    query.setAttribute('aria-expanded',String(opened));
    query.textContent = opened && !problem ? msg('收起','Collapse')
      : problem ? msg('重新查询','Retry lookup') : hard ? msg('查看参数声明','Show parameters')
      : msg('查看可用步骤','Show matching steps');
    select.hidden = hard || !opened || !rows.length;
    more.hidden = hard || !opened || nextPage == null;
    more.disabled = pending;
    let message = '';
    if (pending) message = msg('正在查询 Lean…','Checking with Lean…');
    else if (problem && opened) message = problem;
    else if (hard && opened && schema) message = schema.type || '';
    else if (!hard && !ready && (opened || spec.difficulty === 'easy')) message = spec.state === 'closed'
      ? msg('当前没有待证目标。','There are no open goals.') : msg('正在读取这一步的证明状态。','Waiting for the proof state.');
    else if (!hard && opened) {
      if (spec.difficulty === 'auto' && spec.selected) message = rows.length
        ? msg('Lean 已验证所选步骤。','Lean checked the selected step.')
        : msg('所选步骤无法匹配当前目标。','The current selection does not match this goal.');
      else message = rows.length
        ? msg('候选步骤来自当前假设、本关积木和已学定理。','Choices come from the current context, toolbox and course theorems.')
        : msg('用当前假设、本关积木和已学定理，都没有找到适用的步骤。','No matching step was found in this context and course toolbox.');
    }
    status.textContent = message; status.hidden = !message;
    const candidates = rows.map(row => {
      const goals = row.goals || [];
      const effect = goals.length === 0 ? msg('完成当前目标','Closes this goal')
        : msg('还剩 {n} 个目标','{n} remaining goal(s)', {n:goals.length});
      return option(row.tactic, row.tactic + ' · ' + effect);
    });
    const placeholder = option('',msg('请选择一个通过 Lean 验证的步骤','Choose a step verified by Lean'));
    placeholder.disabled = true;
    select.replaceChildren(placeholder,...candidates);
    select.value = rows.some(r => r.tactic === spec.selected) ? spec.selected : '';
    updateDetails(!hard && opened ? rows.find(r => r.tactic === select.value) : null);
    renderNamed();
  }

  async function inspect(start = 1) {
    const hard = isHard();
    const term = chosenTerm();
    if (destroyed || pending || (!hard && spec.state !== 'ready') || (hard && !term)) return;
    opened = true; problem = '';
    if (hard && (schema = knownSchema(term,spec.level))) { paint(); return; }
    const mine = generation;
    abort?.abort(); abort = new AbortController();
    pending = true; paint();
    const inspectSelected = spec.difficulty === 'auto' && applicationArgument(spec.block,spec.selected) !== null;
    const base = inspectSelected ? spec.selected : [operation(), hard ? term : fixedTerm(spec.block)].filter(Boolean).join(' ');
    try {
      const result = await probe(spec.level, spec.prefix, base, {schemaOnly:hard,start,signal:abort.signal});
      if (destroyed || mine !== generation) return;
      if (result?.available === false || !result) {
        problem = msg('暂时无法读取这一步的匹配结果，请重试。','This information is unavailable here. Try again.');
      } else if (hard) {
        schema = result.schema;
        if (!schema) problem = msg('暂时无法读取所选规则的声明。','The declaration is unavailable here.');
      } else {
        const seen = new Set(rows.map(row=>row.tactic));
        for (const row of result.matches || []) {
          if (row.symbolic || seen.has(row.tactic) || applicationArgument(spec.block, row.tactic) === null) continue;
          seen.add(row.tactic); rows.push(row);
        }
        nextPage = Number.isSafeInteger(result.next) && result.next > start ? result.next : null;
      }
    } catch {
      if (destroyed || mine !== generation) return;
      problem = msg('匹配尚未完成，请重试。','The lookup did not finish. Try again.');
    } finally {
      if (!destroyed && mine === generation) { pending=false; paint(); }
    }
  }

  query.addEventListener('click',() => {
    if (opened && !problem) {opened=false; paint(); return;}
    if (!isHard() && rows.length && !problem) {opened=true; paint(); return;}
    void inspect(rows.length && nextPage ? nextPage : 1);
  });
  more.addEventListener('click',() => { if (nextPage != null) void inspect(nextPage); });
  manual.addEventListener('click',() => onManual?.());
  select.addEventListener('change',() => {
    const row = rows.find(r => r.tactic === select.value);
    if (isHard() || !row || spec.state !== 'ready') return;
    updateDetails(row); onChoice(row.tactic);
  });
  value.addEventListener('input',renderNamed);
  value.addEventListener('keydown',event => {
    if (event.key === 'Enter' && !event.isComposing && !use.disabled) {
      event.preventDefault(); use.click();
    }
  });
  binder.addEventListener('change',renderNamed);
  use.addEventListener('click',() => {
    if (!isHard() || named.hidden) return;
    const tactic = withNamedArgument(operation(), currentTactic(), chosenTerm(), binder.value, value.value);
    if (tactic && applicationArgument(spec.block,tactic) !== null) onChoice(tactic);
  });
  return {
    node,
    update(next) {
      if (destroyed) return;
      const newKey = JSON.stringify([next.level.id,next.prefix,next.block.code,next.state,next.difficulty,
        next.difficulty==='auto' || (next.difficulty==='hard' && next.explicit) ? next.selected : '']);
      if (key === newKey && spec.selected === next.selected && spec.explicit === next.explicit) return;
      const changed = key !== newKey;
      if (changed) {
        generation++; abort?.abort(); pending=false; opened=false; schema=null; rows=[]; nextPage=null; problem=''; value.value='';
      }
      key = newKey; spec = next; paint();
      if (changed && spec.difficulty === 'easy' && spec.palette && spec.state === 'ready' && spec.auto !== false) {
        const mine = generation;
        queueMicrotask(() => {
          if (!destroyed && generation === mine && !opened && !node.parentElement?.closest('[hidden]')) void inspect();
        });
      }
    },
    destroy() { destroyed=true; generation++; abort?.abort(); },
  };
}
