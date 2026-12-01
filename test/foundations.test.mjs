import assert from 'node:assert/strict';
import test from 'node:test';
import { foundationsReading } from '../i18n/courses/foundations.js';

test('the first tutorial explains the course type and constructs its first three numbers in both languages', () => {
  for (const lang of ['en','zh']) {
    const reading = foundationsReading({id:'tutorial-1'},lang);
    assert.equal(reading.lang,lang);
    for (const notation of ['`Nat`','`MyNat`','zero : MyNat','succ : MyNat → MyNat','0 = zero','1 = succ 0','2 = succ (succ 0)']) {
      assert.ok(reading.body.includes(notation),notation);
    }
  }
});

test('the first addition lesson explains right recursion, computes a sum, and distinguishes left zero', () => {
  for (const lang of ['en','zh']) {
    const reading = foundationsReading({id:'tutorial-5'},lang);
    for (const formula of ['a + 0 = a','a + succ b = succ (a + b)','2 + 1 = 2 + succ 0 = succ (2 + 0) = succ 2 = 3','0 + n = n','n + 0','add_succ']) {
      assert.ok(reading.body.includes(formula),formula);
    }
    assert.ok(reading.body.includes(lang === 'zh' ? '归纳' : 'induction'));
  }
});

test('foundation readings belong to selected NNG lessons and preserve existing international materials', () => {
  assert.equal(foundationsReading({id:'tutorial-1',gameId:'logic'},'en'),null);
  assert.equal(foundationsReading({id:'tutorial-1'},'fr'),null);
  assert.equal(foundationsReading({id:'tutorial-2'},'zh'),null);
});
