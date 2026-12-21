import { excerpt } from '../i18n/courses/index.js';
import { courseId, levelURL } from './catalog.js';
import { syncPickerFocus } from './dialog-focus.js';
import { connections, edgePath, solutionReferences, worldGraphs } from './world-relations.js';
import { mapStrings, mapFormat } from './world-map-text.js';

const mathWorlds = {
  tutorial: ['认识自然数', '用自反性、改写和后继描述自然数。'],
  addition: ['算术运算', '用归纳证明加法的交换律和结合律。'],
  multiplication: ['算术运算', '从乘法定义推出分配律、交换律和结合律。'],
  power: ['算术运算', '从零次幂开始，证明积的乘方、幂的乘方等运算规律。'],
  implication: ['推理与顺序', '从假设推出结论，用矛盾证明不相等。'],
  advaddition: ['推理与顺序', '消去等式两边共同的加数。'],
  'less-or-equal': ['推理与顺序', '用见证与加法刻画自然数的大小关系。'],
  'advanced-multiplication': ['乘法与算法', '研究零因子、非零乘积和乘法消去。'],
  algorithm: ['乘法与算法', '化简加法表达式，并用算法判定自然数是否相等。'],
};

const logicWorlds = {
  and: ['合取 ∧', '从合取中取出所需的结论，或用两个证明构造一个合取证明。'],
  imp: ['蕴含 →', '假设前提成立，证明相应的结论。'],
  not: ['否定 ¬', '假设命题成立，再推出矛盾。'],
  or: ['析取 ∨', '选择一个分支，或分别处理两种情形。'],
  iff: ['双条件 ↔', '分别建立正向和反向蕴含。'],
};

function worldInfo(level) {
  const worldId = level.worldId || level.id.replace(/-\d+$/, '');
  if (level.authoredCourse) return [level.worldGroup || level.worldTitle || level.world, level.worldDescription || ''];
  const pair = /^logic-(and|imp|not|or|iff)-(intro|tactic)$/.exec(worldId);
  if (pair) {
    const [group, detail] = logicWorlds[pair[1]];
    const method = pair[2] === 'intro' ? '用证明项' : '用策略';
    return [group, method + detail];
  }
  return mathWorlds[worldId] ?? [level.courseTitle || '其他世界', level.worldDescription || ''];
}

export function courseMapData({ catalog, levels, drafts, lastVisits, index }) {
  const game = catalog.get(courseId(levels[index]));
  const worlds = [];
  for (const [name, indexes] of game.worlds) {
    const [group, detail] = worldInfo(levels[indexes[0]]);
    const entries = indexes.map((i, n) => {
      const item = levels[i];
      const draft = drafts.get(item.id);
      return { id: item.id, title: item.title, index: i, number: n + 1, passed: !!draft?.passed, story: !!draft?.story, hasDraft: !!draft?.source };
    });
    const current = entries.find(entry => entry.index === index);
    const lastId = lastVisits.get(game.id + '/' + name);
    const visited = entries.find(entry => entry.id === lastId);
    const firstOpen = entries.find(entry => !entry.passed);
    // A deep link identifies the active level even if the last saved visit is
    // elsewhere. Older saves may contain drafts without per-world visit IDs.
    const resume = [
      current, visited, entries.find(entry => entry.hasDraft && !entry.passed), firstOpen,
    ].find(entry => entry && !entry.passed) ?? current ?? visited ?? entries[0];
    worlds.push({
      id: levels[indexes[0]].worldId || levels[indexes[0]].id.replace(/-\d+$/, ''), name, title: levels[indexes[0]].worldTitle || name.split(' · ').at(-1), group, detail, entries, resume,
      current: !!current, complete: !firstOpen, passed: entries.filter(entry => entry.passed).length,
    });
  }
  const graph = levels[index].worldGraph || levels[index].authoredCourse?.graph || worldGraphs[game.id];
  const citations = solutionReferences(graph, worlds, levels);
  for (const world of worlds) for (const entry of world.entries) entry.references = citations.get(entry.id);
  return {
    id: game.id, title: game.title, worlds, graph, total: game.indexes.length,
    passed: worlds.reduce((sum, world) => sum + world.passed, 0),
  };
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function levelLink(entry, label, css, onGo) {
  const link = el('a', css, label);
  const url = levelURL(document.URL, entry.id);
  url.searchParams.delete('map');
  url.searchParams.delete('world');
  link.href = url.href;
  link.addEventListener('click', event => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onGo(entry.index);
  });
  return link;
}

