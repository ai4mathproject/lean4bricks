import test from 'node:test';
import assert from 'node:assert/strict';
import {levels} from '../course/levels.js';
import {inductionReading} from '../i18n/courses/induction.js';
import {levelTactics} from '../ui/tactic-guide.js';
import {tooltipParts} from '../ui/tactic-tooltip.js';

test('both teaching levels explain the principle before an actual tactic in Chinese and English', () => {
  const find = id => levels.find(l=>l.id === id);
  for (const lang of ['zh', 'en']) {
    for (const [id, variable] of [['addition-1','n'], ['addition-4','c']]) {
      const lesson = inductionReading(find(id),lang);
      assert.equal(lesson.title, lang === 'zh' ? '什么是数学归纳法？' : 'What is mathematical induction?');
      assert.ok(lesson.body.includes('P(0)'));
      assert.ok(lesson.body.indexOf('P(d) → P(succ d)') < lesson.body.indexOf('induction ' + variable + ' with d hd'));
      assert.match(lesson.body,/every natural number|每一个自然数/i);
      assert.match(lesson.body,/hd : /);
    }
  }
  assert.match(inductionReading(find('addition-4'),'zh').body,/右加数/);
  assert.match(inductionReading(find('addition-1'),'en').body,/⊢ 0 \+ 0 = 0/);
});

test('induction help uses the selected variable and only shows examples collected for this level', () => {
  const level = levels.find(l=>l.id === 'addition-4');
  const guides = levelTactics(level,levels,'en',{});
  for (const variable of ['a','b','c']) {
    const code = 'induction ' + variable + ' with d hd';
    const [tip] = tooltipParts(guides,[{source:code}],level);
    assert.equal(tip.code,code);
    assert.equal(tip.cases.length,2);
    assert.ok(tip.cases[0].endsWith('⊢ ' + level.inductionExamples[code][0].target));
    assert.ok(tip.cases[1].endsWith('⊢ ' + level.inductionExamples[code][1].target));
  }
  assert.equal(guides.get('induction').example,'induction c with d hd');
  const [custom] = tooltipParts(guides,[{source:'induction c with k hk'}],level);
  assert.deepEqual(custom.cases,[]);
  let count = 0;
  for (const l of levels.filter(l=>l.inductionExamples)) {
    const block = l.blocks.find(b=>b.code.startsWith('induction '));
    assert.deepEqual(Object.keys(l.inductionExamples),block.args.map(a=>block.code.replace('{arg}',a.value)));
    count += Object.keys(l.inductionExamples).length;
  }
  assert.equal(count,35);
});
