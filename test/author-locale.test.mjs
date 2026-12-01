import assert from 'node:assert/strict';
import test from 'node:test';
import { editedHintOverride, loadHintOverrides } from '../author.js';
import { activeLocale, configureUI } from '../i18n/ui.js';

test('hint overrides are local to a language, with the original storage key for Chinese', () => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const previousLanguage = activeLocale();
  const records = new Map(), keys = [];
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(key) {
    keys.push(key); return records.get(key) ?? null;
  }}});
  try {
    const legacy = 'lean4game.brick-hints.v1.tutorial-1';
    records.set(legacy, JSON.stringify([{text:'原提示'}]));
    configureUI('zh-CN');
    assert.equal(loadHintOverrides('tutorial-1')[0].text,'原提示');
    assert.equal(keys.at(-1), legacy);
    configureUI('en');
    assert.equal(loadHintOverrides('tutorial-1'), null);
    const enKey = keys.at(-1);
    const original = {text:'Start here',trigger:'help',anchor:'stage',kind:'text',sourcePrefix:'',lang:'en',needsReview:true};
    records.set(enKey, JSON.stringify([original, {...original, sourcePrefix:'rw [h]\n'}]));
    assert.deepEqual(loadHintOverrides('tutorial-1','en-US'), [original, {...original, sourcePrefix:'rw [h]\n'}]);
    assert.equal(loadHintOverrides('tutorial-1','de'), null);
    assert.notEqual(keys.at(-1), enKey);
    assert.deepEqual(loadHintOverrides('tutorial-1','zh'), [{text:'原提示',trigger:'help',anchor:'stage',kind:'text'}]);
  } finally {
    configureUI(previousLanguage);
    if (before) Object.defineProperty(globalThis,'localStorage',before);
    else delete globalThis.localStorage;
  }
});

test('saving or restoring identical hint rules clears the override without flattening the course defaults', () => {
  const rule = {text:'Compare the sides.', trigger:'help', anchor:'stage', kind:'text', sourcePrefix:'', brickPrefix:''};
  const defaults = [rule];
  assert.equal(editedHintOverride([{...rule}], defaults), null);
  assert.deepEqual(editedHintOverride([{...rule, text:'Try this.'}], defaults), [{...rule, text:'Try this.'}]);
  assert.deepEqual(editedHintOverride([], defaults), []);
});