function svg(tag, attrs) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

function chartFor(graph, worlds, choose) {
  const board = el('div', 'world-board');
  const ranks = Math.max(...Object.values(graph.nodes).map(([, rank]) => rank)) + 1;
  board.style.height = (ranks * 4.5) + 'rem';
  board.style.setProperty('--world-node-width', (graph.width / 480 * 100) + '%');
  const lines = svg('svg', {viewBox:'0 0 480 ' + ranks * 72, preserveAspectRatio:'none', 'aria-hidden':'true', focusable:'false'});
  const defs = svg('defs', {});
  for (const state of ['base', 'active']) {
    const marker = svg('marker', {id:'world-tip-' + state, viewBox:'0 0 8 8', refX:7.2, refY:4, markerUnits:'userSpaceOnUse', markerWidth:8, markerHeight:8, orient:'auto'});
    marker.append(svg('path', {d:'M0 0 L8 4 L0 8 Z', class:'world-tip-' + state}));
    defs.append(marker);
  }
  lines.append(defs);
  const byId = new Set(worlds.map(w => w.id));
  const paths = graph.edges.filter(([a,b]) => byId.has(a) && byId.has(b)).map(edge => {
    const path = svg('path', {d:edgePath(graph, edge), class:'world-edge', 'vector-effect':'non-scaling-stroke', 'marker-end':'url(#world-tip-base)'});
    lines.append(path);
    return {edge, path};
  });
  board.append(lines);
  const buttons = worlds.map((world, index) => {
    const b = el('button', 'world-map-world');
    b.type = 'button';
    const [x,rank] = graph.nodes[world.id];
    b.style.left = (100 * x / 480) + '%';
    b.style.top = (rank * 4.5 + .375) + 'rem';
    b.append(el('strong','',world.title), el('small'));
    b.addEventListener('click', () => choose(index));
    board.append(b);
    return b;
  });
  return {board, buttons, highlight(id) {
    for (const {edge:[a,b], path} of paths) {
      const active = a === id || b === id;
      path.classList.toggle('world-edge-active', active);
      path.setAttribute('marker-end', 'url(#world-tip-' + (active ? 'active' : 'base') + ')');
      if (active) lines.append(path);
    }
  }};
}

