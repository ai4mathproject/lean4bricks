import assert from 'node:assert/strict';
import test from 'node:test';
import { revealStep, setupLessonActions } from '../ui/layout.js';

function canvasAt(scrollTop, top, bottom) {
  const canvas = {
    scrollTop, clientHeight: 200, scrollHeight: 6000,
    getBoundingClientRect: () => ({top:100, bottom:300}),
  };
  const row = {getBoundingClientRect: () => ({top, bottom, height:bottom - top})};
  const root = {querySelector: selector => selector === '.workspace-area' ? canvas : {children:{91:row}}};
  return {canvas, root};
}

test('the last active brick scrolls into the proof canvas without moving the page', () => {
  const {canvas, root} = canvasAt(5000, 380, 420);
  revealStep(root, 91);
  assert.equal(canvas.scrollTop, 5128);
});

test('single-step leaves a visible row in place and aligns an oversized brick at its start', () => {
  const visible = canvasAt(1000, 150, 195);
  revealStep(visible.root, 91);
  assert.equal(visible.canvas.scrollTop, 1000);
  const tall = canvasAt(2000, 60, 355);
  revealStep(tall.root, 91);
  assert.equal(tall.canvas.scrollTop, 1952);
});

test('secondary lesson actions close before opening a dialog and restore a visible focus target', () => {
  const doc = new EventTarget();
  const details = new EventTarget();
  const trigger = {focus() { doc.activeElement = trigger; }};
  const action = {closest: () => action};
  details.ownerDocument = doc;
  details.querySelector = () => trigger;
  details.contains = el => el === trigger || el === action;
  function open() { details.open = true; details.dispatchEvent(new Event('toggle')); }
  setupLessonActions(details);
  open();
  doc.activeElement = action;
  const select = new Event('click');
  Object.defineProperty(select, 'target', {value: action});
  details.dispatchEvent(select);
  assert.equal(details.open, false);
  assert.equal(doc.activeElement, trigger);

  open();
  const escape = new Event('keydown', {cancelable:true});
  Object.defineProperty(escape, 'key', {value:'Escape'});
  details.dispatchEvent(escape);
  assert.ok(escape.defaultPrevented);
  assert.equal(details.open, false);
  assert.equal(doc.activeElement, trigger);

  open();
  const other = {focus() { doc.activeElement = other; }};
  other.focus();
  doc.dispatchEvent(new Event('click'));
  assert.equal(details.open, false);
  assert.equal(doc.activeElement, other);
});
