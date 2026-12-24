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
  for(const [op,zh] of Object.entries({use:'给出',simp:'化简',unfold:'展开定义',rfl:'自反',decide:'核对计算',exact:'恰好是'})){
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

test('witness captions follow the requested type and keep predicates out of the field',async()=>{
  const {witnessField,witnessCaption}=await import('../ui/witness-types.js');
  configureUI('zh');
  assert.equal(witnessField('∃ k : Nat, 0 < k').caption,'自然数 k');
  assert.equal(witnessField('∃ m : ℤ, m > 0').caption,'整数 m');
  assert.equal(witnessField('∃ (k : Nat) (z : Int), P k z').caption,'自然数 k');
  assert.equal(witnessField('∃ x y : Int × Int, x ≠ y').caption,'数对 x');
  assert.equal(witnessField('∃ x y : R, x ≠ y',{witnessType:'Prod'}).caption,'数对 x');
  assert.equal(witnessField('∃ a b, xy = f a b',{witnessType:['Int','Int']}).caption,'两个整数');
  assert.equal(witnessField('∃ s, P s',{witnessType:({name})=>name==='s'?'Int':'Nat'}).caption,'整数 s');
  assert.equal(witnessField('∃ z, P z').caption,'元素 z');
  assert.equal(witnessCaption('Rat','b'),'有理数 b');
  assert.equal(witnessCaption('Triple','p'),'三元组 p');
  assert.equal(witnessCaption('RingElement','x'),'环元素 x');
  assert.equal(witnessCaption('ModuleElement','v'),'模元素 v');
  assert.equal(witnessCaption('Polynomial','q'),'多项式 q');
  assert.equal(witnessCaption('FieldElement','z'),'域元素 z');
  configureUI('en');
  assert.equal(witnessField('∃ k : ℕ, k < 5').caption,'Natural number k');
  assert.equal(witnessField('∃ x : ℤ × ℤ, P x').caption,'Pair x');
});

test('elided binder types come from Lean and a superseded response cannot change the label', async()=>{
  const {trackWitnessType}=await import('../ui/witness-types.js');
  configureUI('zh');
  const pending=[];
  let state={target:'∃ k, P k',prefix:'',ready:true};
  const captions=[];
  const tracker=trackWitnessType({}, {}, ()=>state,
    (l,p,q,signal)=>new Promise(resolve=>pending.push({p,q,signal,resolve})),
    text=>captions.push(text));
  tracker.refresh();
  tracker.refresh();
  assert.equal(pending.length,1);
  assert.equal(pending[0].q.mode,'witness');
  state={target:'∃ z, Q z',prefix:'use 2',ready:true};
  tracker.refresh();
  assert.ok(pending[0].signal.aborted);
  pending[1].resolve({outer:new Map([['root','Int']])});
  pending[0].resolve({outer:new Map([['root','Nat']])});
  await Promise.resolve();
  assert.equal(captions.at(-1),'整数 z');
  state={target:'∃ i : ℕ, R i',prefix:'use 2\nuse 1',ready:true};
  tracker.refresh();
  assert.equal(captions.at(-1),'自然数 i');
  assert.equal(pending.length,2);
  tracker.destroy();
});
