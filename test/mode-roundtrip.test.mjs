import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreDraft, snapshotDraft, serializeSteps } from '../ui/model.js';
import { replaceLineText } from '../ui/line-editor.js';

const level = { blocks: [{id:'rfl', label:'自反', code:'rfl'}] };

test('reopening each of the three modes preserves the exact proof and its verified history', () => {
  const source = 'intro h\n\n  exact h\n';
  for (const mode of ['blocks', 'lines', 'code']) {
    const saved = JSON.parse(JSON.stringify({mode, source, passed:true, helpCount:1}));
    const draft = restoreDraft(saved, level);
    assert.equal(draft.mode, mode);
    assert.equal(draft.source, source);
    assert.equal(serializeSteps(draft.steps), source);
    assert.equal(draft.passed, true);
    assert.equal(draft.helpCount, 1);
  }
  assert.equal(restoreDraft({source:'rfl', mode:'legacy'}, level).mode, 'blocks');
});

test('undo snapshots follow the edited line text even when the prior block array has not been rebuilt', () => {
  const draft = restoreDraft({source:'rfl', mode:'lines'}, level);
  const initial = snapshotDraft(draft, level);
  const edited = replaceLineText(draft.source.split('\n'), 0, 0, 3, 'intro h\n  exact h\n');
  draft.source = edited.lines.join('\n');
  const fromLines = snapshotDraft(draft, level);
  assert.equal(serializeSteps(fromLines.steps), draft.source);
  draft.mode = 'code';
  draft.source = 'skip';
  Object.assign(draft, fromLines);
  assert.equal(draft.source, 'intro h\n  exact h\n');
  Object.assign(draft, initial);
  assert.equal(draft.source, 'rfl');
  assert.deepEqual(draft.steps.map(step => step.id), ['rfl']);
});
