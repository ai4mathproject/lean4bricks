import test from 'node:test';
import assert from 'node:assert/strict';
import {levels} from '../course/levels.js';
import {brickLabel,brickOperand,tacticHead,tacticLabel,tacticNames,withTacticLabels} from '../ui/tactic-labels.js';
import {configureUI} from '../i18n/ui.js';

test('published courses agree on the name of each tactic regardless of the original label',()=>{
  for(const {blocks} of levels) for(const block of blocks) {
    const op=tacticHead(block.code);
    assert.ok(Object.hasOwn(tacticNames,op),op);
    assert.equal(block.label,tacticLabel(op,'zh'));
    assert.equal(block.labels.en,tacticLabel(op,'en'));
  }
  for(const [op,zh] of Object.entries({use:'给出',simp:'化简',unfold:'展开定义',rfl:'自反',decide:'核对计算',exact:'指定依据'})){
    assert.equal(tacticLabel(op,'zh'),zh);
  }
});

test('built-in labels have priority on raw inline levels and leave operands and custom bricks intact',()=>{
  const raw=Object.freeze({id:'w',code:'use {arg}',label:'给出坐标',labels:{zh:'给出坐标',en:'Supply coordinates'},args:['z']});
  const custom={code:'choosePoint',label:'取点'};
  const level=withTacticLabels({blocks:[raw,custom]});
  assert.equal(level.blocks[0].args,raw.args);
  assert.equal(level.blocks[0].code,raw.code);
  assert.equal(level.blocks[1],custom);
  assert.equal(brickOperand({code:'exact or_inl {arg}'}),'or_inl');
  assert.equal(brickOperand({code:'exact {arg}'}),'');
  configureUI('zh');
  assert.equal(brickLabel(raw),'给出');
  assert.equal(brickLabel(custom),'取点');
  configureUI('en');
  assert.equal(brickLabel(raw),'Supply');
  assert.equal(brickLabel({code:'choosePoint'}),'choosePoint');
});
