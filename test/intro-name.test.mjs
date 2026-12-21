import assert from 'node:assert/strict';
import test from 'node:test';
import {introName} from '../ui/intro-name.js';
import {bindings} from '../ui/rewrite-scope.js';

test('repeated introductions keep the variable accessible under both bounds',()=>{
  const names=['n','hn','h','j','hj','hjk'];
  assert.equal(introName('∀ (j : Nat), 0 < j → j < 3 → P j',bindings([]),names,'h'),'j');
  assert.equal(introName('0 < j → j < 3 → P j',bindings(['j : Nat']),names,'j'),'hj');
  assert.equal(introName('j < 3 → P j',bindings(['j : Nat','hj : 0 < j']),names,'hj'),'hjk');
  assert.equal(introName('∀ t, t = t',bindings(['t : Nat']),names,'n'),'n');
  assert.equal(introName('3 < t → P t',bindings(['t : Nat']),names,'pos'),'pos');
  assert.equal(introName('P → Q',bindings(['h h1 : P']),['h'],'h'),'h2');
});
