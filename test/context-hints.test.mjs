import assert from 'node:assert/strict';
import test from 'node:test';
import { loadHintOverrides } from '../author.js';
import { goalHint, hasGoalFilter, observedGoal } from '../ui/stage.js';

const states = [
  {name: 'succ.zero', context: [], target: 'x ≤ 0 ∨ 0 ≤ x'},
  {name: 'succ.succ', context: ['d : ℕ'], target: 'x ≤ d.succ ∨\n  d.succ ≤ x'},
];
const open = {incomplete: true, goalStates: states};
const hint = (text, filter) => ({trigger:'goal', anchor:'stage', text, ...filter});

test('goal conditions follow the selected real Lean branch and its current target', () => {
  const rootCase = hint('零', {branch:'succ.zero', contains:'0 ≤ x'});
  const successor = hint('后继', {branch:'succ', contains:'∨ d.succ'});
  const wrongSuffix = hint('错误', {branch:'ucc', contains:'∨'});
  const lesson = {hints:[wrongSuffix, rootCase, successor]};
  assert.equal(goalHint(lesson, observedGoal(open, 0)), rootCase);
  assert.equal(goalHint(lesson, observedGoal(open, 1)), successor);
  assert.equal(goalHint(lesson, {...states[0], name:'base.zero'}), null);
  assert.equal(goalHint(lesson, {...states[0], target:'x = x'}), null);
});

test('automatic hints disappear when the run is invalidated, rejected or complete', () => {
  const lesson = {hints:[hint('观察零', {branch:'zero'})]};
  for (const result of [null, {}, {stopped:true}, {ok:true, ...open}, {incomplete:false, goalStates:states}]) {
    assert.equal(goalHint(lesson, observedGoal(result, 0)), null);
  }
  assert.equal(goalHint(lesson, observedGoal(open, 99)), lesson.hints[0]);
});

test('one matching rule is chosen in author order; goal-only rules work in unnamed branches', () => {
  const specific = hint('观察目标', {contains:'ab = cd'});
  const lesson = {hints:[
    {text:'求助提示',trigger:'help'}, {text:'错误提示',trigger:'error'},
    hint('无条件', {branch:' ',contains:''}), specific, hint('后备规则', {contains:'='}),
  ]};
  assert.equal(goalHint(lesson, {name:'',target:'ab  =\ncd'}), specific);
  assert.equal(hasGoalFilter({contains:'\n'}), false);
  assert.equal(hasGoalFilter({branch:'zero'}), true);
});

test('author settings retain goal filters and reject conditionless overrides', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let saved;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify(saved)}});
  try {
    saved = [hint('线索',{branch:'  succ  ',contains:' = '})];
    assert.deepEqual(loadHintOverrides('example'), [{text:'线索',trigger:'goal',anchor:'stage',kind:'text',branch:'succ',contains:'='}]);
    saved = [hint('线索',{contains:'  '})];
    assert.equal(loadHintOverrides('example'), null);
    saved = [{text:'手动帮助',trigger:'help'}];
    assert.deepEqual(loadHintOverrides('example'), [{text:'手动帮助',trigger:'help',anchor:'stage',kind:'text'}]);
  } finally {
    if (previous) Object.defineProperty(globalThis,'localStorage',previous);
    else delete globalThis.localStorage;
  }
});
