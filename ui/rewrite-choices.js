import { msg } from '../i18n/ui.js';
import { rewriteRules } from './rewrite-direction.js';

export function canPickRewrite(tactic) {
  const rule = rewriteRules(tactic);
  return /^\s*(?:rw|rewrite)\s*\[/u.test(tactic) && rule?.rules.length === 1
    && (!rule.location || rule.location === '⊢' || /^[\p{L}_][\p{L}\p{N}_'✝]*$/u.test(rule.location));
}

// At most one read-only probe is active. Coalesce identical requests, and
// skip old branches/rows that disappeared before reaching the compiler.
export function createRewriteLookup(probe) {
  const entries = new Map();
  let busy = false;
  let activeEntry;
  async function drain() {
    if (busy) return;
    busy = true;
    try {
      for (const [key, entry] of entries) {
        if (!entry.waiters.length) continue;
        let result = null;
        if (entry.waiters.some(w => w.wanted())) {
          activeEntry = entry;
          entry.controller = new AbortController();
          try { result = await probe(entry.level, entry.prefix, entry.rule, {start:entry.start, signal:entry.controller.signal}); }
          catch { result = {available:false}; }
          activeEntry = null;
        }
        for (const w of entry.waiters.splice(0)) w.resolve(result);
        if (result?.available) entry.result = result;
        else entries.delete(key);
      }
      if (entries.size > 96) {
        for (const [key, entry] of entries) {
          if (!entry.waiters.length) entries.delete(key);
          if (entries.size <= 96) break;
        }
      }
    } finally { busy = false; }
  }
  const lookup = (level, prefix, rule, wanted, start = 1) => {
    const key = JSON.stringify([level.id, prefix, rule, start]);
    const entry = entries.get(key) ?? {level, prefix, rule, start, waiters:[]};
    if (entry.result) return Promise.resolve(entry.result);
    entries.set(key, entry);
    const promise = new Promise(resolve => entry.waiters.push({resolve, wanted}));
    queueMicrotask(drain);
    return promise;
  };
  lookup.retire = () => queueMicrotask(() => {
    if (activeEntry && activeEntry.waiters.every(w => !w.wanted())) activeEntry.controller.abort();
  });
  return lookup;
}

export function bindingsText(match) {
  return (match?.assignments ?? []).map(({name, value}) =>
    (name.startsWith('?') ? name : '?' + name) + ' := ' + value).join(' · ');
}

function locationText(match) {
  const location = match.location && match.location !== '⊢' ? match.location : msg('目标', 'Goal');
  const side = match.side === 'left' ? msg('左侧','left side')
    : match.side === 'right' ? msg('右侧','right side') : '';
  return [location + ' #' + match.occurrence, side].filter(Boolean).join(' · ');
}

// A selection belongs to one rule, at one point in one proof. As soon as that
// changes discard its old query result, even while the previous Wasm call runs.
export function createMatchControl(doc, lookup, onChoice, onInstance, eager, toolbox = false, difficulty = 'easy') {
  const node = doc.createElement('div');
  node.className = 'rewrite-matches';
  const label = doc.createElement('label');
  const title = doc.createElement('span');
  title.textContent = msg('匹配位置', 'Match position');
  const select = doc.createElement('select');
  select.className = 'rewrite-match-select';
  const status = doc.createElement('small');
  status.className = 'rewrite-assignment'; status.setAttribute('role', 'status');
  const retry = doc.createElement('button');
  retry.type = 'button'; retry.hidden = true; retry.textContent = msg('重试匹配', 'Retry matching');
  const more = doc.createElement('button');
  more.type = 'button'; more.hidden = true;
  label.append(title, select); node.append(label, status, more, retry);
  let brief;
  if (toolbox) {
    node.classList.add('palette-matches');
    brief = doc.createElement('p');
    node.prepend(brief);
    const help = doc.createElement('details'), summary = doc.createElement('summary');
    summary.textContent = msg('rw 怎么用？', 'How does rw work?');
    const sample = doc.createElement('p');
    sample.textContent = msg('“新式 ← 原式”把结果写在左边。例如原目标中有 b + 0 和 c + 0，使用 add_zero 时可以选择 b ← b + 0 或 c ← c + 0。选择后放入积木，只改写选中的一处。', 'Read replacement ← original with the result on the left. If the goal contains b + 0 and c + 0, add_zero offers b ← b + 0 and c ← c + 0. Pick one and add the block to rewrite exactly that occurrence.');
    const link = doc.createElement('a');
    const url = new URL(doc.URL);
    url.searchParams.set('level','tutorial-5'); url.searchParams.set('mode','blocks');
    link.href = url.href; link.textContent = msg('练习：选择加零的位置', 'Practice choosing where to rewrite');
    help.append(summary, sample, link); node.append(help);
  }
  const automatic = difficulty === 'auto';
  let holder = node, disclosure;
  if (automatic) {
    holder = doc.createElement('div');
    holder.className = 'rewrite-auto';
    disclosure = doc.createElement('details');
    const summary = doc.createElement('summary');
    summary.textContent = msg('指定改写位置…', 'Choose a rewrite occurrence…');
    if (toolbox) status.textContent = msg('Lean 自动匹配。', 'Lean chooses the match.');
    disclosure.append(summary, node);
    holder.append(status, disclosure);
  }
  let key, spec, found, timer, generation = 0, dead = false, visible = eager, paging = false, pageError = false;
  function option(value, text) {
    const opt = doc.createElement('option'); opt.value = value; opt.textContent = text; return opt;
  }
  function paint() {
    if (!spec) return;
    const matches = found?.matches ?? [];
    const chosen = spec.selected ? matches.find(m => m.tactic === spec.selected)
      : toolbox && !automatic ? matches[0] : matches.find(m => m.auto);
    const idle = msg('查看此处的匹配', 'Inspect matches here');
    const needsArgument = found?.reason === 'pattern-needs-argument';
    let note = '';
    if (spec.state === 'closed') note = msg('没有待证目标', 'No open goal');
    else if (spec.state === 'waiting') note = msg('正在更新目标…', 'Updating goal…');
    else if (spec.state === 'invalid') note = msg('前面的证明尚未通过', 'Check the preceding proof first');
    else if (found === null) note = msg('正在查找匹配…', 'Finding matches…');
    else if (!found) note = idle;
    else if (needsArgument) note = msg('待指定参数', 'Set a rule argument first');
    else if (!found.available) note = msg('此处暂不能列出具体匹配', 'Matches are unavailable here');
    else if (!matches.length) note = msg('当前没有匹配', 'No match at this point');
    title.textContent = found?.available && matches.length
      ? msg('可选匹配（{n}）', 'Matches ({n})', {n: matches.length + (found.next ? '+' : '')})
      : msg('匹配位置', 'Match position');
    const options = [];
    if (automatic) {
      options.push(option('', msg('Lean 自动匹配','Let Lean choose')));
    } else if (!matches.length || (!toolbox && !spec.selected) || (spec.selected && !chosen)) {
      const placeholder = option('', note || (spec.selected
        ? msg('已指定的位置','Specified occurrence') : msg('选择具体位置…','Choose a specific occurrence…')));
      placeholder.disabled = true;
      options.push(placeholder);
    }
    for (const m of matches) options.push(option(m.tactic, locationText(m) + ' · ' + m.to + ' ← ' + m.from));
    select.replaceChildren(...options);
    if (toolbox) select.size = Math.min(6, options.length);
    select.value = chosen && ((!automatic && toolbox) || spec.selected) ? chosen.tactic : '';
    select.disabled = spec.state !== 'ready' || Boolean(found && matches.length === 0);
    const applied = chosen && !toolbox && (automatic || !spec.selected);
    status.textContent = applied ? [
      msg('实际使用：{term}', 'Applied: {term}', {term:chosen.instantiatedTerm || spec.rule}),
      automatic ? bindingsText(chosen) : '',
      (!spec.selected && chosen.autoCount > 1 ? msg('匹配 {n} 处', '{n} occurrences', {n:chosen.autoCount}) : ''),
    ].filter(Boolean).join(' · ') : automatic && toolbox && !spec.selected
      ? msg('Lean 自动匹配。', 'Lean chooses the match.') : '';
    if (!matches.length && (found || spec.state === 'closed') && !chosen) status.textContent = note;
    if (needsArgument) {
      const rule = rewriteRules(spec.rule).rules[0];
      const example = rule.term === 'add_zero' ? (rule.reverse ? '← add_zero b' : 'add_zero b') : '';
      status.textContent = msg('待匹配的一侧只有未确定的参数。请先用“自填参数…”为 {rule} 指定一个值，再选择位置。',
        'The pattern is an undetermined parameter. Use “Custom argument…” to supply a value for {rule}, then choose an occurrence.', {rule:rule.term});
      if (example) status.textContent += msg(' 例如，目标中有 b 时可填写 {example}。', ' For example, if b is in scope, enter {example}.', {example});
    }
    status.hidden = !status.textContent;
    retry.hidden = !(spec.state === 'ready' && found && !found.available && !needsArgument);
    more.hidden = !found?.next;
    more.disabled = paging;
    more.textContent = paging ? msg('正在加载…','Loading…') : pageError
      ? msg('重试下一页','Retry next page') : msg('列出更多匹配','Show more matches');
    onInstance(chosen ?? null);
  }
  async function loadPage(start, selectedOnly = false) {
    if (paging || !found?.available || !Number.isSafeInteger(start) || start < 1) return;
    const mine = generation;
    const current = () => !dead && generation === mine;
    paging = true; pageError = false; paint();
    const page = await lookup(spec.level, spec.prefix, spec.rule, current, start);
    if (!current() || !found?.available) return;
    paging = false;
    if (page?.available) {
      const added = selectedOnly ? page.matches.filter(m => m.tactic === spec.selected) : page.matches;
      const merged = new Map([...found.matches, ...added].map(m => [m.occurrence, m]));
      found = {...(selectedOnly ? found : page), matches:[...merged.values()].sort((a,b) => a.occurrence-b.occurrence)};
    } else pageError = true;
    paint();
  }
  function request() {
    visible = true;
    if (dead || !spec || spec.state !== 'ready' || found !== undefined || timer !== undefined) return;
    const mine = generation;
    timer = setTimeout(async () => {
      timer = undefined;
      if (dead || mine !== generation) return;
      found = null; paint();
      const current = () => !dead && mine === generation;
      const result = await lookup(spec.level, spec.prefix, spec.rule, current);
      if (current()) {
        found = result || {available:false}; paint();
        const n = Number(/^rewrite \(occs := \.pos \[(\d+)\]/u.exec(spec.selected || '')?.[1]);
        if (found.next && n >= found.next) void loadPage(n, true);
      }
    }, 100);
  }
  select.addEventListener('focus', request);
  select.addEventListener('pointerdown', request);
  select.addEventListener('change', () => onChoice(select.value || null));
  retry.addEventListener('click', () => { found = undefined; request(); });
  more.addEventListener('click', () => { void loadPage(found?.next); });
  disclosure?.addEventListener('toggle', () => { if (disclosure.open) request(); });
  const Observer = !toolbox && doc.defaultView?.IntersectionObserver;
  const observer = !eager && Observer ? new Observer(entries => {
    if (entries.some(e => e.isIntersecting)) { request(); observer.disconnect(); }
  }) : null;
  observer?.observe(node);
  return {
    node:holder,
    update(next) {
      const nextKey = JSON.stringify([next.level.id, next.prefix, next.rule, next.state, next.auto !== false]);
      if (spec && nextKey === key && next.selected === spec.selected) return;
      if (nextKey !== key) { generation++; clearTimeout(timer); timer = undefined; found = undefined; paging = pageError = false; lookup.retire?.(); }
      key = nextKey; spec = next;
      holder.hidden = !canPickRewrite(spec.rule);
      if (holder.hidden) { onInstance(null); return; }
      if (brief) {
        brief.textContent = msg('选择 {rule} 在这里要替换的一处。箭头左边是结果，右边是原式。',
          'Pick the occurrence to rewrite with {rule}. The result is left of the arrow, the original expression is on the right.',
          {rule:rewriteRules(spec.rule).rules[0].term});
      }
      paint();
      if (next.auto !== false && visible && (!automatic || !toolbox || disclosure.open)
          && !doc.defaultView?.navigator?.connection?.saveData) request();
    },
    destroy() { dead = true; generation++; clearTimeout(timer); observer?.disconnect(); lookup.retire?.(); },
  };
}
