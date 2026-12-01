import test from 'node:test';
import assert from 'node:assert/strict';
import {originLink, revealReference} from '../ui/reference/links.js';
import {levelURL} from '../ui/catalog.js';

test('reference links identify the exact item, using a readable level title and its own saved difficulty', () => {
  const doc = {URL:'https://example.org/game/?level=addition-4&difficulty=hard&map=1&world=addition&lang=zh',
    createElement:() => ({})};
  const from = {id:'addition-4'};
  const origin = {id:'tutorial-1',world:'自然数 · 教程',title:'等式的自反性'};
  const link = originLink(doc,origin,'definitions','numbers',from);
  const url = new URL(link.href);
  assert.equal(link.textContent,'教程 / 等式的自反性');
  assert.deepEqual(Object.fromEntries(url.searchParams),{level:'tutorial-1',lang:'zh',ref:'definitions:numbers'});
  assert.equal(levelURL(url,'tutorial-2').searchParams.has('ref'), false);
});

test('an unavailable theorem at its origin is read as a statement and never added to the toolbox', () => {
  const emptyPane = {querySelectorAll:() => []}, statement = {focus() { this.focused = true; }};
  const root = {querySelector:query => query === '[data-lesson-statement]' ? statement : emptyPane};
  const level = {id:'addition-3'};
  const noTab = () => assert.fail('the exercise must not gain an unlocked theorem');
  assert.equal(revealReference(root,'theorems:add_comm',level,noTab,'add_comm'),true);
  assert.equal(statement.focused,true);
  assert.equal(revealReference(root,'theorems:made_up',level,noTab,'add_comm'),false);
});
