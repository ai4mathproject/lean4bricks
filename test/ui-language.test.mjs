import test from 'node:test';
import assert from 'node:assert/strict';
import { activeLocale, configureUI, msg, normalizeLanguage, preferredLanguage, uiText } from '../i18n/ui.js';

test('a language link wins over saved preferences; existing Chinese drafts keep their language', () => {
  const saved = {getItem:key => key.includes('language') ? 'fr' : 'legacy'};
  assert.equal(preferredLanguage('?lang=pt-BR', saved, ['de']), 'pt-BR');
  assert.equal(preferredLanguage('', saved, ['de']), 'fr');
  assert.equal(preferredLanguage('', {getItem:key => key.includes('language') ? null : '{}'}, ['de']), 'zh');
  assert.equal(preferredLanguage('', null, ['unknown','de-DE']), 'de');
  assert.equal(normalizeLanguage('zh-Hans'), 'zh');
});

test('regional UI strings use native labels and an English fallback without altering Lean expressions', () => {
  try {
    configureUI('de');
    assert.equal(activeLocale(), 'de');
    assert.equal(uiText('课程地图'), 'Kurskarte');
    assert.equal(msg('填入 {x}', 'Insert {x}', {x:'h : α → β'}), 'Insert h : α → β');
    configureUI('en');
    assert.equal(uiText('积木和 Lean'), 'Labels + Lean');
    configureUI('zh');
    assert.equal(uiText('积木和 Lean'), '积木和 Lean');
  } finally { configureUI('zh'); }
});
