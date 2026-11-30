import assert from 'node:assert/strict';
import test from 'node:test';
import { createAutoCheck } from '../ui/auto-check.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return {promise, resolve, reject};
}

function clock(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  return async ms => {
    t.mock.timers.tick(ms);
    await new Promise(resolve => setImmediate(resolve));
  };
}

test('brick edits run on the next tick and typing checks only the settled source', async t => {
  const tick = clock(t);
  const ran = [];
  let idle = 0;
  const queue = createAutoCheck({ onIdle: () => idle++ });
  queue.schedule(() => ran.push('first brick'));
  queue.schedule(() => ran.push('last brick'));
  assert.equal(queue.busy, true);
  assert.deepEqual(ran, []);
  await tick(0);
  assert.deepEqual(ran, ['last brick']);
  assert.equal(queue.busy, false);

  queue.schedule(() => ran.push('rf'), 300);
  await tick(240);
  queue.schedule(() => ran.push('rfl'), 300);
  await tick(299);
  assert.deepEqual(ran, ['last brick']);
  await tick(1);
  assert.deepEqual(ran, ['last brick', 'rfl']);
  assert.equal(idle, 2);
});

test('edits during a check share its warm worker and retire obsolete progress and results', async t => {
  const tick = clock(t);
  const slow = deferred();
  const ran = [], shown = [];
  let active = 0, cancelled = 0, previous;
  const queue = createAutoCheck({ cancelActive() { cancelled++; } });
  queue.schedule(async ctx => {
    previous = ctx;
    active++;
    ran.push('old');
    await slow.promise;
    active--;
    if (ctx.isCurrent()) shown.push('old');
  });
  await tick(0);
  assert.equal(previous.isCurrent(), true);
  queue.schedule(() => ran.push('superseded'));
  assert.equal(previous.isCurrent(), false);
  await tick(0);
  queue.schedule(({isCurrent}) => {
    assert.equal(active, 0);
    ran.push('latest');
    if (isCurrent()) shown.push('latest');
  });
  await tick(0);
  assert.deepEqual(ran, ['old']);
  slow.resolve();
  await tick(0);
  assert.deepEqual(ran, ['old', 'latest']);
  assert.deepEqual(shown, ['latest']);
  assert.equal(cancelled, 0);
});

test('a hung obsolete tactic is evicted once; its late failure cannot disturb the replacement', async t => {
  const tick = clock(t);
  const hung = deferred(), replacement = deferred();
  const errors = [];
  let old, next, cancelled = 0;
  const queue = createAutoCheck({
    staleAfterMs: 60,
    cancelActive() { assert.equal(old.isCurrent(), false); cancelled++; },
    onError: error => errors.push(error),
  });
  queue.schedule(ctx => { old = ctx; return hung.promise; });
  await tick(0);
  queue.schedule(ctx => { next = ctx; return replacement.promise; });
  await tick(0);
  await tick(59);
  assert.equal(next, undefined);
  await tick(1);
  assert.equal(next.isCurrent(), true);
  assert.equal(cancelled, 1);
  hung.reject(Error('old worker terminated'));
  await tick(0);
  assert.equal(queue.busy, true);
  assert.equal(next.isCurrent(), true);
  assert.deepEqual(errors, []);
  replacement.resolve(); await tick(0);
  assert.equal(queue.busy, false);
});

test('startup progress extends the grace period for the shared download', async t => {
  const tick = clock(t);
  const fetching = deferred();
  let first, cancelled = 0, next = false;
  const queue = createAutoCheck({
    staleAfterMs: 100, startupGraceMs: 500, cancelActive() { cancelled++; },
  });
  queue.schedule(ctx => { first = ctx; ctx.noteProgress(); return fetching.promise; });
  await tick(0);
  queue.schedule(() => { next = true; });
  await tick(0); await tick(400);
  first.noteProgress();
  await tick(400);
  assert.equal(cancelled, 0);
  assert.equal(next, false);
  fetching.resolve(); await tick(0);
  assert.equal(next, true);
});

test('composition or an empty editor can invalidate work without terminating the worker', async t => {
  const tick = clock(t);
  const old = deferred();
  let active, displayed = false, cancelled = 0;
  const queue = createAutoCheck({ cancelActive() { cancelled++; } });
  queue.schedule(ctx => { active = ctx; return old.promise; });
  await tick(0);
  queue.schedule(() => { displayed = true; }, 300);
  queue.invalidate();
  assert.equal(queue.busy, false);
  assert.equal(active.isCurrent(), false);
  await tick(5000);
  assert.equal(displayed, false);
  assert.equal(cancelled, 0);
  old.resolve(); await tick(0);
});

test('switching lessons or stopping checks clears pending work before disposal', async t => {
  const tick = clock(t);
  const old = deferred(), errors = [];
  let active, cancelled = 0, stale = false;
  const queue = createAutoCheck({
    cancelActive() { assert.equal(active.isCurrent(), false); cancelled++; old.reject(Error('stopped')); },
    onError: error => errors.push(error.message),
  });
  queue.schedule(ctx => { active = ctx; return old.promise; });
  await tick(0);
  queue.schedule(() => { stale = true; }, 300);
  queue.cancel();
  queue.cancel();
  queue.schedule(() => { throw Error('current worker failed'); });
  await tick(5000);
  assert.equal(queue.busy, false);
  assert.equal(cancelled, 1);
  assert.equal(stale, false);
  assert.deepEqual(errors, ['current worker failed']);
});
