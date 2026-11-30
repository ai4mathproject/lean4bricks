import assert from 'node:assert/strict';
import test from 'node:test';
import {createPreparationNotice} from '../ui/preparation-notice.js';
import {runtimeMessage} from '../runtime/status.mjs';
import {configureUI} from '../i18n/ui.js';

test('fast starts stay quiet, cached starts show only a local status, and acquisition shows bytes', t => {
  configureUI('en');
  t.after(() => configureUI('zh'));
  t.mock.timers.enable({apis: ['setTimeout']});
  const notice = {hidden:true}, title = {}, bar = {}, detail = {};
  const parts = {'[data-runtime-prep]':notice, '[data-prep-title]':title,
    '[data-prep-bar]':bar, '[data-prep-detail]':detail};
  const update = createPreparationNotice(selector => parts[selector]);
  assert.equal(update({phase:'starting'}), true);
  t.mock.timers.tick(400);
  assert.equal(update({phase:'ready'}), false);
  t.mock.timers.tick(1000);
  assert.equal(notice.hidden, true);

  update({phase:'starting'});
  const mib = 1048576;
  const assets = {phase:'assets', cachedBytes:mib, totalBytes:4*mib};
  update({...assets, message:'Cached byte count'});
  t.mock.timers.tick(800);
  assert.equal(notice.hidden, false);
  assert.equal(title.textContent, 'Starting Lean on this device…');
  assert.equal(bar.hidden, true);
  assert.equal(detail.textContent, '');

  const mixed = {...assets, fetchedBytes:mib};
  update({...mixed, message:runtimeMessage('', mixed)});
  assert.equal(bar.hidden, false);
  assert.equal(bar.value, 2*mib);
  assert.equal(bar.max, 4*mib);
  assert.equal(detail.textContent, 'Loaded 2.0 / 4.0 MiB');
  update({phase:'engine'});
  assert.equal(bar.hidden, true);
  assert.equal(detail.textContent, '');
  assert.equal(update({phase:'idle'}), false);
  assert.equal(notice.hidden, true);
});
