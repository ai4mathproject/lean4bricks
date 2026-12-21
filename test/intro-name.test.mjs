import assert from 'node:assert/strict';
import test from 'node:test';
import {introGroup,introName} from '../ui/intro-name.js';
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

test('grouped introduction stays inside one typed universal binder',()=>{
  const empty=bindings([]);
  assert.equal(introGroup('∀ (a b c d : Int), P a b c d',empty),'a b c d');
  assert.equal(introGroup('∀ (x y : R), P x → Q y',empty),'x y');
  assert.equal(introGroup('∀ (x : Int) (n : Nat), P x n',empty),null);
  assert.equal(introGroup('P → Q',empty),null);
  assert.equal(introGroup('∀ (x y : R), P x y',bindings(['x : R'])),null);
});
