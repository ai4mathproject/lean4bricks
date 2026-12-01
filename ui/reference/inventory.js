import { levelURL } from '../catalog.js';
import { activeLocale, msg } from '../../i18n/ui.js';
import { upstream } from '../../i18n/upstream-ui.js';
import { renderNotesText } from '../../i18n/courses/notes.js';
import { chrome, definitionLabels, levelReference } from './index.js';
import { nngMeanings } from './nng-meanings.js';

const additionalTabLabels = {
  'pt-BR': {Tactics:'Táticas', Definitions:'Definições', Theorems:'Teoremas'},
  ru: {Tactics:'Тактики', Definitions:'Определения', Theorems:'Теоремы'},
};

export function toolboxTabLabels(locale = activeLocale()) {
  const words = upstream[locale] || additionalTabLabels[locale] || upstream.en;
  return {tactics:words.Tactics, definitions:words.Definitions, theorems:words.Theorems};
}

const findDefinition = {
  zh:'查找定义', en:'Find a definition', de:'Definition suchen', es:'Buscar una definición',
  fr:'Rechercher une définition', it:'Cerca una definizione', ko:'정의 검색', 'pt-BR':'Buscar uma definição',
  ru:'Найти определение', uk:'Пошук означення',
};

// Show exactly the implementation used by this level's verifier. Each game
// definition below is a declaration followed by its indented constructors/clauses.
export function declarationSource(prelude, prefix) {
  if (!prefix) return '';
  const lines = prelude.split('\n');
  const start = lines.findIndex(line => line.startsWith(prefix + ' ') || line === prefix);
  if (start < 0) return '';
  let end = start + 1;
  while (end < lines.length && /^\s+\S/u.test(lines[end])) end++;
  return lines.slice(start, end).join('\n');
}

function referenceText(resources, game, kind, name) {
  const key = resources?.structure.references[game]?.[kind]?.[name]?.key;
  if (!key) return null;
  const translated = resources.translations[key];
  const text = translated || resources.en[key];
  return text ? {text, language:translated ? resources.language : 'en', edited: Boolean(resources.editorial?.[key])} : null;
}

const usageExamples = {
  add_zero: 'add_zero 3 : (3 : ℕ) + 0 = 3',
  add_succ: 'add_succ 3 2 : (3 : ℕ) + succ 2 = succ (3 + 2)',
};

export function renderInventory(host, level, levels, resources, tooltips, category) {
  tooltips?.hideWithin(host);
  const doc = host.ownerDocument;
  const lang = activeLocale(), labels = chrome[lang] || chrome.en;
  const game = level.gameId || 'nng';
  const model = levelReference(level, levels, undefined, lang, resources);
  const byId = new Map(levels.map(item => [item.id, item]));
  const create = (tag, text) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    return node;
  };
  host.classList.add('lesson-inventory');
  const contents = doc.createDocumentFragment();
  const list = create('div');
  list.className = category ? 'lesson-inventory-list inventory-tab-list' : 'lesson-inventory-list';
  const entries = [];
  const isNew = entry => entry.origin === level.id || entry.revisit === level.id;
  function addEntry(container, entry, kind) {
    const isDef = kind === 'definitions';
    const row = create('details'), label = entry.label || entry.name;
    row.dataset.inventoryItem = entry.id || entry.name;
    const summary = create('summary');
    summary.append(create('code', label));
    row.append(summary);
    const body = create('div');
    body.className = 'lesson-inventory-entry';
    const notes = referenceText(resources, game, kind, isDef ? entry.doc : entry.name);
    const declaration = entry.declaration || entry.signature;
    body.append(create('pre', declaration));
    const bilingual = game === 'nng' && !isDef && nngMeanings[entry.name];
    const authored = isDef ? entry.description : bilingual?.[lang === 'zh' ? 0 : 1];
    const paragraph = notes?.text.trim().split(/\n\s*\n/u).find(part => !/^(?:#|```)/u.test(part));
    const explanation = create('div');
    if (paragraph && (!authored || (lang !== 'en' && lang !== 'zh' && notes.language === lang))) {
      renderNotesText(explanation, paragraph);
      explanation.lang = notes.language;
    } else if (authored) {
      explanation.append(create('p', authored));
      explanation.lang = lang === 'zh' ? 'zh' : 'en';
    }
    body.append(explanation);
    tooltips?.bind(summary, () => ({
      label,
      parts:[{description:explanation.textContent, lang:explanation.lang, code:entry.signature, pairs:[]}],
    }));
    const source = declarationSource(level.prelude || '', entry.source);
    if (source) body.append(create('pre', source));
    const example = entry.example || usageExamples[entry.name];
    if (example) body.append(create('code', example));
    const more = notes?.text.trim();
    if (more) {
      const full = create('details');
      full.className = 'lesson-inventory-notes';
      const prose = create('div');
      prose.lang = notes.language;
      full.append(create('summary', notes.edited && lang === 'zh' ? '详细说明（中文修订）' : labels[6]), prose);
      full.addEventListener('toggle', () => {
        if (full.open && !prose.hasChildNodes()) renderNotesText(prose, more);
      });
      body.append(full);
    }
    const origin = byId.get(entry.origin);
    if (origin) {
      const url = levelURL(doc.URL, origin.id);
      url.searchParams.delete('map');
      const link = create('a', labels[5] + ' · ' + (origin.worldTitle || origin.world.split(' · ').at(-1)) + ' / ' + origin.title);
      link.className = 'reference-origin';
      link.href = url.href;
      body.append(link);
    }
    row.append(body);
    container.append(row);
    entries.push({row, text:(label + ' ' + declaration + ' ' + explanation.textContent).toLowerCase()});
  }
  function group(title, items, kind, empty) {
    const section = create('section');
    if (!category) section.append(create('h3', title));
    if (!items.length) section.append(create('p', empty));
    const names = create('div');
    names.className = 'inventory-names';
    for (const entry of items.filter(isNew)) addEntry(names, entry, kind);
    for (const entry of items.filter(entry => !isNew(entry))) addEntry(names, entry, kind);
    section.append(names);
    return section;
  }
  const defs = definitionLabels[lang] || definitionLabels.en;
  const kinds = category ? [category] : model.theorems.length ? ['theorems','definitions'] : ['definitions','theorems'];
  for (const kind of kinds) {
    if (kind === 'definitions') list.append(group(defs[0], model.definitions, kind, defs[1]));
    else if (kind === 'theorems') list.append(group(labels[2], model.theorems, kind, labels[8]));
  }
  if (entries.length > 8) {
    const search = create('input');
    search.type = 'search';
    search.placeholder = category === 'definitions' ? (findDefinition[lang] || findDefinition.en)
      : category === 'theorems' ? labels[7] : msg('查找定理或定义', 'Find a theorem or definition');
    search.setAttribute('aria-label', search.placeholder);
    const noResults = create('p', msg('没有匹配的条目', 'No matching entries'));
    noResults.hidden = true;
    search.addEventListener('input', () => {
      tooltips?.hideWithin(host);
      const term = search.value.trim().toLowerCase();
      for (const {row, text} of entries) row.hidden = !text.includes(term);
      noResults.hidden = entries.some(({row}) => !row.hidden);
    });
    contents.append(search, noResults);
  }
  contents.append(list);
  host.replaceChildren(contents);
}
