import {levelURL} from '../catalog.js';
import {facts} from './catalog.js';

// The level and entry IDs remain stable when the reader changes language.
export function originLink(doc, target, kind, name, currentLevel, follow) {
  const ref = kind + ':' + name;
  const url = levelURL(doc.URL, target.id);
  url.searchParams.delete('map');
  url.searchParams.delete('world');
  url.searchParams.set('ref', ref);
  const link = doc.createElement('a');
  link.href = url.href;
  link.className = 'reference-origin';
  link.textContent = (target.worldTitle || target.world.split(' · ').at(-1)) + ' / ' + target.title;
  if (follow && target.id === currentLevel.id) link.addEventListener('click', event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (follow(ref)) {
      event.preventDefault();
      doc.defaultView.history.replaceState(doc.defaultView.history.state, '', url);
    }
  });
  return link;
}

export function revealReference(root, ref, level, showTab, declared) {
  if (!ref) return false;
  const split = ref.indexOf(':');
  const kind = ref.slice(0,split), name = ref.slice(split + 1);
  if (!['definitions','theorems','tactics'].includes(kind) || !name) return false;
  const page = root.querySelector('[data-tool-page="' + kind + '"]');
  const find = (host, attr) => [...host.querySelectorAll('[' + attr + ']')].find(el => el.getAttribute(attr) === name);
  let target;
  if (kind === 'definitions') target = find(root,'data-teaches-definition');
  if (!target && kind === 'tactics') {
    target = find(page,'data-tactic-name');
    if (target) {
      showTab(kind);
      if (target.tagName === 'DETAILS') target.open = true;
    }
  }
  if (!target && kind !== 'tactics') {
    const row = find(page,'data-inventory-item');
    if (row) {
      showTab(kind);
      if (row.hidden) {
        const search = page.querySelector('input[type="search"]');
        if (search) {
          search.value = '';
          search.dispatchEvent(new root.ownerDocument.defaultView.Event('input',{bubbles:true}));
        }
      }
      row.open = true;
      target = row.querySelector('pre');
    } else if (kind === 'theorems') {
      // A theorem proved by this exercise is deliberately absent from the
      // available-theorem list. Link to its statement without unlocking it.
      const candidates = level.courseLibrary ? [...level.courseLibrary.theorems.values()] : facts;
      const fact = candidates.find(f => (f.name || f.id) === name && f.origin === level.id);
      if ((level.referencePage?.proves || declared) !== name && !fact) return false;
      target = root.querySelector('[data-lesson-statement]');
      if (!target) {
        const host = root.querySelector('.lesson-text');
        target = host.querySelector('[data-origin-statement]');
        if (!target) {
          target = root.ownerDocument.createElement('pre');
          target.setAttribute('data-origin-statement','');
          host.prepend(target);
        }
        target.textContent = fact?.declaration || level.statement;
      }
    }
  }
  if (!target) return false;
  target.tabIndex = -1;
  target.focus({preventScroll:true});
  target.scrollIntoView?.({block:'center'});
  return true;
}
