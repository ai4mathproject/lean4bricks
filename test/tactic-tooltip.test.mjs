import assert from 'node:assert/strict';
import test from 'node:test';
import {tooltipParts} from '../ui/tactic-tooltip.js';

const talk = (name, example) => [name, {name, description:'Usage of ' + name, descriptionLang:'en', example}];
const guides = new Map([talk('rw','rw [h]'), talk('rfl','rfl'), talk('apply','apply h')]);
const level = {prelude:''};

test('tooltips show selected Lean including the occurrence, current direction and checked instantiation', () => {
  const source = 'rewrite (occs := .pos [2]) [← h] at hyp';
  const [tip] = tooltipParts(guides,[{template:'rw [{arg}]', source, context:['h : a = b']}],level);
  assert.equal(tip.lang,'en');
  assert.equal(tip.code,source);
  assert.deepEqual(tip.pairs,['a <- b']);
  const [applied] = tooltipParts(guides,[{template:'rw [{arg}]',source:'rw [add_zero]',match:{from:'c + 0',to:'c'}}],level);
  assert.deepEqual(applied.pairs,['c + 0 → c']);
});

test('custom blocks retain each component and an unfinished tactic offers a sample', () => {
  const parts = tooltipParts(guides,[{source:'rw [h]'},{source:'rfl'}],level);
  assert.deepEqual(parts.map(p => [p.code, p.description]), [['rw [h]','Usage of rw'],['rfl','Usage of rfl']]);
  const [blank] = tooltipParts(guides,[{template:'apply {arg}'}],level);
  assert.equal(blank.example,true);
  assert.equal(blank.code,'apply h');
});
