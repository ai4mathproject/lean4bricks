import { upstream } from './upstream-ui.js';
import { english, regional } from './ui-words.js';

export const languageNames = {
  zh:'中文', en:'English', de:'Deutsch', es:'Español', fr:'Français',
  it:'Italiano', ko:'한국어', 'pt-BR':'Português (Brasil)', ru:'Русский', uk:'Українська',
};
const preference = 'lean4game.brick-language.v1';
let current = 'zh';

export function normalizeLanguage(tag) {
  const primary = String(tag || '').toLowerCase().replaceAll('_','-').split('-')[0];
  if (primary === 'pt') return 'pt-BR';
  return Object.hasOwn(languageNames, primary) ? primary : null;
}

export function preferredLanguage(search, storage, browserLanguages = []) {
  const explicit = normalizeLanguage(new URLSearchParams(search).get('lang'));
  if (explicit) return explicit;
  try {
    const saved = normalizeLanguage(storage?.getItem(preference));
    if (saved) return saved;
    // Previously the studio was Chinese-only; keep the language of existing saves.
    if (storage?.getItem('lean4game.natural-number-bricks.v1')) return 'zh';
  } catch { /* Site data is optional. */ }
  return browserLanguages.map(normalizeLanguage).find(Boolean) || 'en';
}

export function configureUI(tag) {
  current = normalizeLanguage(tag) || 'en';
  if (globalThis.document) document.documentElement.lang = current === 'zh' ? 'zh-CN' : current;
}
export function activeLocale() { return current; }

export function selectLanguage(tag, unsavedDrafts) {
  const language = normalizeLanguage(tag);
  if (!language || language === current) return;
  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  try { localStorage.setItem(preference, language); } catch { /* URL preserves the choice. */ }
  if (unsavedDrafts) {
    // If site storage is unavailable, a reload can still carry the current
    // page's work in its navigation entry without putting proofs in the URL.
    history.replaceState({...history.state, brickLanguageDrafts:unsavedDrafts}, '', url);
    location.reload();
  } else location.assign(url.href);
}

export function msg(zh, en, values = {}, upstreamKey = en) {
  const text = current === 'zh' ? zh : current === 'en' ? en
    : (regional[zh]?.[current] || upstream[current]?.[upstreamKey] || en);
  return String(text).replace(/\{(\w+)\}/g, (token, key) => Object.hasOwn(values, key) ? String(values[key]) : token);
}

export function uiText(text, values = {}) {
  const entry = english[text];
  return Array.isArray(entry) ? msg(text, entry[0], values, entry[1]) : msg(text, entry || text, values);
}

// Translate only a trusted UI template, before inserting course/user text.
export function localizeChrome(root) {
  if (current === 'zh') return;
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue.trim();
    if (value && Object.hasOwn(english, value)) node.nodeValue = node.nodeValue.replace(value, () => uiText(value));
  }
  for (const el of [root, ...root.querySelectorAll('[aria-label], [title], [placeholder]')]) {
    for (const key of ['aria-label','title','placeholder']) {
      const value = el.getAttribute(key);
      if (value && Object.hasOwn(english, value)) el.setAttribute(key, uiText(value));
    }
  }
}