export function showWorldMap(options) {
  if (document.querySelector('.world-map-dialog[open]')) return;
  const opener = document.activeElement;
  const data = courseMapData(options);
  const graph = data.graph;
  const locale = document.documentElement.lang || 'zh';
  const t = mapStrings(locale);
  const dialog = el('dialog', 'world-map-dialog');
  dialog.setAttribute('aria-label', data.title + ' · ' + t.map);
  dialog.innerHTML = `
    <header class="world-map-head"><div><p class="world-map-course"></p><h2></h2></div>
      <button type="button" class="world-map-close">×</button></header>
    <div class="world-map-summary"><span data-map-total></span><progress></progress></div>
    <div class="world-map-body"><div class="world-map-browser">
      <div class="world-map-mobile"><label><span data-map-browse></span><select data-map-select></select></label>
        <button type="button" data-map-full aria-controls="world-chart" aria-expanded="false"></button></div>
      <nav class="world-map-worlds" id="world-chart"><div class="world-map-caption"><h3></h3><a target="_blank" rel="noopener noreferrer"></a></div>
        <p class="world-map-key"></p></nav></div>
      <section class="world-map-detail">
        <div class="world-map-detail-head"><div><p class="world-map-world-status" data-map-status></p>
          <h3 data-map-name></h3></div><div data-map-jump></div></div>
        <p class="world-map-concept" data-map-detail></p>
        <div class="world-map-relations"></div><h4 class="world-map-sequence"></h4>
        <ol class="world-map-levels"></ol>
      </section></div>`;
  const $ = selector => dialog.querySelector(selector);
  const history = document.defaultView?.history;
  const requested = new URL(document.URL).searchParams.get('world');
  let selected = data.worlds.findIndex(w => w.id === requested);
  if (selected < 0) selected = data.worlds.findIndex(world => world.current);
  const nav = $('.world-map-worlds'), mobileSelect = $('[data-map-select]');
  const media = document.defaultView?.matchMedia?.('(max-width:42rem), (max-height:14rem)') ?? globalThis.matchMedia?.('(max-width:42rem), (max-height:14rem)');
  const worldOptions = [];
  let full = false;
  function setFull(open) {
    full = open;
    $('.world-map-body').classList.toggle('show-full-map', open);
    $('[data-map-full]').textContent = open ? t.back : t.all;
    $('[data-map-full]').setAttribute('aria-expanded', String(open));
    if (open) revealSelection();
  }
  function revealSelection() {
    const node = chart.buttons[selected];
    if (!nav.clientHeight || !node) return;
    const bounds = nav.getBoundingClientRect(), rect = node.getBoundingClientRect();
    if (rect.top < bounds.top + 4) nav.scrollTop += rect.top - bounds.top - 4;
    else if (rect.bottom > bounds.bottom - 4) nav.scrollTop += rect.bottom - bounds.bottom + 4;
  }
  function selectWorld(index, fromChart = false) {
    selected = index;
    const returning = fromChart && full && media?.matches;
    if (returning) setFull(false);
    render();
    updateAddress(true);
    $('.world-map-detail').scrollTop = 0;
    if (!returning) revealSelection();
    if (returning) mobileSelect.focus({preventScroll:true});
  }
  const chart = chartFor(graph, data.worlds, index => selectWorld(index, true));
  nav.append(chart.board);
  const stopTrackingFocus = syncPickerFocus(dialog, '(max-width: 42rem), (max-height: 14rem)',
    nav, mobileSelect, () => chart.buttons[selected]);
  $('.world-map-course').textContent = data.title;
  $('.world-map-head h2').textContent = t.map;
  $('.world-map-caption h3').textContent = t.graph;
  const origin = $('.world-map-caption a');
  if (graph.source) { origin.textContent = t.source; origin.href = graph.source; }
  else origin.hidden = true;
  $('.world-map-key').textContent = t.hint;
  nav.setAttribute('aria-label', t.graph);
  $('.world-map-detail').setAttribute('aria-label', t.detail);
  $('.world-map-close').setAttribute('aria-label', t.close);
  $('progress').setAttribute('aria-label',t.status);
  $('[data-map-browse]').textContent = t.browse;
  $('.world-map-sequence').textContent = t.sequence;
  function updateAddress(open) {
    if (!history?.replaceState) return;
    const url = new URL(document.URL);
    if (open) {
      url.searchParams.set('map','1');
      url.searchParams.set('world', data.worlds[selected].id);
      url.searchParams.set('level', options.levels[options.index].id);
    } else {
      url.searchParams.delete('map');
      url.searchParams.delete('world');
    }
    history.replaceState(history.state,'',url);
  }
  function close() {
    stopTrackingFocus();
    observer?.disconnect();
    updateAddress(false);
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    dialog.remove();
    if (opener?.isConnected && opener !== document.body) opener.focus();
    else document.querySelector('[data-map]')?.focus();
  }
  function go(index) { close(); options.onSelect(index); }
  function status(world) {
    return [world.current ? t.current : '', world.complete ? t.done : '', world.passed + ' / ' + world.entries.length].filter(Boolean).join(' · ');
  }
  function render() {
    const world = data.worlds[selected];
    $('[data-map-total]').textContent = mapFormat(t.summary,{w:data.worlds.length,p:data.passed,n:data.total});
    const progress = $('progress');
    progress.max = data.total; progress.value = data.passed;
    mobileSelect.value = String(selected);
    data.worlds.forEach((item, i) => {
      const b = chart.buttons[i];
      b.setAttribute('aria-pressed', String(i === selected));
      b.dataset.completed = String(item.complete);
      b.dataset.current = String(item.current);
      b.setAttribute('aria-label',item.title + ' · ' + status(item));
      b.title = item.title + ' · ' + status(item);
      b.querySelector('small').textContent = (item.current ? '● ' : item.complete ? '✓ ' : '') + item.passed + '/' + item.entries.length;
      worldOptions[i].textContent = item.title + ' · ' + status(item);
    });
    chart.highlight(world.id);
    $('[data-map-name]').textContent = world.title;
    $('[data-map-status]').textContent = status(world);
    const first = options.levels[world.entries[0].index];
    const localizedWorld = first.readingLesson || first.originalLesson;
    const translatedIntro = first.authoredCourse && !locale.startsWith(first.authoredCourse.language)
      && localizedWorld?.worldIntro;
    const detail = translatedIntro ? excerpt(translatedIntro) : first.worldDescription || (locale.startsWith('zh') ? world.detail : '');
    const detailNode = $('[data-map-detail]');
    detailNode.textContent = detail;
    detailNode.lang = translatedIntro
      ? (localizedWorld.fallbackFields?.includes('worldIntro') ? 'en' : localizedWorld.language)
      : first.worldDescriptionLang || first.authoredCourse?.language || locale;
    detailNode.hidden = !detail;
    const verb = world.complete ? t.review : world.resume.index === options.index ? t.resume : t.enter;
    const jumpLabel = mapFormat(t.jump, {v:verb,n:world.resume.number});
    const jump = levelLink(world.resume, jumpLabel, 'world-map-jump', go);
    $('[data-map-jump]').replaceChildren(jump);
    const relations = $('.world-map-relations');
    relations.replaceChildren();
    const near = connections(graph, world.id);
    for (const [label, ids] of [[t.before,near.before],[t.after,near.after]]) {
      const row = el('div','map-neighbors');
      row.append(el('strong','',label));
      if (!ids.length) row.append(el('span','map-neighbor-empty',label === t.before ? t.start : t.end));
      for (const id of ids) {
        const i = data.worlds.findIndex(w => w.id === id);
        if (i === -1) continue;
        const b = el('button','map-neighbor',data.worlds[i].title);
        b.type = 'button'; b.addEventListener('click', () => {
          selectWorld(i);
          $('[data-map-name]').focus({preventScroll:true});
        });
        row.append(b);
      }
      relations.append(row);
    }
    const expanded = new Set([...$('.world-map-levels').querySelectorAll('details[open]')].map(node => node.dataset.level));
    const rows = world.entries.map(entry => {
      const row = el('li');
      const link = levelLink(entry, '', 'world-map-level', go);
      if (entry.index === options.index) link.setAttribute('aria-current', 'page');
      const label = entry.story ? t.story : entry.passed ? t.passed : entry.hasDraft ? t.draft : '';
      const mark = [entry.index === options.index ? t.levelCurrent : '', label].filter(Boolean).join(' · ');
      link.append(el('span', 'world-map-number', String(entry.number)), el('span', '', entry.title), el('small', '', mark));
      row.append(link);
      if (entry.references.length) {
        const box = el('details', 'map-rule-refs');
        box.dataset.level = entry.id;
        box.open = expanded.has(entry.id);
        box.append(el('summary', '', t.refs + ' · ' + entry.references.length));
        const list = el('ul');
        for (const ref of entry.references) {
          const li = el('li'), related = levelLink(ref, ref.world + ' · ' + ref.title, '', go);
          li.append(related, el('code', '', ref.rules.join(', ')));
          list.append(li);
        }
        box.append(list); row.append(box);
      }
      return row;
    });
    $('.world-map-levels').replaceChildren(...rows);
  }

  $('[data-map-name]').tabIndex = -1;
  data.worlds.forEach((_world,i) => {
    const option = el('option');
    option.value = String(i); mobileSelect.append(option); worldOptions.push(option);
  });
  mobileSelect.addEventListener('change', () => { setFull(false); selectWorld(Number(mobileSelect.value)); });
  $('[data-map-full]').addEventListener('click', () => { setFull(!full); });
  $('.world-map-close').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });

  const counter = options.counter;
  const observer = globalThis.MutationObserver && counter ? new MutationObserver(() => {
    Object.assign(data, courseMapData(options));
    render();
  }) : null;
  observer?.observe(counter, { childList: true, characterData: true, subtree: true });
  document.body.append(dialog);
  setFull(false);
  render();
  updateAddress(true);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  revealSelection();
  $('.world-map-close').focus();
}
