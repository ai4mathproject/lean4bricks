import assert from 'node:assert/strict';
import test from 'node:test';
import { replaceLineText } from '../ui/line-editor.js';

test('pasting Lean preserves indentation, blank lines, unicode and a final newline', () => {
  const edit = replaceLineText(['intro h', '', 'done'], 1, 0, 0, '  · exact h\r\n\r\n\texact h\n');
  assert.deepEqual(edit.lines, ['intro h', '  · exact h', '', '\texact h', '', 'done']);
  assert.deepEqual([edit.index, edit.column], [4, 0]);
});

test('pasting over part of a line keeps both surrounding fragments and locates the insertion end', () => {
  const edit = replaceLineText(['  exact old -- note'], 0, 8, 11, 'h\n  · rfl');
  assert.deepEqual(edit.lines, ['  exact h', '  · rfl -- note']);
  assert.deepEqual([edit.index, edit.column], [1, 7]);
});

test('splitting an indented proof line makes the suffix editable at the restored column', () => {
  const edit = replaceLineText(['  exact hx'], 0, 2, 2, '\n  ');
  assert.deepEqual(edit.lines, ['  ', '  exact hx']);
  assert.deepEqual([edit.index, edit.column], [1, 2]);
  assert.deepEqual(replaceLineText(['exact ?'], 0, 6, 7, 'hp'), {
    lines: ['exact hp'], index: 0, column: 8,
  });
});
