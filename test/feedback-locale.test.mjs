import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {configureUI} from '../i18n/ui.js';
import {goalReading, branchName, describeContext} from '../ui/goal-view.js';
import {diagnosticItems} from '../ui/diagnostics.js';
import {runtimeMessage} from '../runtime/status.mjs';

test('English feedback preserves Lean expressions, names, evidence and source locations', () => {
  configureUI('en');
  try {
    assert.equal(goalReading('P ∧ Q', 'P Q : Prop'), 'Prove both P and Q.');
    assert.equal(branchName('zero', 0), 'Zero case');
    assert.equal(branchName('自定义', 0), '自定义');
    assert.deepEqual(describeContext('假设 : P\nP : Prop')[0], {text:'假设 : P', kind:'Assumption'});
    const raw = 'Unknown identifier `假设`';
    const [card] = diagnosticItems({diagnostics:[{severity:'error',sourceLine:3,message:raw}]});
    assert.deepEqual(card.fields, [['Name used','假设']]);
    assert.equal(card.line, 3);
    assert.equal(card.raw, raw);
    assert.equal(diagnosticItems({placeholder:true, message:'The proof contains a placeholder.'})[0].title,
      'The proof contains a placeholder');
    assert.equal(runtimeMessage('正在读取 Lean 资源：8.1 MiB'), 'Loading Lean assets: 8.1 MiB');
    assert.equal(runtimeMessage('已切换至课程源码：课程包校验失败'), 'Using course source: Course pack checksum mismatch');
    assert.equal(runtimeMessage(raw), raw);
  } finally { configureUI('zh'); }
});
