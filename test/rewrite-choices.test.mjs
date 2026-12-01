import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {levels} from '../course/levels.js';
import {blocksFromSource, builtInStep, exactRewrite, restoreDraft, serializeSteps} from '../ui/model.js';
import {rewriteOptionLabel} from '../ui/rewrite-direction.js';
import {canPickRewrite, createRewriteLookup, createMatchControl, bindingsText} from '../ui/rewrite-choices.js';

const level = levels.find(l => l.id === 'tutorial-5');
const rule = level.blocks.find(b => b.id === 'rw');
const base = builtInStep(rule, 'add_zero');
const second = 'rewrite (occs := .pos [2]) [add_zero]';

test('rule menus expose the actual schematic parameter', () => {
  assert.match(rewriteOptionLabel(base.text, level, level.context, 'a + 0 = a'), /add_zero · \?a \+ 0 → \?a/);
  assert.equal(bindingsText({assignments:[{name:'a', value:'b'}, {name:'?n', value:'1'}]}), '?a := b · ?n := 1');
  assert.ok(canPickRewrite('rw [← h] at h₂'));
  assert.ok(!canPickRewrite('rw [h] at *') && !canPickRewrite('repeat rw [h]') && !canPickRewrite('rw [h, ← h]'));
});

test('a precise single occurrence survives reopening, undo snapshots and re-entering from source', () => {
  const placed = exactRewrite(base, second);
  assert.equal(placed.occurrence, 2);
  assert.equal(placed.text, second);
  assert.equal(placed.argument, 'add_zero');
  const source = second + '\nrfl';
  for (const draft of [
    restoreDraft({source,mode:'blocks',steps:[placed,builtInStep(level.blocks[0])]}, level),
    restoreDraft({source,mode:'code'}, level),
    {steps:blocksFromSource(source, level.blocks)},
  ]) {
    assert.equal(serializeSteps(draft.steps), source);
    assert.deepEqual(draft.steps[0], placed);
  }
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [← add_zero]'), null);
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [add_zero] at h'), null);
  assert.equal(exactRewrite(base, 'rewrite (occs := .pos [2]) [add_zero]; skip'), null);
  assert.deepEqual(restoreDraft({source:base.text,steps:[base]}, level).steps, [base]);
});

test('lookup coalesces one probe per prefix and rule and drops superseded queued work', async () => {
  const seen = [];
  let release;
  const lookup = createRewriteLookup(async (_l, p) => {
    seen.push(p);
    if (!p) await new Promise(resolve => {release = resolve;});
    return {available:true, matches:[{occurrence:1}]};
  });
  const a = lookup(level, '', base.text, () => true);
  const duplicate = lookup(level, '', base.text, () => true);
  await Promise.resolve();
  const stale = lookup(level, 'rw [add_zero]', base.text, () => false);
  const current = lookup(level, 'rw [add_zero]\nrw [add_zero]', base.text, () => true);
  release();
  const [first, copied, old, newest] = await Promise.all([a,duplicate,stale,current]);
  assert.equal(first, copied);
  assert.equal(old, null);
  assert.ok(newest.available);
  assert.equal(await lookup(level, '', base.text, () => true), first);
  assert.deepEqual(seen, ['', 'rw [add_zero]\nrw [add_zero]']);
});

test('paging exposes all results and ignores the old A page after A → B → A', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const doc = {createElement(tag) {
    return Object.assign(new EventTarget(), {
      tag, children:[], setAttribute(){},
      append(...children){this.children.push(...children);},
      replaceChildren(...children){this.children = children;},
    });
  }};
  const pending = [];
  const lookup = (_l, prefix, _rule, current, start = 1) =>
    new Promise(resolve => pending.push({prefix,current,start,resolve}));
  const widget = createMatchControl(doc, lookup, () => {}, () => {}, true);
  const [label,,more] = widget.node.children;
  const select = label.children[0];
  const spec = prefix => ({level, prefix, rule:'rw [add_zero]', state:'ready'});
  const match = n => ({occurrence:n, tactic:'occurrence ' + n, location:'⊢', from:'A', to:'B', assignments:[]});
  const page = (lo, n, next) => ({available:true, matches:Array.from({length:n},(_,i)=>match(lo+i)), next});
  widget.update(spec('A')); t.mock.timers.tick(100);
  pending.shift().resolve(page(1,16,17)); await Promise.resolve();
  more.dispatchEvent(new Event('click'));
  const old = pending.shift();
  assert.equal(old.start,17);
  widget.update(spec('B')); widget.update(spec('A'));
  assert.equal(old.current(),false);
  old.resolve(page(17,16,33)); await Promise.resolve();
  assert.equal(select.children.length,1);
  t.mock.timers.tick(100);
  pending.shift().resolve(page(1,16,17)); await Promise.resolve();
  more.dispatchEvent(new Event('click'));
  pending.shift().resolve(page(17,16,33)); await Promise.resolve();
  more.dispatchEvent(new Event('click'));
  const end = pending.shift(); assert.equal(end.start,33);
  end.resolve(page(33,3,null)); await Promise.resolve();
  assert.equal(select.children.length,36);  // Automatic plus all 35 choices.
  assert.equal(select.children.at(-1).value,'occurrence 35');
  assert.ok(more.hidden);
  widget.update({...spec('A'), rule:'rw [← add_zero]'}); t.mock.timers.tick(100);
  pending.shift().resolve({available:false, matches:[], reason:'pattern-needs-argument'}); await Promise.resolve();
  assert.equal(select.children[0].textContent,'请先指定参数');
  assert.equal(widget.node.children[1].textContent,'请指定 add_zero 的参数');
  assert.equal(widget.node.children[1].hidden,false);
  widget.destroy();
});
