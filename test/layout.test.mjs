import assert from 'node:assert/strict';
import test from 'node:test';
import { revealStep } from '../ui/layout.js';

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
