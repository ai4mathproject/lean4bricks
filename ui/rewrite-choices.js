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
  const location = match.location && match.location !== '⊢' ? match.location + ' ' : '';
  const side = match.side === 'left' ? msg('左侧','left side')
    : match.side === 'right' ? msg('右侧','right side') : '';
  return [location + '#' + match.occurrence, side].filter(Boolean).join(' · ');
}

// A selection belongs to one rule, at one point in one proof. As soon as that
// changes discard its old query result, even while the previous Wasm call runs.
export function createMatchControl(doc, lookup, onChoice, onInstance, eager, toolbox = false, difficulty = 'easy') {
  const node = doc.createElement('div');
  node.className = 'rewrite-matches';
  const label = doc.createElement('label');
  const select = doc.createElement('select');
  select.className = 'rewrite-match-select';
  select.setAttribute('aria-label', msg('匹配位置', 'Match position'));
  select.title = msg('匹配位置', 'Match position');
  const status = doc.createElement('small');
  status.className = 'rewrite-assignment'; status.setAttribute('role', 'status');
  const retry = doc.createElement('button');
  retry.type = 'button'; retry.hidden = true; retry.textContent = msg('重试匹配', 'Retry matching');
  const more = doc.createElement('button');
  more.type = 'button'; more.hidden = true;
  label.append(select); node.append(label, status, more, retry);
  if (toolbox) node.classList.add('palette-matches');
  const automatic = difficulty === 'auto';
  let key, spec, found, timer, generation = 0, dead = false, visible = eager, paging = false, pageError = false;
  function option(value, text) {
    const opt = doc.createElement('option'); opt.value = value; opt.textContent = text; return opt;
  }
  function paint() {
    if (!spec) return;
    const matches = found?.matches ?? [];
    const chosen = spec.selected ? matches.find(m => m.tactic === spec.selected)
      : toolbox && !automatic ? matches[0] : matches.find(m => m.auto);
    const needsArgument = found?.reason === 'pattern-needs-argument';
    let note = '';
    if (spec.state === 'closed') note = msg('没有待证目标', 'No open goal');
    else if (spec.state === 'waiting') note = msg('正在更新目标…', 'Updating goal…');
    else if (spec.state === 'invalid') note = msg('前面的证明尚未通过', 'Check the preceding proof first');
    else if (found === null) note = msg('正在查找匹配…', 'Finding matches…');
    else if (!found) note = msg('选择位置…','Choose an occurrence…');
    else if (needsArgument) note = msg('请先指定参数', 'Set a rule argument first');
    else if (!found.available) note = msg('此处暂不能列出具体匹配', 'Matches are unavailable here');
    else if (!matches.length) note = msg('没有匹配的式子', 'No match at this point');
    const options = [];
    if (automatic) {
      options.push(option('', msg('自动', 'Auto')));
    } else if (!matches.length || (!toolbox && !spec.selected) || (spec.selected && !chosen)) {
      const placeholder = option('', note || (spec.selected
        ? msg('已指定的位置','Specified occurrence') : msg('选择位置…','Choose an occurrence…')));
      placeholder.disabled = true;
      options.push(placeholder);
    }
    for (const m of matches) options.push(option(m.tactic, locationText(m) + ' · ' + m.from + ' → ' + m.to));
    select.replaceChildren(...options);
    if (toolbox && !automatic) select.size = Math.min(6, options.length);
    select.value = chosen && ((!automatic && toolbox) || spec.selected) ? chosen.tactic : '';
    select.disabled = spec.state !== 'ready' || Boolean(found && matches.length === 0);
    const singleDefault = matches.length === 1 && !found.next && chosen?.autoCount === 1 && !spec.selected;
    // Keep a focused control in the tab order until the user has left it.
    label.hidden = doc.activeElement !== select && (spec.state !== 'ready'
      || (found && !matches.length) || (singleDefault && (automatic || !toolbox)));
    const term = rewriteRules(spec.rule).rules[0].term;
    const instance = chosen?.instantiatedTerm;
    const count = !spec.selected && chosen?.autoCount > 1
      ? msg('匹配 {n} 处', '{n} occurrences', {n:chosen.autoCount}) : '';
    status.textContent = !toolbox && chosen ? [
      instance && instance !== term ? instance : '',
      automatic ? bindingsText(chosen) : '',
      count,
    ].filter(Boolean).join(' · ') : '';
    if (spec.state === 'ready' && found && !matches.length) status.textContent = note;
    if (needsArgument) status.textContent = msg('请指定 {rule} 的参数', 'Set an argument for {rule}', {rule:term});
    status.hidden = !status.textContent;
    retry.hidden = !(spec.state === 'ready' && found && !found.available && !needsArgument);
    more.hidden = !found?.next;
    more.disabled = paging;
    more.textContent = paging ? msg('正在加载…','Loading…') : pageError
      ? msg('重试下一页','Retry next page') : msg('更多位置','More occurrences');
    node.hidden = label.hidden && status.hidden && retry.hidden && more.hidden;
    onInstance(chosen ? {...chosen,
      resultingExpression:(spec.selected || toolbox && !automatic) ? chosen.after : chosen.autoAfter,
    } : null);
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
  // Keep off-screen and hidden palettes cheap. Visible standard-mode menus
  // can present alternatives directly, without a separate disclosure click.
  const Observer = doc.defaultView?.IntersectionObserver;
  const observe = automatic && toolbox || !eager;
  if (observe) visible = false;
  const observer = observe && Observer ? new Observer(entries => {
    visible = entries.some(e => e.isIntersecting);
    if (visible && spec?.auto !== false && !doc.defaultView?.navigator?.connection?.saveData) request();
  }) : null;
  observer?.observe(node);
  return {
    node,
    update(next) {
      const nextKey = JSON.stringify([next.level.id, next.prefix, next.rule, next.state, next.auto !== false]);
      if (spec && nextKey === key && next.selected === spec.selected) return;
      if (nextKey !== key) { generation++; clearTimeout(timer); timer = undefined; found = undefined; paging = pageError = false; lookup.retire?.(); }
      key = nextKey; spec = next;
      node.hidden = !canPickRewrite(spec.rule);
      if (node.hidden) { onInstance(null); return; }
      paint();
      if (next.auto !== false && visible
          && !doc.defaultView?.navigator?.connection?.saveData) request();
    },
    destroy() { dead = true; generation++; clearTimeout(timer); observer?.disconnect(); lookup.retire?.(); },
  };
}
